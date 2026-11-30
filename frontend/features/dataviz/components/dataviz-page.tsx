import { DndContext, DragOverlay } from "@dnd-kit/core";
import { useMemo, useRef, useState } from "react";

import { useClusterId } from "@/app/stores/navigation-store";
import { PageHeader } from "@/components/page-header";
import { QueryBar, useTopicFields } from "@/features/messages";
import { useUndoShortcuts } from "@/hooks/use-undo-shortcuts";

import { canExportImage } from "../chart-export";
import { drillFilter } from "../drill";
import { chartFields } from "../fields";
import type { View } from "../options";
import { toPlot } from "../plot";
import { useChartData } from "../queries";
import {
  COUNT_FIELD,
  dropField,
  missingPart,
  type ChartField,
  type Shelf,
} from "../spec";
import { useDraft } from "../spec-store";
import { useChartExport } from "../use-chart-export";
import { useFieldDrag } from "../use-field-drag";
import { ChartArea } from "./chart-area";
import { ChartOptionsPane } from "./chart-options-pane";
import { ChartToolbar } from "./chart-toolbar";
import { FieldsPane } from "./fields-pane";
import { DraggedField } from "./field-list";
import { HeaderActions } from "./header-actions";
import { Shelves } from "./shelves";

export function DataVizPage() {
  const clusterId = useClusterId();
  const draft = useDraft(clusterId);
  const { spec, update } = draft;
  const topicFields = useTopicFields(
    clusterId,
    spec.topic ?? "",
    spec.topic !== null
  );
  const { catalog } = topicFields;
  const fields = useMemo(() => chartFields(catalog), [catalog]);
  const kinds = useMemo(
    () => new Map(fields.map((f) => [f.path, f.kind])),
    [fields]
  );
  const chart = useChartData(clusterId, spec);
  const plot = useMemo(
    () => (chart.data ? toPlot(chart.data, spec) : null),
    [chart.data, spec]
  );
  const [view, setView] = useState<View>("chart");
  const [optionsOpen, setOptionsOpen] = useState(true);
  const chartRef = useRef<HTMLDivElement>(null);
  const exporter = useChartExport(plot, spec, chartRef);
  useUndoShortcuts(draft.undo, draft.redo);

  const add = (shelf: Shelf, field: ChartField) =>
    update((s) => dropField(s, shelf, field));
  const { dragging, contextProps } = useFieldDrag(add);

  /** A click on a bar, point or slice keeps only that group's messages. */
  function drillInto(index: number) {
    const group = plot?.groups[index] ?? null;
    update((s) => {
      const filter = drillFilter(s, group);
      return filter === null ? s : { ...s, filter };
    });
  }

  return (
    <>
      <PageHeader
        title="Data viz"
        description="Drag fields from a topic's messages onto the shelves to chart them"
        actions={
          <HeaderActions
            clusterId={clusterId}
            spec={spec}
            draft={draft}
            chart={chart}
            canExport={plot !== null}
            exporting={exporter.isPending}
            canExportImage={canExportImage(view, plot, spec)}
            onExport={(format) => void exporter.exportAs(format)}
          />
        }
      />
      <DndContext {...contextProps}>
        <div className="flex min-h-0 flex-1">
          <FieldsPane
            clusterId={clusterId}
            spec={spec}
            onChange={update}
            topicFields={topicFields}
            fields={fields}
            onAdd={add}
          />
          <section
            className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4"
            aria-label="Chart"
          >
            <Shelves
              spec={spec}
              onChange={update}
              kindOf={(path) => kinds.get(path)}
            />
            <QueryBar
              key={spec.topic ?? ""}
              query={spec.filter}
              onApply={(filter) => update((s) => ({ ...s, filter }))}
              getCatalog={() => catalog}
              disabled={!spec.topic}
            />
            <ChartToolbar
              spec={spec}
              onChange={update}
              view={view}
              onViewChange={setView}
              optionsOpen={optionsOpen}
              onToggleOptions={() => setOptionsOpen((o) => !o)}
            />
            <ChartArea
              spec={spec}
              chart={chart}
              plot={plot}
              view={view}
              chartRef={chartRef}
              onSelect={drillInto}
              onCount={() => add("y", COUNT_FIELD)}
            />
          </section>
          {optionsOpen && missingPart(spec) === null && (
            <ChartOptionsPane spec={spec} onChange={update} />
          )}
        </div>
        <DragOverlay dropAnimation={null}>
          {dragging && <DraggedField field={dragging} />}
        </DragOverlay>
      </DndContext>
    </>
  );
}
