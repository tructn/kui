import { HugeiconsIcon } from "@hugeicons/react";
import { useDeferredValue, useMemo, useState, type ReactNode } from "react";

import { emptyText, ErrorState } from "@/components/query-states";
import { ShortcutHint } from "@/components/shortcut-hint";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useTablePrefs } from "@/app/stores/table-store";
import type { Pager } from "@/hooks/use-pagination";
import { useShortcut } from "@/hooks/use-shortcut";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";

import { LIVE_LIMIT, useLiveTail } from "../live-tail";
import { useFieldCatalog } from "../query/use-field-catalog";
import { useBrowseMessages, useMessageSample } from "../queries";
import type { BrowseCursor, BrowseFilters, BrowsePage, CopyTarget, KafkaMessage, MessageRef } from "../types";
import { CopyMessageDialog } from "./copy-message-dialog";
import { ExportMessagesDialog } from "./export-messages-dialog";
import { MessageFilters } from "./message-filters";
import { MessageSheet } from "./message-sheet";
import { MessageTable } from "./message-table";
import { QueryBar } from "./query-bar";

interface MessageBrowserProps {
  clusterId: string;
  topic: string;
  partitions: number[];
  copyTargets: CopyTarget[];
  /** Hides copy: the topic is internal and must not be written to. */
  readOnly?: boolean;
  /** A per-row control, passed to the message table. */
  rowAction?: (message: KafkaMessage) => ReactNode;
  /** A control for the message open in the side panel. */
  messageAction?: (message: KafkaMessage) => ReactNode;
}

