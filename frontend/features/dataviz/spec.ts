// The chart being built: which fields sit on which shelf. The drag-and-drop UI only edits
// this; `toRequest` turns it into what Rust aggregates, so every rule here is unit-tested.

import type { Aggregate, ChartRequest, TimeBucket } from "./types";

/** How a field behaves when dropped: numbers are added up, times are bucketed, the rest are grouped. */
export type FieldKind = "number" | "text" | "time";

/** A field offered in the list, written as in a filter (`value.totals.subtotal`). */
export interface ChartField {
  path: string;
  kind: FieldKind;
}

export interface DimensionSlot {
  path: string;
  kind: FieldKind;
  /** Set for times: the period each group covers. */
  bucket: TimeBucket | null;
}

export interface MeasureSlot {
  /** null: count of messages. */
  path: string | null;
  aggregate: Aggregate;
}

export type ChartType = "bar" | "hbar" | "line" | "area" | "pie" | "radar" | "radial";

export const LEGEND_POSITIONS = ["bottom", "top", "left", "right", "hidden"] as const;
export type LegendPosition = (typeof LEGEND_POSITIONS)[number];

export type RangeChoice =
  | { kind: "latest"; limit: number }
  | { kind: "since"; hours: number }
  | { kind: "all" };

export interface ChartSpec {
  topic: string | null;
  range: RangeChoice;
  /** MQL filter; null = every message. */
  filter: string | null;
  x: DimensionSlot | null;
  /** Further x fields: each group is a combination of values. Absent in charts saved before they existed. */
  xMore?: DimensionSlot[];
  series: DimensionSlot | null;
  measures: MeasureSlot[];
  /** null: picked from the shelves (`chartType`). */
  chart: ChartType | null;
  top: number;
  /** Absent in charts saved before the legend could move; those keep it at the bottom. */
  legend?: LegendPosition;
  /** Absent: as read, largest group first for categories and in time order for periods. */
  sort?: SortOrder;
  /** Absent: the default palette. */
  palette?: Palette;
}

export const SORT_ORDERS = ["value-desc", "value-asc", "label-asc", "label-desc"] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];

/** Chart colour sets; "default" is the app's own `--chart-N` colours. Each is defined in `index.css`. */
export const PALETTES = ["default", "vivid", "colorblind", "ocean", "sunset", "forest", "mono"] as const;
export type Palette = (typeof PALETTES)[number];

export type Shelf = "x" | "y" | "series";

export const MAX_MEASURES = 4;
/** Mirrors `MAX_X_AXES` in the `kui_dataviz` crate. */
export const MAX_X_FIELDS = 3;
/** Mirrors `MAX_CHART_MESSAGES` in the Rust service. */
export const MAX_MESSAGES = 500_000;

export const COUNT_FIELD: ChartField = { path: "", kind: "number" };

export const EMPTY_SPEC: ChartSpec = {
  topic: null,
  range: { kind: "latest", limit: 10_000 },
  filter: null,
  x: null,
  series: null,
  measures: [],
  chart: null,
  top: 10,
};

/** The spec after `field` is dropped on `shelf`. */
export function dropField(spec: ChartSpec, shelf: Shelf, field: ChartField): ChartSpec {
  switch (shelf) {
    case "x": {
      const slot = dimension(field);
      if (!spec.x) return { ...spec, x: slot };
      const placed = xFields(spec);
      if (placed.length >= MAX_X_FIELDS || placed.some((d) => d.path === slot.path)) return spec;
      return { ...spec, xMore: [...(spec.xMore ?? []), slot] };
    }
    case "series":
      return { ...spec, series: dimension(field) };
    case "y": {
      const measure = measureFor(field);
      const exists = spec.measures.some((m) => m.path === measure.path && m.aggregate === measure.aggregate);
      if (exists) return spec;
      // A full shelf swaps out its last measure rather than refusing the drop.
      const kept = spec.measures.length >= MAX_MEASURES ? spec.measures.slice(0, MAX_MEASURES - 1) : spec.measures;
      return { ...spec, measures: [...kept, measure] };
    }
  }
}

/** Every field on the x axis, in order; empty when there is none. */
export function xFields(spec: ChartSpec): DimensionSlot[] {
  return spec.x ? [spec.x, ...(spec.xMore ?? [])] : [];
}

/** The first column of the table view: the x field names, or "All messages" when nothing is grouped. */
export function xHeader(spec: ChartSpec): string {
  const names = xFields(spec).map((d) => shortPath(d.path));
  return names.length > 0 ? names.join(" · ") : "All messages";
}

/** The spec with the x fields replaced; the first becomes the main one. */
export function withXFields(spec: ChartSpec, fields: DimensionSlot[]): ChartSpec {
  const [x = null, ...more] = fields;
  return { ...spec, x, xMore: more.length > 0 ? more : undefined };
}

