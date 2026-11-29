import { useMemo } from "react";
import { create } from "zustand";
import { persist } from "zustand/middleware";

import {
  DEFAULT_DATE_FORMAT,
  DEFAULT_TIME_ZONE,
  isTimeZone,
  isValidDateFormat,
  type DateFormat,
  type TimeZone,
} from "@/lib/date-format";
import { formatDateTime, formatTimestamp } from "@/lib/format";
import { settingsStorage } from "@/lib/settings-storage";

interface DateFormatState extends DateFormat {
  setPattern: (pattern: string) => void;
  setTimeZone: (timeZone: TimeZone) => void;
}

/** Settings → General: how every date-time in the UI is written, and in which zone. */
export const useDateFormat = create<DateFormatState>()(
  persist(
    (set) => ({
      pattern: DEFAULT_DATE_FORMAT,
      timeZone: DEFAULT_TIME_ZONE,
      setPattern: (pattern) => set({ pattern: isValidDateFormat(pattern) ? pattern : DEFAULT_DATE_FORMAT }),
      setTimeZone: (timeZone) => set({ timeZone: isTimeZone(timeZone) ? timeZone : DEFAULT_TIME_ZONE }),
    }),
    {
      name: "kui.dateFormat",
      storage: settingsStorage(),
      partialize: ({ pattern, timeZone }) => ({ pattern, timeZone }),
    },
  ),
);

/** Time formatters bound to the saved format; the component redraws when it changes. */
export function useDateFormatter() {
  const pattern = useDateFormat((s) => s.pattern);
  const timeZone = useDateFormat((s) => s.timeZone);
  return useMemo(() => {
    const format = { pattern, timeZone };
    return {
      timeZone,
      formatTimestamp: (epochMs: number | null) => formatTimestamp(epochMs, format),
      formatDateTime: (epochMs: number) => formatDateTime(epochMs, format),
    };
  }, [pattern, timeZone]);
}
