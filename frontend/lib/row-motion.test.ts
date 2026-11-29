import { describe, expect, test } from "bun:test";

import { rowMotions } from "./row-motion";

const tops = (entries: [string, number][]) => new Map(entries);

describe("rowMotions", () => {
  test("a prepended row fades in and pushes the others down", () => {
    const before = tops([["2", 0], ["1", 30]]);
    const after = tops([["3", 0], ["2", 30], ["1", 60]]);
    expect(rowMotions(before, after, new Set(["3"]))).toEqual([
      { key: "3", kind: "enter" },
      { key: "2", kind: "move", fromY: -30 },
      { key: "1", kind: "move", fromY: -30 },
    ]);
  });

  test("nothing animates without fresh rows, as when paging or filtering", () => {
    const before = tops([["2", 0], ["1", 30]]);
    const after = tops([["1", 0]]);
    expect(rowMotions(before, after, new Set())).toEqual([]);
  });

  test("the first rows to show don't animate", () => {
    expect(rowMotions(new Map(), tops([["1", 0]]), new Set(["1"]))).toEqual([]);
  });

  test("rows that kept their place and rows newly shown but not fresh stay still", () => {
    const before = tops([["2", 0]]);
    const after = tops([["3", 0], ["2", 30], ["0", 60]]);
    expect(rowMotions(before, after, new Set(["3"]))).toEqual([
      { key: "3", kind: "enter" },
      { key: "2", kind: "move", fromY: -30 },
    ]);
  });
});
