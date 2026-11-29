import { describe, expect, test } from "bun:test";

import { clickedPoint, tick } from "./chart-helpers";

describe("tick", () => {
  test("keeps short labels and cuts long ones with an ellipsis", () => {
    expect(tick("shipped")).toBe("shipped");
    expect(tick("a".repeat(30))).toBe(`${"a".repeat(15)}…`);
  });
});

describe("clickedPoint", () => {
  const select = (state: { activeTooltipIndex?: unknown }) => {
    const picked: number[] = [];
    clickedPoint(state, (i) => picked.push(i));
    return picked;
  };

  test("reports the tooltip index, which Recharts may hand over as a string", () => {
    expect(select({ activeTooltipIndex: 3 })).toEqual([3]);
    expect(select({ activeTooltipIndex: "2" })).toEqual([2]);
  });

  test("ignores a click that landed on no point", () => {
    expect(select({})).toEqual([]);
    expect(select({ activeTooltipIndex: null })).toEqual([]);
    expect(select({ activeTooltipIndex: "" })).toEqual([]);
    expect(select({ activeTooltipIndex: "x" })).toEqual([]);
  });
});
