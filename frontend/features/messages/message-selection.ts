import type { MessageRef } from "./types";

/** Identifies a message within its topic, for checkboxes and expanded rows that outlive a re-sort. */
export const messageKey = (m: MessageRef) => `${m.partition}/${m.offset}`;

/** `checked` with every message of `page` added (`on`) or removed. The input is left untouched. */
export function setChecked(
  checked: ReadonlyMap<string, MessageRef>,
  page: readonly MessageRef[],
  on: boolean,
): Map<string, MessageRef> {
  const next = new Map(checked);
  for (const m of page) {
    if (on) next.set(messageKey(m), { partition: m.partition, offset: m.offset });
    else next.delete(messageKey(m));
  }
  return next;
}

export function countChecked(checked: ReadonlyMap<string, MessageRef>, page: readonly MessageRef[]): number {
  return page.filter((m) => checked.has(messageKey(m))).length;
}
