import { useLayoutEffect, useRef, type RefObject } from "react";

import { rowMotions } from "@/lib/row-motion";

const DURATION = 260;
const EASING = "cubic-bezier(0.2, 0.8, 0.2, 1)";

/**
 * Slides a polled table's rows into place when new ones are inserted, instead of jumping them a row down
 * in one frame. Rows are the direct children of `body` that carry `data-row-key`. `rows` is only the trigger:
 * pass the rendered list (memoized) so positions are measured once per change.
 */
export function useRowMotion<K extends string | number>(
  body: RefObject<HTMLElement | null>,
  rows: unknown,
  fresh: ReadonlySet<K>,
) {
  const tops = useRef<ReadonlyMap<string, number>>(new Map());

  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    const elements = new Map<string, HTMLElement>();
    const after = new Map<string, number>();
    for (const row of el.querySelectorAll<HTMLElement>(":scope > [data-row-key]")) {
      const key = row.dataset.rowKey;
      if (key === undefined) continue;
      elements.set(key, row);
      // offsetTop ignores transforms, so a row still sliding from the last update measures at its real place.
      after.set(key, row.offsetTop);
    }
    const before = tops.current;
    tops.current = after;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const freshKeys = new Set([...fresh].map(String));
    for (const motion of rowMotions(before, after, freshKeys)) {
      const row = elements.get(motion.key);
      if (!row) continue;
      const frames =
        motion.kind === "move"
          ? [{ transform: `translateY(${motion.fromY}px)` }, { transform: "none" }]
          : [{ opacity: 0 }, { opacity: 1 }];
      row.animate(frames, { duration: DURATION, easing: EASING });
    }
  }, [body, rows, fresh]);
}
