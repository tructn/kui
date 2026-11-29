import { describe, expect, test } from "bun:test";

import { sameDraft, spliceSnippet, toDraft, toTemplate } from "./draft";

const template = { key: "k-{{seq}}", value: "{}", headers: [{ key: "trace-id", value: "{{uuid}}" }] };

describe("draft", () => {
  test("round-trips a template through its text form", () => {
    expect(toTemplate(toDraft(template), "en")).toEqual({ ...template, locale: "en" });
  });

  test("an empty key means no key", () => {
    expect(toTemplate({ key: "", value: "{}", headers: "" }, "en").key).toBeNull();
    expect(toDraft({ key: null, value: "{}", headers: [] }).key).toBe("");
  });

  test("compares drafts by their text", () => {
    expect(sameDraft(toDraft(template), toDraft({ ...template }))).toBe(true);
    expect(sameDraft(toDraft(template), toDraft({ ...template, value: "[]" }))).toBe(false);
  });

  test("inserts a snippet at the cursor and replaces a selection", () => {
    expect(spliceSnippet("order-", 6, 6, "{{seq}}")).toEqual({ text: "order-{{seq}}", cursor: 13 });
    expect(spliceSnippet("order-XX", 6, 8, "{{seq}}")).toEqual({ text: "order-{{seq}}", cursor: 13 });
  });
});
