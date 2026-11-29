import { describe, expect, test } from "bun:test";

import { parseInline, parseMarkdown } from "./markdown";

const text = (t: string) => ({ kind: "text", text: t }) as const;

describe("parseMarkdown", () => {
  test("reads a release-please changelog section", () => {
    const notes = [
      "### Added",
      "",
      "* **actions:** run handlers ([d9df18f](https://github.com/tructn/kui/commit/d9df18f))",
      "* **privacy:** hide names ([#47](https://github.com/tructn/kui/issues/47))",
      "",
      "",
      "### Fixed",
      "",
      "* **deps:** update `cookie`",
    ].join("\n");
    expect(parseMarkdown(notes)).toEqual([
      { kind: "heading", level: 3, children: [text("Added")] },
      {
        kind: "list",
        ordered: false,
        items: [
          [
            { kind: "strong", children: [text("actions:")] },
            text(" run handlers ("),
            { kind: "link", href: "https://github.com/tructn/kui/commit/d9df18f", children: [text("d9df18f")] },
            text(")"),
          ],
          [
            { kind: "strong", children: [text("privacy:")] },
            text(" hide names ("),
            { kind: "link", href: "https://github.com/tructn/kui/issues/47", children: [text("#47")] },
            text(")"),
          ],
        ],
      },
      { kind: "heading", level: 3, children: [text("Fixed")] },
      {
        kind: "list",
        ordered: false,
        items: [[{ kind: "strong", children: [text("deps:")] }, text(" update "), { kind: "code", text: "cookie" }]],
      },
    ]);
  });

  test("joins paragraph lines and splits on blank lines", () => {
    expect(parseMarkdown("one\ntwo\n\nthree")).toEqual([
      { kind: "paragraph", children: [text("one two")] },
      { kind: "paragraph", children: [text("three")] },
    ]);
  });

  test("keeps fenced code as written", () => {
    expect(parseMarkdown("```sh\n**not bold**\n  indented\n```\nafter")).toEqual([
      { kind: "code", text: "**not bold**\n  indented" },
      { kind: "paragraph", children: [text("after")] },
    ]);
  });

  test("reads ordered lists, continuation lines and rules", () => {
    expect(parseMarkdown("1. first\n   wrapped\n2. second\n\n---")).toEqual([
      { kind: "list", ordered: true, items: [[text("first wrapped")], [text("second")]] },
      { kind: "rule" },
    ]);
  });

  test("starts a new list when bullets switch to numbers", () => {
    expect(parseMarkdown("- a\n1. b").map((b) => b.kind === "list" && b.ordered)).toEqual([false, true]);
  });

  test("leaves HTML as text", () => {
    expect(parseMarkdown('<img src=x onerror="alert(1)">')).toEqual([
      { kind: "paragraph", children: [text('<img src=x onerror="alert(1)">')] },
    ]);
  });

  test("handles Windows line endings", () => {
    expect(parseMarkdown("## Title\r\n\r\n- item\r\n")).toEqual([
      { kind: "heading", level: 2, children: [text("Title")] },
      { kind: "list", ordered: false, items: [[text("item")]] },
    ]);
  });
});

describe("parseInline", () => {
  test("reads emphasis with either marker", () => {
    expect(parseInline("*a* _b_ __c__")).toEqual([
      { kind: "em", children: [text("a")] },
      text(" "),
      { kind: "em", children: [text("b")] },
      text(" "),
      { kind: "strong", children: [text("c")] },
    ]);
  });

  test("leaves underscores inside words and unmatched markers alone", () => {
    expect(parseInline("include_prereleases and 2 * 3 and `open")).toEqual([
      text("include_prereleases and 2 * 3 and `open"),
    ]);
  });

  test("nests inline nodes inside links and bold", () => {
    expect(parseInline("**see [`x`](u)**")).toEqual([
      {
        kind: "strong",
        children: [text("see "), { kind: "link", href: "u", children: [{ kind: "code", text: "x" }] }],
      },
    ]);
  });

  test("honours backslash escapes", () => {
    expect(parseInline("\\*not em\\*")).toEqual([text("*not em*")]);
  });

  test("treats a bracket without a target as text", () => {
    expect(parseInline("[draft] notes")).toEqual([text("[draft] notes")]);
  });
});
