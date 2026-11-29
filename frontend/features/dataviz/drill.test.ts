import { describe, expect, test } from "bun:test";

import { drillFilter } from "./drill";
import { EMPTY_SPEC, type ChartSpec } from "./spec";

const spec: ChartSpec = {
  ...EMPTY_SPEC,
  topic: "orders",
  x: { path: "value.status", kind: "text", bucket: null },
  measures: [{ path: null, aggregate: "count" }],
};

describe("drillFilter", () => {
  test("a text group becomes an equality", () => {
    expect(drillFilter(spec, { kind: "text", text: "paid" })).toBe("value.status = 'paid'");
  });

  test("quotes in the text are doubled so the value stays one literal", () => {
    expect(drillFilter(spec, { kind: "text", text: "o'brien' OR 1=1" })).toBe("value.status = 'o''brien'' OR 1=1'");
  });

  test("the empty text is a group of its own", () => {
    expect(drillFilter(spec, { kind: "text", text: "" })).toBe("value.status = ''");
  });

  test("messages without the field are matched by IS NULL", () => {
    expect(drillFilter(spec, { kind: "missing" })).toBe("value.status IS NULL");
  });

  test("Other, and names too long to be matched back, can't be drilled", () => {
    expect(drillFilter(spec, { kind: "other" })).toBeNull();
    expect(drillFilter(spec, { kind: "text", text: "x".repeat(200) })).toBeNull();
  });

  test("a time group covers its period, up to the next one", () => {
    const day = { ...spec, x: { path: "value.at", kind: "time" as const, bucket: "day" as const } };
    expect(drillFilter(day, { kind: "time", ms: Date.parse("2026-10-31T00:00:00Z") })).toBe(
      "value.at >= '2026-10-31' AND value.at < '2026-11-01'",
    );
    const hour = { ...day, x: { ...day.x, bucket: "hour" as const } };
    expect(drillFilter(hour, { kind: "time", ms: Date.parse("2026-10-31T23:00:00Z") })).toBe(
      "value.at >= '2026-10-31T23:00' AND value.at < '2026-11-01T00:00'",
    );
    const month = { ...day, x: { ...day.x, bucket: "month" as const } };
    expect(drillFilter(month, { kind: "time", ms: Date.parse("2026-12-01T00:00:00Z") })).toBe(
      "value.at >= '2026-12-01' AND value.at < '2027-01-01'",
    );
  });

  test("it narrows the filter already there instead of replacing it", () => {
    const filtered = { ...spec, filter: "value.total > 10 OR key = 'a'" };
    expect(drillFilter(filtered, { kind: "text", text: "paid" })).toBe(
      "(value.total > 10 OR key = 'a') AND (value.status = 'paid')",
    );
  });

  test("drilling into the same group twice changes nothing", () => {
    const once = drillFilter({ ...spec, filter: "value.total > 10" }, { kind: "text", text: "paid" });
    expect(drillFilter({ ...spec, filter: once }, { kind: "text", text: "paid" })).toBe(once);
  });

  test("without an x axis or a group there is nothing to drill into", () => {
    expect(drillFilter({ ...spec, x: null }, { kind: "text", text: "paid" })).toBeNull();
    expect(drillFilter(spec, null)).toBeNull();
  });
});
