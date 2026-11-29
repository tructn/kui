import { Cell, Pie, PieChart, RadialBar, RadialBarChart } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

import { seriesColor, type Plot } from "../../plot";
import type { LegendPosition } from "../../spec";
import { CHART_SIZE, CLICKABLE } from "./chart-helpers";
import { renderLegend } from "./render-legend";

interface SliceViewProps {
  plot: Plot;
  type: "pie" | "radial";
  legend: LegendPosition;
  onSelect: (index: number) => void;
}

function sliceColor(label: string, index: number): string {
  return label === "Other" || label === "(none)" ? seriesColor(0, { kind: "other" }) : seriesColor(index);
}

/** Each x group as a slice (pie) or ring (radial) of the first measure. */
export function SliceView({ plot, type, legend, onSelect }: SliceViewProps) {
  const first = plot.series[0];
  const slices = plot.points
    .map((p, i) => ({
      slice: `p${i}`,
      name: `p${i}`,
      /** Where the point sits in the plot, since empty slices are left out. */
      point: i,
      label: p.label,
      value: typeof p[first?.key ?? ""] === "number" ? (p[first.key] as number) : 0,
    }))
    .filter((s) => s.value > 0)
    .map((s, i) => ({ ...s, fill: `var(--color-${s.slice})`, color: sliceColor(s.label, i) }));
  const config: ChartConfig = Object.fromEntries(slices.map((s) => [s.slice, { label: s.label, color: s.color }]));
  const select = (_: unknown, index: number) => {
    const slice = slices[index];
    if (slice) onSelect(slice.point);
  };

  return (
    <ChartContainer config={config} className={cn(CHART_SIZE, CLICKABLE)}>
      {type === "pie" ? (
        <PieChart accessibilityLayer>
          <ChartTooltip content={<ChartTooltipContent nameKey="slice" hideLabel />} />
          <Pie
            data={slices}
            dataKey="value"
            nameKey="slice"
            innerRadius="45%"
            outerRadius="80%"
            paddingAngle={1}
            strokeWidth={2}
            onClick={select}
          >
            {slices.map((s) => (
              <Cell key={s.slice} fill={s.fill} />
            ))}
          </Pie>
          {renderLegend(legend, "slice")}
        </PieChart>
      ) : (
        <RadialBarChart data={slices} innerRadius="20%" outerRadius="100%" accessibilityLayer>
          <ChartTooltip content={<ChartTooltipContent nameKey="slice" hideLabel />} />
          <RadialBar dataKey="value" background cornerRadius={4} onClick={select} />
          {renderLegend(legend, "slice")}
        </RadialBarChart>
      )}
    </ChartContainer>
  );
}
