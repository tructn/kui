// Turns aggregated rows into what a chart draws: one point per x group, one key per line,
// bar or slice. Pure, so the reshaping is tested without rendering a chart.

import { isCounting, measureLabel, xFields, isTimeAxis, type ChartSpec, type SortOrder } from "./spec";
import type { ChartData, ChartRow, GroupKey, TimeBucket } from "./types";

export interface PlotSeries {
  /** The data key, safe as a CSS variable name (`--color-s0`). */
  key: string;
  label: string;
  color: string;
}

export type PlotPoint = { label: string } & Record<string, number | string | null>;

export interface Plot {
  points: PlotPoint[];
  series: PlotSeries[];
  /** The x group each point stands for, same order as `points`; what a click on it drills into. */
  groups: (GroupKey | null)[];
}

const PALETTE_SIZE = 8;
/** Empty periods filled in on a time axis; past this, gaps are left as they are. */
const MAX_FILLED_POINTS = 2000;

export function seriesColor(index: number, key: GroupKey | null = null): string {
  if (key?.kind === "other" || key?.kind === "missing") return "var(--muted-foreground)";
  return `var(--chart-${(index % PALETTE_SIZE) + 1})`;
}

export function groupLabel(key: GroupKey | null, bucket: TimeBucket | null): string {
  if (!key) return "All messages";
  switch (key.kind) {
    case "text":
      return key.text === "" ? "(empty)" : key.text;
    case "time":
      return periodLabel(key.ms, bucket ?? "minute");
    case "missing":
      return "(none)";
    case "other":
      return "Other";
    case "combo":
      return key.parts.map((part) => groupLabel(part, bucket)).join(COMBO_SEPARATOR);
  }
}

const COMBO_SEPARATOR = " · ";

/** The name of an x group: several fields read as `VN · paid`, each part in its own field's precision. */
export function xLabel(key: GroupKey | null, spec: ChartSpec): string {
  const fields = xFields(spec);
  if (key?.kind !== "combo") return groupLabel(key, fields[0]?.bucket ?? null);
  return key.parts.map((part, i) => groupLabel(part, fields[i]?.bucket ?? null)).join(COMBO_SEPARATOR);
}

/** A period's start in UTC, like every time in the UI, to the precision the bucket has. */
export function periodLabel(ms: number, bucket: TimeBucket): string {
  const iso = new Date(ms).toISOString();
  switch (bucket) {
    case "minute":
    case "hour":
      return iso.slice(0, 16).replace("T", " ");
    case "day":
    case "week":
      return iso.slice(0, 10);
    case "month":
      return iso.slice(0, 7);
  }
}

export function toPlot(data: ChartData, spec: ChartSpec): Plot {
  const filled = isTimeAxis(spec) ? fillGaps(data.rows, spec) : data.rows;
  const rows = spec.sort ? sortRows(filled, spec.sort, spec) : filled;
  const plot = byMeasure(rows, spec);
  return spec.chart === "cumulative" ? accumulate(plot) : plot;
}

/** Running total per series: what the topic holds so far, since a log only grows. */
function accumulate(plot: Plot): Plot {
  const totals = new Map<string, number>();
  const points = plot.points.map((point) => {
    const next: PlotPoint = { label: point.label };
    for (const s of plot.series) {
      const v = point[s.key];
      const total = (totals.get(s.key) ?? 0) + (typeof v === "number" ? v : 0);
      totals.set(s.key, total);
      next[s.key] = total;
    }
    return next;
  });
  return { ...plot, points };
}

/** Orders the x groups; "(none)" and "Other" stay last whichever way it goes. */
function sortRows(rows: ChartRow[], order: SortOrder, spec: ChartSpec): ChartRow[] {
  const [by, direction] = order.split("-");
  const sign = direction === "asc" ? 1 : -1;
  // The order Rust puts them in: the groups with a name, then "(none)", then "Other".
  const last = (row: ChartRow) => (row.x?.kind === "missing" ? 1 : row.x?.kind === "other" ? 2 : 0);
  const time = (row: ChartRow) => (row.x?.kind === "time" ? row.x.ms : null);
  const labels = new Map(rows.map((row) => [row, xLabel(row.x, spec)]));
  const compare = (a: ChartRow, b: ChartRow) => {
    if (last(a) !== last(b)) return last(a) - last(b);
    if (by === "value") return sign * ((a.values[0] ?? 0) - (b.values[0] ?? 0));
    const [ta, tb] = [time(a), time(b)];
    const [la, lb] = [labels.get(a) ?? "", labels.get(b) ?? ""];
    return sign * (ta !== null && tb !== null ? ta - tb : la.localeCompare(lb, undefined, { numeric: true }));
  };
  return [...rows].sort(compare);
}

export interface PlotTable {
  columns: string[];
  rows: (string | number | null)[][];
}

/** The plot as rows and columns: what the table view shows and a CSV export writes. */
export function plotTable(plot: Plot, groupHeader: string): PlotTable {
  return {
    columns: [groupHeader, ...plot.series.map((s) => s.label)],
    rows: plot.points.map((point) => [point.label, ...plot.series.map((s) => point[s.key] ?? null)]),
  };
}

/** One key per measure. */
function byMeasure(rows: ChartRow[], spec: ChartSpec): Plot {
  const series = spec.measures.map((m, i) => ({ key: `m${i}`, label: measureLabel(m), color: seriesColor(i) }));
  const points = rows.map((row) => {
    const point: PlotPoint = { label: xLabel(row.x, spec) };
    row.values.forEach((v, i) => (point[`m${i}`] = v));
    return point;
  });
  return { points, series, groups: rows.map((row) => row.x) };
}

/**
 * Adds the periods no message fell in, so a line doesn't jump straight across a quiet day.
 * They count as zero for counts and sums and as no value for averages, minimums and maximums.
 */
function fillGaps(rows: ChartRow[], spec: ChartSpec): ChartRow[] {
  const bucket = spec.x?.bucket;
  const times = rows.flatMap((r) => (r.x?.kind === "time" ? [r.x.ms] : []));
  if (!bucket || times.length < 2) return rows;
  const first = Math.min(...times);
  const last = Math.max(...times);
  const seen = new Set(times);
  const empty = spec.measures.map((m) => (isCounting(m.aggregate) || m.aggregate === "sum" ? 0 : null));
  const filled: ChartRow[] = [];
  let steps = 0;
  for (let ms = first; ms <= last; ms = nextPeriod(ms, bucket)) {
    if (++steps > MAX_FILLED_POINTS) return rows;
    if (!seen.has(ms)) filled.push({ x: { kind: "time", ms }, values: empty });
  }
  if (filled.length === 0) return rows;
  const timed = [...rows.filter((r) => r.x?.kind === "time"), ...filled].sort(
    (a, b) => (a.x?.kind === "time" ? a.x.ms : 0) - (b.x?.kind === "time" ? b.x.ms : 0),
  );
  return [...timed, ...rows.filter((r) => r.x?.kind !== "time")];
}

export function nextPeriod(ms: number, bucket: TimeBucket): number {
  switch (bucket) {
    case "minute":
      return ms + 60_000;
    case "hour":
      return ms + 3_600_000;
    case "day":
      return ms + 86_400_000;
    case "week":
      return ms + 7 * 86_400_000;
    case "month": {
      const d = new Date(ms);
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    }
  }
}
