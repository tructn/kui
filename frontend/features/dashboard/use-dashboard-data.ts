import { useEffect } from "react";

import { useQueryClient } from "@tanstack/react-query";

import { useRefresh } from "@/app/stores/refresh-store";
import { useActions, useActionStatuses } from "@/features/actions";
import { useClusterOverview } from "@/features/brokers";
import { useConsumerGroupLags, useConsumerGroups } from "@/features/consumer-groups";
import { clusterKeys } from "@/features/clusters";
import { useTopics } from "@/features/topics";
import { useIsSlow } from "@/hooks/use-is-slow";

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
    lags: useConsumerGroupLags(clusterId),
    actions: useActions(clusterId),
    statuses: useActionStatuses(clusterId),
  };
}

/**
 * While `live`, refetches the cluster's active queries every Settings → General interval.
 * An interval of 0 never refreshes.
 */
export function useLiveRefresh(clusterId: string, live: boolean) {
  const queryClient = useQueryClient();
  const seconds = useRefresh((s) => s.intervalSeconds);
  useEffect(() => {
    if (!live || seconds <= 0) return;
    const timer = setInterval(
      () => queryClient.invalidateQueries({ queryKey: clusterKeys.scope(clusterId) }),
      seconds * 1000,
    );
    return () => clearInterval(timer);
  }, [live, seconds, clusterId, queryClient]);
}

export type DashboardQueries = ReturnType<typeof useDashboardData>;
