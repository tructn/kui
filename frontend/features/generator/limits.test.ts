import { describe, expect, test } from "bun:test";

import { clampRate, isRateTooHigh, MAX_RATE } from "./limits";

describe("rate limits", () => {
  test("clamps into the accepted range", () => {
    expect(clampRate("0")).toBe(1);
    expect(clampRate("-5")).toBe(1);
    expect(clampRate("250")).toBe(250);
    expect(clampRate(String(MAX_RATE * 10))).toBe(MAX_RATE);
  });

  test("falls back to 1 for text that isn't a number", () => {
    expect(clampRate("")).toBe(1);
    expect(clampRate("fast")).toBe(1);
  });

  test("flags a rate above the maximum", () => {
    expect(isRateTooHigh(String(MAX_RATE))).toBe(false);
    expect(isRateTooHigh(String(MAX_RATE + 1))).toBe(true);
  });
});
