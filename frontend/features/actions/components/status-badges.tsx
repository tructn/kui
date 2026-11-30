import { InfoList, InfoTip } from "@/components/info-tip";
import { Badge } from "@/components/ui/badge";
import { Spinner } from "@/components/ui/spinner";

import type { ExecutionStatus, RunState } from "../types";

const GOOD = "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400";
const BUSY = "bg-amber-500/15 text-amber-600 dark:text-amber-400";
const ACTIVE = "bg-sky-500/15 text-sky-600 dark:text-sky-400";
const QUIET = "bg-muted text-muted-foreground";

/** Whether the Action is sending its topic's messages to the function. */
export function RunStateBadge({ state }: { state: RunState | undefined }) {
  switch (state?.kind) {
    case "running":
      return (
        <Badge className={GOOD} title="Listening for new messages from the topic">
          <span className="size-1.5 animate-pulse rounded-full bg-current" aria-hidden /> Listening
        </Badge>
      );
    case "debugging":
      return (
        <Badge className={ACTIVE} title="Running one message through the function, for stepping in a debugger">
          <Spinner aria-hidden /> Debugging
        </Badge>
      );
    case "starting":
    case "stopping":
      return (
        <Badge className={BUSY}>
          <Spinner aria-hidden /> {state.kind === "starting" ? "Starting" : "Stopping"}
        </Badge>
      );
    case "failed":
      return (
        <Badge variant="destructive" title={state.message}>
          Failed
        </Badge>
      );
    default:
      return (
        <Badge className={QUIET} title="Waiting for a manual trigger">
          <span className="size-1.5 rounded-full bg-current" aria-hidden /> Idle
        </Badge>
      );
  }
}

export const EXECUTION_LABELS: Record<ExecutionStatus, string> = {
  succeeded: "Succeeded",
  functionError: "Handler error",
  failed: "Invoke failed",
  timedOut: "Timed out",
};

const EXECUTION_DESCRIPTIONS: Record<ExecutionStatus, string> = {
  succeeded: "The handler ran and returned a response.",
  functionError: "The handler ran but threw. The bug is in your code: set a breakpoint there.",
  failed: "The handler never ran: the endpoint is down, the function wasn't found or the payload was rejected.",
  timedOut: "No response in time. The handler may be slow or paused on a breakpoint.",
};

export function ExecutionStatusInfo() {
  return (
    <InfoTip label="What the statuses mean">
      <InfoList
        items={(Object.keys(EXECUTION_LABELS) as ExecutionStatus[]).map((status) => ({
          term: EXECUTION_LABELS[status],
          description: EXECUTION_DESCRIPTIONS[status],
        }))}
      />
    </InfoTip>
  );
}

export function ExecutionStatusBadge({ status }: { status: ExecutionStatus }) {
  const label = EXECUTION_LABELS[status];
  switch (status) {
    case "succeeded":
      return <Badge className={GOOD}>{label}</Badge>;
    case "timedOut":
      return <Badge className={BUSY}>{label}</Badge>;
    case "functionError":
    case "failed":
      return <Badge variant="destructive">{label}</Badge>;
  }
}
