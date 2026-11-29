import { describe, expect, test } from "bun:test";

import { folderName, functionStateText, startBlocker } from "./functions";

describe("functionStateText", () => {
  test("names the exit code when there is one", () => {
    expect(functionStateText({ kind: "exited", code: 3 })).toBe("Exited with code 3");
    expect(functionStateText({ kind: "exited", code: null })).toBe("Exited");
    expect(functionStateText({ kind: "idle" })).toBe("Not started");
  });
});

describe("startBlocker", () => {
  test("is the reason only when the launch is blocked", () => {
    expect(startBlocker({ kind: "blocked", message: "Enter the handler" })).toBe("Enter the handler");
    expect(startBlocker({ kind: "ready", command: "go run ." })).toBeNull();
  });
});

describe("folderName", () => {
  test("takes the last part of Unix and Windows paths", () => {
    expect(folderName("/work/orders/src/OrderLambda")).toBe("OrderLambda");
    expect(folderName("C:\\work\\orders\\")).toBe("orders");
  });
});
