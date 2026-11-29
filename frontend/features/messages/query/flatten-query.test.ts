import { describe, expect, test } from "bun:test";

import { flattenQuery } from "./flatten-query";

describe("flattenQuery", () => {
  test("turns line breaks and their indentation into one space", () => {
    expect(flattenQuery("a = 1\n  AND b = 2\n")).toBe("a = 1 AND b = 2 ");
  });

  test("leaves a single line alone", () => {
    expect(flattenQuery("a = 1")).toBe("a = 1");
  });
});
