import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { clusterKeys } from "@/features/clusters";

import { consumerGroupsApi } from "./api";

export const groupKeys = {
  all: (clusterId: string) => [...clusterKeys.scope(clusterId), "groups"] as const,
  lags: (clusterId: string) => [...groupKeys.all(clusterId), "$lags"] as const,
  detail: (clusterId: string, group: string) => [...groupKeys.all(clusterId), group] as const,
  activity: (clusterId: string, group: string) => [...groupKeys.all(clusterId), "$activity", group] as const,
  activities: (clusterId: string) => [...groupKeys.all(clusterId), "$activities"] as const,
  topic: (clusterId: string, topic: string) => [...groupKeys.all(clusterId), "$topic", topic] as const,
};

export function useConsumerGroups(clusterId: string) {
  return useQuery({
    queryKey: groupKeys.all(clusterId),
    queryFn: () => consumerGroupsApi.list(clusterId),
  });
}

/** Lag of every group; slower than the list, so pages show it when it arrives. */
export function useConsumerGroupLags(clusterId: string, options?: { refetchInterval?: number }) {
  return useQuery({
    queryKey: groupKeys.lags(clusterId),
    queryFn: () => consumerGroupsApi.lags(clusterId),
    refetchInterval: options?.refetchInterval,
  });
}

export function useConsumerGroup(clusterId: string, group: string | null) {
  return useQuery({
    queryKey: groupKeys.detail(clusterId, group ?? ""),
    queryFn: () => consumerGroupsApi.detail(clusterId, group!),
    enabled: group != null,
  });
}

/** Activity of every group from one `__consumer_offsets` scan; slow, so the table shows it when it arrives. */
export function useGroupActivities(clusterId: string) {
  return useQuery({
    queryKey: groupKeys.activities(clusterId),
    queryFn: () => consumerGroupsApi.activities(clusterId),
    retry: false,
  });
}

/** Scans `__consumer_offsets`, so it loads apart from the detail and fails quietly without read access. */
export function useGroupActivity(clusterId: string, group: string) {
  return useQuery({
    queryKey: groupKeys.activity(clusterId, group),
    queryFn: () => consumerGroupsApi.activity(clusterId, group),
    retry: false,
  });
}

export function useTopicConsumers(clusterId: string, topic: string) {
  return useQuery({
    queryKey: groupKeys.topic(clusterId, topic),
    queryFn: () => consumerGroupsApi.topicConsumers(clusterId, topic),
  });
}

export function useDeleteConsumerGroup(clusterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (group: string) => consumerGroupsApi.remove(clusterId, group),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: groupKeys.all(clusterId) }),
  });
}
