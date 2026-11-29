import { describe, expect, test } from "bun:test";

import { retryWithDelays } from "./retry";

describe("retryWithDelays", () => {
  test("returns the first success without waiting", async () => {
    let calls = 0;
    const result = await retryWithDelays(async () => ++calls, [10_000]);
    expect(result).toBe(1);
  });

  test("retries after failures until one succeeds", async () => {
    let calls = 0;
    const result = await retryWithDelays(async () => {
      if (++calls < 3) throw new Error("not yet");
      return "up";
    }, [0, 0, 0]);
    expect(result).toBe("up");
    expect(calls).toBe(3);
  });

  test("makes one more try than there are delays, then throws its error", async () => {
    let calls = 0;
    const failing = retryWithDelays(async () => {
      throw new Error(`attempt ${++calls}`);
    }, [0, 0]);
    await expect(failing).rejects.toThrow("attempt 3");
    expect(calls).toBe(3);
  });
});