/** Filter toolbar + message table + detail sheet for one topic, with an optional live tail. */
export function MessageBrowser({
  clusterId,
  topic,
  partitions,
  copyTargets,
  readOnly = false,
  rowAction,
  messageAction,
}: MessageBrowserProps) {
  const [filters, setFilters] = useState<BrowseFilters>({
    topic,
    partition: null,
    from: "latest",
    value: null,
    query: null,
  });
  const pageSize = useTablePrefs((s) => s.messagePageSize);
  const setPageSize = useTablePrefs((s) => s.setMessagePageSize);
  // cursors[i] reads page i, so stepping back reuses the cursor that led to a page.
  const [cursors, setCursors] = useState<(BrowseCursor | null)[]>([null]);
  const page = cursors.length - 1;
  const [live, setLive] = useState(false);
  const [selected, setSelected] = useState<KafkaMessage | null>(null);
  // Checked rows for copying. Kept across pages and filters, like the topics list.
  const [checked, setChecked] = useState<ReadonlyMap<string, MessageRef>>(new Map());
  const request = { ...filters, pageSize, cursor: cursors[page] };
  const messages = useBrowseMessages(clusterId, request);
  const tail = useLiveTail(clusterId, topic, filters.partition, filters.query, live);

  // Query suggestions learn fields from recent messages plus whatever is on screen.
  const [sampling, setSampling] = useState(false);
  const sample = useMessageSample(clusterId, topic, sampling);
  const shown = messages.data?.messages;
  const sources = useMemo(
    () => [sample.data?.messages ?? [], shown ?? [], tail.messages],
    [sample.data, shown, tail.messages],
  );
  const getCatalog = useFieldCatalog(sources);
  const scanned = messages.data?.scanned ?? null;

  function toggleLive(on: boolean) {
    setLive(on);
    // Coming back from live mode: re-read so the table includes what just arrived.
    if (!on) messages.refetch();
  }
  useShortcut("l", () => toggleLive(!live));

  // A page of large payloads is a heavy render; deferring it keeps the busy overlay painted until the rows commit.
  const shownPage = useDeferredValue(messages.data);
  const rendering = shownPage !== messages.data;
  // While the next page loads, the old one is shown as a placeholder: its `next` is stale.
  const next = messages.isPlaceholderData || rendering ? null : (shownPage?.next ?? null);
  const pager = serverPager(shownPage ?? EMPTY_PAGE, page, pageSize, next !== null, {
    setPage: (to) => {
      if (to === page + 1 && next) setCursors([...cursors, next]);
      else if (to < page) setCursors(cursors.slice(0, to + 1));
    },
    setPageSize: (size) => {
      setPageSize(size);
      setCursors([null]);
    },
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-start gap-3">
        <QueryBar
          className="flex-1"
          query={filters.query}
          onApply={(query) => {
            setFilters((f) => ({ ...f, query }));
            setCursors([null]);
          }}
          getCatalog={getCatalog}
          onFocus={() => setSampling(true)}
          leading={
            <MessageFilters
              partitions={partitions}
              filters={filters}
              disabled={live}
              // New filters start again from the first page.
              onChange={(patch) => {
                setFilters((f) => ({ ...f, ...patch }));
                setCursors([null]);
              }}
            />
          }
        />
        {/* h-8 matches the one-line bar, so these stay centred on it when the editor expands. */}
        <div className="flex h-8 shrink-0 items-center gap-3">
          {live ? (
            <span data-testid="live-count" className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-emerald-500" />
              </span>
              {formatNumber(tail.received)} new
              {tail.received > LIVE_LIMIT && ` · showing last ${formatNumber(LIVE_LIMIT)}`}
            </span>
          ) : (
            messages.isFetching && <Spinner className="size-3.5 text-muted-foreground" />
          )}
          <ExportMessagesDialog
            clusterId={clusterId}
            request={request}
            pageCount={pager.items.length}
            selected={[...checked.values()]}
            disabled={live}
          />
          <div className="flex items-center gap-2">
            <Switch id="live-tail" checked={live} onCheckedChange={toggleLive} aria-keyshortcuts="L" />
            <Label htmlFor="live-tail">Live</Label>
            <ShortcutHint keys={["L"]} />
          </div>
        </div>
      </div>

      {filters.query && !live && scanned !== null && !messages.isPlaceholderData && (
        <p data-testid="search-status" className="-mt-1 px-1 text-xs text-muted-foreground">
          Searched {formatNumber(scanned)} {scanned === 1 ? "message" : "messages"} for this page
          {next && pager.items.length < pageSize && " · stopped early to stay responsive; the next page keeps searching"}
        </p>
      )}

      {checked.size > 0 && !live && (
        <div className="flex items-center gap-2 rounded-lg border bg-muted/50 px-3 py-1.5 text-sm">
          <span>
            <span className="font-medium tabular-nums">{checked.size}</span> selected
          </span>
          <Button variant="ghost" size="xs" onClick={() => setChecked(new Map())}>
            <HugeiconsIcon icon={icons.clear} /> Clear
          </Button>
          <div className="flex-1" />
          <CopyMessageDialog
            clusterId={clusterId}
            topic={topic}
            messages={[...checked.values()]}
            targets={copyTargets}
            onCopied={() => setChecked(new Map())}
          />
        </div>
      )}

      {live ? (
        <>
          {tail.error && <ErrorState error={tail.error} onRetry={() => toggleLive(false)} />}
          <MessageTable
            pinScope={[clusterId, topic]}
            messages={tail.messages}
            onSelect={setSelected}
            rowAction={rowAction}
            animate
            emptyText={
              filters.query
                ? "Waiting for new messages that match the filter…"
                : filters.partition == null
                ? "Waiting for new messages…"
                : `Waiting for new messages on partition ${filters.partition}…`
            }
          />
        </>
      ) : (
        <>
          {messages.error && <ErrorState error={messages.error} onRetry={() => messages.refetch()} />}
          {/* The table shows even before the first page arrives (or when it fails), just empty. */}
          <MessageTable
            pinScope={[clusterId, topic]}
            messages={pager.items}
            pager={pager}
            onSelect={setSelected}
            rowAction={rowAction}
            checked={readOnly ? undefined : checked}
            onCheckedChange={setChecked}
            // A filter scan or a big topic's first page can take a while; the overlay covers the wait.
            loading={messages.isPending || messages.isPlaceholderData || rendering}
            // The overlay's spinner already says it's loading.
            emptyText={messages.isPending && !messages.isError ? null : emptyText(
              messages,
              !filters.query
                ? "No messages in this range."
                : next
                  ? "No matches yet. The next page keeps searching."
                  : "No messages match the filter.",
            )}
          />
        </>
      )}
      <MessageSheet
        clusterId={clusterId}
        topic={topic}
        targets={copyTargets}
        readOnly={readOnly}
        message={selected}
        messageAction={messageAction}
        onClose={() => setSelected(null)}
      />
    </div>
  );
}

/** Stands in for the first page until it loads, so the table can render empty. */
const EMPTY_PAGE: BrowsePage = { messages: [], total: 0, next: null, scanned: null };

/** Adapts one server page to the table's pager; `page` is 0-based. */
function serverPager(
  data: BrowsePage,
  page: number,
  pageSize: number,
  hasNext: boolean,
  actions: Pick<Pager<KafkaMessage>, "setPage" | "setPageSize">,
): Pager<KafkaMessage> {
  const from = data.messages.length === 0 ? 0 : page * pageSize + 1;
  // Search pages can come back short, so there is no reliable total or position.
  if (data.scanned !== null) {
    const count = data.messages.length;
    return {
      items: data.messages,
      page,
      pageCount: page + (hasNext ? 2 : 1),
      from: count === 0 ? 0 : 1,
      to: count,
      total: count,
      pageSize,
      hasNext,
      unknownTotal: true,
      summary: count === 0 ? "No matches on this page" : `${formatNumber(count)} ${count === 1 ? "match" : "matches"}`,
      ...actions,
    };
  }
  return {
    items: data.messages,
    page,
    // The total is an upper bound on compacted topics, so never claim fewer pages than reached.
    pageCount: Math.max(page + 1, Math.ceil(data.total / pageSize)),
    from,
    to: from === 0 ? 0 : from + data.messages.length - 1,
    total: data.total,
    pageSize,
    hasNext,
    ...actions,
  };
}
