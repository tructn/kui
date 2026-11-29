import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { icons } from "@/lib/icons";

import { useStopStrayFunction, useStrayFunctions } from "../queries";

/** Lists function processes still running that KUI didn't start, each with an explicit Stop. Hidden when there are none. */
export function StrayFunctions() {
  const strays = useStrayFunctions();
  const stop = useStopStrayFunction();
  const list = strays.data ?? [];
  if (list.length === 0) return null;

  return (
    <Alert variant="destructive">
      <icons.warning />
      <AlertTitle>
        {list.length} function process{list.length === 1 ? " is" : "es are"} still running outside KUI
      </AlertTitle>
      <AlertDescription>
        <p>
          Left by an earlier session, they keep taking events meant for your Actions and use memory until stopped.
        </p>
        <ul className="mt-2 flex w-full flex-col gap-1">
          {list.map((fn) => (
            <li key={fn.pid} className="flex items-center gap-3">
              <span className="min-w-0 flex-1 truncate text-sm">
                <span className="font-medium">{fn.name}</span>
                <span className="text-muted-foreground">
                  {" "}
                  · {fn.runtime} · pid {fn.pid} · running {fn.runningFor}
                </span>
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label={`Stop ${fn.name} (pid ${fn.pid})`}
                disabled={stop.isPending && stop.variables === fn.pid}
                onClick={() =>
                  stop.mutate(fn.pid, {
                    onError: (error) => toast.error(`Couldn't stop ${fn.name}`, { description: error.message }),
                  })
                }
              >
                {stop.isPending && stop.variables === fn.pid ? <Spinner aria-hidden /> : <icons.stop />} Stop
              </Button>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
