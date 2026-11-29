import { describe, expect, test } from "bun:test";

import { clampSplit, MAX_SPLIT, MIN_SPLIT } from "./split";

describe("clampSplit", () => {
  test("keeps values inside the limits", () => {
    expect(clampSplit(0.4)).toBe(0.4);
    expect(clampSplit(-1)).toBe(MIN_SPLIT);
    expect(clampSplit(2)).toBe(MAX_SPLIT);
  });

  test("falls back to the middle for NaN", () => {
    expect(clampSplit(Number.NaN)).toBe(0.5);
  });
});
