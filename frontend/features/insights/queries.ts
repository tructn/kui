import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { clusterKeys } from "@/features/clusters";

import { insightsApi } from "./api";
import { toRequest, type ChartSpec } from "./spec";

/**
 * The chart for `spec`, read again whenever a shelf changes. Keyed by the spec rather than
 * the request, so a "last 24 hours" range is anchored at the moment it runs, not each render.
 */
export function useChartData(clusterId: string, spec: ChartSpec) {
  return useQuery({
    queryKey: [...clusterKeys.scope(clusterId), "insights", spec],
    queryFn: () => {
      const request = toRequest(spec, Date.now());
      if (!request) throw new Error("The chart is incomplete");
      return insightsApi.chart(clusterId, request);
    },
    enabled: toRequest(spec, 0) !== null,
    // A full scan is costly: only re-read on a change or the refresh button.
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
}
