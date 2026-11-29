// Undo and redo for a value that is replaced as a whole, so every step is a full snapshot
// and there is no inverse operation to get wrong.

export interface History<T> {
  present: T;
  past: T[];
  future: T[];
}

/** Steps kept; older ones are dropped so a long session can't grow without bound. */
export const MAX_HISTORY = 50;

export function startHistory<T>(present: T): History<T> {
  return { present, past: [], future: [] };
}

/** `next` becomes the present. Returning the same value records nothing, and a change ends any redo. */
export function change<T>(history: History<T>, next: T): History<T> {
  if (Object.is(next, history.present)) return history;
  return { present: next, past: [...history.past, history.present].slice(-MAX_HISTORY), future: [] };
}

export function undo<T>(history: History<T>): History<T> {
  const previous = history.past.at(-1);
  if (previous === undefined) return history;
  return { present: previous, past: history.past.slice(0, -1), future: [history.present, ...history.future] };
}

export function redo<T>(history: History<T>): History<T> {
  const [next, ...future] = history.future;
  if (next === undefined) return history;
  return { present: next, past: [...history.past, history.present], future };
}
