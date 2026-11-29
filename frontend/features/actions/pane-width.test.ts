import { describe, expect, test } from "bun:test";

import { clampPaneWidth, MIN_PANE_WIDTH } from "./pane-width";

describe("clampPaneWidth", () => {
  test("leaves a width inside the range alone", () => {
    expect(clampPaneWidth(400, 1400)).toBe(400);
  });

  test("never goes below the minimum", () => {
    expect(clampPaneWidth(10, 1400)).toBe(MIN_PANE_WIDTH);
  });

  test("leaves the main area its share of a narrow window", () => {
    expect(clampPaneWidth(900, 1000)).toBe(640);
  });

  test("keeps the minimum even when the window is too narrow for both", () => {
    expect(clampPaneWidth(500, 500)).toBe(MIN_PANE_WIDTH);
  });

  test("rounds to whole pixels", () => {
    expect(clampPaneWidth(400.6, 1400)).toBe(401);
  });
});
