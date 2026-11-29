import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  RadialBar,
  RadialBarChart,
  XAxis,
  YAxis,
} from "recharts";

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
import { cn } from "@/lib/utils";

import { seriesColor, type Plot } from "../plot";
import type { ChartType, LegendPosition } from "../spec";

const compact = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
/** Category names come from message data and can be long; the tooltip shows them whole. */
const MAX_TICK_CHARS = 16;
/** Fills the card the chart sits in, which grows with the window. */
const CHART_SIZE = "aspect-auto h-full min-h-60 w-full";

function tick(label: string): string {
  return label.length > MAX_TICK_CHARS ? `${label.slice(0, MAX_TICK_CHARS - 1)}…` : label;
}

interface DataVizChartProps {
  plot: Plot;
  type: ChartType | "number";
  /** Series split one measure, so their bars and areas stack into the group's total. */
  stacked: boolean;
  legend: LegendPosition;
  /** A click on a bar, point or slice, as its index in `plot.points`. */
  onSelect: (index: number) => void;
}

/** The point a click on an axis chart landed on, from the tooltip index Recharts tracks. */
function clickedPoint(state: { activeTooltipIndex?: unknown }, onSelect: (index: number) => void) {
  const index = state.activeTooltipIndex;
  if (index === null || index === undefined || index === "") return;
  const point = Number(index);
  if (Number.isInteger(point)) onSelect(point);
}

/** Marks that open a drill-down show it. */
const CLICKABLE = "[&_.recharts-bar-rectangle]:cursor-pointer [&_.recharts-pie-sector]:cursor-pointer [&_.recharts-radial-bar-sector]:cursor-pointer";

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

/** The legend on the side the user chose, or nothing. `nameKey` points at per-slice labels. */
function legendFor(position: LegendPosition, nameKey?: string) {
  if (position === "hidden") return null;
  const side = position === "left" || position === "right";
  return (
    <ChartLegend
      verticalAlign={side ? "middle" : position}
      align={side ? position : "center"}
      layout={side ? "vertical" : "horizontal"}
      content={
        <ChartLegendContent
          nameKey={nameKey}
          className={cn("flex-wrap", side && "flex-col items-start gap-2 p-0", side && position === "left" && "pr-3", side && position === "right" && "pl-3")}
        />
      }
    />
  );
}

interface AxisViewProps {
  plot: Plot;
  type: "bar" | "hbar" | "line" | "area";
  stacked: boolean;
  legend: LegendPosition;
  onSelect: (index: number) => void;
}

/** Charts with category and value axes: the series are drawn against the same x groups. */
function AxisView({ plot, type, stacked, legend, onSelect }: AxisViewProps) {
  const config: ChartConfig = Object.fromEntries(plot.series.map((s) => [s.key, { label: s.label, color: s.color }]));
  const showLegend = plot.series.length > 1 ? legend : "hidden";
  const horizontal = type === "hbar";
  const axes = (
    <>
      <CartesianGrid vertical={horizontal} horizontal={!horizontal} />
      {horizontal ? (
        <>
          <XAxis type="number" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={(v: number) => compact.format(v)} />
          <YAxis type="category" dataKey="label" tickLine={false} axisLine={false} width={112} tickFormatter={tick} interval={0} />
        </>
      ) : (
        <>
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={8} minTickGap={12} tickFormatter={tick} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={(v: number) => compact.format(v)} />
        </>
      )}
      <ChartTooltip content={<ChartTooltipContent indicator={type === "line" || type === "area" ? "line" : "dot"} />} />
      {legendFor(showLegend)}
    </>
  );
  const stackId = stacked ? "total" : undefined;
  const dots = plot.points.length <= 40;

  return (
    <ChartContainer config={config} className={cn(CHART_SIZE, CLICKABLE)}>
      {type === "bar" || type === "hbar" ? (
        <BarChart
          data={plot.points}
          layout={horizontal ? "vertical" : "horizontal"}
          onClick={(state) => clickedPoint(state, onSelect)}
          accessibilityLayer
        >
          {axes}
          {plot.series.map((s, i) => {
            const end = !stacked || i === plot.series.length - 1;
            const radius: [number, number, number, number] = !end ? [0, 0, 0, 0] : horizontal ? [0, 3, 3, 0] : [3, 3, 0, 0];
            return <Bar key={s.key} dataKey={s.key} fill={`var(--color-${s.key})`} stackId={stackId} radius={radius} maxBarSize={56} />;
          })}
        </BarChart>
      ) : type === "line" ? (
        <LineChart data={plot.points} onClick={(state) => clickedPoint(state, onSelect)} accessibilityLayer>
          {axes}
          {plot.series.map((s) => (
            <Line key={s.key} dataKey={s.key} type="monotone" stroke={`var(--color-${s.key})`} strokeWidth={2} dot={dots} connectNulls />
          ))}
        </LineChart>
      ) : (
        <AreaChart data={plot.points} onClick={(state) => clickedPoint(state, onSelect)} accessibilityLayer>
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

/** Every x group as a spoke, with one polygon per series. */
function RadarView({ plot, legend, onSelect }: { plot: Plot; legend: LegendPosition; onSelect: (index: number) => void }) {
  const config: ChartConfig = Object.fromEntries(plot.series.map((s) => [s.key, { label: s.label, color: s.color }]));
  const showLegend = plot.series.length > 1 ? legend : "hidden";

  return (
    <ChartContainer config={config} className={CHART_SIZE}>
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
        {legendFor(showLegend)}
      </RadarChart>
    </ChartContainer>
  );
}

/** Each x group as a slice (pie) or ring (radial) of the first measure. */
interface SliceViewProps {
  plot: Plot;
  type: "pie" | "radial";
  legend: LegendPosition;
  onSelect: (index: number) => void;
}

function SliceView({ plot, type, legend, onSelect }: SliceViewProps) {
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
            onClick={(_, index) => {
              const slice = slices[index];
              if (slice) onSelect(slice.point);
            }}
          >
            {slices.map((s) => (
              <Cell key={s.slice} fill={s.fill} />
            ))}
          </Pie>
          {legendFor(legend, "slice")}
        </PieChart>
      ) : (
        <RadialBarChart data={slices} innerRadius="20%" outerRadius="100%" accessibilityLayer>
          <ChartTooltip content={<ChartTooltipContent nameKey="slice" hideLabel />} />
          <RadialBar
            dataKey="value"
            background
            cornerRadius={4}
            onClick={(_, index) => {
              const slice = slices[index];
              if (slice) onSelect(slice.point);
            }}
          />
          {legendFor(legend, "slice")}
        </RadialBarChart>
      )}
    </ChartContainer>
  );
}

function sliceColor(label: string, index: number): string {
  return label === "Other" || label === "(none)" ? seriesColor(0, { kind: "other" }) : seriesColor(index);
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
