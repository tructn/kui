/** The side pane always has a pinned Details tab, followed by at most one execution tab. */
export type PaneTabId = "details" | number;

export interface PaneTabsState {
  /** Holds zero or one id: opening another execution reuses the tab. */
  executions: number[];
  active: PaneTabId;
}

export const INITIAL_PANE_TABS: PaneTabsState = { executions: [], active: "details" };

export function openExecution(id: number): PaneTabsState {
  return { executions: [id], active: id };
}

/** Closing the active tab selects its left neighbour, like an editor does. */
export function closeExecution(state: PaneTabsState, id: number): PaneTabsState {
  const index = state.executions.indexOf(id);
  if (index < 0) return state;
  const executions = state.executions.filter((e) => e !== id);
  if (state.active !== id) return { ...state, executions };
  return { executions, active: index === 0 ? "details" : (executions[index - 1] ?? "details") };
}

export function closeAllExecutions(state: PaneTabsState): PaneTabsState {
  return state.executions.length === 0 && state.active === "details" ? state : INITIAL_PANE_TABS;
}

export function selectTab(state: PaneTabsState, active: PaneTabId): PaneTabsState {
  return state.active === active ? state : { ...state, active };
}
