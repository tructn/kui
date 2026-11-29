import { describe, expect, test } from "bun:test";

import { countChecked, messageKey, setChecked } from "./message-selection";

const a = { partition: 0, offset: 1 };
const b = { partition: 2, offset: 7 };

describe("message selection", () => {
  test("keys a message by partition and offset", () => {
    expect(messageKey(a)).toBe("0/1");
  });

  test("checks a page without mutating the input", () => {
    const before = new Map<string, typeof a>();
    const after = setChecked(before, [a, b], true);
    expect(before.size).toBe(0);
    expect([...after.keys()]).toEqual(["0/1", "2/7"]);
  });

  test("unchecks only the messages on the page", () => {
    const all = setChecked(new Map(), [a, b], true);
    const next = setChecked(all, [a], false);
    expect([...next.keys()]).toEqual(["2/7"]);
  });

  test("counts the checked messages of a page", () => {
    const checked = setChecked(new Map(), [a], true);
    expect(countChecked(checked, [a, b])).toBe(1);
  });

  test("stores a plain reference, not the message it came from", () => {
    const checked = setChecked(new Map(), [{ ...a, value: "secret" } as typeof a], true);
    expect(checked.get("0/1")).toEqual({ partition: 0, offset: 1 });
  });
});
