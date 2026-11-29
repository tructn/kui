import { describe, expect, test } from "bun:test";

import {
  INITIAL_PANE_TABS,
  closeAllExecutions,
  closeExecution,
  openExecution,
  selectTab,
} from "./pane-tabs";

describe("pane tabs", () => {
  test("opening an execution adds a tab and focuses it", () => {
    const state = openExecution(7);
    expect(state).toEqual({ executions: [7], active: 7 });
  });

  test("opening another execution replaces the execution tab", () => {
    const state = selectTab(openExecution(1), "details");
    expect(selectTab(state, 1).executions).toEqual([1]);
    expect(openExecution(2)).toEqual({ executions: [2], active: 2 });
  });

  test("closing the execution tab falls back to details", () => {
    const state = openExecution(1);
    expect(closeExecution(state, 1)).toEqual(INITIAL_PANE_TABS);
  });

  test("closing an unknown tab changes nothing", () => {
    const state = openExecution(1);
    expect(closeExecution(state, 99)).toBe(state);
  });

  test("closing all returns to the details tab", () => {
    const state = openExecution(1);
    expect(closeAllExecutions(state)).toEqual(INITIAL_PANE_TABS);
  });
});
