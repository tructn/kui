import { useMemo, useState } from "react";

import { useClusterId } from "@/app/stores/navigation-store";
import { PageHeader } from "@/components/page-header";
import { emptyText, ErrorState } from "@/components/query-states";
import { SortableTableHead } from "@/components/sortable-table-head";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TableFrame } from "@/components/table-frame";
import { Table, TableBody, TableCell, TableHeader, TableRow, TableStateRow } from "@/components/ui/table";
import { useColumnResize } from "@/hooks/use-column-resize";
import { usePagination } from "@/hooks/use-pagination";
import { useRowNavigation } from "@/hooks/use-row-navigation";
import { useSort, type SortColumns } from "@/hooks/use-sort";
import { useViewSearch } from "@/hooks/use-view-state";
import { icons } from "@/lib/icons";

import { useConsumerGroups } from "../queries";
import type { GroupSummary } from "../types";
import { GroupDetailSheet } from "./group-detail-sheet";
import { GroupStateBadge } from "./group-state-badge";

export function ConsumerGroupsPage() {
  const clusterId = useClusterId();
  const groups = useConsumerGroups(clusterId);
  const [searchInput, search, setSearchInput] = useViewSearch("consumer-groups.search");
  const [selected, setSelected] = useState<string | null>(null);

  const visible = useMemo(
    () => (groups.data ?? []).filter((g) => g.name.toLowerCase().includes(search.toLowerCase())),
    [groups.data, search]
  );
  // Lag, topics and commit times need an offset request per group or a `__consumer_offsets` scan,
  // so they live in the group's detail sheet instead of this table.
  const columns = useMemo<SortColumns<GroupSummary, "name" | "state" | "assignor" | "members">>(
    () => ({
      name: (g) => g.name,
      state: (g) => g.state,
      assignor: (g) => g.protocol || null,
      members: (g) => g.members,
    }),
    []
  );
  const sorter = useSort("consumer-groups", visible, columns);
  const pager = usePagination(sorter.rows, `${search}|${sorter.key}`);
  const resize = useColumnResize("consumer-groups", 4, [clusterId]);
  const rowProps = useRowNavigation(pager.items.length);

  return (
    <>
      <PageHeader
        title="Consumer groups"
        description={groups.data ? `${groups.data.length} groups` : undefined}
        actions={
          <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => groups.refetch()}>
            <icons.refresh className={groups.isFetching ? "animate-spin" : undefined} />
          </Button>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
        <div className="relative max-w-sm">
          <icons.search
            className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <Input
            className="pl-8"
            placeholder="Filter groups"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        {groups.error && <ErrorState error={groups.error} onRetry={() => groups.refetch()} />}
        <TableFrame pager={pager}>
          <Table resize={resize} aria-label="Consumer groups. Use the arrow keys to move between rows and Enter to open one.">
            <TableHeader>
              <TableRow>
                <SortableTableHead column="name" sort={sorter.sort} onSort={sorter.toggle}>
                  Group
                </SortableTableHead>
                <SortableTableHead column="state" sort={sorter.sort} onSort={sorter.toggle} className="w-44">
                  State
                </SortableTableHead>
                <SortableTableHead column="assignor" sort={sorter.sort} onSort={sorter.toggle} className="w-32">
                  Assignor
                </SortableTableHead>
                <SortableTableHead column="members" sort={sorter.sort} onSort={sorter.toggle} align="right" className="w-24">
                  Members
                </SortableTableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pager.items.map((g, i) => (
                <TableRow key={g.name} {...rowProps(i, () => setSelected(g.name))}>
                  <TableCell className="font-mono">{g.name}</TableCell>
                  <TableCell>
                    <GroupStateBadge state={g.state} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">{g.protocol || "—"}</TableCell>
                  <TableCell className="text-right font-mono tabular-nums">{g.members}</TableCell>
                </TableRow>
              ))}
              {visible.length === 0 && (
                <TableStateRow colSpan={4}>{emptyText(groups, "No consumer groups found.")}</TableStateRow>
              )}
            </TableBody>
          </Table>
        </TableFrame>
      </div>
      <GroupDetailSheet clusterId={clusterId} group={selected} onClose={() => setSelected(null)} />
    </>
  );
}
