import { create } from "zustand";

import type { ManualSetup } from "./types";

/** Outside the editor form, so the paste instructions stay up after a new Action's sheet closes. */
export const useManualSetup = create<{ manual: ManualSetup | null }>(() => ({ manual: null }));
