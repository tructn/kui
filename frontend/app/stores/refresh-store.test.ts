import { describe, expect, test } from "bun:test";

import { DEFAULT_REFRESH_SECONDS, MAX_REFRESH_SECONDS, normalizeRefreshSeconds } from "./refresh-store";

describe("normalizeRefreshSeconds", () => {
  test("keeps zero, which turns auto refresh off", () => {
    expect(normalizeRefreshSeconds(0)).toBe(0);
  });

  test("falls back to the default for junk", () => {
    expect(normalizeRefreshSeconds("5")).toBe(DEFAULT_REFRESH_SECONDS);
    expect(normalizeRefreshSeconds(Number.NaN)).toBe(DEFAULT_REFRESH_SECONDS);
    expect(normalizeRefreshSeconds(undefined)).toBe(DEFAULT_REFRESH_SECONDS);
  });

  test("clamps and rounds", () => {
    expect(normalizeRefreshSeconds(-4)).toBe(0);
    expect(normalizeRefreshSeconds(99999)).toBe(MAX_REFRESH_SECONDS);
    expect(normalizeRefreshSeconds(2.6)).toBe(3);
  });
});
