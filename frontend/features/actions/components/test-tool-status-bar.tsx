import { useEndpointCheck } from "../queries";
import { endpointAddress } from "../endpoint";
import { useTestTools } from "../test-tool-store";
import { EndpointDot } from "./endpoint-dot";
import { TestToolButton } from "./test-tool-button";

/** Keeps a running Test Tool in view after the user leaves its Action, with the way to stop it. */
export function TestToolStatusBar() {
  const endpoints = useTestTools((s) => s.endpoints);
  return (
    <>
      {endpoints.map((endpoint) => (
        <RunningTestTool key={endpoint} endpoint={endpoint} />
      ))}
    </>
  );
}

function RunningTestTool({ endpoint }: { endpoint: string }) {
  const check = useEndpointCheck(endpoint, true);
  if (check.data?.kind !== "ready") return null;

  return (
    <div role="status" className="flex h-8 shrink-0 items-center gap-2 border-t bg-muted/40 px-3 text-xs">
      <EndpointDot tone="ready" />
      <span className="min-w-0 flex-1 truncate">Lambda Test Tool running on {endpointAddress(endpoint)}</span>
      <TestToolButton endpoint={endpoint} running size="xs" />
    </div>
  );
}
