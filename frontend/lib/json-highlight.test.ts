import { describe, expect, test } from "bun:test";

import { MAX_HIGHLIGHT_CHARS, tokenizeJson } from "./json-highlight";

const kinds = (text: string) => tokenizeJson(text).map((t) => `${t.kind}:${t.text}`);

describe("tokenizeJson", () => {
  test("tells keys from string values", () => {
    expect(kinds('{"a": "b"}')).toEqual(["punct:{", 'key:"a"', "punct::", "plain: ", 'string:"b"', "punct:}"]);
  });

  test("marks numbers, booleans and null", () => {
    const values = kinds("[1, -2.5e3, true, false, null]").filter((k) => !k.startsWith("punct") && !k.startsWith("plain"));
    expect(values).toEqual(["number:1", "number:-2.5e3", "boolean:true", "boolean:false", "null:null"]);
  });

  test("keeps escaped quotes inside one string", () => {
    expect(kinds('"a\\"b"')).toEqual(['string:"a\\"b"']);
  });

  test("an unterminated string stays a single token", () => {
    expect(kinds('{"a": "oops')).toContain('string:"oops');
  });

  test("the tokens always add back up to the input", () => {
    const text = '{\n  "a": [1, {"b": null}],\n  "c": "x y"\n}\ntrailing ✓';
    expect(tokenizeJson(text).map((t) => t.text).join("")).toBe(text);
  });

  test("a huge text is returned as one plain run", () => {
    const tokens = tokenizeJson("1".repeat(MAX_HIGHLIGHT_CHARS + 1));
    expect(tokens).toHaveLength(1);
    expect(tokens[0]?.kind).toBe("plain");
  });
});
