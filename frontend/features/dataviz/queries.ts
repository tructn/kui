import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";

import { clusterKeys } from "@/features/clusters";

import { dataVizApi } from "./api";
import { toRequest, type ChartSpec } from "./spec";
import type { ChartExport } from "./types";

/**
 * The chart for `spec`, read again whenever a shelf changes. Keyed by the spec rather than
 * the request, so a "last 24 hours" range is anchored at the moment it runs, not each render.
 */
export function useChartData(clusterId: string, spec: ChartSpec) {
  return useQuery({
    queryKey: [...clusterKeys.scope(clusterId), "dataviz", spec],
    queryFn: () => {
      const request = toRequest(spec, Date.now());
      if (!request) throw new Error("The chart is incomplete");
      return dataVizApi.chart(clusterId, request);
    },
    enabled: toRequest(spec, 0) !== null,
    // A full scan is costly: only re-read on a change or the refresh button.
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  });
}

/** Saves the chart's image or data to a file the user picks; resolves to its path, or null if they cancel. */
export function useExportChart() {
  return useMutation({ mutationFn: (chartExport: ChartExport) => dataVizApi.exportChart(chartExport) });
}
