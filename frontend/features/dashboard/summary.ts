import type { Action, RunStatus } from "@/features/actions";
import type { ClusterOverview } from "@/features/brokers";
import type { GroupLag, GroupSummary } from "@/features/consumer-groups";
import type { TopicSummary } from "@/features/topics";

/** Rows each dashboard panel lists before pointing to its full page. */
export const PANEL_ROWS = 5;

export type Severity = "critical" | "warning";

/** Where an issue's "open" link goes; mirrors the pages the dashboard can open. */
export type IssueTarget =
  | { page: "brokers" }
  | { page: "topic"; topic: string }
  | { page: "consumer-groups" }
  | { page: "action"; actionId: string };

export interface Issue {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
  target: IssueTarget;
}

export interface DashboardData {
  overview: ClusterOverview | undefined;
  topics: TopicSummary[] | undefined;
  groups: GroupSummary[] | undefined;
  lags: GroupLag[] | undefined;
  actions: Action[] | undefined;
  statuses: RunStatus[] | undefined;
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Everything that needs a person's attention, worst first. Missing data reports nothing rather than guessing. */
export function findIssues(data: DashboardData): Issue[] {
  const issues: Issue[] = [];
  const { overview } = data;

  if (overview && overview.offlinePartitions > 0) {
    issues.push({
      id: "offline",
      severity: "critical",
      title: `${plural(overview.offlinePartitions, "partition")} offline`,
      detail: "No leader: these partitions can't be read or written until a replica returns.",
      target: { page: "brokers" },
    });
  }

  if (overview && overview.brokers.length === 0) {
    issues.push({
      id: "no-brokers",
      severity: "critical",
      title: "No brokers reported",
      detail: "The cluster metadata lists no brokers.",
      target: { page: "brokers" },
    });
  }

  for (const action of data.actions ?? []) {
    const status = data.statuses?.find((s) => s.actionId === action.id);
    if (status?.state.kind === "failed") {
      issues.push({
        id: `action-failed/${action.id}`,
        severity: "critical",
        title: `Action ${action.name} failed`,
        detail: status.state.message,
        target: { page: "action", actionId: action.id },
      });
    } else if (status && status.failed > 0) {
      issues.push({
        id: `action-errors/${action.id}`,
        severity: "warning",
        title: `Action ${action.name} has ${plural(status.failed, "failed message")}`,
        detail: `${status.processed} processed since it started.`,
        target: { page: "action", actionId: action.id },
      });
    }
  }

  for (const topic of data.topics ?? []) {
    if (topic.underReplicatedPartitions > 0) {
      issues.push({
        id: `under-replicated/${topic.name}`,
        severity: "warning",
        title: `${topic.name} is under-replicated`,
        detail: `${plural(topic.underReplicatedPartitions, "partition")} with replicas out of sync.`,
        target: { page: "topic", topic: topic.name },
      });
    }
  }

  for (const group of data.groups ?? []) {
    if (isRebalancing(group.state)) {
      issues.push({
        id: `rebalancing/${group.name}`,
        severity: "warning",
        title: `${group.name} is rebalancing`,
        detail: "Consumption pauses until partitions are reassigned.",
        target: { page: "consumer-groups" },
      });
    }
  }

  return issues.sort((a, b) => severityRank(a.severity) - severityRank(b.severity));
}

function severityRank(severity: Severity): number {
  switch (severity) {
    case "critical":
      return 0;
    case "warning":
      return 1;
  }
}

/** Classic groups rebalance; KIP-848 groups assign and reconcile. Matches `GroupStateBadge`. */
export function isRebalancing(state: string): boolean {
  return state.includes("Rebalance") || state === "Assigning" || state === "Reconciling";
}

export type GroupBucket = "stable" | "rebalancing" | "empty" | "other";

export const GROUP_BUCKETS: GroupBucket[] = ["stable", "rebalancing", "empty", "other"];

export function groupBucket(state: string): GroupBucket {
  if (state === "Stable") return "stable";
  if (isRebalancing(state)) return "rebalancing";
  if (state === "Empty") return "empty";
  return "other";
}

export function countGroupsByBucket(groups: GroupSummary[]): Record<GroupBucket, number> {
  const counts: Record<GroupBucket, number> = { stable: 0, rebalancing: 0, empty: 0, other: 0 };
  for (const group of groups) counts[groupBucket(group.state)]++;
  return counts;
}

/** User topics with the most messages; internal topics like `__consumer_offsets` would crowd them out. */
export function largestTopics(topics: TopicSummary[], limit = PANEL_ROWS): TopicSummary[] {
  return topics
    .filter((t) => !t.internal)
    .sort((a, b) => b.messageCount - a.messageCount || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export interface TopicTotals {
  userTopics: number;
  internalTopics: number;
  messages: number;
}

export function topicTotals(topics: TopicSummary[]): TopicTotals {
  let userTopics = 0;
  let messages = 0;
  for (const t of topics) {
    if (t.internal) continue;
    userTopics++;
    messages += t.messageCount;
  }
  return { userTopics, internalTopics: topics.length - userTopics, messages };
}

/** Groups furthest behind; a group whose offsets couldn't be read has no lag to rank. */
export function laggingGroups(lags: GroupLag[], limit = PANEL_ROWS): (GroupLag & { lag: number })[] {
  return lags
    .filter((g): g is GroupLag & { lag: number } => g.lag != null && g.lag > 0)
    .sort((a, b) => b.lag - a.lag || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function totalLag(lags: GroupLag[]): number {
  return lags.reduce((sum, g) => sum + (g.lag ?? 0), 0);
}

/** A value's share of the largest one, as a bar width in percent; never 0 for a non-zero value so it stays visible. */
export function barPercent(value: number, max: number): number {
  if (max <= 0 || value <= 0) return 0;
  return Math.max(2, (value / max) * 100);
}
