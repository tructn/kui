import { keepPreviousData, queryOptions, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";

import { clusterKeys } from "@/features/clusters";
import { retryWithDelays } from "@/lib/retry";

import { actionsApi } from "./api";
import { isActive } from "./draft";
import type { Action, FunctionState, RunStatus } from "./types";

/** How often running Actions refresh their status and history. */
const LIVE_INTERVAL = 1000;

export const actionKeys = {
  all: (clusterId: string) => [...clusterKeys.scope(clusterId), "actions"] as const,
  statuses: (clusterId: string) => [...actionKeys.all(clusterId), "$statuses"] as const,
  // Run logs live outside the cluster scope: refreshing a cluster doesn't touch them.
  history: (actionId: string) => ["actions", actionId, "history"] as const,
  execution: (actionId: string, executionId: number) => ["actions", actionId, "execution", executionId] as const,
  endpoints: ["actions", "endpoint"] as const,
  send: ["actions", "send"] as const,
  // Machine-local, like run logs: not part of the cluster scope.
  project: (actionId: string) => ["actions", actionId, "project"] as const,
  functionOutput: (actionId: string) => ["actions", actionId, "function"] as const,
  strays: ["actions", "strays"] as const,
};

/** One message, picked in the message table, on its way to an Action's target. */
export interface SendRequest {
  action: Action;
  partition: number;
  offset: number;
}

export function useActions(clusterId: string) {
  return useQuery({ queryKey: actionKeys.all(clusterId), queryFn: () => actionsApi.list(clusterId) });
}

/** The Actions that read `topic`, which are the ones its messages can be sent to. */
export function useTopicActions(clusterId: string, topic: string): Action[] {
  const actions = useActions(clusterId);
  return (actions.data ?? []).filter((a) => a.source.topic === topic);
}

/**
 * Sends one message under `actionKeys.send`, so `SendResultSheet` follows it from anywhere. The Action
 * shows as running while it waits, so its status and history refresh when it's done.
 */
export function useSendToAction(clusterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: actionKeys.send,
    mutationFn: ({ action, partition, offset }: SendRequest) => actionsApi.sendOne(action.id, partition, offset),
    onSettled: (_detail, _error, { action }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: actionKeys.statuses(clusterId) }),
        queryClient.invalidateQueries({ queryKey: actionKeys.history(action.id) }),
      ]),
  });
}

/** Whether the Action's function is running, for the controls that send it a message. */
export function useFunctionRunning(actionId: string): boolean {
  const output = useFunctionOutput(actionId);
  return output.data?.state.kind === "running";
}

/** Polls while any Action is between Start and stopped, then goes quiet. */
export function useActionStatuses(clusterId: string | null) {
  return useQuery({
    queryKey: actionKeys.statuses(clusterId ?? ""),
    queryFn: () => actionsApi.statuses(clusterId ?? ""),
    enabled: clusterId != null,
    refetchInterval: (query) => (anyActive(query.state.data) ? LIVE_INTERVAL : false),
  });
}

/** For the sidebar's "running" dot: an Action runs while its consumer or its function does. */
export function useRunningActionCount(clusterId: string | null): number {
  const statuses = useActionStatuses(clusterId);
  const actions = useQuery({
    queryKey: actionKeys.all(clusterId ?? ""),
    queryFn: () => actionsApi.list(clusterId ?? ""),
    enabled: clusterId != null,
  });
  const functionStates = useQueries({
    queries: (actions.data ?? []).map((a) => functionOutputOptions(a.id)),
    combine: (results) => results.map((r) => r.data?.state),
  });
  const consumerRunning = (statuses.data ?? []).filter((s) => isActive(s.state)).map((s) => s.actionId);
  const functionRunning = (actions.data ?? []).filter((_, i) => isFunctionActive(functionStates[i]));
  return new Set([...consumerRunning, ...functionRunning.map((a) => a.id)]).size;
}

function anyActive(statuses: RunStatus[] | undefined): boolean {
  return (statuses ?? []).some((s) => isActive(s.state));
}

export function useActionHistory(actionId: string | null, live: boolean) {
  return useQuery({
    queryKey: actionKeys.history(actionId ?? ""),
    queryFn: () => actionsApi.history(actionId ?? ""),
    enabled: actionId != null,
    refetchInterval: live ? LIVE_INTERVAL : false,
  });
}

export function useExecution(actionId: string, executionId: number | null) {
  return useQuery({
    queryKey: actionKeys.execution(actionId, executionId ?? -1),
    queryFn: () => actionsApi.execution(actionId, executionId ?? -1),
    enabled: executionId != null,
    // A finished execution never changes.
    staleTime: Infinity,
    // While a running action follows its newest execution, the old one stays up until the new one loads.
    placeholderData: keepPreviousData,
  });
}

/**
 * Refetches the Actions, their statuses, run history and endpoint checks, for a Lambda runtime that came up
 * after they loaded. A mutation only for its `isPending`: statuses poll while running, so `isFetching` would
 * spin the button all the time.
 */
export function useRefreshActions(clusterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: actionKeys.all(clusterId) }),
        queryClient.invalidateQueries({ queryKey: actionKeys.endpoints }),
        queryClient.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0] === "actions" && queryKey[2] === "history" }),
      ]),
  });
}

