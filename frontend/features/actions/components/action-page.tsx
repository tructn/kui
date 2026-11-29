import { HugeiconsIcon } from "@hugeicons/react";
import { useState, type ReactNode } from "react";

import { useClusterId, useNavigation } from "@/app/stores/navigation-store";
import { ColumnFilterButton, type FilterOption } from "@/components/column-filter-button";
import { PageHeader } from "@/components/page-header";
import { ErrorState, LoadingText } from "@/components/query-states";
import { TableFrame } from "@/components/table-frame";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableStateRow } from "@/components/ui/table";
import { VerticalSplit } from "@/components/vertical-split";
import { useColumnFilters, type ColumnFiltering } from "@/hooks/use-column-filters";
import { usePagination } from "@/hooks/use-pagination";
import { useRowNavigation } from "@/hooks/use-row-navigation";
import type { FilterColumns } from "@/lib/column-filter";
import { formatTimestamp } from "@/lib/format";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { formatDuration } from "../draft";
import { startBlocker } from "../functions";
import {
  INITIAL_PANE_TABS,
  closeAllExecutions,
  closeExecution,
  openExecution,
  selectTab,
} from "../pane-tabs";
import {
  isFunctionActive,
  useActionHistory,
  useActions,
  useClearHistory,
  useFunctionOutput,
  useFunctionProject,
} from "../queries";
import type { Action, ExecutionStatus, ExecutionSummary } from "../types";
import { ActionDetailsPane } from "./action-details-pane";
import { DeleteAction } from "./delete-action";
import { FunctionConsole } from "./function-console";
import { LambdaControls } from "./lambda-controls";
import { PanelFrame } from "./panel-frame";
import { ExportActionsButton } from "./share-buttons";
import { EXECUTION_LABELS, ExecutionStatusBadge, ExecutionStatusInfo, FunctionStateBadge } from "./status-badges";

type HistoryColumn = "started" | "message" | "key" | "status";

const HISTORY_FILTERS: FilterColumns<ExecutionSummary, HistoryColumn> = {
  started: (row) => formatTimestamp(row.startedAt),
  message: (row) => `${row.partition}@${row.offset}`,
  key: (row) => row.key ?? "",
  status: (row) => row.status,
};

const STATUS_OPTIONS: FilterOption[] = (Object.keys(EXECUTION_LABELS) as ExecutionStatus[]).map((status) => ({
  value: status,
  label: EXECUTION_LABELS[status],
}));

/** One Action: its function's console and the executions of the messages sent to it. */
export function ActionPage({ actionId }: { actionId: string }) {
  const clusterId = useClusterId();
  const navigate = useNavigation((s) => s.navigate);
  const actions = useActions(clusterId);
  const action = actions.data?.find((a) => a.id === actionId);
  const crumbs = [{ label: "Actions", onSelect: () => navigate({ page: "actions" }) }];

  if (!action) {
    return (
      <>
        <PageHeader crumbs={crumbs} title="Action" />
        <div className="p-4">
          {actions.error && <ErrorState error={actions.error} onRetry={() => actions.refetch()} />}
          {actions.isPending && <LoadingText />}
          {actions.data && <p className="text-sm text-muted-foreground">This action no longer exists.</p>}
        </div>
      </>
    );
  }
  return <LoadedActionPage key={action.id} clusterId={clusterId} action={action} crumbs={crumbs} />;
}

interface LoadedActionPageProps {
  clusterId: string;
  action: Action;
  crumbs: { label: string; onSelect: () => void }[];
}

