import { createContext, useContext } from "react";

/** Whether containers show their size ("3 keys"). */
const ShowCounts = createContext(true);

export const ShowCountsProvider = ShowCounts.Provider;

export function useShowCounts(): boolean {
  return useContext(ShowCounts);
}
