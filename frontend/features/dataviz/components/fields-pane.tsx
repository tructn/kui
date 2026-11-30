import { useMemo } from "react";

import { ErrorState } from "@/components/query-states";
import { ResizableSidePane } from "@/components/resizable-side-pane";
import { SearchableSelect } from "@/components/searchable-select";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import type { useTopicFields } from "@/features/messages";
import { useTopics } from "@/features/topics";
import { formatNumber } from "@/lib/format";

import type { ListedField } from "../fields";
import { RANGES, rangeValue } from "../options";
import type { ChartField, ChartSpec, Shelf, UpdateSpec } from "../spec";
import { FieldList } from "./field-list";

interface FieldsPaneProps {
  clusterId: string;
  spec: ChartSpec;
  onChange: UpdateSpec;
  topicFields: ReturnType<typeof useTopicFields>;
  fields: ListedField[];
  onAdd: (shelf: Shelf, field: ChartField) => void;
}

/** The left pane: which topic and range to read, and the fields found in its messages. */
export function FieldsPane({ clusterId, spec, onChange, topicFields, fields, onAdd }: FieldsPaneProps) {
  const topics = useTopics(clusterId);
  const topicNames = useMemo(
    () =>
      (topics.data ?? [])
        .filter((t) => !t.internal)
        .map((t) => t.name)
        .sort(),
    [topics.data]
  );
  const { catalog, sample } = topicFields;
  const topicIsEmpty = topics.data?.find((t) => t.name === spec.topic)?.messageCount === 0;

  function pickTopic(topic: string) {
    // Fields differ between topics, so the shelves start over; the range and chart type stay.
    onChange((s) => ({ ...s, topic, filter: null, x: null, xMore: undefined, measures: [] }));
  }

  function pickRange(value: string) {
    const range = RANGES.find((r) => r.value === value)?.range;
    if (range) onChange((s) => ({ ...s, range }));
  }

  return (
    <ResizableSidePane
      panelId="dataviz.fields"
      label="Fields"
      defaultWidth={256}
      minWidth={200}
      maxWidth={520}
      className="gap-3 p-3"
    >
      <div className="grid gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <Label htmlFor="dataviz-topic" className="text-xs">
            Topic
          </Label>
          {topicIsEmpty && (
            <Badge className="bg-amber-500/15 text-amber-600 dark:text-amber-400">
              Empty
            </Badge>
          )}
        </div>
        <SearchableSelect
          id="dataviz-topic"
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
        <Label htmlFor="dataviz-range" className="text-xs">
          Messages
        </Label>
        <Select value={rangeValue(spec.range)} onValueChange={pickRange}>
          <SelectTrigger id="dataviz-range" size="sm" className="w-full">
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
      {spec.topic === null ? (
        <p className="px-1 text-xs text-muted-foreground">Pick a topic to see the fields in its messages.</p>
      ) : sample.isPending ? (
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
          <FieldList fields={fields} onAdd={onAdd} />
        </>
      )}
    </ResizableSidePane>
  );
}
