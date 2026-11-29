import type { FilterOption } from "@/components/column-filter-button";
import type { FilterColumns } from "@/lib/column-filter";
import { formatTimestamp } from "@/lib/format";

import type { ExecutionStatus, ExecutionSummary } from "../types";
import { EXECUTION_LABELS } from "./status-badges";

export type HistoryColumn = "started" | "message" | "key" | "status";

export const HISTORY_FILTERS: FilterColumns<ExecutionSummary, HistoryColumn> = {
  started: (row) => formatTimestamp(row.startedAt),
  message: (row) => `${row.partition}@${row.offset}`,
  key: (row) => row.key ?? "",
  status: (row) => row.status,
};

export const STATUS_OPTIONS: FilterOption[] = (Object.keys(EXECUTION_LABELS) as ExecutionStatus[]).map((status) => ({
  value: status,
  label: EXECUTION_LABELS[status],
}));
