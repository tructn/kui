import { useDateFormatter } from "@/app/stores/date-format-store";
import { Skeleton } from "@/components/ui/skeleton";

import { useGroupActivity } from "../queries";

interface GroupActivitySectionProps {
  clusterId: string;
  group: string;
}

/** Kafka stores no group creator, only record times in `__consumer_offsets`. */
export function GroupActivitySection({ clusterId, group }: GroupActivitySectionProps) {
  const { formatDateTime } = useDateFormatter();
  const activity = useGroupActivity(clusterId, group);

  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">Activity</h3>
      <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Last commit</dt>
        <dd>{activity.isPending ? <Skeleton className="h-4 w-40" /> : time(activity.data?.lastCommitMs, formatDateTime)}</dd>
        <dt className="text-muted-foreground">Oldest record</dt>
        <dd>{activity.isPending ? <Skeleton className="h-4 w-40" /> : time(activity.data?.firstSeenMs, formatDateTime)}</dd>
      </dl>
      {activity.isError && (
        <p className="text-xs text-muted-foreground">Could not read __consumer_offsets, so times are unavailable.</p>
      )}
    </section>
  );
}

function time(epochMs: number | null | undefined, formatDateTime: (epochMs: number) => string): string {
  return epochMs == null ? "—" : formatDateTime(epochMs);
}
