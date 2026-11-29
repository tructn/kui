export type RowMotion = { key: string; kind: "move"; fromY: number } | { key: string; kind: "enter" };

/**
 * How rows should animate after a list update, given each row's top offset before and after it.
 * Rows that moved slide from their old place and `fresh` rows fade in. Nothing animates when no row is
 * fresh, so paging or filtering, which only show rows that already existed, re-lay out instantly.
 */
export function rowMotions(
  before: ReadonlyMap<string, number>,
  after: ReadonlyMap<string, number>,
  fresh: ReadonlySet<string>,
): RowMotion[] {
  if (fresh.size === 0 || before.size === 0) return [];
  const motions: RowMotion[] = [];
  for (const [key, top] of after) {
    const old = before.get(key);
    if (old === undefined) {
      if (fresh.has(key)) motions.push({ key, kind: "enter" });
    } else if (old !== top) {
      motions.push({ key, kind: "move", fromY: old - top });
    }
  }
  return motions;
}
