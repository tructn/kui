import { expect, test } from "bun:test";

import { endpointAddress, endpointHint } from "./endpoint";
import type { LambdaTarget } from "./types";

const target: LambdaTarget = {
  endpoint: "http://localhost:5050",
  functionName: "OrderProcessor",
  timeoutSecs: 900,
  concurrency: 1,
};

test("is checking until the first probe answers", () => {
  expect(endpointHint(target, undefined, null).tone).toBe("checking");
});

test("a ready runtime names where it answered", () => {
  const hint = endpointHint(target, { kind: "ready" }, null);
  expect(hint.tone).toBe("ready");
  expect(hint.text).toContain("The Lambda Test Tool is running at http://localhost:5050");
});

test("a stopped runtime says the user runs the function, not KUI", () => {
  const message = "Nothing is listening at localhost:5050. Start it with `dotnet lambda-test-tool start`.";
  const hint = endpointHint(target, { kind: "notRunning", message }, null);
  expect(hint.tone).toBe("down");
  expect(hint.text).toStartWith(message);
  expect(hint.text).toContain("KUI doesn't run your function");
});

test("a failed probe is shown as down", () => {
  expect(endpointHint(target, undefined, new Error("Not a valid URL"))).toEqual({
    tone: "down",
    text: "Not a valid URL",
  });
});

test("an endpoint that isn't a URL is shown as typed", () => {
  expect(endpointAddress("http://127.0.0.1:9001")).toBe("127.0.0.1:9001");
  expect(endpointAddress("not a url")).toBe("not a url");
});
