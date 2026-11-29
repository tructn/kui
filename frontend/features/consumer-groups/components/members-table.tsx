import { emptyText } from "@/components/query-states";
import { SortableTableHead } from "@/components/sortable-table-head";
import { TableFrame } from "@/components/table-frame";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/components/ui/table";
import { useColumnResize } from "@/hooks/use-column-resize";
import { usePagination } from "@/hooks/use-pagination";
import { useSort, type SortColumns } from "@/hooks/use-sort";

import type { GroupMember } from "../types";

const MEMBER_COLUMNS: SortColumns<GroupMember, "clientId" | "host" | "assignment"> = {
  clientId: (m) => m.clientId,
  host: (m) => m.host,
  // By how many partitions the member holds.
  assignment: (m) => Object.values(m.assignment).reduce((n, partitions) => n + partitions.length, 0),
};

const NO_MEMBERS: GroupMember[] = [];

interface MembersTableProps {
  clusterId: string;
  group: string;
  /** Undefined until the group loads. */
  members: GroupMember[] | undefined;
  /** The detail query, for the empty-section wording. */
  status: { isPending: boolean; isError: boolean };
}

/** The group's active members and the partitions each holds. */
export function MembersTable({ clusterId, group, members, status }: MembersTableProps) {
  const sort = useSort("group-members", members ?? NO_MEMBERS, MEMBER_COLUMNS);
  const pager = usePagination(sort.rows, sort.key);
  const resize = useColumnResize("group-members", 3, [clusterId, group]);

  if (sort.rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{emptyText(status, "No active members.")}</p>;
  }
  return (
    <TableFrame pager={pager} fill={false}>
      <Table resize={resize}>
        <TableHeader>
          <TableRow>
            <SortableTableHead column="clientId" sort={sort.sort} onSort={sort.toggle}>
              Client ID
            </SortableTableHead>
            <SortableTableHead column="host" sort={sort.sort} onSort={sort.toggle}>
              Host
            </SortableTableHead>
            <SortableTableHead column="assignment" sort={sort.sort} onSort={sort.toggle}>
              Assignment
            </SortableTableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pager.items.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="font-mono text-code">{m.clientId}</TableCell>
              <TableCell className="font-mono text-code">{m.host}</TableCell>
              <TableCell className="flex flex-wrap gap-1">
                {Object.entries(m.assignment).map(([topic, partitions]) => (
                  <Badge key={topic} variant="outline" className="font-mono">
                    {topic} [{partitions.join(", ")}]
                  </Badge>
                ))}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </TableFrame>
  );
}
