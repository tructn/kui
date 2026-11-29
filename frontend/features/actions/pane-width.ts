export const DEFAULT_PANE_WIDTH = 416;
export const MIN_PANE_WIDTH = 320;
export const PANE_KEY_STEP = 24;
/** Space the executions and console keep on the left, so the pane can't swallow them. */
const MIN_MAIN_WIDTH = 360;

/** Keeps the pane between its minimum and what leaves the main area its own minimum in a `viewport`-wide window. */
export function clampPaneWidth(width: number, viewport: number): number {
  const max = Math.max(MIN_PANE_WIDTH, viewport - MIN_MAIN_WIDTH);
  return Math.round(Math.min(Math.max(width, MIN_PANE_WIDTH), max));
}
