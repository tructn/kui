import { create } from "zustand";

import { change, redo, startHistory, undo, type History } from "@/lib/history";

import type { SavedChart } from "./saved";
import { EMPTY_SPEC, type ChartSpec } from "./spec";

/** The chart being built on one cluster. */
interface Draft {
  /** Every step of the spec, so a drop or a removed field can be taken back. */
  history: History<ChartSpec>;
  /** The saved chart it was opened from or last saved as; null for a new one. */
  savedId: string | null;
}

const NEW_DRAFT: Draft = { history: startHistory(EMPTY_SPEC), savedId: null };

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
  const { history } = draft;
  return {
    spec: history.present,
    savedId: draft.savedId,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    update: (next: (spec: ChartSpec) => ChartSpec) =>
      set(clusterId, (d) => ({ ...d, history: change(d.history, next(d.history.present)) })),
    undo: () => set(clusterId, (d) => ({ ...d, history: undo(d.history) })),
    redo: () => set(clusterId, (d) => ({ ...d, history: redo(d.history) })),
    open: (chart: SavedChart) => set(clusterId, () => ({ history: startHistory(chart.spec), savedId: chart.id })),
    /** A blank chart on the same topic and range, not tied to any saved chart. */
    startNew: () =>
      set(clusterId, (d) => ({
        history: startHistory({ ...EMPTY_SPEC, topic: d.history.present.topic, range: d.history.present.range }),
        savedId: null,
      })),
    markSaved: (id: string | null) => set(clusterId, (d) => ({ ...d, savedId: id })),
  };
}