export function useSaveAction(clusterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (action: Action) => actionsApi.save(action),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: actionKeys.all(clusterId) }),
  });
}

export function useDeleteAction(clusterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: actionsApi.remove,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: actionKeys.all(clusterId) }),
  });
}

export function useImportActions(clusterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => actionsApi.import(clusterId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: actionKeys.all(clusterId) }),
  });
}

export function useExportActions(clusterId: string) {
  return useMutation({ mutationFn: (actionIds: string[]) => actionsApi.export(clusterId, actionIds) });
}

/** Start and Stop both refresh the statuses, which turns polling on or off. */
export function useStartAction(clusterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: actionsApi.start,
    onSettled: () => queryClient.invalidateQueries({ queryKey: actionKeys.statuses(clusterId) }),
  });
}

export function useStopAction(clusterId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: actionsApi.stop,
    onSettled: () => queryClient.invalidateQueries({ queryKey: actionKeys.statuses(clusterId) }),
  });
}

/** The folder linked to a saved Action; `null` skips the read for one that isn't saved yet. */
export function useFunctionProject(actionId: string | null) {
  return useQuery({
    queryKey: actionKeys.project(actionId ?? ""),
    queryFn: () => actionsApi.project(actionId ?? ""),
    enabled: actionId != null,
  });
}

export function usePickFolder() {
  return useMutation({ mutationFn: actionsApi.pickFolder });
}

export function useLinkPickedFolder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ actionId, dir }: { actionId: string; dir: string }) => actionsApi.linkPicked(actionId, dir),
    onSuccess: (_, { actionId }) => queryClient.invalidateQueries({ queryKey: actionKeys.project(actionId) }),
  });
}

export function useSetHandler() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ actionId, handler }: { actionId: string; handler: string }) =>
      actionsApi.setHandler(actionId, handler),
    onSuccess: (project, { actionId }) => queryClient.setQueryData(actionKeys.project(actionId), project),
  });
}

/** Writes the Action's runtime address into the folder's IDE launch settings. */
export function useSetUpFunction() {
  return useMutation({ mutationFn: actionsApi.setUpFunction });
}

/** Polls while the function runs, then goes quiet. */
function functionOutputOptions(actionId: string) {
  return queryOptions({
    queryKey: actionKeys.functionOutput(actionId),
    queryFn: () => actionsApi.functionOutput(actionId),
    refetchInterval: (query) => (isFunctionActive(query.state.data?.state) ? LIVE_INTERVAL : false),
  });
}

const STRAY_INTERVAL = 10_000;

/** Function processes left running outside KUI; they keep taking events and memory until stopped. */
export function useStrayFunctions() {
  return useQuery({
    queryKey: actionKeys.strays,
    queryFn: actionsApi.strayFunctions,
    refetchInterval: STRAY_INTERVAL,
  });
}

export function useStopStrayFunction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: actionsApi.stopStrayFunction,
    onSettled: () => queryClient.invalidateQueries({ queryKey: actionKeys.strays }),
  });
}

export function useFunctionOutput(actionId: string) {
  return useQuery(functionOutputOptions(actionId));
}

export function isFunctionActive(state: FunctionState | undefined): boolean {
  return state?.kind === "running" || state?.kind === "stopping";
}

export function useStartFunction(actionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => actionsApi.startFunction(actionId),
    onSuccess: (output) => queryClient.setQueryData(actionKeys.functionOutput(actionId), output),
  });
}

export function useStopFunction(actionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => actionsApi.stopFunction(actionId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: actionKeys.functionOutput(actionId) }),
  });
}

/** Gaps between tries at the target: a function that just launched needs a moment before its runtime API answers. */
const TARGET_RETRY_DELAYS_MS = [500, 1000, 1500, 2000, 3000, 3000];

const joinGroupWhenReady = (actionId: string) =>
  retryWithDelays(() => actionsApi.start(actionId), TARGET_RETRY_DELAYS_MS);

/**
 * Brings the Action fully up: launches the function, then joins the consumer group so messages reach it.
 * Starting the function alone leaves nothing consuming the topic.
 */
export function useStartLambda(clusterId: string, actionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const output = await actionsApi.startFunction(actionId);
      queryClient.setQueryData(actionKeys.functionOutput(actionId), output);
      try {
        await joinGroupWhenReady(actionId);
      } catch (error) {
        await actionsApi.stopFunction(actionId);
        throw error;
      }
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: actionKeys.statuses(clusterId) });
      queryClient.invalidateQueries({ queryKey: actionKeys.functionOutput(actionId) });
    },
  });
}

/** Leaves the consumer group first so no new message starts, then stops the function. */
export function useStopLambda(clusterId: string, actionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      await actionsApi.stop(actionId);
      await actionsApi.stopFunction(actionId);
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: actionKeys.statuses(clusterId) });
      queryClient.invalidateQueries({ queryKey: actionKeys.functionOutput(actionId) });
    },
  });
}

export function useClearHistory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: actionsApi.clearHistory,
    onSuccess: (_, actionId) => queryClient.invalidateQueries({ queryKey: actionKeys.history(actionId) }),
  });
}
