import { useMemo, useState } from "react";

import { toggleOne, togglePage } from "../selection";
import type { TopicSummary } from "../types";

/**
 * Which topics are checked for deletion. Only topics in `visible` count as selected, so a filter can't hide
 * a topic that is about to be deleted. Selection survives paging; the header checkbox selects the page.
 * Internal topics can't be selected.
 */
export function useTopicSelection(visible: TopicSummary[], page: TopicSummary[]) {
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const selectable = useMemo(() => visible.filter((t) => !t.internal).map((t) => t.name), [visible]);
  const selected = useMemo(() => selectable.filter((name) => checked.has(name)), [selectable, checked]);
  const pageSelectable = page.filter((t) => !t.internal).map((t) => t.name);
  const pageSelected = pageSelectable.filter((name) => checked.has(name)).length;

  return {
    selected,
    isChecked: (name: string) => checked.has(name),
    toggle: (name: string, on: boolean) => setChecked(toggleOne(checked, name, on)),
    togglePage: () => setChecked(togglePage(checked, pageSelectable)),
    /** Keeps only these names checked, e.g. the topics a bulk delete could not remove. */
    keepOnly: (names: Iterable<string>) => setChecked(new Set(names)),
    clear: () => setChecked(new Set()),
    pageState: {
      selectable: pageSelectable.length > 0,
      all: pageSelectable.length > 0 && pageSelected === pageSelectable.length,
      some: pageSelected > 0,
    },
  };
}
