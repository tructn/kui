// Saved charts: a named chart setup the user can open again. They are read back from
// settings.json, which may be from an older version or edited by hand, so every one is
// checked before use.

import { LEGEND_POSITIONS, MAX_X_FIELDS, measureLabel, PALETTES, SORT_ORDERS, shortPath, xFields, type ChartSpec, type DimensionSlot, type MeasureSlot, type RangeChoice } from "./spec";
import type { Aggregate, TimeBucket } from "./types";

export interface SavedChart {
  id: string;
  name: string;
  clusterId: string;
  spec: ChartSpec;
  /** Epoch millis of the last save. */
  updatedAt: number;
}

export const MAX_NAME_LENGTH = 80;

/** A name as saved: trimmed, single-line and not too long; null when nothing is left. */
export function cleanName(name: string): string | null {
  const clean = name.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
  return clean === "" ? null : clean;
}

/** A name for a new chart from what it shows, e.g. "Sum of total by status". */
export function suggestName(spec: ChartSpec): string {
  const [first] = spec.measures;
  const what = first ? measureLabel(first) : "Chart";
  const by = [...xFields(spec), ...(spec.series ? [spec.series] : [])].map((d) => shortPath(d.path));
  return cleanName(by.length > 0 ? `${what} by ${by.join(" and ")}` : what) ?? "Chart";
}

/** `name`, or `name (2)`, `name (3)`… when another chart of the cluster already has it. */
export function uniqueName(name: string, taken: readonly string[]): string {
  const names = new Set(taken.map((n) => n.toLowerCase()));
  if (!names.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) {
    const candidate = `${name} (${i})`;
    if (!names.has(candidate.toLowerCase())) return candidate;
  }
}

/** Whether the chart differs from how it was saved. */
export function isEdited(spec: ChartSpec, saved: SavedChart | undefined): boolean {
  return saved !== undefined && JSON.stringify(spec) !== JSON.stringify(saved.spec);
}

const AGGREGATES: readonly Aggregate[] = ["count", "sum", "avg", "min", "max", "median", "distinct"];
const BUCKETS: readonly TimeBucket[] = ["minute", "hour", "day", "week", "month"];
const KINDS = ["number", "text", "time"] as const;
const CHARTS = ["bar", "hbar", "line", "area", "pie", "radar", "radial"] as const;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function oneOf<T>(values: readonly T[], v: unknown): v is T {
  return values.includes(v as T);
}

function isDimension(v: unknown): v is DimensionSlot {
  return (
    isRecord(v) &&
    typeof v.path === "string" &&
    oneOf(KINDS, v.kind) &&
    (v.bucket === null || oneOf(BUCKETS, v.bucket))
  );
}

function isMeasure(v: unknown): v is MeasureSlot {
  return isRecord(v) && (v.path === null || typeof v.path === "string") && oneOf(AGGREGATES, v.aggregate);
}

function isRange(v: unknown): v is RangeChoice {
  if (!isRecord(v)) return false;
  switch (v.kind) {
    case "latest":
      return typeof v.limit === "number" && v.limit > 0;
    case "since":
      return typeof v.hours === "number" && v.hours > 0;
    case "all":
      return true;
    default:
      return false;
  }
}

export function isChartSpec(v: unknown): v is ChartSpec {
  return (
    isRecord(v) &&
    (v.topic === null || typeof v.topic === "string") &&
    isRange(v.range) &&
    (v.filter === null || typeof v.filter === "string") &&
    (v.x === null || isDimension(v.x)) &&
    (v.xMore === undefined || (Array.isArray(v.xMore) && v.xMore.length < MAX_X_FIELDS && v.xMore.every(isDimension))) &&
    (v.series === null || isDimension(v.series)) &&
    Array.isArray(v.measures) &&
    v.measures.every(isMeasure) &&
    (v.chart === null || oneOf(CHARTS, v.chart)) &&
    typeof v.top === "number" &&
    (v.legend === undefined || oneOf(LEGEND_POSITIONS, v.legend)) &&
    (v.sort === undefined || oneOf(SORT_ORDERS, v.sort)) &&
    (v.palette === undefined || oneOf(PALETTES, v.palette))
  );
}

export function isSavedChart(v: unknown): v is SavedChart {
  return (
    isRecord(v) &&
    typeof v.id === "string" &&
    typeof v.name === "string" &&
    typeof v.clusterId === "string" &&
    typeof v.updatedAt === "number" &&
    isChartSpec(v.spec)
  );
}
