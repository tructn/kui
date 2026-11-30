import { useState } from "react";

import { useIsFetching, useQueryClient } from "@tanstack/react-query";

import { useClusterId } from "@/app/stores/navigation-store";
import { useRefresh } from "@/app/stores/refresh-store";
import { PageHeader } from "@/components/page-header";
import { StatCard } from "@/components/stat-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useRunningActionCount } from "@/features/actions";
import { clusterKeys } from "@/features/clusters";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { findIssues, topicTotals, totalLag } from "../summary";
import { useDashboardData, useLiveRefresh, useRefreshing } from "../use-dashboard-data";
import { ActionsPanel, GenerationPanel } from "./activity-panels";
import { BrokersPanel, GroupsPanel, LagPanel, TopicsPanel } from "./cluster-panels";
import { IssuesPanel } from "./issues-panel";
import { CARD_SKELETON } from "./panel";

/** The page a cluster opens on: its health, data, consumers and KUI's own work, each linking to its page. */
export function DashboardPage() {
  const clusterId = useClusterId();
  const queryClient = useQueryClient();
  const queries = useDashboardData(clusterId);
  const [live, setLive] = useState(false);
  const intervalSeconds = useRefresh((s) => s.intervalSeconds);
  const autoRefreshOff = intervalSeconds <= 0;
  useLiveRefresh(clusterId, live);
  const runningActions = useRunningActionCount(clusterId);
  const fetching = useIsFetching({ queryKey: clusterKeys.scope(clusterId) }) > 0;
  const { overview, topics, groups, lags, actions, statuses } = queries;

  const issues = findIssues({
    overview: overview.data,
    topics: topics.data,
    groups: groups.data,
    lags: lags.data,
    actions: actions.data,
    statuses: statuses.data,
  });
  const loading = overview.isPending || topics.isPending || groups.isPending;
  const totals = topics.data ? topicTotals(topics.data) : null;

  // A stat's value until its query arrives: pulsing while it loads, a dash if it failed.
  const pending = (query: { isPending: boolean }) =>
    query.isPending ? <Skeleton role="status" aria-label="Loading" className={cn("h-8 w-16", CARD_SKELETON)} /> : "—";
  const refreshing = {
    overview: useRefreshing(overview),
    topics: useRefreshing(topics),
    groups: useRefreshing(groups),
    lags: useRefreshing(lags),
    actions: useRefreshing(actions),
  };

  return (
    <>
      <PageHeader
        title="Dashboard"
        description="Everything happening on this cluster at a glance"
        actions={
          <div className="flex items-center gap-3">
            <label
              htmlFor="dashboard-live"
              className="flex items-center gap-2 text-xs font-medium text-muted-foreground"
              title={
                autoRefreshOff
                  ? "Auto refresh is off in Settings → General"
                  : `Refresh every ${intervalSeconds} seconds`
              }
            >
              Live
              <Switch
                id="dashboard-live"
                size="sm"
                checked={live && !autoRefreshOff}
                disabled={autoRefreshOff}
                onCheckedChange={setLive}
              />
            </label>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh"
              onClick={() => queryClient.invalidateQueries({ queryKey: clusterKeys.scope(clusterId) })}
            >
              <icons.refresh className={fetching ? "animate-spin" : undefined} />
            </Button>
          </div>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <IssuesPanel issues={issues} loading={loading} />

        <div className="grid grid-cols-2 gap-4 md:grid-cols-4 xl:grid-cols-7">
          <StatCard
            label="Brokers"
            busy={refreshing.overview}
            value={overview.data ? overview.data.brokers.length : pending(overview)}
          />
          <StatCard
            label="Topics"
            busy={refreshing.topics}
            info={totals ? `${totals.internalTopics} internal topics are not counted.` : undefined}
            value={totals ? formatNumber(totals.userTopics) : pending(topics)}
          />
          <StatCard
            label="Partitions"
            busy={refreshing.overview}
            value={overview.data ? formatNumber(overview.data.partitionCount) : pending(overview)}
          />
          <StatCard
            label="Messages"
            busy={refreshing.topics}
            info="Messages on the brokers across user topics: each partition's end offset minus its start."
            value={totals ? formatNumber(totals.messages) : pending(topics)}
          />
          <StatCard
            label="Consumer groups"
            busy={refreshing.groups}
            value={groups.data ? formatNumber(groups.data.length) : pending(groups)}
          />
          <StatCard
            label="Total lag"
            busy={refreshing.lags}
            info="Messages written but not yet read, summed over every consumer group."
            value={lags.data ? formatNumber(totalLag(lags.data)) : pending(lags)}
            warning={(lags.data ? totalLag(lags.data) : 0) > 0}
          />
          <StatCard
            label="Actions running"
            busy={refreshing.actions}
            value={actions.data ? `${runningActions} / ${actions.data.length}` : pending(actions)}
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <GenerationPanel clusterId={clusterId} />
          <TopicsPanel queries={queries} />
          <LagPanel queries={queries} liveSeconds={live && !autoRefreshOff ? intervalSeconds : null} />
          <GroupsPanel queries={queries} />
          <ActionsPanel queries={queries} />
          <BrokersPanel queries={queries} />
        </div>
      </div>
    </>
  );
}
