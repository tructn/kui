import { describe, expect, test } from "bun:test";

import { collapsedPreview } from "./collapsed-preview";

describe("collapsedPreview", () => {
  test("lists the first four keys of an object", () => {
    expect(collapsedPreview({ a: 1, b: 2, c: 3, d: 4, e: 5 }, true)).toBe(" a, b, c, d, … ");
  });

  test("shows an empty object as blank", () => {
    expect(collapsedPreview({}, true)).toBe(" ");
  });

  test("shows an array's size, or an ellipsis when counts are hidden", () => {
    expect(collapsedPreview([1, 2, 3], true)).toContain("3");
    expect(collapsedPreview([1, 2, 3], false)).toBe(" … ");
  });
});
