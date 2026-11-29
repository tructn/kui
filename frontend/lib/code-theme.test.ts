import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { CODE_THEMES, isCodeTheme } from "./code-theme";

const css = readFileSync(new URL("../index.css", import.meta.url), "utf8");

describe("code themes", () => {
  test("rejects unknown or stale names", () => {
    expect(isCodeTheme("github")).toBe(true);
    expect(isCodeTheme("toString")).toBe(false);
    expect(isCodeTheme("removed-theme")).toBe(false);
    expect(isCodeTheme(42)).toBe(false);
  });

  test.each(Object.keys(CODE_THEMES).filter((id) => id !== "default"))("%s has light and dark colors", (id) => {
    expect(css).toContain(`[data-code-theme="${id}"] {`);
    expect(css).toContain(`.dark[data-code-theme="${id}"] {`);
  });
});
