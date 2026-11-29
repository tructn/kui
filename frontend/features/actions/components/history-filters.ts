import type { FilterOption } from "@/components/column-filter-button";
import type { FilterColumns } from "@/lib/column-filter";
import type { ExecutionStatus, ExecutionSummary } from "../types";
import { EXECUTION_LABELS } from "./status-badges";

export type HistoryColumn = "started" | "message" | "key" | "status";

/** Rebuilt when the date format changes, so the Started filter matches the text on screen. */
export const historyFilters = (
  formatTimestamp: (epochMs: number | null) => string,
): FilterColumns<ExecutionSummary, HistoryColumn> => ({
  started: (row) => formatTimestamp(row.startedAt),
  message: (row) => `${row.partition}@${row.offset}`,
  key: (row) => row.key ?? "",
  status: (row) => row.status,
});

export const STATUS_OPTIONS: FilterOption[] = (Object.keys(EXECUTION_LABELS) as ExecutionStatus[]).map((status) => ({
  value: status,
  label: EXECUTION_LABELS[status],
}));
