import { useRef } from "react";
import { toast } from "sonner";

import { ErrorState } from "@/components/query-states";
import { ResizableSheetContent } from "@/components/resizable-sheet-content";
import { Sheet, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber } from "@/lib/format";

import { useConsumerGroup, useDeleteConsumerGroup } from "../queries";
import type { GroupDetail } from "../types";
import { DeleteGroupButton } from "./delete-group-button";
import { GroupActivitySection } from "./group-activity-section";
import { GroupStateBadge } from "./group-state-badge";
import { GroupTopicsSection } from "./group-topics-section";
import { MembersTable } from "./members-table";

interface GroupDetailSheetProps {
  clusterId: string;
  /** Group to show; null closes the sheet. */
  group: string | null;
  onClose: () => void;
}

export function GroupDetailSheet({ clusterId, group, onClose }: GroupDetailSheetProps) {
  const detail = useConsumerGroup(clusterId, group);
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <Sheet open={group != null} onOpenChange={(open) => !open && onClose()}>
      <ResizableSheetContent
        ref={contentRef}
        panelId="consumer-group"
        defaultWidth={768}
        // While the group loads its buttons are disabled, so focus would land on the colour legend's
        // info icon and pop its tooltip; Escape would then close only the tooltip. Focus the panel instead.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          contentRef.current?.focus();
        }}
      >
        <SheetHeader className="border-b">
          <SheetTitle className="font-mono">{group}</SheetTitle>
          <SheetDescription>How far the group has read each topic and partition</SheetDescription>
        </SheetHeader>
        <div className="flex flex-col gap-6 overflow-auto p-4">
          {detail.error && <ErrorState error={detail.error} onRetry={() => detail.refetch()} />}
          {group != null && (
            <GroupDetailBody
              clusterId={clusterId}
              name={group}
              detail={detail.data}
              status={detail}
              onDeleted={onClose}
            />
          )}
        </div>
      </ResizableSheetContent>
    </Sheet>
  );
}

/** The sheet's contents; sections render empty until `detail` loads. */
function GroupDetailBody({
  clusterId,
  name,
  detail,
  status,
  onDeleted,
}: {
  clusterId: string;
  name: string;
  detail: GroupDetail | undefined;
  /** The detail query, for the empty-section wording. */
  status: { isPending: boolean; isError: boolean };
  onDeleted: () => void;
}) {
  const deleteGroup = useDeleteConsumerGroup(clusterId);

  function handleDelete() {
    deleteGroup.mutate(name, {
      onSuccess: () => {
        toast.success(`Deleted ${name}`);
        onDeleted();
      },
      onError: (e) => toast.error(e.message),
    });
  }

  return (
    <>
      <div className="flex items-center gap-3">
        {detail ? (
          <GroupStateBadge state={detail.state} />
        ) : (
          status.isPending && <Skeleton className="h-5 w-16 rounded-full" />
        )}
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          Remaining
          {detail ? (
            <span className="font-mono text-foreground tabular-nums">{formatNumber(detail.totalLag)}</span>
          ) : status.isPending ? (
            <Skeleton className="h-4 w-10" />
          ) : (
            <span className="text-foreground">—</span>
          )}
        </div>
        <div className="flex-1" />
        <DeleteGroupButton name={name} disabled={!detail || detail.members.length > 0} onConfirm={handleDelete} />
      </div>

      <GroupActivitySection clusterId={clusterId} group={name} />
      <GroupTopicsSection clusterId={clusterId} group={name} detail={detail} status={status} />
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-medium">Members{detail && ` (${detail.members.length})`}</h3>
        <MembersTable clusterId={clusterId} group={name} members={detail?.members} status={status} />
      </section>
    </>
  );
}
