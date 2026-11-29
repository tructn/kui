import type { ReactNode } from "react";

import { ColumnFilterButton, type FilterOption } from "@/components/column-filter-button";
import { TableHead } from "@/components/ui/table";
import type { ColumnFiltering } from "@/hooks/use-column-filters";

import type { ExecutionSummary } from "../types";
import type { HistoryColumn } from "./history-filters";

interface FilterHeadProps {
  label: string;
  column: HistoryColumn;
  filtering: ColumnFiltering<ExecutionSummary, HistoryColumn>;
  options?: readonly FilterOption[];
  info?: ReactNode;
  className?: string;
}

/** A column header with a filter button. */
export function FilterHead({ label, column, filtering, options, info, className }: FilterHeadProps) {
  return (
    <TableHead className={className}>
      <span className="inline-flex items-center gap-1 align-middle">
        {label}
        {info}
        <ColumnFilterButton
          label={label}
          filter={filtering.filters[column]}
          onChange={(filter) => filtering.setFilter(column, filter)}
          options={options}
        />
      </span>
    </TableHead>
  );
}
