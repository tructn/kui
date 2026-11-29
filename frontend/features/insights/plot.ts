// Turns aggregated rows into what a chart draws: one point per x group, one key per line,
// bar or slice. Pure, so the reshaping is tested without rendering a chart.

import { measureLabel, type ChartSpec } from "./spec";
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
  }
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
  const rows = spec.x?.bucket ? fillGaps(data.rows, spec) : data.rows;
  return spec.series ? bySeries(rows, spec) : byMeasure(rows, spec);
}

/** One key per measure. */
function byMeasure(rows: ChartRow[], spec: ChartSpec): Plot {
  const series = spec.measures.map((m, i) => ({ key: `m${i}`, label: measureLabel(m), color: seriesColor(i) }));
  const points = rows.map((row) => {
    const point: PlotPoint = { label: groupLabel(row.x, spec.x?.bucket ?? null) };
    row.values.forEach((v, i) => (point[`m${i}`] = v));
    return point;
  });
  return { points, series };
}

/** One key per series value, plotting the first measure. Rows arrive ordered by x, then series. */
function bySeries(rows: ChartRow[], spec: ChartSpec): Plot {
  const bucket = spec.series?.bucket ?? null;
  const order = seriesOrder(rows, bucket !== null);
  const series = order.map((key, i) => ({ key: `s${i}`, label: groupLabel(key, bucket), color: seriesColor(i, key) }));
  const index = new Map(order.map((key, i) => [identity(key), `s${i}`]));
  const points = new Map<string, PlotPoint>();
  for (const row of rows) {
    const x = identity(row.x);
    let point = points.get(x);
    if (!point) {
      point = { label: groupLabel(row.x, spec.x?.bucket ?? null) };
      points.set(x, point);
    }
    const key = index.get(identity(row.series));
    if (key) point[key] = row.values[0] ?? null;
  }
  return { points: [...points.values()], series };
}

/** Series values largest first (time order for periods), with "(none)" and "Other" last. */
function seriesOrder(rows: ChartRow[], chronological: boolean): (GroupKey | null)[] {
  const totals = new Map<string, { key: GroupKey | null; total: number }>();
  for (const row of rows) {
    const id = identity(row.series);
    const entry = totals.get(id) ?? { key: row.series, total: 0 };
    entry.total += row.values[0] ?? 0;
    totals.set(id, entry);
  }
  const last = (k: GroupKey | null) => (k?.kind === "missing" || k?.kind === "other" ? 1 : 0);
  const time = (k: GroupKey | null) => (k?.kind === "time" ? k.ms : 0);
  return [...totals.values()]
    .sort((a, b) => last(a.key) - last(b.key) || (chronological ? time(a.key) - time(b.key) : b.total - a.total))
    .map((e) => e.key);
}

function identity(key: GroupKey | null): string {
  return JSON.stringify(key);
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
  const empty = spec.measures.map((m) => (m.aggregate === "count" || m.aggregate === "sum" ? 0 : null));
  const filled: ChartRow[] = [];
  let steps = 0;
  for (let ms = first; ms <= last; ms = nextPeriod(ms, bucket)) {
    if (++steps > MAX_FILLED_POINTS) return rows;
    if (!seen.has(ms)) filled.push({ x: { kind: "time", ms }, series: null, values: empty });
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
