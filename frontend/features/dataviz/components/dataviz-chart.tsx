import type { Plot } from "../plot";
import type { ChartType, LegendPosition } from "../spec";
import { AxisView } from "./charts/axis-view";
import { Numbers } from "./charts/numbers";
import { FunnelView } from "./charts/funnel-view";

interface DataVizChartProps {
  plot: Plot;
  type: ChartType | "number";
  legend: LegendPosition;
  /** A click on a bar, point or slice, as its index in `plot.points`. */
  onSelect: (index: number) => void;
}

/**
 * Draws the plot. Labels come from message data, but Recharts renders them as SVG text
 * nodes through React, so they are escaped like any other text; series keys (`s0`, `m1`)
 * are ours, so the colour CSS the chart writes never contains message data.
 */
export function DataVizChart({ plot, type, legend, onSelect }: DataVizChartProps) {
  switch (type) {
    case "number":
      return <Numbers plot={plot} />;
    case "funnel":
      return <FunnelView plot={plot} legend={legend} onSelect={onSelect} />;
    case "bar":
    case "hbar":
    case "line":
    case "area":
    case "stacked":
    case "cumulative":
      return <AxisView plot={plot} type={type} legend={legend} onSelect={onSelect} />;
  }
}
