import { useEffect, useRef } from "react";
import { toast } from "sonner";

import { endpointAddress } from "../endpoint";
import { useEndpointCheck, useFunctionProject, useStartTestTool } from "../queries";
import { useTestTools } from "../test-tool-store";
import type { Action } from "../types";
import { EndpointDot } from "./endpoint-dot";
import { FormSection } from "./form-section";
import { TestToolButton } from "./test-tool-button";

/** The Lambda Test Tool is .NET's local runtime, so no other language gets this section. */
export function TestToolSection({ action, locked }: { action: Action; locked: boolean }) {
  const dotnet = useFunctionProject(action.id).data?.language === "dotnet";
  const endpoint = action.executor.endpoint;
  const check = useEndpointCheck(endpoint, dotnet);
  const start = useStartTestTool();
  const watch = useTestTools((s) => s.watch);
  const autoStarted = useRef(false);
  const down = check.data?.kind === "notRunning";

  useEffect(() => {
    if (dotnet) watch(endpoint);
  }, [dotnet, endpoint, watch]);

  // Once per visit: a Test Tool the user stops here stays stopped until they open the Action again.
  useEffect(() => {
    if (!dotnet || !down || autoStarted.current) return;
    autoStarted.current = true;
    start.mutate(endpoint, {
      onSuccess: (result) => {
        if (result.kind === "started") toast.success("Started the Lambda Test Tool", { description: endpoint });
      },
      onError: (error) => toast.error("Couldn't start the Lambda Test Tool", { description: error.message }),
    });
  }, [dotnet, down, endpoint, start]);

  if (!dotnet) return null;

  const address = endpointAddress(endpoint);
  const status = (() => {
    if (check.error) return { tone: "down", label: `Can't check ${address}` } as const;
    switch (check.data?.kind) {
      case undefined:
        return { tone: "checking", label: `Checking ${address}…` } as const;
      case "ready":
        return { tone: "ready", label: `Running on ${address}` } as const;
      case "notRunning":
        return { tone: "down", label: `Not running on ${address}` } as const;
      case "unexpected":
        return { tone: "down", label: `Something else answers on ${address}` } as const;
    }
  })();
  const known = check.data?.kind === "ready" || check.data?.kind === "notRunning";

  return (
    <FormSection title=".NET local testing">
      <p className="text-xs text-muted-foreground">
        The Lambda Test Tool stands in for AWS Lambda on this machine. Start it, then run or debug your function from
        your IDE to receive the topic's messages.
      </p>
      <div className="flex items-center gap-2">
        <span role="status" className="flex min-w-0 flex-1 items-center gap-1.5 text-xs">
          <EndpointDot tone={status.tone} />
          <span className="truncate">{status.label}</span>
        </span>
        {known && <TestToolButton endpoint={endpoint} running={check.data?.kind === "ready"} disabled={locked} />}
      </div>
    </FormSection>
  );
}
