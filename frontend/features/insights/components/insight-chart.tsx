import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, XAxis, YAxis } from "recharts";

import { StatCard } from "@/components/stat-card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { formatNumber } from "@/lib/format";

import { seriesColor, type Plot } from "../plot";
import type { ChartType } from "../spec";

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
/** Category names come from message data and can be long; the tooltip shows them whole. */
const MAX_TICK_CHARS = 16;

function tick(label: string): string {
  return label.length > MAX_TICK_CHARS ? `${label.slice(0, MAX_TICK_CHARS - 1)}…` : label;
}

interface InsightChartProps {
  plot: Plot;
  type: ChartType | "number";
  /** Series split one measure, so their bars and areas stack into the group's total. */
  stacked: boolean;
}

/**
 * Draws the plot. Labels come from message data, but Recharts renders them as SVG text
 * nodes through React, so they are escaped like any other text; series keys (`s0`, `m1`)
 * are ours, so the colour CSS the chart writes never contains message data.
 */
export function InsightChart({ plot, type, stacked }: InsightChartProps) {
  if (type === "number") return <Numbers plot={plot} />;
  if (type === "pie") return <PieView plot={plot} />;

  const config: ChartConfig = Object.fromEntries(plot.series.map((s) => [s.key, { label: s.label, color: s.color }]));
  const legend = plot.series.length > 1 && <ChartLegend content={<ChartLegendContent />} />;
  const axes = (
    <>
      <CartesianGrid vertical={false} />
      <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} tickFormatter={tick} />
      <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => compact.format(v)} />
      <ChartTooltip content={<ChartTooltipContent indicator={type === "bar" ? "dot" : "line"} />} />
      {legend}
    </>
  );
  const stackId = stacked ? "total" : undefined;
  const dots = plot.points.length <= 40;

  return (
    <ChartContainer config={config} className="aspect-auto h-[min(60vh,420px)] w-full">
      {type === "bar" ? (
        <BarChart data={plot.points} accessibilityLayer>
          {axes}
          {plot.series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              fill={`var(--color-${s.key})`}
              stackId={stackId}
              radius={stacked && i < plot.series.length - 1 ? 0 : [3, 3, 0, 0]}
              maxBarSize={56}
            />
          ))}
        </BarChart>
      ) : type === "line" ? (
        <LineChart data={plot.points} accessibilityLayer>
          {axes}
          {plot.series.map((s) => (
            <Line key={s.key} dataKey={s.key} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={2} dot={dots} connectNulls />
          ))}
        </LineChart>
      ) : (
        <AreaChart data={plot.points} accessibilityLayer>
          {axes}
          {plot.series.map((s) => (
            <Area
              key={s.key}
              dataKey={s.key}
              type="monotone"
              stackId={stackId}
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

/** Each x group as a slice of the first measure. */
function PieView({ plot }: { plot: Plot }) {
  const first = plot.series[0];
  const slices = plot.points
    .map((p, i) => ({ slice: `p${i}`, label: p.label, value: typeof p[first?.key ?? ""] === "number" ? (p[first.key] as number) : 0 }))
    .filter((s) => s.value > 0);
  const config: ChartConfig = Object.fromEntries(
    slices.map((s, i) => [s.slice, { label: s.label, color: s.label === "Other" || s.label === "(none)" ? seriesColor(0, { kind: "other" }) : seriesColor(i) }]),
  );

  return (
    <ChartContainer config={config} className="aspect-auto h-[min(60vh,420px)] w-full">
      <PieChart accessibilityLayer>
        <ChartTooltip content={<ChartTooltipContent nameKey="slice" hideLabel />} />
        <Pie data={slices} dataKey="value" nameKey="slice" innerRadius="45%" outerRadius="80%" paddingAngle={1} strokeWidth={2}>
          {slices.map((s) => (
            <Cell key={s.slice} fill={`var(--color-${s.slice})`} />
          ))}
        </Pie>
        <ChartLegend content={<ChartLegendContent nameKey="slice" />} className="flex-wrap" />
      </PieChart>
    </ChartContainer>
  );
}

/** With nothing on the x axis there is one group: show its numbers. */
function Numbers({ plot }: { plot: Plot }) {
  const point = plot.points[0];
  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {plot.series.map((s) => {
        const value = point?.[s.key];
        return <StatCard key={s.key} label={s.label} value={typeof value === "number" ? formatNumber(value) : "—"} />;
      })}
    </div>
  );
}
