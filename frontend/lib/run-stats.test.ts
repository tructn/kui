import { describe, expect, test } from "bun:test";

import { formatClock, formatCompact, runStats } from "./run-stats";

describe("runStats", () => {
  test("derives percent, rate and eta", () => {
    expect(runStats({ total: 1000, sent: 240, failed: 10, elapsedMs: 5000 })).toEqual({
      percent: 25,
      rate: 50,
      etaMs: 15000,
    });
  });

  test("withholds rate and eta during the first second", () => {
    const stats = runStats({ total: 100, sent: 5, failed: 0, elapsedMs: 200 });
    expect(stats.rate).toBeNull();
    expect(stats.etaMs).toBeNull();
  });

  test("handles an empty total and no progress", () => {
    expect(runStats({ total: 0, sent: 0, failed: 0, elapsedMs: 3000 })).toEqual({
      percent: 0,
      rate: 0,
      etaMs: null,
    });
  });
});

describe("formatCompact", () => {
  test.each([
    [950, "950"],
    [1000, "1k"],
    [12_345, "12.3k"],
    [250_000, "250k"],
    [4_100_000, "4.1M"],
  ])("%d -> %s", (value, expected) => expect(formatCompact(value)).toBe(expected));
});

describe("formatClock", () => {
  test.each([
    [0, "0:00"],
    [42_000, "0:42"],
    [185_000, "3:05"],
    [3_729_000, "1:02:09"],
  ])("%d -> %s", (ms, expected) => expect(formatClock(ms)).toBe(expected));
});