function LoadedActionPage({ clusterId, action, crumbs }: LoadedActionPageProps) {
  const navigate = useNavigation((s) => s.navigate);
  const output = useFunctionOutput(action.id);
  const project = useFunctionProject(action.id);
  const running = isFunctionActive(output.data?.state);
  const [tabs, setTabs] = useState(INITIAL_PANE_TABS);
  const [collapsed, setCollapsed] = useState(false);
  const blocker = project.data ? startBlocker(project.data.launch) : "Open the function's folder in the settings";

  return (
    <>
      <PageHeader
        crumbs={crumbs}
        title={
          <span className="flex items-center gap-2">
            {action.name}
            <FunctionStateBadge state={output.data?.state} />
          </span>
        }
        description={
          <span className="flex items-center gap-1.5 font-mono">
            {action.source.topic}
            <HugeiconsIcon icon={icons.flowsTo} className="size-3" aria-label="invokes" />
            {action.executor.functionName}
          </span>
        }
        actions={
          <>
            <DeleteAction
              clusterId={clusterId}
              action={action}
              locked={running}
              onDeleted={() => navigate({ page: "actions" })}
            />
            <ExportActionsButton clusterId={clusterId} actionIds={[action.id]} />
            <LambdaControls action={action} blocker={running ? null : blocker} />
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-auto lg:flex-row lg:overflow-hidden">
        <VerticalSplit
          label="Resize executions and console"
          className="min-w-0 flex-1 gap-2 p-4 max-lg:h-[40rem] max-lg:flex-none"
          top={
            <Executions
              action={action}
              live={running}
              openId={tabs.active === "details" ? null : tabs.active}
              onOpen={(id) => {
                setTabs(openExecution(id));
                setCollapsed(false);
              }}
              onCleared={() => setTabs(closeAllExecutions)}
            />
          }
          bottom={
            <PanelFrame
              title="Console"
              icon={icons.console}
              className="flex-1"
              meta={<FunctionStateBadge state={output.data?.state} />}
            >
              <FunctionConsole output={output.data} className="flex-1 rounded-none border-0" />
            </PanelFrame>
          }
        />
        <ActionDetailsPane
          clusterId={clusterId}
          action={action}
          locked={running}
          tabs={tabs}
          collapsed={collapsed}
          onSelect={(tab) => {
            setTabs((t) => selectTab(t, tab));
          }}
          onClose={(id) => setTabs((t) => closeExecution(t, id))}
          onToggle={() => setCollapsed((c) => !c)}
        />
      </div>
    </>
  );
}

interface ExecutionsProps {
  action: Action;
  live: boolean;
  /** The execution whose tab is showing in the side pane. */
  openId: number | null;
  onOpen: (id: number) => void;
  onCleared: () => void;
}

function Executions({ action, live, openId, onOpen, onCleared }: ExecutionsProps) {
  const history = useActionHistory(action.id, live);
  const clear = useClearHistory();
  const all = history.data ?? [];
  // History holds at most 500 rows and is already fetched whole, so filtering here costs no round trip.
  const filtering = useColumnFilters("actions.history", all, HISTORY_FILTERS);
  const pager = usePagination(filtering.rows, filtering.filters);
  const rows = pager.items;
  const rowProps = useRowNavigation(rows.length);

  return (
    <PanelFrame
      title="Executions"
      icon={icons.executions}
      className="flex-1"
      meta={<span className="text-xs text-muted-foreground tabular-nums">{all.length}</span>}
      actions={
        <Button
          size="xs"
          variant="ghost"
          disabled={all.length === 0 || clear.isPending}
          onClick={() => {
            onCleared();
            clear.mutate(action.id);
          }}
        >
          <HugeiconsIcon icon={icons.delete} /> Clear
        </Button>
      }
    >
      <TableFrame pager={pager} className="rounded-none border-0">
        <Table aria-label="Execution history, newest first. Use the arrow keys to move between rows and Enter to show one.">
          <TableHeader>
            <TableRow>
              <FilterHead className="w-60" label="Started" column="started" filtering={filtering} />
              <FilterHead className="w-32" label="Message" column="message" filtering={filtering} />
              <FilterHead label="Key" column="key" filtering={filtering} />
              <FilterHead className="w-40" label="Status" column="status" filtering={filtering} options={STATUS_OPTIONS}
                info={<ExecutionStatusInfo />}
              />
              <TableHead className="w-24 text-right">Duration</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, i) => {
              const nav = rowProps(i, () => onOpen(row.id));
              return (
              <TableRow
                key={row.id}
                data-state={row.id === openId ? "selected" : undefined}
                {...nav}
                // New executions are prepended, which would flip every row's `even:` stripe on each poll.
                // Striping by id keeps each row's colour fixed. (Both classes carry `even:` to replace the row's own.)
                className={cn(
                  nav.className,
                  row.id % 2 === 1
                    ? "[--row-tint:var(--color-row-stripe)] even:[--row-tint:var(--color-row-stripe)]"
                    : "even:[--row-tint:transparent]",
                )}
              >
                <TableCell className="font-mono tabular-nums">{formatTimestamp(row.startedAt)}</TableCell>
                <TableCell className="font-mono tabular-nums">
                  {row.partition}@{row.offset}
                </TableCell>
                <TableCell className="max-w-0 truncate font-mono text-muted-foreground">{row.key ?? "—"}</TableCell>
                <TableCell>
                  <ExecutionStatusBadge status={row.status} />
                </TableCell>
                <TableCell className="text-right font-mono tabular-nums">{formatDuration(row.durationMs)}</TableCell>
              </TableRow>
              );
            })}
            {rows.length === 0 && (
              <TableStateRow colSpan={5}>
                {history.isPending ? (
                  <LoadingText />
                ) : all.length > 0 ? (
                  <span className="inline-flex items-center gap-2">
                    No executions match the filters.
                    <Button size="sm" variant="link" className="h-auto p-0" onClick={filtering.clear}>
                      Clear filters
                    </Button>
                  </span>
                ) : (
                  "No executions yet"
                )}
              </TableStateRow>
            )}
          </TableBody>
        </Table>
      </TableFrame>

    </PanelFrame>
  );
}

interface FilterHeadProps {
  label: string;
  column: HistoryColumn;
  filtering: ColumnFiltering<ExecutionSummary, HistoryColumn>;
  options?: readonly FilterOption[];
  info?: ReactNode;
  className?: string;
}

function FilterHead({ label, column, filtering, options, info, className }: FilterHeadProps) {
  return (
    <TableHead className={className}>
      <span className="inline-flex items-center gap-1 align-middle">
        {label}
        {info}
        <ColumnFilterButton
          label={label}
          filter={filtering.filters[column]}
          onChange={(filter) => filtering.setFilter(column, filter)}
          options={options}
        />
      </span>
    </TableHead>
  );
}
