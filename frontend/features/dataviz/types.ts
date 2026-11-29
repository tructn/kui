// Mirrors the chart types in `crates/kui_desktop/src/features/messages/model.rs`.

export type Aggregate = "count" | "sum" | "avg" | "min" | "max" | "median" | "distinct";

export type TimeBucket = "minute" | "hour" | "day" | "week" | "month";

export interface Dimension {
  field: string;
  bucket: TimeBucket | null;
}

export interface Measure {
  /** null only for "count": messages in the group. */
  field: string | null;
  aggregate: Aggregate;
}

export interface ChartRequest {
  topic: string;
  partition: number | null;
  from: "latest" | "earliest" | "timestamp";
  /** Epoch millis for "timestamp". */
  value: number | null;
  /** Most messages to read, before the filter. */
  limit: number;
  query: string | null;
  x: Dimension[];
  series: Dimension | null;
  measures: Measure[];
  top: number;
}

export type GroupKey =
  | { kind: "text"; text: string }
  /** Start of a time period, epoch millis. */
  | { kind: "time"; ms: number }
  | { kind: "missing" }
  | { kind: "other" }
  /** One part per x field, in the order they were given. */
  | { kind: "combo"; parts: GroupKey[] };

export interface ChartRow {
  x: GroupKey | null;
  series: GroupKey | null;
  /** One per measure; null when no message in the group had a number for it. */
  values: (number | null)[];
}

export type ChartStop = "end" | "limit" | "time";

export interface ChartData {
  rows: ChartRow[];
  scanned: number;
  matched: number;
  /** Per measure: kept messages with no number for it. */
  missing: number[];
  stop: ChartStop;
  /** A median or distinct count ran past its memory budget, so it may be a little off. */
  approximate: boolean;
}

export interface ChartExport {
  /** Suggested file name, without extension. */
  name: string;
  format: "csv" | "png";
  /** The CSV text, or the PNG as base64. */
  data: string;
}
