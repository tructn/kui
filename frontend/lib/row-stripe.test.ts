import { describe, expect, test } from "bun:test";

import { rowStripe } from "./row-stripe";

describe("rowStripe", () => {
  test("tints odd rows and clears even ones, overriding the row's own even: stripe", () => {
    expect(rowStripe(true)).toContain("--color-row-stripe");
    expect(rowStripe(true)).toContain("even:");
    expect(rowStripe(false)).toBe("even:[--row-tint:transparent]");
  });
});
