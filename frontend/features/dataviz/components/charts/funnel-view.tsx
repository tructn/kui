import { Cell, Funnel, FunnelChart, LabelList } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

import { seriesColor, type Plot } from "../../plot";
import type { LegendPosition } from "../../spec";
import { CHART_SIZE, CLICKABLE, tick } from "./chart-helpers";
import { renderLegend } from "./render-legend";

interface FunnelViewProps {
  plot: Plot;
  legend: LegendPosition;
  onSelect: (index: number) => void;
}

function stageColor(label: string, index: number): string {
  return label === "Other" || label === "(none)" ? seriesColor(0, { kind: "other" }) : seriesColor(index);
}

/** Each x group as a stage of the first measure, in plot order; empty stages are left out. */
export function FunnelView({ plot, legend, onSelect }: FunnelViewProps) {
  const first = plot.series[0];
  const stages = plot.points
    .map((p, i) => ({
      slice: `p${i}`,
      /** Where the point sits in the plot, since empty stages are left out. */
      point: i,
      label: p.label,
      value: typeof p[first?.key ?? ""] === "number" ? (p[first.key] as number) : 0,
    }))
    .filter((s) => s.value > 0)
    .map((s, i) => ({ ...s, fill: `var(--color-${s.slice})`, color: stageColor(s.label, i) }));
  const config: ChartConfig = Object.fromEntries(stages.map((s) => [s.slice, { label: s.label, color: s.color }]));
  const select = (_: unknown, index: number) => {
    const stage = stages[index];
    if (stage) onSelect(stage.point);
  };

  return (
    <ChartContainer config={config} className={cn(CHART_SIZE, CLICKABLE)}>
      <FunnelChart accessibilityLayer>
        <ChartTooltip content={<ChartTooltipContent nameKey="slice" hideLabel />} />
        <Funnel data={stages} dataKey="value" nameKey="slice" isAnimationActive={false} onClick={select}>
          {stages.map((s) => (
            <Cell key={s.slice} fill={s.fill} />
          ))}
          <LabelList dataKey="label" position="right" formatter={(v: unknown) => tick(String(v))} className="fill-foreground" stroke="none" />
        </Funnel>
        {renderLegend(legend, "slice")}
      </FunnelChart>
    </ChartContainer>
  );
}
