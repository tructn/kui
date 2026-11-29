import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useMemo, useState } from "react";

import { useClusterId } from "@/app/stores/navigation-store";
import { PageHeader } from "@/components/page-header";
import { ErrorState } from "@/components/query-states";
import { ResizableSidePane } from "@/components/resizable-side-pane";
import { SearchableSelect } from "@/components/searchable-select";
import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { QueryBar, useTopicFields } from "@/features/messages";
import { useTopics } from "@/features/topics";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { chartFields } from "../fields";
import { toPlot } from "../plot";
import { useChartData } from "../queries";
import {
  chartType,
  COUNT_FIELD,
  dropField,
  measureLabel,
  missingPart,
  type ChartField,
  type ChartSpec,
  type ChartType,
  type RangeChoice,
  type Shelf,
} from "../spec";
import { useDraft } from "../spec-store";
import type { ChartData } from "../types";
import { DraggedField, FieldList } from "./field-list";
import { InsightChart } from "./insight-chart";
import { InsightMenu } from "./insight-menu";
import { Shelves } from "./shelves";

const RANGES: { value: string; label: string; range: RangeChoice }[] = [
  { value: "latest:1000", label: "Latest 1,000 messages", range: { kind: "latest", limit: 1000 } },
  { value: "latest:10000", label: "Latest 10,000 messages", range: { kind: "latest", limit: 10_000 } },
  { value: "latest:100000", label: "Latest 100,000 messages", range: { kind: "latest", limit: 100_000 } },
  { value: "since:1", label: "Last hour", range: { kind: "since", hours: 1 } },
  { value: "since:24", label: "Last 24 hours", range: { kind: "since", hours: 24 } },
  { value: "since:168", label: "Last 7 days", range: { kind: "since", hours: 168 } },
  { value: "since:720", label: "Last 30 days", range: { kind: "since", hours: 720 } },
  { value: "all", label: "Whole topic", range: { kind: "all" } },
];

function rangeValue(range: RangeChoice): string {
  switch (range.kind) {
    case "latest":
      return `latest:${range.limit}`;
    case "since":
      return `since:${range.hours}`;
    case "all":
      return "all";
  }
}

const CHART_TYPES: { value: "auto" | ChartType; label: string; icon?: typeof icons.chartBar }[] = [
  { value: "auto", label: "Auto" },
  { value: "bar", label: "Bar", icon: icons.chartBar },
  { value: "line", label: "Line", icon: icons.chartLine },
  { value: "area", label: "Area", icon: icons.chartArea },
  { value: "pie", label: "Pie", icon: icons.chartPie },
];

const TOPS = [5, 10, 20, 50, 100];

