import type { ChartConfig } from "@/components/ui/chart";

import type { Plot } from "../../plot";

export const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });

/** Category names come from message data and can be long; the tooltip shows them whole. */
const MAX_TICK_CHARS = 16;

/** Fills the card the chart sits in, which grows with the window. */
export const CHART_SIZE = "aspect-auto h-full min-h-60 w-full";

/** Marks that open a drill-down show it. */
export const CLICKABLE =
  "[&_.recharts-bar-rectangle]:cursor-pointer [&_.recharts-pie-sector]:cursor-pointer [&_.recharts-radial-bar-sector]:cursor-pointer";

export function tick(label: string): string {
  return label.length > MAX_TICK_CHARS ? `${label.slice(0, MAX_TICK_CHARS - 1)}…` : label;
}

/** The point a click on an axis chart landed on, from the tooltip index Recharts tracks. */
export function clickedPoint(state: { activeTooltipIndex?: unknown }, onSelect: (index: number) => void) {
  const index = state.activeTooltipIndex;
  if (index === null || index === undefined || index === "") return;
  const point = Number(index);
  if (Number.isInteger(point)) onSelect(point);
}

/** Labels and colours for each series, keyed the way the chart's `--color-<key>` CSS is. */
export function seriesConfig(plot: Plot): ChartConfig {
  return Object.fromEntries(plot.series.map((s) => [s.key, { label: s.label, color: s.color }]));
}
