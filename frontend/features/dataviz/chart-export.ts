import { plotTable, type Plot } from "./plot";
import { chartConflict, chartType, xHeader, type ChartSpec } from "./spec";

/** The rows and header a CSV of the plot is written from. */
export function csvParts(plot: Plot, spec: ChartSpec) {
  const table = plotTable(plot, xHeader(spec));
  return [table.columns, table.rows] as const;
}

export function chartSvg(card: HTMLElement | null): SVGSVGElement {
  const svg = card?.querySelector<SVGSVGElement>("svg.recharts-surface");
  if (!svg) throw new Error("There is no chart to export");
  return svg;
}

/** The colour behind the chart, so a transparent chart isn't saved as black on black. */
export function chartBackground(card: HTMLElement | null): string {
  return card ? getComputedStyle(card).backgroundColor : "#ffffff";
}

/** Whether the chart on screen can be saved as an image: a drawn chart, not a number or an error. */
export function canExportImage(plot: Plot | null, spec: ChartSpec): boolean {
  return (
    plot !== null &&
    plot.points.length > 0 &&
    chartType(spec) !== "number" &&
    chartConflict(spec) === null
  );
}
