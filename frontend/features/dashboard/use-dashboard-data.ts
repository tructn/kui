import { useActions, useActionStatuses } from "@/features/actions";
import { useClusterOverview } from "@/features/brokers";
import { useConsumerGroupLags, useConsumerGroups } from "@/features/consumer-groups";
import { useTopics } from "@/features/topics";
import { useIsSlow } from "@/hooks/use-is-slow";

/** Lag moves while consumers run, so it refreshes on its own; the rest refreshes with the page's button. */
const LAG_INTERVAL = 30_000;

/** A quick refetch, like most of the lag polls, ends before a spinner would only flicker. */
const REFRESH_SPINNER_DELAY = 300;

/** True while a tile that already shows data waits on a refetch; first loads show skeletons instead. */
export function useRefreshing(query: { isFetching: boolean; isPending: boolean }) {
  return useIsSlow(query.isFetching && !query.isPending, REFRESH_SPINNER_DELAY);
}

/**
 * Every query the dashboard reads. They share keys with each feature's own page, so the pages open from cache
 * after the dashboard has loaded.
 */
export function useDashboardData(clusterId: string) {
  return {
    overview: useClusterOverview(clusterId),
    topics: useTopics(clusterId),
    groups: useConsumerGroups(clusterId),
    lags: useConsumerGroupLags(clusterId, { refetchInterval: LAG_INTERVAL }),
    actions: useActions(clusterId),
    statuses: useActionStatuses(clusterId),
  };
}

export type DashboardQueries = ReturnType<typeof useDashboardData>;
