import { useNavigation } from "@/app/stores/navigation-store";
import { useServerMask } from "@/app/stores/privacy-store";
import { GroupStateBadge } from "@/features/consumer-groups";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";
import { maskAddress, maskPort } from "@/lib/mask";
import { cn } from "@/lib/utils";

import {
  barPercent,
  countGroupsByBucket,
  GROUP_BUCKETS,
  type GroupBucket,
  groupBucket,
  laggingGroups,
  largestTopics,
  PANEL_ROWS,
} from "../summary";
import { type DashboardQueries, useRefreshing } from "../use-dashboard-data";
import { BarRow, Panel, PanelEmpty, PanelStatus } from "./panel";

type Props = { queries: DashboardQueries };

export function TopicsPanel({ queries: { topics } }: Props) {
  const navigate = useNavigation((s) => s.navigate);
  const rows = largestTopics(topics.data ?? []);
  const max = rows[0]?.messageCount ?? 0;

  return (
    <Panel
      title="Largest topics"
      busy={useRefreshing(topics)}
      icon={icons.topic}
      description="By messages on the brokers"
      onViewAll={() => navigate({ page: "topics" })}
    >
      {rows.map((t) => (
        <BarRow
          key={t.name}
          label={t.name}
          value={formatNumber(t.messageCount)}
          percent={barPercent(t.messageCount, max)}
          trailing={<span className="text-xs text-muted-foreground">{t.partitions}p</span>}
          onSelect={() => navigate({ page: "topic", topic: t.name })}
        />
      ))}
      {rows.length === 0 && <PanelStatus query={topics} empty="No topics yet." />}
    </Panel>
  );
}

/** `liveSeconds` is the auto refresh interval while Live is on, otherwise null. */
export function LagPanel({ queries: { lags }, liveSeconds }: Props & { liveSeconds: number | null }) {
  const navigate = useNavigation((s) => s.navigate);
  const rows = laggingGroups(lags.data ?? []);
  const max = rows[0]?.lag ?? 0;

  return (
    <Panel
      title="Consumer lag"
      busy={useRefreshing(lags)}
      icon={icons.consumerGroup}
      description={liveSeconds == null ? "Groups furthest behind" : `Groups furthest behind, refreshed every ${liveSeconds} s`}
      onViewAll={() => navigate({ page: "consumer-groups" })}
    >
      {rows.map((g) => (
        <BarRow
          key={g.name}
          label={g.name}
          value={formatNumber(g.lag)}
          percent={barPercent(g.lag, max)}
          tone="warning"
          onSelect={() => navigate({ page: "consumer-groups" })}
        />
      ))}
      {rows.length === 0 && (
        <PanelStatus query={lags} empty="Every group is caught up." />
      )}
    </Panel>
  );
}

const BUCKET_LABEL: Record<GroupBucket, string> = {
  stable: "Stable",
  rebalancing: "Rebalancing",
  empty: "Empty",
  other: "Other",
};

const BUCKET_COLOR: Record<GroupBucket, string> = {
  stable: "bg-emerald-500",
  rebalancing: "bg-amber-500",
  empty: "bg-muted-foreground/40",
  other: "bg-muted-foreground/20",
};


export function GroupsPanel({ queries: { groups } }: Props) {
  const navigate = useNavigation((s) => s.navigate);
  const all = groups.data ?? [];
  const counts = countGroupsByBucket(all);
  // Active groups first: they are the ones doing work right now.
  const listed = all
    .filter((g) => groupBucket(g.state) !== "empty")
    .sort((a, b) => b.members - a.members || a.name.localeCompare(b.name))
    .slice(0, PANEL_ROWS);

  return (
    <Panel
      title="Consumer groups"
      busy={useRefreshing(groups)}
      icon={icons.consumerGroup}
      description={all.length ? `${formatNumber(all.length)} groups` : undefined}
      onViewAll={() => navigate({ page: "consumer-groups" })}
    >
      {all.length > 0 ? (
        <>
          <div
            className="mx-2 flex h-2 overflow-hidden rounded-full bg-muted"
            role="img"
            aria-label={GROUP_BUCKETS.map((b) => `${counts[b]} ${BUCKET_LABEL[b].toLowerCase()}`).join(", ")}
          >
            {GROUP_BUCKETS.map((b) =>
              counts[b] ? (
                <span key={b} className={BUCKET_COLOR[b]} style={{ width: `${(counts[b] / all.length) * 100}%` }} />
              ) : null,
            )}
          </div>
          <dl className="mx-2 mb-1 grid grid-cols-4 gap-2 pt-1">
            {GROUP_BUCKETS.map((b) => (
              <div key={b}>
                <dt className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span aria-hidden className={cn("size-2 rounded-full", BUCKET_COLOR[b])} />
                  {BUCKET_LABEL[b]}
                </dt>
                <dd className="font-mono text-sm tabular-nums">{formatNumber(counts[b])}</dd>
              </div>
            ))}
          </dl>
          {listed.map((g) => (
            <button
              key={g.name}
              type="button"
              onClick={() => navigate({ page: "consumer-groups" })}
              className="flex cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1 text-left outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <span className="min-w-0 truncate font-mono text-xs">{g.name}</span>
              <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                {g.members} {g.members === 1 ? "member" : "members"}
                <GroupStateBadge state={g.state} />
              </span>
            </button>
          ))}
        </>
      ) : (
        <PanelStatus query={groups} empty="No consumer groups." />
      )}
    </Panel>
  );
}

export function BrokersPanel({ queries: { overview } }: Props) {
  const navigate = useNavigation((s) => s.navigate);
  const maskServers = useServerMask();
  const brokers = overview.data?.brokers ?? [];
  const max = Math.max(0, ...brokers.map((b) => b.leaderPartitions));

  return (
    <Panel
      title="Brokers"
      busy={useRefreshing(overview)}
      icon={icons.broker}
      description="Leader partitions per broker"
      onViewAll={() => navigate({ page: "brokers" })}
    >
      {brokers.slice(0, PANEL_ROWS).map((b) => (
        <BarRow
          key={b.id}
          label={`#${b.id} ${maskAddress(b.host, maskServers)}:${maskPort(b.port, maskServers)}`}
          value={formatNumber(b.leaderPartitions)}
          percent={barPercent(b.leaderPartitions, max)}
          trailing={
            <span className="text-xs text-muted-foreground">{formatNumber(b.replicaPartitions)} replicas</span>
          }
        />
      ))}
      {brokers.length > PANEL_ROWS && (
        <PanelEmpty>and {brokers.length - PANEL_ROWS} more</PanelEmpty>
      )}
      {brokers.length === 0 && <PanelStatus query={overview} empty="No brokers reported." />}
    </Panel>
  );
}
