import { useState, useTransition } from "react";

/**
 * Which rows are expanded, by key, so they stay open across sorting and paging back.
 * Expanding or collapsing a whole page runs as a transition: a full page of previews is a big render,
 * so the UI stays responsive and `pending` drives a busy overlay meanwhile.
 */
export function useRowExpansion<T>(rows: readonly T[], keyOf: (row: T) => string) {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const anyExpanded = rows.some((row) => expanded.has(keyOf(row)));

  function setOpen(key: string, open: boolean) {
    setExpanded((current) => {
      if (current.has(key) === open) return current;
      const next = new Set(current);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });
  }

  /** Collapses every row on the page if any is open, otherwise expands them all. */
  function toggleAll() {
    startTransition(() =>
      setExpanded((current) => {
        const next = new Set(current);
        for (const row of rows) {
          if (anyExpanded) next.delete(keyOf(row));
          else next.add(keyOf(row));
        }
        return next;
      }),
    );
  }

  return { isOpen: (key: string) => expanded.has(key), setOpen, toggleAll, anyExpanded, pending };
}
