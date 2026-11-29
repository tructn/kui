import type { Plot } from "../plot";
import type { ChartType, LegendPosition } from "../spec";
import { AxisView } from "./charts/axis-view";
import { Numbers } from "./charts/numbers";
import { RadarView } from "./charts/radar-view";
import { SliceView } from "./charts/slice-view";

interface DataVizChartProps {
  plot: Plot;
  type: ChartType | "number";
  /** Series split one measure, so their bars and areas stack into the group's total. */
  stacked: boolean;
  legend: LegendPosition;
  /** A click on a bar, point or slice, as its index in `plot.points`. */
  onSelect: (index: number) => void;
}

/**
 * Draws the plot. Labels come from message data, but Recharts renders them as SVG text
 * nodes through React, so they are escaped like any other text; series keys (`s0`, `m1`)
 * are ours, so the colour CSS the chart writes never contains message data.
 */
export function DataVizChart({ plot, type, stacked, legend, onSelect }: DataVizChartProps) {
  switch (type) {
    case "number":
      return <Numbers plot={plot} />;
    case "pie":
    case "radial":
      return <SliceView plot={plot} type={type} legend={legend} onSelect={onSelect} />;
    case "radar":
      return <RadarView plot={plot} legend={legend} onSelect={onSelect} />;
    case "bar":
    case "hbar":
    case "line":
    case "area":
      return <AxisView plot={plot} type={type} stacked={stacked} legend={legend} onSelect={onSelect} />;
  }
}
