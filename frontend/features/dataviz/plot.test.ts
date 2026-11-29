import { describe, expect, test } from "bun:test";

import { groupLabel, nextPeriod, periodLabel, plotTable, toPlot } from "./plot";
import { EMPTY_SPEC, type ChartSpec } from "./spec";
import type { ChartData, ChartRow, GroupKey } from "./types";

const text = (t: string): GroupKey => ({ kind: "text", text: t });
const day = (d: string): GroupKey => ({ kind: "time", ms: Date.parse(`${d}T00:00:00Z`) });
const data = (rows: ChartRow[]): ChartData => ({ rows, scanned: 10, matched: 10, missing: [0], stop: "end", approximate: false });

const base: ChartSpec = { ...EMPTY_SPEC, topic: "orders", measures: [{ path: "value.total", aggregate: "sum" }] };
const byStatus: ChartSpec = { ...base, x: { path: "value.status", kind: "text", bucket: null } };
const byDay: ChartSpec = { ...base, x: { path: "value.at", kind: "time", bucket: "day" } };

describe("toPlot", () => {
  test("one key per measure without series", () => {
    const spec = { ...byStatus, measures: [...base.measures, { path: null, aggregate: "count" as const }] };
    const plot = toPlot(data([{ x: text("paid"), series: null, values: [30, 2] }, { x: { kind: "missing" }, series: null, values: [1, 1] }]), spec);
    expect(plot.series.map((s) => s.label)).toEqual(["Sum of total", "Messages"]);
    expect(plot.points).toEqual([
      { label: "paid", m0: 30, m1: 2 },
      { label: "(none)", m0: 1, m1: 1 },
    ]);
  });

  test("series become keys, largest first, with Other last and greyed", () => {
    const spec = { ...byStatus, series: { path: "value.country", kind: "text" as const, bucket: null } };
    const plot = toPlot(
      data([
        { x: text("mon"), series: text("VN"), values: [5] },
        { x: text("mon"), series: { kind: "other" }, values: [50] },
        { x: text("mon"), series: text("US"), values: [9] },
        { x: text("tue"), series: text("VN"), values: [8] },
      ]),
      spec,
    );
    expect(plot.series.map((s) => s.label)).toEqual(["VN", "US", "Other"]);
    expect(plot.series[2].color).toBe("var(--muted-foreground)");
    expect(plot.points).toEqual([
      { label: "mon", s0: 5, s1: 9, s2: 50 },
      { label: "tue", s0: 8 },
    ]);
  });

  test("quiet periods are filled in: zero for sums, no value for averages", () => {
    const rows = [
      { x: day("2026-10-01"), series: null, values: [3] },
      { x: day("2026-10-04"), series: null, values: [4] },
    ];
    expect(toPlot(data(rows), byDay).points).toEqual([
      { label: "2026-10-01", m0: 3 },
      { label: "2026-10-02", m0: 0 },
      { label: "2026-10-03", m0: 0 },
      { label: "2026-10-04", m0: 4 },
    ]);
    const avg = { ...byDay, measures: [{ path: "value.total", aggregate: "avg" as const }] };
    expect(toPlot(data(rows), avg).points[1]).toEqual({ label: "2026-10-02", m0: null });
  });

  test("messages with no time stay after the periods", () => {
    const rows = [
      { x: day("2026-10-01"), series: null, values: [1] },
      { x: day("2026-10-02"), series: null, values: [2] },
      { x: { kind: "missing" } as const, series: null, values: [3] },
    ];
    expect(toPlot(data(rows), byDay).points.map((p) => p.label)).toEqual(["2026-10-01", "2026-10-02", "(none)"]);
  });
});

