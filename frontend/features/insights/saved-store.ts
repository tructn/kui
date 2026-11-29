import { create } from "zustand";
import { persist } from "zustand/middleware";

import { settingsStorage } from "@/lib/settings-storage";

import { isSavedInsight, type SavedInsight } from "./saved";

interface SavedInsightsState {
  insights: SavedInsight[];
  /** Adds the insight, or replaces the one with its id. */
  put: (insight: SavedInsight) => void;
  remove: (id: string) => void;
}

/** Saved chart setups, kept in settings.json so they survive restarts. */
export const useSavedInsights = create<SavedInsightsState>()(
  persist(
    (set) => ({
      insights: [],
      put: (insight) =>
        set((s) => {
          const at = s.insights.findIndex((i) => i.id === insight.id);
          if (at < 0) return { insights: [...s.insights, insight] };
          return { insights: s.insights.map((i, j) => (j === at ? insight : i)) };
        }),
      remove: (id) => set((s) => ({ insights: s.insights.filter((i) => i.id !== id) })),
    }),
    {
      name: "kui.insights",
      storage: settingsStorage(),
      partialize: (s) => ({ insights: s.insights }),
      // The file may be older or hand-edited: keep only insights this version can open.
      merge: (persisted, current) => {
        const insights = (persisted as { insights?: unknown } | undefined)?.insights;
        return { ...current, insights: Array.isArray(insights) ? insights.filter(isSavedInsight) : [] };
      },
    },
  ),
);
