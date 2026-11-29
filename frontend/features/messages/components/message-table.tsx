import { Fragment, type KeyboardEvent, type ReactNode } from "react";

import { useDateFormatter } from "@/app/stores/date-format-store";
import { PartitionLabel } from "@/components/partition-head";
import { SortableTableHead } from "@/components/sortable-table-head";
import { TableFrame } from "@/components/table-frame";
import { RowIconButton } from "@/components/row-icon-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow, TableStateRow } from "@/components/ui/table";
import { useColumnResize } from "@/hooks/use-column-resize";
import { usePagination, type Pager } from "@/hooks/use-pagination";
import { useRowNavigation } from "@/hooks/use-row-navigation";
import { useSort, type SortColumns } from "@/hooks/use-sort";
import { previewLine } from "@/lib/format";
import { icons } from "@/lib/icons";
import { rowStripe } from "@/lib/row-stripe";
import { cn } from "@/lib/utils";

import { countChecked, messageKey, setChecked } from "../message-selection";
import type { KafkaMessage, MessageRef } from "../types";
import { useRowExpansion } from "../use-row-expansion";
import { MessagePreviewRow } from "./message-preview-row";
import { NullValue } from "./null-value";

interface MessageTableProps {
  messages: KafkaMessage[];
  onSelect: (message: KafkaMessage) => void;
  emptyText: ReactNode;
  /** Fade rows in as they arrive (live mode). */
  animate?: boolean;
  /** Server-side paging; without it the table pages `messages` itself. */
  pager?: Pager<KafkaMessage>;
  /** Checked messages by `messageKey`; with `onCheckedChange`, rows get checkboxes. */
  checked?: ReadonlyMap<string, MessageRef>;
  onCheckedChange?: (checked: ReadonlyMap<string, MessageRef>) => void;
  /** The rows shown are stale while new ones load (a new filter or page). */
  loading?: boolean;
  /** A control in a first column; without it the column is left out. Rows carry `group/row` for hover styles. */
  rowAction?: (message: KafkaMessage) => ReactNode;
  /** Names the topic, so its pinned columns are its own (see `useColumnResize`). */
  pinScope: readonly string[];
}

type Column = "partition" | "offset" | "timestamp" | "key" | "value";

const COLUMNS: SortColumns<KafkaMessage, Column> = {
  partition: (m) => m.partition,
  offset: (m) => m.offset,
  timestamp: (m) => m.timestamp,
  key: (m) => m.key?.text,
  value: (m) => m.value?.text,
};

