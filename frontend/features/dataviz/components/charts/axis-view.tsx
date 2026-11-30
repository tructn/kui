import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

import type { Plot } from "../../plot";
import type { LegendPosition } from "../../spec";
import { CHART_SIZE, CLICKABLE, clickedPoint, compact, seriesConfig, tick } from "./chart-helpers";
import { renderLegend } from "./render-legend";

type Radius = [number, number, number, number];

interface AxisViewProps {
  plot: Plot;
  type: "bar" | "hbar" | "line" | "area" | "stacked" | "cumulative";
  legend: LegendPosition;
  onSelect: (index: number) => void;
}

/** Charts with category and value axes: the series are drawn against the same x groups. */
export function AxisView({ plot, type, legend, onSelect }: AxisViewProps) {
  const showLegend = plot.series.length > 1 ? legend : "hidden";
  const horizontal = type === "hbar";
  const filled = type === "area" || type === "cumulative";
  const axes = (
    <>
      <CartesianGrid vertical={horizontal} horizontal={!horizontal} />
      {horizontal ? (
        <>
          <XAxis
            type="number"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={(v: number) => compact.format(v)}
          />
          <YAxis
            type="category"
            dataKey="label"
            tickLine={false}
            axisLine={false}
            width={112}
            tickFormatter={tick}
            interval={0}
          />
        </>
      ) : (
        <>
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} tickFormatter={tick} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => compact.format(v)} />
        </>
      )}
      <ChartTooltip content={<ChartTooltipContent indicator={type === "line" || filled ? "line" : "dot"} />} />
      {renderLegend(showLegend)}
    </>
  );
  const radius: Radius = horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0];
  const select = (state: { activeTooltipIndex?: unknown }) => clickedPoint(state, onSelect);

  return (
    <ChartContainer config={seriesConfig(plot)} className={cn(CHART_SIZE, CLICKABLE)}>
      {type === "bar" || type === "hbar" || type === "stacked" ? (
        <BarChart data={plot.points} layout={horizontal ? "vertical" : "horizontal"} onClick={select} accessibilityLayer>
          {axes}
          {plot.series.map((s) => (
            <Bar key={s.key} dataKey={s.key} fill={`var(--color-${s.key})`} radius={type === "stacked" ? undefined : radius}
              stackId={type === "stacked" ? "all" : undefined}
              maxBarSize={56}
            />
          ))}
        </BarChart>
      ) : type === "line" ? (
        <LineChart data={plot.points} onClick={select} accessibilityLayer>
          {axes}
          {plot.series.map((s) => (
            <Line
              key={s.key}
              dataKey={s.key}
              type="monotone"
              stroke={`var(--color-${s.key})`}
              strokeWidth={2}
              dot={plot.points.length <= 40}
              connectNulls
            />
          ))}
        </LineChart>
      ) : (
        <AreaChart data={plot.points} onClick={select} accessibilityLayer>
          {axes}
          {plot.series.map((s) => (
            <Area
              key={s.key}
              dataKey={s.key}
              type="monotone"
              stroke={`var(--color-${s.key})`}
              fill={`var(--color-${s.key})`}
              fillOpacity={0.25}
              strokeWidth={2}
              connectNulls
            />
          ))}
        </AreaChart>
      )}
    </ChartContainer>
  );
}