export function InsightsPage() {
  const clusterId = useClusterId();
  const draft = useDraft(clusterId);
  const { spec, update } = draft;
  const topics = useTopics(clusterId);
  const topicNames = useMemo(
    () => (topics.data ?? []).filter((t) => !t.internal).map((t) => t.name).sort(),
    [topics.data],
  );
  const { catalog, sample } = useTopicFields(clusterId, spec.topic ?? "", spec.topic !== null);
  const fields = useMemo(() => chartFields(catalog), [catalog]);
  const kinds = useMemo(() => new Map(fields.map((f) => [f.path, f.kind])), [fields]);
  const chart = useChartData(clusterId, spec);
  const [dragging, setDragging] = useState<ChartField | null>(null);
  const sensors = useSensors(
    // A few pixels of movement before dragging starts, so clicking the + menu never drags.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor),
  );

  const add = (shelf: Shelf, field: ChartField) => update((s) => dropField(s, shelf, field));

  function onDragStart(event: DragStartEvent) {
    setDragging(asField(event.active.data.current));
  }

  function onDragEnd(event: DragEndEvent) {
    setDragging(null);
    const field = asField(event.active.data.current);
    const shelf = event.over?.id;
    if (field && (shelf === "x" || shelf === "y" || shelf === "series")) add(shelf, field);
  }

  function pickTopic(topic: string) {
    // Fields differ between topics, so the shelves start over; the range and chart type stay.
    update((s) => ({ ...s, topic, filter: null, x: null, series: null, measures: [] }));
  }

  return (
    <>
      <PageHeader
        title="Insights"
        description="Drag fields from a topic's messages onto the shelves to chart them"
        actions={
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Read the topic again"
              disabled={!chart.data && !chart.isFetching}
              onClick={() => chart.refetch()}
            >
              <icons.refresh className={chart.isFetching ? "animate-spin" : undefined} />
            </Button>
            <InsightMenu
              clusterId={clusterId}
              spec={spec}
              savedId={draft.savedId}
              onOpen={draft.open}
              onNew={draft.startNew}
              onSaved={draft.markSaved}
            />
          </>
        }
      />
      <DndContext
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDragging(null)}
      >
        <div className="flex min-h-0 flex-1">
          <ResizableSidePane
            panelId="insights.fields"
            label="Fields"
            defaultWidth={256}
            minWidth={200}
            maxWidth={520}
            className="gap-3 p-3"
          >
            <div className="grid gap-1.5">
              <Label htmlFor="insights-topic" className="text-xs">Topic</Label>
              <SearchableSelect
                id="insights-topic"
                value={spec.topic ?? ""}
                options={topicNames}
                onChange={pickTopic}
                placeholder={topics.isPending ? "Loading topics…" : "Pick a topic"}
                searchLabel="Search topics"
                emptyText="No topic matches."
                className="font-mono"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="insights-range" className="text-xs">Messages</Label>
              <Select
                value={rangeValue(spec.range)}
                onValueChange={(v) => {
                  const range = RANGES.find((r) => r.value === v)?.range;
                  if (range) update((s) => ({ ...s, range }));
                }}
              >
                <SelectTrigger id="insights-range" size="sm" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RANGES.map((r) => (
                    <SelectItem key={r.value} value={r.value}>
                      {r.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {spec.topic ? (
              sample.isPending ? (
                <p className="flex items-center gap-2 px-1 text-xs text-muted-foreground">
                  <Spinner aria-hidden /> Learning fields…
                </p>
              ) : sample.error ? (
                <ErrorState error={sample.error} onRetry={() => sample.refetch()} />
              ) : (
                <>
                  <p className="px-1 text-[11px] text-muted-foreground">
                    Fields from the newest {formatNumber(catalog.sampled)} messages
                  </p>
                  <FieldList fields={fields} onAdd={add} />
                </>
              )
            ) : (
              <p className="px-1 text-xs text-muted-foreground">Pick a topic to see the fields in its messages.</p>
            )}
          </ResizableSidePane>

          <section className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4" aria-label="Chart">
            <Shelves spec={spec} onChange={update} kindOf={(path) => kinds.get(path)} />
            <QueryBar
              key={spec.topic ?? ""}
              query={spec.filter}
              onApply={(filter) => update((s) => ({ ...s, filter }))}
              getCatalog={() => catalog}
              disabled={!spec.topic}
            />
            <div className="flex flex-wrap items-center gap-3">
              <SegmentedControl
                label="Chart type"
                segments={CHART_TYPES.map((t) => ({
                  value: t.value,
                  label: t.icon ? (
                    <>
                      <t.icon aria-hidden /> {t.label}
                    </>
                  ) : (
                    t.label
                  ),
                }))}
                value={spec.chart ?? "auto"}
                onChange={(v) => update((s) => ({ ...s, chart: v === "auto" ? null : v }))}
              />
              {spec.x && !spec.x.bucket && (
                <div className="flex items-center gap-2">
                  <Label htmlFor="insights-top" className="text-xs text-muted-foreground">Show top</Label>
                  <Select value={String(spec.top)} onValueChange={(v) => update((s) => ({ ...s, top: Number(v) }))}>
                    <SelectTrigger id="insights-top" size="sm" className="w-20">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TOPS.map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {n}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <ChartArea spec={spec} chart={chart} onCount={() => add("y", COUNT_FIELD)} />
          </section>
        </div>
        <DragOverlay dropAnimation={null}>{dragging && <DraggedField field={dragging} />}</DragOverlay>
      </DndContext>
    </>
  );
}

function asField(data: Record<string, unknown> | undefined): ChartField | null {
  const field = data?.field;
  if (typeof field !== "object" || field === null) return null;
  return "path" in field && "kind" in field ? (field as ChartField) : null;
}

interface ChartAreaProps {
  spec: ChartSpec;
  chart: ReturnType<typeof useChartData>;
  onCount: () => void;
}

function ChartArea({ spec, chart, onCount }: ChartAreaProps) {
  const missing = missingPart(spec);
  const plot = useMemo(() => (chart.data ? toPlot(chart.data, spec) : null), [chart.data, spec]);

  if (missing) {
    return (
      <Card className="flex-1">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <icons.insights />
            </EmptyMedia>
            <EmptyTitle>Build a chart</EmptyTitle>
            <EmptyDescription>{missing}</EmptyDescription>
          </EmptyHeader>
          {spec.topic && (
            <Button variant="outline" size="sm" onClick={onCount}>
              <icons.counts /> Count messages
            </Button>
          )}
        </Empty>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      {chart.error && <ErrorState error={chart.error} onRetry={() => chart.refetch()} />}
      <Card className="relative">
        <CardContent>
          {plot && plot.points.length > 0 ? (
            <InsightChart plot={plot} type={chartType(spec)} stacked={spec.series !== null} />
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {chart.isFetching ? "Analyzing messages…" : chart.data ? "No messages matched." : " "}
            </p>
          )}
          {chart.isFetching && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/50">
              <span className="flex items-center gap-2 rounded-md border bg-popover px-3 py-1.5 text-sm shadow-sm" role="status">
                <Spinner aria-hidden /> Analyzing messages…
              </span>
            </div>
          )}
        </CardContent>
      </Card>
      {chart.data && <ScanSummary data={chart.data} spec={spec} />}
    </div>
  );
}

/** How much of the topic the chart stands for, and which numbers were missing. */
function ScanSummary({ data, spec }: { data: ChartData; spec: ChartSpec }) {
  const read = `Read ${formatNumber(data.scanned)} messages`;
  const kept = spec.filter ? `, ${formatNumber(data.matched)} matched the filter` : "";
  const stopped =
    data.stop === "limit"
      ? "Stopped at the message limit; pick a larger range for more."
      : data.stop === "time"
        ? "Stopped after 20 seconds, so this is a partial chart; narrow the range or filter for a complete one."
        : null;
  const gaps = spec.measures.flatMap((m, i) =>
    m.aggregate !== "count" && (data.missing[i] ?? 0) > 0
      ? [`${formatNumber(data.missing[i])} had no number for ${measureLabel(m)}`]
      : [],
  );

  return (
    <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
      <p>
        {read}
        {kept}.
        {gaps.length > 0 && ` ${gaps.join("; ")}.`}
      </p>
      {stopped && (
        <p className={cn("flex items-center gap-1.5", data.stop === "time" && "text-foreground")}>
          <icons.warning aria-hidden className="size-3.5 shrink-0" /> {stopped}
        </p>
      )}
    </div>
  );
}
