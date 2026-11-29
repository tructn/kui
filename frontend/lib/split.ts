export const MIN_SPLIT = 0.15;
export const MAX_SPLIT = 0.85;

/** Keeps a split fraction far enough from both edges that neither pane can be dragged shut. */
export function clampSplit(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0.5;
  return Math.min(MAX_SPLIT, Math.max(MIN_SPLIT, fraction));
}
