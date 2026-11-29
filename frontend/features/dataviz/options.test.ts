import { describe, expect, test } from "bun:test";

import { RANGES, rangeValue } from "./options";

describe("range options", () => {
  test("every option's value is the one its range encodes", () => {
    for (const option of RANGES) expect(rangeValue(option.range)).toBe(option.value);
  });

  test("option values are unique", () => {
    expect(new Set(RANGES.map((r) => r.value)).size).toBe(RANGES.length);
  });
});
