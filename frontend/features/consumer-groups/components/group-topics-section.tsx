import { useNavigation } from "@/app/stores/navigation-store";
import { emptyText } from "@/components/query-states";
import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

import type { GroupDetail } from "../types";
import { ProgressLegend } from "./progress-bar";
import { ProgressSection } from "./progress-section";

interface GroupTopicsSectionProps {
  clusterId: string;
  group: string;
  detail: GroupDetail | undefined;
  status: { isPending: boolean; isError: boolean };
}

/** How far the group has read each topic it has committed offsets for. */
export function GroupTopicsSection({ clusterId, group, detail, status }: GroupTopicsSectionProps) {
  const navigate = useNavigation((s) => s.navigate);
  const topics = detail?.topics ?? [];

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Topics{detail && ` (${topics.length})`}</h3>
        <ProgressLegend />
      </div>
      {topics.length === 0 && (
        <p className="text-sm text-muted-foreground">{emptyText(status, "No committed offsets.")}</p>
      )}
      {topics.map((t) => (
        <ProgressSection
          key={t.topic}
          pinScope={[clusterId, group, t.topic]}
          title={t.topic}
          progress={t}
          offsets={detail?.offsets.filter((o) => o.topic === t.topic) ?? []}
          defaultOpen={topics.length === 1}
          extra={
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={`Open ${t.topic}`}
              onClick={() => navigate({ page: "topic", topic: t.topic })}
            >
              <icons.open />
            </Button>
          }
        />
      ))}
    </section>
  );
}
