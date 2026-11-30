import { useClusterId, useNavigation } from "@/app/stores/navigation-store";
import { CopyButton } from "@/components/copy-button";
import { PageHeader } from "@/components/page-header";
import { emptyText, ErrorState } from "@/components/query-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SendResultSheet, SendToActionButton, useTopicActions } from "@/features/actions";
import { TopicConsumers } from "@/features/consumer-groups";
import { GenerateDialog } from "@/features/generator";
import { MessageBrowser, ProduceDialog, useLoadedMessages } from "@/features/messages";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";

import { useClusterFavourites, useFavouriteTopics } from "../favourites-store";
import { useTopic, useTopics } from "../queries";
import type { Partition, TopicConfigEntry } from "../types";
import { ConfigsTable } from "./configs-table";
import { DeleteTopicButton } from "./delete-topic-button";
import { PartitionsTable } from "./partitions-table";

// Stable empty lists, so the tables' memoised sorting doesn't rerun every render.
const NO_PARTITIONS: Partition[] = [];
const NO_CONFIGS: TopicConfigEntry[] = [];

/** One topic: messages, partitions and configuration in tabs. */
export function TopicPage({ topic }: { topic: string }) {
  const clusterId = useClusterId();
  const navigate = useNavigation((s) => s.navigate);
  const detail = useTopic(clusterId, topic);
  const topics = useTopics(clusterId);
  const loadedMessages = useLoadedMessages(clusterId, topic);
  const topicActions = useTopicActions(clusterId, topic);
  const backToList = () => navigate({ page: "topics" });
  const favourite = useClusterFavourites(clusterId).includes(topic);
  const toggleFavourite = useFavouriteTopics((s) => s.toggle);

  const partitionIds = detail.data?.partitions.map((p) => p.id) ?? [];
  const copyTargets = (topics.data ?? [])
    .filter((t) => !t.internal)
    .map((t) => ({ name: t.name, partitions: t.partitions }));
  const messageCount = detail.data?.partitions.reduce(
    (sum, p) => sum + p.high - p.low,
    0,
  );
  // Platform topics (__consumer_offsets, _connect-configs, …) are read-only.
  const internal = detail.data?.internal ?? false;

  return (
    <>
      <PageHeader
        crumbs={[{ label: "Topics", onSelect: backToList }]}
        title={
          <span className="flex items-center gap-2">
            <span className="font-mono">{topic}</span>
            <CopyButton value={topic} label="Copy topic name" />
            <Button
              variant="ghost"
              size="icon-xs"
              aria-label={favourite ? "Remove from favourites" : "Add to favourites"}
              aria-pressed={favourite}
              className={favourite ? "text-amber-500" : "text-muted-foreground"}
              onClick={() => toggleFavourite(clusterId, topic)}
            >
              <icons.favourite className={favourite ? "fill-current" : undefined} />
            </Button>
            {internal && (
              <Badge
                variant="outline"
                title="Used by Kafka or a tool around it; KUI never writes to or deletes it"
              >
                internal · read-only
              </Badge>
            )}
          </span>
        }
        description={
          detail.data &&
          `${partitionIds.length} partitions · ${formatNumber(messageCount ?? 0)} messages`
        }
        actions={
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Refresh"
              onClick={() => detail.refetch()}
            >
              <icons.refresh
                className={detail.isFetching ? "animate-spin" : undefined}
              />
            </Button>
            {detail.data && !internal && (
              <>
                <DeleteTopicButton
                  clusterId={clusterId}
                  topic={topic}
                  onDeleted={backToList}
                />
                <GenerateDialog
                  clusterId={clusterId}
                  topic={topic}
                  partitions={partitionIds}
                  getSamples={loadedMessages}
                />
                <ProduceDialog
                  clusterId={clusterId}
                  topic={topic}
                  partitions={partitionIds}
                />
              </>
            )}
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col p-4">
        {/* Tabs and tables show straight away, empty until their data loads. */}
        <Tabs defaultValue="messages" className="min-h-0 flex-1">
          <TabsList>
            <TabsTrigger value="messages">Messages</TabsTrigger>
            <TabsTrigger value="consumers">Consumers</TabsTrigger>
            <TabsTrigger value="partitions">Partitions</TabsTrigger>
            <TabsTrigger value="configuration">Configuration</TabsTrigger>
          </TabsList>
          <TabsContent value="messages" className="flex min-h-0 flex-col">
            <MessageBrowser
              clusterId={clusterId}
              topic={topic}
              partitions={partitionIds}
              copyTargets={copyTargets}
              readOnly={internal}
              // The trigger column appears only once an Action reads this topic.
              rowAction={
                topicActions.length > 0
                  ? (m) => <SendToActionButton clusterId={clusterId} actions={topicActions} message={m} />
                  : undefined
              }
              messageAction={
                topicActions.length > 0
                  ? (m) => (
                      <SendToActionButton clusterId={clusterId} actions={topicActions} message={m} variant="panel" />
                    )
                  : undefined
              }
            />
            <SendResultSheet clusterId={clusterId} />
          </TabsContent>
          <TabsContent value="consumers" className="flex min-h-0 flex-col">
            <TopicConsumers clusterId={clusterId} topic={topic} />
          </TabsContent>
          <TabsContent value="partitions" className="flex min-h-0 flex-col">
            {detail.error && (
              <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
            )}
            <PartitionsTable
              pinScope={[clusterId, topic]}
              partitions={detail.data?.partitions ?? NO_PARTITIONS}
              emptyText={detail.data ? undefined : emptyText(detail, "")}
            />
          </TabsContent>
          <TabsContent
            value="configuration"
            className="flex min-h-0 flex-col"
          >
            {detail.error && (
              <ErrorState error={detail.error} onRetry={() => detail.refetch()} />
            )}
            <ConfigsTable
              pinScope={[clusterId, topic]}
              configs={detail.data?.configs ?? NO_CONFIGS}
              emptyText={detail.data ? undefined : emptyText(detail, "")}
            />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
}
