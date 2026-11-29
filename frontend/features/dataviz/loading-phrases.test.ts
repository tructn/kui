import { describe, expect, test } from "bun:test";

import { LOADING_PHRASES, pickLoadingPhrase } from "./loading-phrases";

describe("pickLoadingPhrase", () => {
  test("returns a known phrase", () => {
    expect(LOADING_PHRASES).toContain(pickLoadingPhrase() as (typeof LOADING_PHRASES)[number]);
  });

  test("never repeats the previous phrase", () => {
    for (const previous of LOADING_PHRASES) {
      for (const random of [() => 0, () => 0.5, () => 0.999999]) {
        expect(pickLoadingPhrase(previous, random)).not.toBe(previous);
      }
    }
  });
});
