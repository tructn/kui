import { type IconComponent, icons } from "@/lib/icons";

import type { ChartType, LegendPosition, Palette, RangeChoice, SortOrder } from "./spec";

export const RANGES: { value: string; label: string; range: RangeChoice }[] = [
  { value: "latest:1000", label: "Latest 1,000 messages", range: { kind: "latest", limit: 1000 } },
  { value: "latest:10000", label: "Latest 10,000 messages", range: { kind: "latest", limit: 10_000 } },
  { value: "latest:100000", label: "Latest 100,000 messages", range: { kind: "latest", limit: 100_000 } },
  { value: "since:1", label: "Last hour", range: { kind: "since", hours: 1 } },
  { value: "since:24", label: "Last 24 hours", range: { kind: "since", hours: 24 } },
  { value: "since:168", label: "Last 7 days", range: { kind: "since", hours: 168 } },
  { value: "since:720", label: "Last 30 days", range: { kind: "since", hours: 720 } },
  { value: "all", label: "Whole topic", range: { kind: "all" } },
];

export function rangeValue(range: RangeChoice): string {
  switch (range.kind) {
    case "latest":
      return `latest:${range.limit}`;
    case "since":
      return `since:${range.hours}`;
    case "all":
      return "all";
  }
}

export const CHART_TYPES: { value: "auto" | ChartType; label: string; icon?: IconComponent }[] = [
  { value: "auto", label: "Auto" },
  { value: "bar", label: "Bar", icon: icons.chartBar },
  { value: "hbar", label: "Horizontal", icon: icons.chartHorizontalBar },
  { value: "line", label: "Line", icon: icons.chartLine },
  { value: "area", label: "Area", icon: icons.chartArea },
  { value: "stacked", label: "Stacked", icon: icons.chartStacked },
  { value: "cumulative", label: "Running total", icon: icons.chartCumulative },
  { value: "funnel", label: "Funnel", icon: icons.chartFunnel },
];

export const LEGEND_LABELS: Record<LegendPosition, string> = {
  bottom: "Bottom",
  top: "Top",
  left: "Left",
  right: "Right",
  hidden: "Hidden",
};

export const PALETTE_LABELS: Record<Palette, string> = {
  recharts: "Recharts",
  app: "KUI",
  vivid: "Vivid",
  colorblind: "Colour-blind safe",
  ocean: "Ocean",
  sunset: "Sunset",
  forest: "Forest",
  mono: "Violet",
};

export const SORT_LABELS: Record<SortOrder, string> = {
  "value-desc": "Largest first",
  "value-asc": "Smallest first",
  "label-asc": "Name A to Z",
  "label-desc": "Name Z to A",
};

export const VIEWS = [
  { value: "chart", label: "Chart" },
  { value: "table", label: "Table" },
] as const;
export type View = typeof VIEWS[number]["value"];

export const TOPS = [5, 10, 20, 50, 100];
