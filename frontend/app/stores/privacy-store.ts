import { create } from "zustand";
import { persist } from "zustand/middleware";

import { newMaskSeed } from "@/lib/mask";
import { settingsStorage } from "@/lib/settings-storage";

interface Privacy {
  maskBootstrapServers: boolean;
  maskClusterNames: boolean;
}

interface PrivacyState extends Privacy {
  /** Picks the fakes. Not persisted, and rerolled on every toggle so each one shows new names. */
  serverSeed: number;
  nameSeed: number;
  update: (patch: Partial<Privacy>) => void;
}

/** Settings → General: hide cluster details so they stay out of screenshots and screen shares. */
export const usePrivacy = create<PrivacyState>()(
  persist(
    (set) => ({
      maskBootstrapServers: false,
      maskClusterNames: false,
      serverSeed: newMaskSeed(),
      nameSeed: newMaskSeed(),
      update: (patch) =>
        set({
          ...patch,
          ...("maskBootstrapServers" in patch && { serverSeed: newMaskSeed() }),
          ...("maskClusterNames" in patch && { nameSeed: newMaskSeed() }),
        }),
    }),
    {
      name: "kui.privacy",
      storage: settingsStorage(),
      partialize: ({ maskBootstrapServers, maskClusterNames }) => ({ maskBootstrapServers, maskClusterNames }),
    },
  ),
);

/** The seed to mask bootstrap servers with, or null when they are shown. */
export const useServerMask = () => usePrivacy((s) => (s.maskBootstrapServers ? s.serverSeed : null));

/** The seed to mask cluster names with, or null when they are shown. */
export const useNameMask = () => usePrivacy((s) => (s.maskClusterNames ? s.nameSeed : null));
