import { describe, expect, test } from "bun:test";

import { change, MAX_HISTORY, redo, startHistory, undo } from "./history";

describe("history", () => {
  test("undo and redo walk back and forth through the changes", () => {
    let h = startHistory("a");
    h = change(change(h, "b"), "c");
    expect(h.present).toBe("c");
    h = undo(undo(h));
    expect(h.present).toBe("a");
    h = redo(h);
    expect(h.present).toBe("b");
  });

  test("a new change ends the redo trail", () => {
    let h = change(change(startHistory("a"), "b"), "c");
    h = change(undo(h), "d");
    expect(h.future).toEqual([]);
    expect(redo(h)).toBe(h);
    expect(undo(h).present).toBe("b");
  });

  test("setting the same value records nothing", () => {
    const h = startHistory({ n: 1 });
    expect(change(h, h.present)).toBe(h);
  });

  test("undo and redo with nothing to go to leave it as it is", () => {
    const h = startHistory("a");
    expect(undo(h)).toBe(h);
    expect(redo(h)).toBe(h);
  });

  test("only the latest steps are kept", () => {
    let h = startHistory(0);
    for (let i = 1; i <= MAX_HISTORY + 10; i++) h = change(h, i);
    expect(h.past).toHaveLength(MAX_HISTORY);
    expect(h.past[0]).toBe(10);
  });
});
