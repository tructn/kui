import { useShallow } from "zustand/react/shallow";

import { useNavigation } from "@/app/stores/navigation-store";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";
import type { RunStatus } from "@/features/actions";
import { useGeneration } from "@/features/generator";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";
import { runStats } from "@/lib/run-stats";

import { PANEL_ROWS } from "../summary";
import { type DashboardQueries, useRefreshing } from "../use-dashboard-data";
import { BarRow, Panel, PanelEmpty, PanelStatus } from "./panel";

const GOOD = "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
const BUSY = "bg-amber-500/15 text-amber-600 dark:text-amber-400";

function RunStateBadge({ status }: { status: RunStatus | undefined }) {
  switch (status?.state.kind) {
    case "running":
      return (
        <Badge className={GOOD}>
          <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden /> Running
        </Badge>
      );
    case "processing":
      return (
        <Badge className={BUSY}>
          <Spinner aria-hidden /> Processing
        </Badge>
      );
    case "starting":
    case "stopping":
      return (
        <Badge className={BUSY}>
          <Spinner aria-hidden /> {status.state.kind === "starting" ? "Starting" : "Stopping"}
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="destructive" title={status.state.message}>
          Failed
        </Badge>
      );
    case "stopped":
    case undefined:
      return (
        <Badge className={BUSY} title="Enabled, but not processing messages">
          <span className="size-1.5 rounded-full bg-current" aria-hidden /> Idle
        </Badge>
      );
  }
}

export function ActionsPanel({ queries: { actions, statuses } }: { queries: DashboardQueries }) {
  const navigate = useNavigation((s) => s.navigate);
  const all = actions.data ?? [];
  const statusOf = (id: string) => statuses.data?.find((s) => s.actionId === id);

  return (
    <Panel
      title="Actions"
      busy={useRefreshing(actions)}
      icon={icons.action}
      description={all.length ? `${all.length} configured` : undefined}
      onViewAll={() => navigate({ page: "actions" })}
    >
      {all.slice(0, PANEL_ROWS).map((action) => {
        const status = statusOf(action.id);
        return (
          <button
            key={action.id}
            type="button"
            onClick={() => navigate({ page: "action", actionId: action.id })}
            className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm">{action.name}</span>
              <span className="flex items-center gap-1 truncate font-mono text-[11px] text-muted-foreground">
                {action.source.topic} <icons.flowsTo className="size-3" /> {action.executor.functionName}
              </span>
            </span>
            <span className="flex shrink-0 items-center gap-3">
              {status && (status.processed > 0 || status.failed > 0) && (
                <span className="font-mono text-xs tabular-nums text-muted-foreground">
                  {formatNumber(status.processed)} ok
                  {status.failed > 0 && <span className="text-destructive"> · {formatNumber(status.failed)} failed</span>}
                </span>
              )}
              <RunStateBadge status={status} />
            </span>
          </button>
        );
      })}
      {all.length > PANEL_ROWS && <PanelEmpty>and {all.length - PANEL_ROWS} more</PanelEmpty>}
      {all.length === 0 && (
        <PanelStatus query={actions} empty="No Actions yet. Create one to run a function on each message." />
      )}
    </Panel>
  );
}

/** Data generators running into this cluster's topics; hidden when none are. */
export function GenerationPanel({ clusterId }: { clusterId: string }) {
  const navigate = useNavigation((s) => s.navigate);
  const runs = useGeneration(useShallow((s) => Object.values(s.runs).filter((r) => r.clusterId === clusterId)));
  if (runs.length === 0) return null;

  return (
    <Panel title="Data generation" icon={icons.generate} description={`${runs.length} running`}>
      {runs.map((run) => {
        const percent = run.progress ? runStats(run.progress).percent : 0;
        return (
          <BarRow
            key={run.topic}
            label={run.topic}
            value={run.progress ? `${formatNumber(run.progress.sent)} / ${formatNumber(run.progress.total)}` : "warming up"}
            percent={percent}
            trailing={<Spinner aria-hidden />}
            onSelect={() => navigate({ page: "topic", topic: run.topic })}
          />
        );
      })}
    </Panel>
  );
}
