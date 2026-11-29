import { plotTable, type Plot } from "./plot";
import { chartConflict, chartType, xHeader, type ChartSpec } from "./spec";
import type { View } from "./options";

/** The rows and header a CSV of the plot is written from. */
export function csvParts(plot: Plot, spec: ChartSpec) {
  const table = plotTable(plot, xHeader(spec));
  return [table.columns, table.rows] as const;
}

export function chartSvg(card: HTMLElement | null): SVGSVGElement {
  const svg = card?.querySelector<SVGSVGElement>("svg.recharts-surface");
  if (!svg) throw new Error("Switch to the chart to export its image");
  return svg;
}

/** The colour behind the chart, so a transparent chart isn't saved as black on black. */
export function chartBackground(card: HTMLElement | null): string {
  return card ? getComputedStyle(card).backgroundColor : "#ffffff";
}

/** Whether the chart on screen can be saved as an image: a drawn chart, not a table, a number or an error. */
export function canExportImage(view: View, plot: Plot | null, spec: ChartSpec): boolean {
  return (
    view === "chart" &&
    plot !== null &&
    plot.points.length > 0 &&
    chartType(spec) !== "number" &&
    chartConflict(spec) === null
  );
}
