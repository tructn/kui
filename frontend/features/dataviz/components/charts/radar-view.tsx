import { PolarAngleAxis, PolarGrid, Radar, RadarChart } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";

import type { Plot } from "../../plot";
import type { LegendPosition } from "../../spec";
import { CHART_SIZE, clickedPoint, seriesConfig, tick } from "./chart-helpers";
import { renderLegend } from "./render-legend";

interface RadarViewProps {
  plot: Plot;
  legend: LegendPosition;
  onSelect: (index: number) => void;
}

/** Every x group as a spoke, with one polygon per series. */
export function RadarView({ plot, legend, onSelect }: RadarViewProps) {
  const showLegend = plot.series.length > 1 ? legend : "hidden";

  return (
    <ChartContainer config={seriesConfig(plot)} className={CHART_SIZE}>
      <RadarChart data={plot.points} onClick={(state) => clickedPoint(state, onSelect)} accessibilityLayer>
        <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
        <PolarGrid />
        <PolarAngleAxis dataKey="label" tickFormatter={tick} />
        {plot.series.map((s) => (
          <Radar
            key={s.key}
            dataKey={s.key}
            stroke={`var(--color-${s.key})`}
            fill={`var(--color-${s.key})`}
            fillOpacity={0.25}
            strokeWidth={2}
          />
        ))}
        {renderLegend(showLegend)}
      </RadarChart>
    </ChartContainer>
  );
}
