import { describe, expect, test } from "bun:test";

import { toggleOne, togglePage } from "./selection";

describe("topic selection", () => {
  test("selects the whole page when some of it is unselected", () => {
    expect([...togglePage(new Set(["a"]), ["a", "b"])].sort()).toEqual(["a", "b"]);
  });

  test("deselects the page when all of it was selected, keeping other pages", () => {
    expect([...togglePage(new Set(["a", "b", "z"]), ["a", "b"])]).toEqual(["z"]);
  });

  test("does nothing for an empty page", () => {
    expect([...togglePage(new Set(["z"]), [])]).toEqual(["z"]);
  });

  test("toggles one name without mutating the input", () => {
    const before = new Set(["a"]);
    expect([...toggleOne(before, "b", true)].sort()).toEqual(["a", "b"]);
    expect([...toggleOne(before, "a", false)]).toEqual([]);
    expect([...before]).toEqual(["a"]);
  });
});
