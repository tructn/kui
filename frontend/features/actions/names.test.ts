import { describe, expect, test } from "bun:test";

import { defaultGroupId } from "./draft";
import { randomActionName } from "./names";

describe("randomActionName", () => {
  test("joins an adjective and a surname", () => {
    expect(randomActionName(() => 0)).toBe("admiring-babbage");
    expect(randomActionName(() => 0.9999)).toBe("witty-yonath");
  });

  test("stays in range when the source returns 1", () => {
    expect(randomActionName(() => 1)).toBe("witty-yonath");
  });

  test("slugs to its own consumer group", () => {
    const name = randomActionName();
    expect(name).toMatch(/^[a-z]+-[a-z]+$/);
    expect(defaultGroupId(name)).toBe(`kui-action-${name}`);
  });
});
