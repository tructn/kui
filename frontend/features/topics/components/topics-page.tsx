import { useMemo, useState } from "react";

import { useClusterId, useNavigation } from "@/app/stores/navigation-store";
import { PageHeader } from "@/components/page-header";
import { emptyText, ErrorState } from "@/components/query-states";
import { SortableTableHead } from "@/components/sortable-table-head";
import { TableFrame } from "@/components/table-frame";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableHead, TableHeader, TableRow, TableStateRow } from "@/components/ui/table";
import { useColumnResize } from "@/hooks/use-column-resize";
import { usePagination } from "@/hooks/use-pagination";
import { useRowNavigation } from "@/hooks/use-row-navigation";
import { useSort, type SortColumns } from "@/hooks/use-sort";
import { useViewSearch, useViewState } from "@/hooks/use-view-state";
import { icons } from "@/lib/icons";
import { nameFilter } from "@/lib/name-search";

import { useClusterFavourites, useFavouriteTopics } from "../favourites-store";
import { useTopics } from "../queries";
import type { TopicSummary } from "../types";
import { CreateTopicDialog } from "./create-topic-dialog";
import { DeleteTopicsDialog } from "./delete-topics-dialog";
import { TopicFilterBar } from "./topic-filter-bar";
import { TopicRow } from "./topic-row";
import { TopicSelectionBar } from "./topic-selection-bar";
import { useTopicSelection } from "./use-topic-selection";

const COLUMNS: SortColumns<TopicSummary, "name" | "partitions" | "replicas" | "messages"> = {
  name: (t) => t.name,
  partitions: (t) => t.partitions,
  replicas: (t) => t.replicationFactor,
  messages: (t) => t.messageCount,
};

export function TopicsPage() {
  const clusterId = useClusterId();
  const navigate = useNavigation((s) => s.navigate);
  const topics = useTopics(clusterId);
  const [searchInput, search, setSearchInput] = useViewSearch("topics.search");
  const [showInternal, setShowInternal] = useViewState("topics.showInternal", false);
  const [regex, setRegex] = useViewState("topics.searchRegex", false);
  const [favouritesOnly, setFavouritesOnly] = useViewState("topics.favouritesOnly", false);
  const favourites = useClusterFavourites(clusterId);
  const toggleFavourite = useFavouriteTopics((s) => s.toggle);

  // Compiled once per search, not once per topic.
  const filter = useMemo(() => nameFilter(search, regex), [search, regex]);
  const visible = useMemo(() => {
    const starred = new Set(favourites);
    return (topics.data ?? []).filter(
      (t) => (showInternal || !t.internal) && (!favouritesOnly || starred.has(t.name)) && filter.matches(t.name),
    );
  }, [topics.data, filter, showInternal, favouritesOnly, favourites]);
  const openTopic = (topic: string) => navigate({ page: "topic", topic });

  const sorter = useSort("topics", visible, COLUMNS);
  const pager = usePagination(sorter.rows, `${search}|${regex}|${showInternal}|${favouritesOnly}|${sorter.key}`);
  const resize = useColumnResize("topics", 6, [clusterId]);
  const rowProps = useRowNavigation(pager.items.length);
  const selection = useTopicSelection(visible, pager.items);
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <>
      <PageHeader
        title="Topics"
        description={topics.data ? `${visible.length} of ${topics.data.length} topics` : undefined}
        actions={
          <>
            <Button variant="ghost" size="icon-sm" aria-label="Refresh" onClick={() => topics.refetch()}>
              <icons.refresh className={topics.isFetching ? "animate-spin" : undefined} />
            </Button>
            <CreateTopicDialog clusterId={clusterId} onCreated={openTopic} />
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-4 p-4">
        <div className="flex items-center gap-4">
          <TopicFilterBar
            value={searchInput}
            onChange={setSearchInput}
            regex={regex}
            onRegexChange={setRegex}
            showInternal={showInternal}
            onShowInternalChange={setShowInternal}
            favouritesOnly={favouritesOnly}
            onFavouritesOnlyChange={setFavouritesOnly}
            error={filter.error}
          />
        </div>

        {selection.selected.length > 0 && (
          <TopicSelectionBar
            count={selection.selected.length}
            onClear={selection.clear}
            onDelete={() => setConfirmOpen(true)}
          />
        )}

        {topics.error && <ErrorState error={topics.error} onRetry={() => topics.refetch()} />}
        {/* The first load already shows "Loading…" in the empty table; this covers refreshes of shown rows. */}
        <TableFrame pager={pager} busy={topics.isFetching && !topics.isPending}>
          <Table resize={resize} aria-label="Topics. Use the arrow keys to move between rows and Enter to open one.">
            <TableHeader>
              <TableRow>
                <TableHead pinnable={false} className="w-10 px-0">
                  <Checkbox
                    className="mx-auto"
                    aria-label="Select all topics on this page"
                    disabled={!selection.pageState.selectable}
                    checked={selection.pageState.all ? true : selection.pageState.some ? "indeterminate" : false}
                    onCheckedChange={selection.togglePage}
                  />
                </TableHead>
                <SortableTableHead column="name" sort={sorter.sort} onSort={sorter.toggle}>
                  Name
                </SortableTableHead>
                <SortableTableHead
                  column="partitions"
                  sort={sorter.sort}
                  onSort={sorter.toggle}
                  align="right"
                  className="w-28"
                >
                  Partitions
                </SortableTableHead>
                <SortableTableHead
                  column="replicas"
                  sort={sorter.sort}
                  onSort={sorter.toggle}
                  align="right"
                  className="w-28"
                >
                  Replicas
                </SortableTableHead>
                <SortableTableHead
                  column="messages"
                  sort={sorter.sort}
                  onSort={sorter.toggle}
                  align="right"
                  className="w-36"
                >
                  Messages
                </SortableTableHead>
                <TableHead pinnable={false} className="w-20" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pager.items.map((t, i) => (
                <TopicRow
                  key={t.name}
                  clusterId={clusterId}
                  topic={t}
                  checked={selection.isChecked(t.name)}
                  onCheckedChange={(on) => selection.toggle(t.name, on)}
                  favourite={favourites.includes(t.name)}
                  onToggleFavourite={() => toggleFavourite(clusterId, t.name)}
                  rowProps={rowProps(i, () => openTopic(t.name))}
                />
              ))}
              {visible.length === 0 && (
                <TableStateRow colSpan={6}>{emptyText(topics, "No topics found.")}</TableStateRow>
              )}
            </TableBody>
          </Table>
        </TableFrame>
      </div>
      <DeleteTopicsDialog
        clusterId={clusterId}
        topics={selection.selected}
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        onDone={(failed) => {
          setConfirmOpen(false);
          selection.keepOnly(failed);
        }}
      />
    </>
  );
}
