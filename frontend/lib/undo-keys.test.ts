import { describe, expect, test } from "bun:test";

import { undoAction } from "./undo-keys";

const press = (key: string, mods: Partial<Record<"metaKey" | "ctrlKey" | "shiftKey" | "altKey", boolean>> = {}) =>
  undoAction({ key, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false, ...mods });

describe("undoAction", () => {
  test("⌘Z and Ctrl+Z undo, with either case of the key", () => {
    expect(press("z", { metaKey: true })).toBe("undo");
    expect(press("z", { ctrlKey: true })).toBe("undo");
    expect(press("Z", { ctrlKey: true })).toBe("undo");
  });

  test("adding Shift redoes, and so does Ctrl+Y", () => {
    expect(press("Z", { metaKey: true, shiftKey: true })).toBe("redo");
    expect(press("y", { ctrlKey: true })).toBe("redo");
  });

  test("plain keys and other combos do nothing", () => {
    expect(press("z")).toBeNull();
    expect(press("y", { metaKey: true })).toBeNull();
    expect(press("z", { metaKey: true, altKey: true })).toBeNull();
    expect(press("a", { metaKey: true })).toBeNull();
  });
});