/** Whether the x axis is one field cut into periods: the only axis drawn in time order. */
export function isTimeAxis(spec: ChartSpec): boolean {
  return xFields(spec).length === 1 && spec.x?.bucket != null;
}

function dimension(field: ChartField): DimensionSlot {
  return { path: field.path, kind: field.kind, bucket: field.kind === "time" ? "day" : null };
}

function measureFor(field: ChartField): MeasureSlot {
  if (field === COUNT_FIELD || field.path === "") return { path: null, aggregate: "count" };
  return { path: field.path, aggregate: field.kind === "number" ? "sum" : "count" };
}

/** The aggregates a measure can switch to: only counting and distinct counting make sense for text. */
export function aggregatesFor(measure: MeasureSlot, kind: FieldKind | undefined): Aggregate[] {
  if (measure.path === null) return ["count"];
  return kind === "number" ? ["sum", "avg", "min", "max", "median", "distinct", "count"] : ["count", "distinct"];
}

export function isCounting(aggregate: Aggregate): boolean {
  return aggregate === "count" || aggregate === "distinct";
}

export function legendPosition(spec: ChartSpec): LegendPosition {
  return spec.legend ?? "bottom";
}

export function palette(spec: ChartSpec): Palette {
  return spec.palette ?? "default";
}

/** Chart types that show one slice per x group, so they can't also split into series. */
function isSliceChart(chart: ChartType): boolean {
  return chart === "pie" || chart === "radial";
}

/** The chart drawn when none was picked: a line over time, bars for categories. */
export function chartType(spec: ChartSpec): ChartType | "number" {
  if (!spec.x) return spec.series ? "bar" : "number";
  if (spec.chart) return spec.chart;
  return isTimeAxis(spec) ? "line" : "bar";
}

/** Why the picked chart can't show this spec, or null when it can. */
export function chartConflict(spec: ChartSpec): string | null {
  const chart = chartType(spec);
  if (chart === "number" || !isSliceChart(chart)) return null;
  const name = chart === "pie" ? "A pie chart" : "A radial chart";
  if (spec.series) return `${name} shows one slice per x value, so it can't also split by a series. Remove the series field or pick another chart type.`;
  if (xFields(spec).length > 1) return `${name} shows one slice per x value, so it can't use several x fields. Keep one x field or pick another chart type.`;
  return null;
}

/** Why the spec can't be charted yet, or null when it can. */
export function missingPart(spec: ChartSpec): string | null {
  if (!spec.topic) return "Pick a topic to chart.";
  if (spec.measures.length === 0) return "Drag a field to Y axis, or Count of messages, to see a number.";
  return null;
}

/** What Rust aggregates for `spec`, or null while it is incomplete. `now` anchors "since" ranges. */
export function toRequest(spec: ChartSpec, now: number): ChartRequest | null {
  if (missingPart(spec) !== null || !spec.topic) return null;
  const range = rangeRequest(spec.range, now);
  return {
    topic: spec.topic,
    partition: null,
    ...range,
    query: spec.filter?.trim() || null,
    x: xFields(spec).map((d) => ({ field: d.path, bucket: d.bucket })),
    series: spec.series && { field: spec.series.path, bucket: spec.series.bucket },
    measures: spec.measures.map((m) => ({ field: m.path, aggregate: m.aggregate })),
    top: spec.top,
  };
}

function rangeRequest(range: RangeChoice, now: number): Pick<ChartRequest, "from" | "value" | "limit"> {
  switch (range.kind) {
    case "latest":
      return { from: "latest", value: null, limit: Math.min(range.limit, MAX_MESSAGES) };
    case "since":
      return { from: "timestamp", value: now - range.hours * 3_600_000, limit: MAX_MESSAGES };
    case "all":
      return { from: "earliest", value: null, limit: MAX_MESSAGES };
  }
}

const AGGREGATE_LABEL: Record<Aggregate, string> = {
  count: "Count",
  sum: "Sum",
  avg: "Average",
  min: "Min",
  max: "Max",
  median: "Median",
  distinct: "Distinct count",
};

export function aggregateLabel(aggregate: Aggregate): string {
  return AGGREGATE_LABEL[aggregate];
}

/** A path without its `value.` prefix, which almost every chart field has. */
export function shortPath(path: string): string {
  return path.startsWith("value.") ? path.slice("value.".length) : path;
}

export function measureLabel(measure: MeasureSlot): string {
  if (measure.path === null) return "Messages";
  return `${aggregateLabel(measure.aggregate)} of ${shortPath(measure.path)}`;
}

/** Applies a change to the chart being edited, so every control edits the same draft. */
export type UpdateSpec = (change: (spec: ChartSpec) => ChartSpec) => void;
