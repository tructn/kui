import { useMemo } from "react";

import { InfoTip } from "@/components/info-tip";
import { SortableTableHead } from "@/components/sortable-table-head";
import { TableFrame } from "@/components/table-frame";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableHead, TableHeader, TableRow, TableStateRow } from "@/components/ui/table";
import { useColumnResize } from "@/hooks/use-column-resize";
import { usePagination } from "@/hooks/use-pagination";
import { useRowNavigation } from "@/hooks/use-row-navigation";
import { useSort, type SortColumns } from "@/hooks/use-sort";
import { useViewSearch } from "@/hooks/use-view-state";
import { icons } from "@/lib/icons";

import type { Action, RunStatus } from "../types";
import { ActionRow } from "./action-row";

type ActionColumn = "name" | "topic" | "function" | "processed" | "failed";

interface ActionsTableProps {
  clusterId: string;
  actions: Action[];
  statusOf: (id: string) => RunStatus | undefined;
  onOpen: (action: Action) => void;
}

/** The saved Actions with a filter box, sortable columns and paging. */
export function ActionsTable({ clusterId, actions, statusOf, onOpen }: ActionsTableProps) {
  const [searchInput, search, setSearchInput] = useViewSearch("actions.search");
  const visible = useMemo(() => {
    const needle = search.toLowerCase();
    return actions.filter((a) =>
      [a.name, a.source.topic, a.executor.functionName].some((field) => field.toLowerCase().includes(needle)),
    );
  }, [actions, search]);
  const columns = useMemo<SortColumns<Action, ActionColumn>>(
    () => ({
      name: (a) => a.name,
      topic: (a) => a.source.topic,
      function: (a) => a.executor.functionName,
      processed: (a) => statusOf(a.id)?.processed ?? 0,
      failed: (a) => statusOf(a.id)?.failed ?? 0,
    }),
    [statusOf],
  );
  const sorter = useSort("actions", visible, columns);
  const pager = usePagination(sorter.rows, `${search}|${sorter.key}`);
  const resize = useColumnResize("actions", 7, [clusterId]);
  const rowProps = useRowNavigation(pager.items.length);

  return (
    <>
      <div className="relative max-w-sm">
        <icons.search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder="Filter actions"
          aria-label="Filter actions by name, topic or function"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
      </div>
      <TableFrame pager={pager}>
        <Table resize={resize} aria-label="Actions. Use the arrow keys to move between rows and Enter to open one.">
          <TableHeader>
            <TableRow>
              <SortableTableHead column="name" sort={sorter.sort} onSort={sorter.toggle}>
                Action name
              </SortableTableHead>
              <TableHead className="w-32">Status</TableHead>
              <SortableTableHead column="topic" sort={sorter.sort} onSort={sorter.toggle}>
                Source topic
              </SortableTableHead>
              <SortableTableHead column="function" sort={sorter.sort} onSort={sorter.toggle}>
                Function
              </SortableTableHead>
              <SortableTableHead
                column="processed"
                sort={sorter.sort}
                onSort={sorter.toggle}
                align="right"
                className="w-32"
              >
                Processed
              </SortableTableHead>
              <SortableTableHead
                column="failed"
                sort={sorter.sort}
                onSort={sorter.toggle}
                align="right"
                className="w-28"
              >
                Failed
              </SortableTableHead>
              <TableHead pinnable={false} className="w-40">
                <div className="flex justify-end">
                  <InfoTip label="What Stream does">
                    Sends every message from the topic to your function as it arrives, until you stop.
                  </InfoTip>
                </div>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {pager.items.map((action, i) => (
              <ActionRow
                key={action.id}
                action={action}
                status={statusOf(action.id)}
                rowProps={rowProps(i, () => onOpen(action))}
              />
            ))}
            {visible.length === 0 && <TableStateRow colSpan={7}>No actions match “{search}”.</TableStateRow>}
          </TableBody>
        </Table>
      </TableFrame>
    </>
  );
}
