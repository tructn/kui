import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { isActive } from "../draft";
import { endpointHint, type EndpointTone } from "../endpoint";
import { useActionStatuses, useEndpointCheck, useStartAction, useStopAction } from "../queries";
import type { Action } from "../types";

interface LambdaControlsProps {
  action: Action;
  size?: "sm" | "default";
}

const TONE_DOT: Record<EndpointTone, string> = {
  ready: "bg-emerald-500",
  down: "bg-amber-500",
  checking: "bg-muted-foreground/50",
};

/**
 * Starts or stops the Action, which invokes its function with the topic's messages. The function itself is run by
 * the user, from their IDE or a terminal: KUI never starts or ends it. The dot shows whether it is up.
 */
export function LambdaControls({ action, size = "sm" }: LambdaControlsProps) {
  const statuses = useActionStatuses(action.clusterId);
  const start = useStartAction(action.clusterId);
  const stop = useStopAction(action.clusterId);
  const run = statuses.data?.find((s) => s.actionId === action.id)?.state;
  const active = run != null && isActive(run);
  const check = useEndpointCheck(action.executor.endpoint, !active);

  if (active) {
    const stopping = run.kind === "stopping" || stop.isPending;
    return (
      <Button
        size={size}
        variant="outline"
        disabled={stopping}
        aria-label={`Stop ${action.name}`}
        onClick={(e) => {
          e.stopPropagation();
          stop.mutate(action.id);
        }}
      >
        {stopping ? <Spinner aria-hidden /> : <icons.stop />} {stopping ? "Stopping" : "Stop"}
      </Button>
    );
  }

  const hint = endpointHint(action.executor, check.data, check.error);
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          size={size}
          disabled={start.isPending}
          aria-label={`Stream ${action.name}`}
          onClick={(e) => {
            e.stopPropagation();
            start.mutate(action.id, {
              onError: (error) => toast.error(`${action.name} couldn't start`, { description: error.message }),
            });
          }}
        >
          {start.isPending ? <Spinner aria-hidden /> : <icons.start />} Stream
          <span className={cn("size-1.5 rounded-full", TONE_DOT[hint.tone])} aria-hidden />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs space-y-1">
        <p>Sends every message from the topic to your function as it arrives, until you stop.</p>
        <p>{hint.text}</p>
      </TooltipContent>
    </Tooltip>
  );
}
