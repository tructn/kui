import { useMemo, useRef } from "react";

import { useDateFormatter } from "@/app/stores/date-format-store";
import { LoadingText } from "@/components/query-states";
import { TableFrame } from "@/components/table-frame";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableStateRow } from "@/components/ui/table";
import { useColumnFilters } from "@/hooks/use-column-filters";
import { useNewIds } from "@/hooks/use-new-ids";
import { usePagination } from "@/hooks/use-pagination";
import { useRowMotion } from "@/hooks/use-row-motion";
import { useRowNavigation } from "@/hooks/use-row-navigation";
import { icons } from "@/lib/icons";
import { rowStripe } from "@/lib/row-stripe";
import { cn } from "@/lib/utils";

import { formatDuration } from "../draft";
import { useActionHistory, useClearHistory } from "../queries";
import type { Action } from "../types";
import { FilterHead } from "./filter-head";
import { historyFilters, STATUS_OPTIONS } from "./history-filters";
import { PanelFrame } from "./panel-frame";
import { ExecutionStatusBadge, ExecutionStatusInfo } from "./status-badges";

interface ExecutionsPanelProps {
  action: Action;
  live: boolean;
  /** The execution whose tab is showing in the side pane. */
  openId: number | null;
  onOpen: (id: number) => void;
  onCleared: () => void;
}

/** The executions of the messages sent to an Action, newest first. */
export function ExecutionsPanel({ action, live, openId, onOpen, onCleared }: ExecutionsPanelProps) {
  const { formatTimestamp } = useDateFormatter();
  const columns = useMemo(() => historyFilters(formatTimestamp), [formatTimestamp]);
  const history = useActionHistory(action.id, live);
  const clear = useClearHistory();
  const all = history.data ?? [];
  // History holds at most 500 rows and is already fetched whole, so filtering here costs no round trip.
  const filtering = useColumnFilters("actions.history", all, columns);
  const pager = usePagination(filtering.rows, filtering.filters);
  const rows = pager.items;
  const allIds = useMemo(() => (history.data ?? []).map((row) => row.id), [history.data]);
  const newIds = useNewIds(allIds);
  const body = useRef<HTMLTableSectionElement>(null);
  useRowMotion(body, rows, newIds);
  const rowProps = useRowNavigation(rows.length);

  return (
    <PanelFrame
      title="Executions"
      icon={icons.executions}
      className="flex-1"
      meta={
        <span className="text-xs text-muted-foreground tabular-nums">
          {filtering.active > 0 ? `${filtering.rows.length} of ${all.length}` : all.length}
        </span>
      }
      actions={
        <>
          {filtering.active > 0 && (
            <Button size="xs" variant="ghost" onClick={filtering.clear}>
              <icons.clear /> Clear filters ({filtering.active})
            </Button>
          )}
          <Button
            size="xs"
            variant="ghost"
            disabled={all.length === 0 || clear.isPending}
            onClick={() => {
              onCleared();
              clear.mutate(action.id);
            }}
          >
            <icons.delete /> Clear
          </Button>
        </>
      }
    >
      <TableFrame pager={pager} className="rounded-none border-0">
        <Table aria-label="Execution history, newest first. Use the arrow keys to move between rows and Enter to show one.">
          <TableHeader>
            <TableRow>
              <FilterHead className="w-60" label="Started" column="started" filtering={filtering} />
              <FilterHead className="w-32" label="Message" column="message" filtering={filtering} />
              <FilterHead label="Key" column="key" filtering={filtering} />
              <FilterHead
                className="w-40"
                label="Status"
                column="status"
                filtering={filtering}
                options={STATUS_OPTIONS}
                info={<ExecutionStatusInfo />}
              />
              <TableHead className="w-24 text-right">Duration</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody ref={body}>
            {rows.map((row, i) => {
              const nav = rowProps(i, () => onOpen(row.id));
              return (
                <TableRow
                  key={row.id}
                  data-row-key={row.id}
                  data-state={row.id === openId ? "selected" : undefined}
                  {...nav}
                  // New executions are prepended, which would flip every row's `even:` stripe on each poll.
                  className={cn(nav.className, rowStripe(row.id % 2 === 1))}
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
