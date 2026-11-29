import { useState } from "react";

interface Tracked<T> {
  source: readonly T[];
  seen: ReadonlySet<T>;
  fresh: ReadonlySet<T>;
}

const NONE: ReadonlySet<never> = new Set();

/**
 * The ids that appeared since the previous list, so a polled table can animate only its new rows.
 * The first non-empty list is the baseline, and nothing in it counts as new.
 * `ids` must keep its identity between renders (memoize it), or every render counts as an update.
 */
export function useNewIds<T>(ids: readonly T[]): ReadonlySet<T> {
  const [tracked, setTracked] = useState<Tracked<T>>({ source: [], seen: NONE, fresh: NONE });
  if (tracked.source === ids) return tracked.fresh;

  // Adjusting state during render, so the new row's first paint already carries its animation.
  const baseline = tracked.seen.size === 0;
  const fresh = baseline ? NONE : new Set(ids.filter((id) => !tracked.seen.has(id)));
  setTracked({ source: ids, seen: new Set([...tracked.seen, ...ids]), fresh });
  return fresh;
}
