import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { icons } from "@/lib/icons";

import { useStartTestTool, useStopTestTool } from "../queries";

interface TestToolButtonProps {
  endpoint: string;
  /** Whether the Test Tool answers at `endpoint`: the button stops it, otherwise it starts it. */
  running: boolean;
  /** Stopping the Test Tool under a running function would break the run. */
  disabled?: boolean;
  size?: "xs" | "sm" | "default";
}

/** The Test Tool outlives KUI but not a reboot, so a saved Action can find its endpoint down when the app opens. */
export function TestToolButton({ endpoint, running, disabled = false, size = "sm" }: TestToolButtonProps) {
  const start = useStartTestTool();
  const stop = useStopTestTool();
  const pending = start.isPending || stop.isPending;

  const toggle = () => {
    if (running) {
      stop.mutate(endpoint, {
        onSuccess: () => toast.success("Stopped the Lambda Test Tool", { description: endpoint }),
        onError: (error) => toast.error("Couldn't stop the Lambda Test Tool", { description: error.message }),
      });
      return;
    }
    start.mutate(endpoint, {
      onSuccess: (result) => {
        if (result.kind === "started") toast.success("Started the Lambda Test Tool", { description: endpoint });
      },
      onError: (error) => toast.error("Couldn't start the Lambda Test Tool", { description: error.message }),
    });
  };

  const label = running ? "Stop Test Tool" : "Start Test Tool";
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          size={size}
          variant="outline"
          disabled={pending || disabled}
          onClick={(e) => {
            e.stopPropagation();
            toggle();
          }}
        >
          {pending ? <Spinner aria-hidden /> : running ? <icons.stop /> : <icons.startTestTool />}
          {pending ? (running ? "Stopping" : "Starting") : label}
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        {running
          ? `Stops the Lambda Test Tool answering at ${endpoint}, however it was started.`
          : `Nothing answers at ${endpoint}. Starts the Lambda Test Tool there; then run your function from your IDE.`}
      </TooltipContent>
    </Tooltip>
  );
}
