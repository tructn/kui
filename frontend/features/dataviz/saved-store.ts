import { create } from "zustand";
import { persist } from "zustand/middleware";

import { settingsStorage } from "@/lib/settings-storage";

import { isSavedChart, type SavedChart } from "./saved";

interface SavedChartsState {
  charts: SavedChart[];
  /** Adds the chart, or replaces the one with its id. */
  put: (chart: SavedChart) => void;
  remove: (id: string) => void;
}

/** Saved chart setups, kept in settings.json so they survive restarts. */
export const useSavedCharts = create<SavedChartsState>()(
  persist(
    (set) => ({
      charts: [],
      put: (chart) =>
        set((s) => {
          const at = s.charts.findIndex((i) => i.id === chart.id);
          if (at < 0) return { charts: [...s.charts, chart] };
          return { charts: s.charts.map((i, j) => (j === at ? chart : i)) };
        }),
      remove: (id) => set((s) => ({ charts: s.charts.filter((i) => i.id !== id) })),
    }),
    {
      name: "kui.charts",
      storage: settingsStorage(),
      partialize: (s) => ({ charts: s.charts }),
      // The file may be older or hand-edited: keep only charts this version can open.
      merge: (persisted, current) => {
        const charts = (persisted as { charts?: unknown } | undefined)?.charts;
        return { ...current, charts: Array.isArray(charts) ? charts.filter(isSavedChart) : [] };
      },
    },
  ),
);
