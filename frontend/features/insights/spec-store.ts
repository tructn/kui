import { create } from "zustand";

import type { SavedInsight } from "./saved";
import { EMPTY_SPEC, type ChartSpec } from "./spec";

/** The chart being built on one cluster. */
interface Draft {
  spec: ChartSpec;
  /** The saved insight it was opened from or last saved as; null for a new one. */
  savedId: string | null;
}

const NEW_DRAFT: Draft = { spec: EMPTY_SPEC, savedId: null };

interface DraftState {
  /** Per cluster, so leaving the page and coming back keeps the chart. */
  drafts: Record<string, Draft>;
  set: (clusterId: string, change: (draft: Draft) => Draft) => void;
}

const useDrafts = create<DraftState>()((set) => ({
  drafts: {},
  set: (clusterId, change) =>
    set((s) => ({ drafts: { ...s.drafts, [clusterId]: change(s.drafts[clusterId] ?? NEW_DRAFT) } })),
}));

export function useDraft(clusterId: string) {
  const draft = useDrafts((s) => s.drafts[clusterId] ?? NEW_DRAFT);
  const set = useDrafts((s) => s.set);
  return {
    spec: draft.spec,
    savedId: draft.savedId,
    update: (change: (spec: ChartSpec) => ChartSpec) => set(clusterId, (d) => ({ ...d, spec: change(d.spec) })),
    open: (insight: SavedInsight) => set(clusterId, () => ({ spec: insight.spec, savedId: insight.id })),
    /** A blank chart on the same topic and range, not tied to any saved insight. */
    startNew: () =>
      set(clusterId, (d) => ({ spec: { ...EMPTY_SPEC, topic: d.spec.topic, range: d.spec.range }, savedId: null })),
    markSaved: (id: string | null) => set(clusterId, (d) => ({ ...d, savedId: id })),
  };
}
