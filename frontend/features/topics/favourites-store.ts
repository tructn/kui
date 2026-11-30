import { create } from "zustand";
import { persist } from "zustand/middleware";

import { settingsStorage } from "@/lib/settings-storage";

interface FavouriteTopicsState {
  /** Favourite topic names by cluster id. */
  byCluster: Record<string, string[]>;
  toggle: (clusterId: string, topic: string) => void;
}

const NONE: string[] = [];

/** Topics the user starred, kept in settings.json so they survive restarts. */
export const useFavouriteTopics = create<FavouriteTopicsState>()(
  persist(
    (set) => ({
      byCluster: {},
      toggle: (clusterId, topic) =>
        set((s) => {
          const current = s.byCluster[clusterId] ?? NONE;
          const next = current.includes(topic) ? current.filter((t) => t !== topic) : [...current, topic];
          return { byCluster: { ...s.byCluster, [clusterId]: next } };
        }),
    }),
    {
      name: "kui.favouriteTopics",
      storage: settingsStorage(),
      partialize: (s) => ({ byCluster: s.byCluster }),
      // The file may be hand-edited: keep only lists of strings.
      merge: (persisted, current) => {
        const saved = (persisted as { byCluster?: unknown } | undefined)?.byCluster;
        if (typeof saved !== "object" || saved === null) return current;
        const byCluster: Record<string, string[]> = {};
        for (const [id, names] of Object.entries(saved)) {
          if (Array.isArray(names)) byCluster[id] = names.filter((n): n is string => typeof n === "string");
        }
        return { ...current, byCluster };
      },
    },
  ),
);

/** The cluster's favourite topic names; a stable empty list when there are none. */
export const useClusterFavourites = (clusterId: string) =>
  useFavouriteTopics((s) => s.byCluster[clusterId] ?? NONE);
