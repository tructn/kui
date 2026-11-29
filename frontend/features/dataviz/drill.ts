// Turns a clicked chart group into the filter that keeps only that group's messages, so a
// click drills in: the group becomes a condition the chart is read again with.

import { nextPeriod } from "./plot";
import { xFields, type ChartSpec } from "./spec";
import type { GroupKey, TimeBucket } from "./types";

/** The group names Rust keeps are cut at this many characters, so longer ones can't be matched back. */
const MAX_KEY_CHARS = 200;

/**
 * The spec's filter narrowed to `group` of the x axis, or null when the group can't be told
 * apart in a filter ("Other" is many values) or the chart has no x axis.
 */
export function drillFilter(spec: ChartSpec, group: GroupKey | null): string | null {
  const fields = xFields(spec);
  if (fields.length === 0 || !group) return null;
  const parts = group.kind === "combo" ? group.parts : [group];
  if (parts.length !== fields.length) return null;
  const conditions = parts.map((part, i) => groupCondition(fields[i].path, fields[i].bucket, part));
  if (conditions.some((c) => c === null)) return null;
  const condition = conditions.join(" AND ");
  const current = spec.filter?.trim();
  if (!current) return condition;
  if (current.includes(condition)) return current;
  return `(${current}) AND (${condition})`;
}

function groupCondition(path: string, bucket: TimeBucket | null, group: GroupKey): string | null {
  switch (group.kind) {
    case "text":
      // `=` compares numbers and booleans by meaning, so "7" also finds the number 7.
      return [...group.text].length >= MAX_KEY_CHARS ? null : `${path} = ${quote(group.text)}`;
    case "missing":
      return `${path} IS NULL`;
    case "time":
      return bucket ? `${path} >= ${quote(dateText(group.ms, bucket))} AND ${path} < ${quote(dateText(nextPeriod(group.ms, bucket), bucket))}` : null;
    case "other":
    case "combo":
      return null;
  }
}

function quote(text: string): string {
  return `'${text.replaceAll("'", "''")}'`;
}

/**
 * A period's start as text of the precision the bucket has. Text fields compare letter by
 * letter, so a date-only bound works for fields written with or without a time.
 */
function dateText(ms: number, bucket: TimeBucket): string {
  const iso = new Date(ms).toISOString();
  return bucket === "minute" || bucket === "hour" ? iso.slice(0, 16) : iso.slice(0, 10);
}
