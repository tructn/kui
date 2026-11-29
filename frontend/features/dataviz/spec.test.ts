import { describe, expect, test } from "bun:test";

import {
  aggregatesFor,
  chartConflict,
  chartType,
  COUNT_FIELD,
  dropField,
  EMPTY_SPEC,
  legendPosition,
  MAX_MEASURES,
  MAX_MESSAGES,
  isTimeAxis,
  MAX_X_FIELDS,
  measureLabel,
  missingPart,
  toRequest,
  withXFields,
  xFields,
  xHeader,
  type ChartSpec,
} from "./spec";

const total = { path: "value.total", kind: "number" } as const;
const status = { path: "value.status", kind: "text" } as const;
const at = { path: "value.occurredAt", kind: "time" } as const;
const spec: ChartSpec = { ...EMPTY_SPEC, topic: "orders" };

describe("dropping fields", () => {
  test("a number on Y is summed, text is counted, the count field counts messages", () => {
    const s = dropField(dropField(dropField(spec, "y", total), "y", status), "y", COUNT_FIELD);
    expect(s.measures).toEqual([
      { path: "value.total", aggregate: "sum" },
      { path: "value.status", aggregate: "count" },
      { path: null, aggregate: "count" },
    ]);
  });

  test("dropping the same measure twice keeps one", () => {
    expect(dropField(dropField(spec, "y", total), "y", total).measures).toHaveLength(1);
  });

  test("a full Y shelf replaces its last measure", () => {
    let s = spec;
    for (let i = 0; i < MAX_MEASURES + 2; i++) s = dropField(s, "y", { path: `value.n${i}`, kind: "number" });
    expect(s.measures).toHaveLength(MAX_MEASURES);
    expect(s.measures.at(-1)?.path).toBe(`value.n${MAX_MEASURES + 1}`);
  });

  test("a time on an axis groups by day, anything else by value", () => {
    expect(dropField(spec, "x", at).x).toEqual({ path: "value.occurredAt", kind: "time", bucket: "day" });
    expect(dropField(spec, "series", status).series).toEqual({ path: "value.status", kind: "text", bucket: null });
  });
});

describe("chart type", () => {
  test("follows the x axis until one is picked", () => {
    expect(chartType(spec)).toBe("number");
    expect(chartType(dropField(spec, "x", at))).toBe("line");
    expect(chartType(dropField(spec, "x", status))).toBe("bar");
    expect(chartType({ ...dropField(spec, "x", status), chart: "area" })).toBe("area");
  });

  test("a pie or radial can't show series, and says why instead of drawing bars", () => {
    const s = { ...dropField(dropField(spec, "x", status), "series", status), chart: "pie" as const };
    expect(chartType(s)).toBe("pie");
    expect(chartConflict(s)).toContain("series");
    expect(chartConflict({ ...s, chart: "radial" })).toContain("series");
    expect(chartConflict({ ...s, chart: "bar" })).toBeNull();
  });

  test("a pie can't show several x fields", () => {
    const s = { ...dropField(dropField(spec, "x", status), "x", at), chart: "pie" as const };
    expect(chartConflict(s)).toContain("x fields");
    expect(chartConflict(dropField(spec, "x", status))).toBeNull();
  });

  test("a radar keeps its series, one polygon each", () => {
    const s = { ...dropField(dropField(spec, "x", status), "series", status), chart: "radar" as const };
    expect(chartType(s)).toBe("radar");
  });
});

describe("legend", () => {
  test("sits at the bottom unless moved", () => {
    expect(legendPosition(spec)).toBe("bottom");
    expect(legendPosition({ ...spec, legend: "right" })).toBe("right");
  });
});

describe("requests", () => {
  test("nothing is read until there is a topic and a measure", () => {
    expect(missingPart(EMPTY_SPEC)).not.toBeNull();
    expect(toRequest(spec, 0)).toBeNull();
  });

  test("shelves become dimensions and measures", () => {
    const s = { ...dropField(dropField(spec, "x", at), "y", total), filter: "  value.status = 'paid' " };
    expect(toRequest(s, 0)).toEqual({
      topic: "orders",
      partition: null,
      from: "latest",
      value: null,
      limit: 10_000,
      query: "value.status = 'paid'",
      x: [{ field: "value.occurredAt", bucket: "day" }],
      series: null,
      measures: [{ field: "value.total", aggregate: "sum" }],
      top: 10,
    });
  });

  test("ranges read from a time or the beginning, capped", () => {
    const s = dropField(spec, "y", COUNT_FIELD);
    const now = Date.UTC(2026, 10, 29);
    expect(toRequest({ ...s, range: { kind: "since", hours: 24 } }, now)).toMatchObject({
      from: "timestamp",
      value: now - 86_400_000,
      limit: MAX_MESSAGES,
    });
    expect(toRequest({ ...s, range: { kind: "all" } }, now)).toMatchObject({ from: "earliest", value: null });
    expect(toRequest({ ...s, range: { kind: "latest", limit: 10 ** 9 } }, now)?.limit).toBe(MAX_MESSAGES);
  });

  test("a blank filter is no filter", () => {
    expect(toRequest({ ...dropField(spec, "y", COUNT_FIELD), filter: "   " }, 0)?.query).toBeNull();
  });
});

describe("labels and aggregates", () => {
  test("measures read naturally", () => {
    expect(measureLabel({ path: null, aggregate: "count" })).toBe("Messages");
    expect(measureLabel({ path: "value.totals.subtotal", aggregate: "avg" })).toBe("Average of totals.subtotal");
    expect(measureLabel({ path: "headers.source", aggregate: "count" })).toBe("Count of headers.source");
  });

  test("text fields can only be counted, plainly or by different values", () => {
    expect(aggregatesFor({ path: "value.total", aggregate: "sum" }, "number")).toEqual(
      expect.arrayContaining(["avg", "median", "distinct"]),
    );
    expect(aggregatesFor({ path: "value.status", aggregate: "count" }, "text")).toEqual(["count", "distinct"]);
    expect(aggregatesFor({ path: null, aggregate: "count" }, undefined)).toEqual(["count"]);
  });
});

describe("several x fields", () => {
  const country = { path: "value.country", kind: "text" } as const;

  test("later drops add fields, without repeats and up to the limit", () => {
    let s = dropField(dropField(spec, "x", status), "x", country);
    expect(xFields(s).map((d) => d.path)).toEqual(["value.status", "value.country"]);
    expect(dropField(s, "x", country)).toBe(s);
    s = dropField(dropField(s, "x", at), "x", total);
    expect(xFields(s)).toHaveLength(MAX_X_FIELDS);
  });

  test("they are sent in order and chart as bars even when the first is a time", () => {
    const s = dropField(dropField(spec, "x", at), "x", status);
    expect(toRequest(dropField(s, "y", COUNT_FIELD), 0)?.x.map((d) => d.field)).toEqual(["value.occurredAt", "value.status"]);
    expect(isTimeAxis(s)).toBe(false);
    expect(chartType(s)).toBe("bar");
  });

  test("removing the first promotes the next", () => {
    const s = dropField(dropField(spec, "x", status), "x", country);
    const next = withXFields(s, xFields(s).slice(1));
    expect(next.x?.path).toBe("value.country");
    expect(next.xMore).toBeUndefined();
    expect(xHeader(s)).toBe("status · country");
  });
});
