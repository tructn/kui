import { describe, expect, test } from "bun:test";

import type { Action, RunStatus } from "@/features/actions";
import type { ClusterOverview } from "@/features/brokers";
import type { GroupLag, GroupSummary } from "@/features/consumer-groups";
import type { TopicSummary } from "@/features/topics";

import {
  barPercent,
  countGroupsByBucket,
  type DashboardData,
  findIssues,
  laggingGroups,
  largestTopics,
  topicTotals,
  totalLag,
} from "./summary";

const topic = (name: string, messageCount: number, extra: Partial<TopicSummary> = {}): TopicSummary => ({
  name,
  partitions: 3,
  replicationFactor: 1,
  internal: false,
  messageCount,
  underReplicatedPartitions: 0,
  ...extra,
});

const group = (name: string, state: string): GroupSummary => ({
  name,
  state,
  groupType: "Classic",
  protocol: "range",
  members: 1,
});

const lag = (name: string, value: number | null): GroupLag => ({ name, topics: [], lag: value });

const overview = (extra: Partial<ClusterOverview> = {}): ClusterOverview => ({
  brokers: [{ id: 1, host: "localhost", port: 9092, leaderPartitions: 3, replicaPartitions: 3 }],
  topicCount: 1,
  partitionCount: 3,
  underReplicatedPartitions: 0,
  offlinePartitions: 0,
  ...extra,
});

const action: Action = {
  id: "a1",
  name: "orders",
  clusterId: "c1",
  source: { topic: "orders", groupId: "kui-orders", startFrom: "latest" },
  executor: { kind: "localLambda", runtime: "sam", endpoint: "", functionName: "fn", timeoutSecs: 30, concurrency: 1 },
};

const status = (extra: Partial<RunStatus>): RunStatus => ({
  actionId: "a1",
  state: { kind: "running" },
  processed: 10,
  failed: 0,
  inFlight: 0,
  startedAt: 0,
  ...extra,
});

const empty: DashboardData = {
  overview: undefined,
  topics: undefined,
  groups: undefined,
  lags: undefined,
  actions: undefined,
  statuses: undefined,
};

describe("findIssues", () => {
  test("reports nothing for a healthy cluster or one still loading", () => {
    expect(findIssues(empty)).toEqual([]);
    expect(findIssues({ ...empty, overview: overview(), topics: [topic("a", 1)], groups: [group("g", "Stable")] })).toEqual([]);
  });

  test("lists critical issues before warnings", () => {
    const issues = findIssues({
      ...empty,
      overview: overview({ offlinePartitions: 2 }),
      topics: [topic("orders", 5, { underReplicatedPartitions: 1 })],
      groups: [group("billing", "PreparingRebalance")],
    });
    expect(issues.map((i) => [i.severity, i.id])).toEqual([
      ["critical", "offline"],
      ["warning", "under-replicated/orders"],
      ["warning", "rebalancing/billing"],
    ]);
  });

  test("flags failed Actions and Actions with failed messages", () => {
    const failed = findIssues({ ...empty, actions: [action], statuses: [status({ state: { kind: "failed", message: "boom" } })] });
    expect(failed).toMatchObject([{ severity: "critical", target: { page: "action", actionId: "a1" } }]);

    const erroring = findIssues({ ...empty, actions: [action], statuses: [status({ failed: 3 })] });
    expect(erroring).toMatchObject([{ severity: "warning", title: "Action orders has 3 failed messages" }]);
  });
});

test("largestTopics skips internal topics and ranks by message count", () => {
  const topics = [topic("small", 1), topic("__consumer_offsets", 999, { internal: true }), topic("big", 50), topic("mid", 10)];
  expect(largestTopics(topics, 2).map((t) => t.name)).toEqual(["big", "mid"]);
});

test("topicTotals counts messages of user topics only", () => {
  expect(topicTotals([topic("a", 5), topic("b", 7), topic("__x", 100, { internal: true })])).toEqual({
    userTopics: 2,
    internalTopics: 1,
    messages: 12,
  });
});

test("laggingGroups ignores caught-up and unreadable groups", () => {
  const lags = [lag("caught-up", 0), lag("unknown", null), lag("slow", 5), lag("slower", 50)];
  expect(laggingGroups(lags).map((g) => g.name)).toEqual(["slower", "slow"]);
  expect(totalLag(lags)).toBe(55);
});

test("countGroupsByBucket buckets classic and KIP-848 states", () => {
  const groups = [group("a", "Stable"), group("b", "Empty"), group("c", "Reconciling"), group("d", "Dead")];
  expect(countGroupsByBucket(groups)).toEqual({ stable: 1, rebalancing: 1, empty: 1, other: 1 });
});

test("barPercent keeps tiny non-zero values visible", () => {
  expect(barPercent(0, 10)).toBe(0);
  expect(barPercent(1, 0)).toBe(0);
  expect(barPercent(1, 1000)).toBe(2);
  expect(barPercent(5, 10)).toBe(50);
});
