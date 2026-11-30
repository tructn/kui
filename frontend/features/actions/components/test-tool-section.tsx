import { endpointAddress } from "../endpoint";
import { useEndpointCheck, useFunctionProject } from "../queries";
import type { Action } from "../types";
import { EndpointDot } from "./endpoint-dot";
import { FormSection } from "./form-section";
import { TestToolButton } from "./test-tool-button";

/** The Lambda Test Tool is .NET's local runtime, so no other language gets this section. */
export function TestToolSection({ action, locked }: { action: Action; locked: boolean }) {
  const dotnet = useFunctionProject(action.id).data?.language === "dotnet";
  const endpoint = action.executor.endpoint;
  const check = useEndpointCheck(endpoint, dotnet);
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
