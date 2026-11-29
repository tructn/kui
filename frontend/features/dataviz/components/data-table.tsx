import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNumber } from "@/lib/format";

import type { PlotTable } from "../plot";

/** Rows drawn; a topic of unique values can make thousands of groups, and the table is for reading. */
export const MAX_TABLE_ROWS = 500;

/** The numbers behind the chart, exactly as plotted. */
export function DataTable({ table }: { table: PlotTable }) {
  const shown = table.rows.slice(0, MAX_TABLE_ROWS);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-auto">
      <Table>
        <TableHeader>
          <TableRow>
            {table.columns.map((column, i) => (
              <TableHead key={i} className={i === 0 ? undefined : "text-right"}>
                {column}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {shown.map((row, r) => (
            <TableRow key={r}>
              {row.map((value, c) =>
                c === 0 ? (
                  <TableCell key={c} className="max-w-80 truncate font-mono text-xs" title={String(value)}>
                    {value}
                  </TableCell>
                ) : (
                  <TableCell key={c} className="text-right tabular-nums">
                    {typeof value === "number" ? formatNumber(value) : "—"}
                  </TableCell>
                ),
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {table.rows.length > shown.length && (
        <p className="px-2 pb-2 text-xs text-muted-foreground">
          Showing the first {formatNumber(shown.length)} of {formatNumber(table.rows.length)} rows. Export the data to see
          them all.
        </p>
      )}
    </div>
  );
}