export function MessageTable({
  messages,
  onSelect,
  emptyText,
  animate,
  pager: serverPager,
  checked,
  onCheckedChange,
  loading = false,
  rowAction,
  pinScope,
}: MessageTableProps) {
  const { formatTimestamp } = useDateFormatter();
  // With server-side paging only the loaded page is here, so sorting reorders
  // that page; otherwise it sorts every message before paging.
  const sorter = useSort("messages", serverPager ? serverPager.items : messages, COLUMNS);
  const localPager = usePagination(sorter.rows, sorter.key, "messages");
  const pager = serverPager ?? localPager;
  const items = serverPager ? sorter.rows : localPager.items;
  const rowProps = useRowNavigation(items.length);
  const selectable = checked != null && onCheckedChange != null;
  // The actions column, the expand column, the checkbox column (when selectable) and the five data columns.
  const columnCount = 6 + (selectable ? 1 : 0) + (rowAction ? 1 : 0);
  // Separate saved widths per layout: the extra columns shift every other one.
  const resize = useColumnResize(
    `messages${rowAction ? "-action" : ""}-expand${selectable ? "-select" : ""}`,
    columnCount,
    pinScope
  );
  const pageChecked = selectable ? countChecked(checked, items) : 0;
  const allChecked = items.length > 0 && pageChecked === items.length;
  const toggle = (on: boolean, page: readonly KafkaMessage[]) => {
    if (checked) onCheckedChange?.(setChecked(checked, page, on));
  };

  const rows = useRowExpansion(items, messageKey);

  const head = (column: Column, label: ReactNode, className: string, align?: "right") => (
    <SortableTableHead
      column={column}
      sort={sorter.sort}
      onSort={sorter.toggle}
      align={align}
      className={className}
      title={serverPager ? "Sorts the messages on this page" : undefined}
    >
      {label}
    </SortableTableHead>
  );
  return (
    <TableFrame pager={pager} busy={loading || rows.pending}>
      <Table
        resize={resize}
        className="table-fixed"
        aria-label="Messages. Use the arrow keys to move between rows, Enter to open one, and Right or Left to expand or collapse it."
      >
        <TableHeader>
          <TableRow>
            {rowAction && (
              <TableHead pinnable={false} className="w-10 px-1">
                <span className="sr-only">Trigger</span>
              </TableHead>
            )}
            <TableHead pinnable={false} className="w-10 px-1 text-center">
              <RowIconButton
                disabled={items.length === 0 || rows.pending}
                aria-label={rows.anyExpanded ? "Collapse all rows" : "Expand all rows"}
                title={rows.anyExpanded ? "Collapse all rows" : "Expand all rows"}
                onClick={rows.toggleAll}
              >
                {rows.anyExpanded ? <icons.collapseAll /> : <icons.expandAll />}
              </RowIconButton>
            </TableHead>
            {selectable && (
              <TableHead pinnable={false} className="w-10 px-0">
                <Checkbox
                  className="mx-auto"
                  aria-label="Select all messages on this page"
                  disabled={items.length === 0}
                  checked={allChecked ? true : pageChecked > 0 ? "indeterminate" : false}
                  onCheckedChange={() => toggle(!allChecked, items)}
                />
              </TableHead>
            )}
            {head("partition", <PartitionLabel />, "w-12", "right")}
            {head("offset", "Offset", "w-24", "right")}
            {head("timestamp", "Timestamp", "w-52")}
            {head("key", "Key", "w-48")}
            {head("value", "Value", "")}
          </TableRow>
        </TableHeader>
        <TableBody className="font-mono text-code">
          {items.map((m, i) => {
            const key = messageKey(m);
            const row = rowProps(i, () => onSelect(m));
            const isChecked = checked?.has(key) ?? false;
            const open = rows.isOpen(key);
            // Preview rows sit between messages, so `even:` striping would drift; stripe by index instead.
            const stripe = rowStripe(i % 2 === 1);
            return (
              <Fragment key={key}>
                <TableRow
                  {...row}
                  onKeyDown={(event: KeyboardEvent<HTMLTableRowElement>) => {
                    if (
                      event.target === event.currentTarget &&
                      (event.key === "ArrowRight" || event.key === "ArrowLeft")
                    ) {
                      event.preventDefault();
                      rows.setOpen(key, event.key === "ArrowRight");
                    } else row.onKeyDown(event);
                  }}
                  data-state={isChecked ? "selected" : undefined}
                  className={cn(
                    "group/row",
                    row.className,
                    stripe,
                    open && "border-b-0",
                    animate && "animate-in duration-500 fade-in"
                  )}
                >
                  {rowAction && (
                    // Events from a portalled menu still bubble here through React: clicks shouldn't
                    // open the message, nor arrow keys move between or expand rows.
                    <TableCell
                      className="px-1 text-center"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      {rowAction(m)}
                    </TableCell>
                  )}
                  <TableCell className="px-1 text-center">
                    <RowIconButton
                      // Rows are reached with the arrow keys; Right / Left do the same as this button.
                      tabIndex={-1}
                      aria-expanded={open}
                      aria-label={open ? "Collapse message" : "Expand message"}
                      onClick={(event) => {
                        event.stopPropagation(); // don't also open the side panel
                        rows.setOpen(key, !open);
                      }}
                    >
                      <icons.chevronRight className={cn("transition-transform", open && "rotate-90")} />
                    </RowIconButton>
                  </TableCell>
                  {selectable && (
                    // Keep checkbox clicks from opening the message.
                    <TableCell className="px-0" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        className="mx-auto"
                        aria-label={`Select partition ${m.partition}, offset ${m.offset}`}
                        checked={isChecked}
                        onCheckedChange={(on) => toggle(on === true, [m])}
                      />
                    </TableCell>
                  )}
                  <TableCell className="text-right tabular-nums">{m.partition}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.offset}</TableCell>
                  <TableCell className="text-muted-foreground tabular-nums">{formatTimestamp(m.timestamp)}</TableCell>
                  <TableCell className="truncate">{m.key ? previewLine(m.key.text) : <NullValue />}</TableCell>
                  <TableCell className="truncate">{m.value ? previewLine(m.value.text) : <NullValue />}</TableCell>
                </TableRow>
                {open && <MessagePreviewRow message={m} colSpan={columnCount} />}
              </Fragment>
            );
          })}
          {messages.length === 0 && (
            <TableStateRow colSpan={columnCount} className="font-sans">
              {emptyText}
            </TableStateRow>
          )}
        </TableBody>
      </Table>
    </TableFrame>
  );
}
