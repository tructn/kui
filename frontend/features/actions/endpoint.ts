import { TEST_TOOL } from "./runtimes";
import type { EndpointCheck, LambdaTarget } from "./types";

export type EndpointTone = "ready" | "down" | "checking";

export interface EndpointHint {
  tone: EndpointTone;
  text: string;
}

/** What to tell the user about the runtime they run themselves, before they start the Action. */
export function endpointHint(
  target: LambdaTarget,
  check: EndpointCheck | undefined,
  error: Error | null,
): EndpointHint {
  if (error) return { tone: "down", text: error.message };
  switch (check?.kind) {
    case undefined:
      return { tone: "checking", text: `Checking ${target.endpoint}…` };
    case "ready":
      return {
        tone: "ready",
        text: `${TEST_TOOL.readyText} at ${target.endpoint}.`,
      };
    case "notRunning":
      return {
        tone: "down",
        text: `${check.message} KUI doesn't run your function; the action only invokes it.`,
      };
    case "unexpected":
      return { tone: "down", text: check.message };
  }
}

/** `localhost:5050` for `http://localhost:5050`; the text as given when it isn't a URL. */
export function endpointAddress(endpoint: string): string {
  try {
    return new URL(endpoint).host || endpoint;
  } catch {
    return endpoint;
  }
}
