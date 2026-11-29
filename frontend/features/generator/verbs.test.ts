import { describe, expect, test } from "bun:test";

import { pickRunVerb, RUN_VERBS } from "./verbs";

describe("pickRunVerb", () => {
  test("picks from the list", () => {
    expect(RUN_VERBS).toContain(pickRunVerb([]) as (typeof RUN_VERBS)[number]);
  });

  test("avoids verbs already in use", () => {
    const inUse = RUN_VERBS.slice(1);
    expect(pickRunVerb(inUse, () => 0.99)).toBe(RUN_VERBS[0]);
  });

  test("still picks one when every verb is taken", () => {
    expect(pickRunVerb(RUN_VERBS, () => 0)).toBe(RUN_VERBS[0]);
  });
});