describe("sorting", () => {
  const rows: ChartRow[] = [
    { x: text("b"), series: null, values: [5] },
    { x: { kind: "other" }, series: null, values: [99] },
    { x: text("a10"), series: null, values: [9] },
    { x: text("a2"), series: null, values: [1] },
    { x: { kind: "missing" }, series: null, values: [7] },
  ];
  const labels = (sort: ChartSpec["sort"]) => toPlot(data(rows), { ...byStatus, sort }).points.map((p) => p.label);

  test("by value, either way, with (none) and Other kept last", () => {
    expect(labels("value-desc")).toEqual(["a10", "b", "a2", "(none)", "Other"]);
    expect(labels("value-asc")).toEqual(["a2", "b", "a10", "(none)", "Other"]);
  });

  test("by name, comparing numbers inside names as numbers", () => {
    expect(labels("label-asc")).toEqual(["a2", "a10", "b", "(none)", "Other"]);
    expect(labels("label-desc")).toEqual(["b", "a10", "a2", "(none)", "Other"]);
  });

  test("without a choice the rows stay as read", () => {
    expect(labels(undefined)).toEqual(["b", "Other", "a10", "a2", "(none)"]);
  });

  test("periods sort by time, not by their text", () => {
    const periods = [
      { x: day("2026-10-02"), series: null, values: [1] },
      { x: day("2026-10-01"), series: null, values: [2] },
    ];
    const plot = toPlot(data(periods), { ...byDay, sort: "label-desc" });
    expect(plot.points.map((p) => p.label)).toEqual(["2026-10-02", "2026-10-01"]);
  });

  test("with series a group is ordered by its total and its rows stay together", () => {
    const spec = { ...byStatus, series: { path: "value.c", kind: "text" as const, bucket: null }, sort: "value-desc" as const };
    const plot = toPlot(
      data([
        { x: text("small"), series: text("VN"), values: [1] },
        { x: text("big"), series: text("VN"), values: [4] },
        { x: text("small"), series: text("US"), values: [1] },
        { x: text("big"), series: text("US"), values: [4] },
        { x: text("mid"), series: text("VN"), values: [5] },
      ]),
      spec,
    );
    expect(plot.points.map((p) => p.label)).toEqual(["big", "mid", "small"]);
    expect(plot.points[0]).toEqual({ label: "big", s0: 4, s1: 4 });
  });
});

describe("groups and tables", () => {
  test("each point remembers its group, sorted or not, for drilling in", () => {
    const rows: ChartRow[] = [
      { x: text("a"), series: null, values: [1] },
      { x: text("b"), series: null, values: [2] },
    ];
    expect(toPlot(data(rows), byStatus).groups).toEqual([text("a"), text("b")]);
    expect(toPlot(data(rows), { ...byStatus, sort: "value-desc" }).groups).toEqual([text("b"), text("a")]);
  });

  test("the table has a column per series and a row per point", () => {
    const rows: ChartRow[] = [
      { x: text("paid"), series: null, values: [30, 2] },
      { x: text("new"), series: null, values: [null, 1] },
    ];
    const spec = { ...byStatus, measures: [...base.measures, { path: null, aggregate: "count" as const }] };
    expect(plotTable(toPlot(data(rows), spec), "status")).toEqual({
      columns: ["status", "Sum of total", "Messages"],
      rows: [
        ["paid", 30, 2],
        ["new", null, 1],
      ],
    });
  });

  test("quiet periods count as zero for a distinct count", () => {
    const rows = [
      { x: day("2026-10-01"), series: null, values: [3] },
      { x: day("2026-10-03"), series: null, values: [4] },
    ];
    const spec = { ...byDay, measures: [{ path: "value.user", aggregate: "distinct" as const }] };
    expect(toPlot(data(rows), spec).points[1]).toEqual({ label: "2026-10-02", m0: 0 });
  });
});

describe("periods", () => {
  test("labels show the bucket's precision in UTC", () => {
    const ms = Date.parse("2026-10-08T15:42:00Z");
    expect(periodLabel(ms, "hour")).toBe("2026-10-08 15:42");
    expect(periodLabel(ms, "day")).toBe("2026-10-08");
    expect(periodLabel(ms, "month")).toBe("2026-10");
  });

  test("months step by calendar month", () => {
    expect(nextPeriod(Date.parse("2026-01-01T00:00:00Z"), "month")).toBe(Date.parse("2026-02-01T00:00:00Z"));
    expect(nextPeriod(Date.parse("2026-12-01T00:00:00Z"), "month")).toBe(Date.parse("2027-01-01T00:00:00Z"));
  });

  test("special groups have readable names", () => {
    expect(groupLabel(null, null)).toBe("All messages");
    expect(groupLabel(text(""), null)).toBe("(empty)");
    expect(groupLabel({ kind: "other" }, null)).toBe("Other");
  });
});

describe("several x fields", () => {
  test("a group is named by every part, each in its own precision", () => {
    const spec: ChartSpec = { ...byDay, xMore: [{ path: "value.status", kind: "text", bucket: null }] };
    const key: GroupKey = { kind: "combo", parts: [day("2026-10-01"), text("paid")] };
    const plot = toPlot(data([{ x: key, series: null, values: [3] }]), spec);
    expect(plot.points[0]?.label).toBe("2026-10-01 · paid");
    expect(plot.groups).toEqual([key]);
  });
});
