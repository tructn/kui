import { describe, expect, test } from "bun:test";

import { clampSplit, clampWidth, MAX_SPLIT, MIN_SPLIT } from "./split";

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

describe("clampWidth", () => {
  test("keeps a width between the limits, in whole pixels", () => {
    expect(clampWidth(300.4, 200, 500)).toBe(300);
    expect(clampWidth(50, 200, 500)).toBe(200);
    expect(clampWidth(900, 200, 500)).toBe(500);
  });

  test("a window narrower than the minimum gets the maximum", () => {
    expect(clampWidth(300, 200, 150)).toBe(150);
  });

  test("NaN falls back to the minimum", () => {
    expect(clampWidth(Number.NaN, 200, 500)).toBe(200);
  });
});
