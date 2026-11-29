import { typesOf, type FieldCatalog, type FieldStats } from "@/features/messages";

import type { ChartField, FieldKind } from "./spec";

export interface ListedField extends ChartField {
  /** Share of sampled messages that have the field, 0 to 1. */
  coverage: number;
  /** Partition, timestamp…: about the record, not inside it. */
  builtin: boolean;
}

/** Text like `2026-10-01` or `2026-10-01T08:00:00Z`: what the Rust side reads as a time. */
const DATE_TEXT = /^\d{4}-\d{2}-\d{2}(?:$|[ T]\d{2}:\d{2})/;

/** The sampled fields a chart can use, most common first. Objects and arrays aren't, their fields are. */
export function chartFields(catalog: FieldCatalog): ListedField[] {
  const sampled = Math.max(catalog.sampled, 1);
  const listed: ListedField[] = [];
  for (const stats of catalog.fields.values()) {
    // Offsets are positions, not data anyone charts.
    if (stats.path === "offset") continue;
    const kind = fieldKind(stats);
    if (!kind) continue;
    listed.push({ path: stats.path, kind, coverage: stats.present / sampled, builtin: stats.builtin ?? false });
  }
  return listed.sort((a, b) => b.coverage - a.coverage || a.path.localeCompare(b.path));
}

export function fieldKind(stats: FieldStats): FieldKind | null {
  if (stats.builtin) return stats.path === "timestamp" ? "time" : "text";
  const [main] = typesOf(stats).filter((t) => t !== "null");
  switch (main) {
    case "number":
      return "number";
    case "string":
      return looksLikeDates(stats) ? "time" : "text";
    case "boolean":
      return "text";
    default:
      return null;
  }
}

function looksLikeDates(stats: FieldStats): boolean {
  const texts = stats.values.map((v) => v.value).filter((v): v is string => typeof v === "string");
  return texts.length > 0 && texts.every((t) => DATE_TEXT.test(t));
}
