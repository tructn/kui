import { create } from "zustand";

interface TestToolState {
  /** Endpoints of Test Tools the user has opened a .NET Action for; the status bar watches these. */
  endpoints: string[];
  watch: (endpoint: string) => void;
}

export const useTestTools = create<TestToolState>()((set) => ({
  endpoints: [],
  watch: (endpoint) =>
    set((s) => (s.endpoints.includes(endpoint) ? s : { endpoints: [...s.endpoints, endpoint] })),
}));
