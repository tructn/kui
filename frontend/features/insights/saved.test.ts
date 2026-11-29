import { describe, expect, test } from "bun:test";

import { cleanName, isChartSpec, isEdited, isSavedInsight, suggestName, uniqueName, type SavedInsight } from "./saved";
import { EMPTY_SPEC, type ChartSpec } from "./spec";

const spec: ChartSpec = {
  ...EMPTY_SPEC,
  topic: "orders",
  x: { path: "value.status", kind: "text", bucket: null },
  measures: [{ path: "value.total", aggregate: "sum" }],
};
const saved: SavedInsight = { id: "a", name: "Revenue", clusterId: "c1", spec, updatedAt: 1 };

describe("names", () => {
  test("are trimmed to one short line", () => {
    expect(cleanName("  Revenue \n by   day ")).toBe("Revenue by day");
    expect(cleanName("   ")).toBeNull();
    expect(cleanName("x".repeat(500))).toHaveLength(80);
  });

  test("are suggested from what the chart shows", () => {
    expect(suggestName(spec)).toBe("Sum of total by status");
    expect(suggestName({ ...spec, series: { path: "value.country", kind: "text", bucket: null } })).toBe(
      "Sum of total by status and country",
    );
    expect(suggestName({ ...spec, x: null, measures: [{ path: null, aggregate: "count" }] })).toBe("Messages");
  });

  test("get a number when the cluster already has one, ignoring case", () => {
    expect(uniqueName("Revenue", ["Orders"])).toBe("Revenue");
    expect(uniqueName("Revenue", ["revenue", "Revenue (2)"])).toBe("Revenue (3)");
  });
});

describe("edits", () => {
  test("a chart is edited once it differs from its saved setup", () => {
    expect(isEdited(spec, saved)).toBe(false);
    expect(isEdited({ ...spec, top: 20 }, saved)).toBe(true);
    expect(isEdited(spec, undefined)).toBe(false);
  });
});

describe("reading saved insights back", () => {
  test("accepts what the app saves", () => {
    expect(isSavedInsight(JSON.parse(JSON.stringify(saved)))).toBe(true);
    expect(isChartSpec({ ...EMPTY_SPEC, range: { kind: "since", hours: 24 } })).toBe(true);
  });

  test("rejects anything malformed, so it can't break the page", () => {
    expect(isSavedInsight(null)).toBe(false);
    expect(isSavedInsight({ ...saved, spec: { ...spec, measures: [{ path: 1, aggregate: "sum" }] } })).toBe(false);
    expect(isSavedInsight({ ...saved, spec: { ...spec, measures: [{ path: null, aggregate: "median" }] } })).toBe(false);
    expect(isSavedInsight({ ...saved, spec: { ...spec, x: { path: "a", kind: "text", bucket: "year" } } })).toBe(false);
    expect(isSavedInsight({ ...saved, spec: { ...spec, range: { kind: "latest", limit: -1 } } })).toBe(false);
    expect(isSavedInsight({ ...saved, name: undefined })).toBe(false);
  });
});
