import { create } from "zustand";
import { persist } from "zustand/middleware";

import { settingsStorage } from "@/lib/settings-storage";

export const DEFAULT_REFRESH_SECONDS = 30;
export const MAX_REFRESH_SECONDS = 3600;

/** A stale or hand-edited value falls back to the default; 0 is valid and means never. */
export function normalizeRefreshSeconds(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_REFRESH_SECONDS;
  return Math.min(MAX_REFRESH_SECONDS, Math.max(0, Math.round(value)));
}

interface RefreshState {
  /** Seconds between automatic refreshes of live views; 0 turns auto refresh off completely. */
  intervalSeconds: number;
  setIntervalSeconds: (seconds: number) => void;
}

/** Settings → General: how often views with Live turned on refresh themselves. */
export const useRefresh = create<RefreshState>()(
  persist(
    (set) => ({
      intervalSeconds: DEFAULT_REFRESH_SECONDS,
      setIntervalSeconds: (seconds) => set({ intervalSeconds: normalizeRefreshSeconds(seconds) }),
    }),
    {
      name: "kui.refresh",
      storage: settingsStorage(),
      merge: (persisted, current) => ({
        ...current,
        intervalSeconds: normalizeRefreshSeconds((persisted as Partial<RefreshState> | undefined)?.intervalSeconds),
      }),
    },
  ),
);
