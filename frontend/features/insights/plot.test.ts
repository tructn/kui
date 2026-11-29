import { describe, expect, test } from "bun:test";

import { groupLabel, nextPeriod, periodLabel, toPlot } from "./plot";
import { EMPTY_SPEC, type ChartSpec } from "./spec";
import type { ChartData, ChartRow, GroupKey } from "./types";

const text = (t: string): GroupKey => ({ kind: "text", text: t });
const day = (d: string): GroupKey => ({ kind: "time", ms: Date.parse(`${d}T00:00:00Z`) });
const data = (rows: ChartRow[]): ChartData => ({ rows, scanned: 10, matched: 10, missing: [0], stop: "end" });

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
