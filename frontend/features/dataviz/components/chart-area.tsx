import { useMemo, useState } from "react";

import { ErrorState } from "@/components/query-states";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { icons } from "@/lib/icons";

import { pickLoadingPhrase } from "../loading-phrases";
import type { View } from "../options";
import { plotTable, type Plot } from "../plot";
import type { useChartData } from "../queries";
import { chartConflict, chartType, legendPosition, missingPart, xHeader, type ChartSpec } from "../spec";
import { DataTable } from "./data-table";
import { DataVizChart } from "./dataviz-chart";
import { ScanSummary } from "./scan-summary";

interface ChartAreaProps {
  spec: ChartSpec;
  chart: ReturnType<typeof useChartData>;
  plot: Plot | null;
  view: View;
  chartRef: React.Ref<HTMLDivElement>;
  onSelect: (index: number) => void;
  onCount: () => void;
}

/** What fills the page under the toolbar: the chart or its table, or a prompt to finish the shelves. */
export function ChartArea({ spec, chart, plot, view, chartRef, onSelect, onCount }: ChartAreaProps) {
  const missing = missingPart(spec);
  const conflict = chartConflict(spec);
  const table = useMemo(() => (plot ? plotTable(plot, xHeader(spec)) : null), [plot, spec]);

  if (missing) {
    return (
      <Card className="flex-1">
        <Empty>
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <icons.dataViz />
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
    <div className="flex min-h-80 flex-1 flex-col gap-2">
      {chart.error && <ErrorState error={chart.error} onRetry={() => chart.refetch()} />}
      <Card ref={chartRef} data-palette={spec.palette} className="relative min-h-0 flex-1">
        <CardContent className="min-h-0 flex-1">
          {plot && table && plot.points.length > 0 ? (
            view === "table" ? (
              <DataTable table={table} />
            ) : conflict ? (
              <p role="status" className="mx-auto max-w-md py-16 text-center text-sm text-muted-foreground">
                {conflict}
              </p>
            ) : (
              <DataVizChart
                plot={plot}
                type={chartType(spec)}
                stacked={spec.series !== null}
                legend={legendPosition(spec)}
                onSelect={onSelect}
              />
            )
          ) : (
            <p className="py-16 text-center text-sm text-muted-foreground">
              {chart.isFetching ? " " : chart.data ? "No messages matched." : " "}
            </p>
          )}
          {chart.isFetching && <AnalyzingOverlay />}
        </CardContent>
      </Card>
      {chart.data && <ScanSummary data={chart.data} spec={spec} />}
    </div>
  );
}

let lastPhrase: string | undefined;

function AnalyzingOverlay() {
  const [phrase] = useState(() => (lastPhrase = pickLoadingPhrase(lastPhrase)));
  return (
    <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-background/50">
      <span
        className="flex items-center gap-2 rounded-md border bg-popover px-3 py-1.5 text-sm shadow-sm"
        role="status"
      >
        <Spinner aria-hidden /> {phrase}
      </span>
    </div>
  );
}
