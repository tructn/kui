import { HugeiconsIcon } from "@hugeicons/react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { icons } from "@/lib/icons";

import { isActive } from "../draft";
import { isFunctionActive, useActionStatuses, useFunctionOutput, useStartLambda, useStopLambda } from "../queries";
import type { Action } from "../types";

interface LambdaControlsProps {
  action: Action;
  /** Why starting is impossible right now; shown as the button's tooltip. */
  blocker?: string | null;
  size?: "sm" | "default";
}

/** Starts or stops the Action: its function and its consumer. Starting runs the code in its folder, so it is always a click. */
export function LambdaControls({ action, blocker = null, size = "sm" }: LambdaControlsProps) {
  const output = useFunctionOutput(action.id);
  const statuses = useActionStatuses(action.clusterId);
  const start = useStartLambda(action.clusterId, action.id);
  const stop = useStopLambda(action.clusterId, action.id);
  const state = output.data?.state;
  const run = statuses.data?.find((s) => s.actionId === action.id)?.state;

  if (isFunctionActive(state) || (run && isActive(run))) {
    const stopping = state?.kind === "stopping" || run?.kind === "stopping" || stop.isPending;
    return (
      <Button
        size={size}
        variant="outline"
        disabled={stopping}
        aria-label={`Stop ${action.name}`}
        onClick={(e) => {
          e.stopPropagation();
          stop.mutate(undefined);
        }}
      >
        {stopping ? <Spinner aria-hidden /> : <HugeiconsIcon icon={icons.stop} />} {stopping ? "Stopping" : "Stop"}
      </Button>
    );
  }
  return (
    <Button
      size={size}
      disabled={blocker != null || start.isPending}
      title={blocker ?? undefined}
      aria-label={`Start ${action.name}`}
      onClick={(e) => {
        e.stopPropagation();
        start.mutate(undefined, {
          onError: (error) => toast.error(`${action.name} couldn't start`, { description: error.message }),
        });
      }}
    >
      {start.isPending ? <Spinner aria-hidden /> : <HugeiconsIcon icon={icons.start} />} Start lambda
    </Button>
  );
}
