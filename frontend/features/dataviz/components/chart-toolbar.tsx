import { SegmentedControl } from "@/components/segmented-control";
import { SelectItem } from "@/components/ui/select";
import { icons } from "@/lib/icons";

import { CHART_TYPES, LEGEND_LABELS, PALETTE_LABELS, SORT_LABELS, TOPS, VIEWS, type View } from "../options";
import {
  chartType,
  DEFAULT_PALETTE,
  isTimeAxis,
  LEGEND_POSITIONS,
  legendPosition,
  PALETTES,
  palette,
  SORT_ORDERS,
  type ChartSpec,
  type UpdateSpec,
} from "../spec";
import { PaletteSwatch } from "./palette-swatch";
import { ToolbarSelect } from "./toolbar-select";

interface ChartToolbarProps {
  spec: ChartSpec;
  onChange: UpdateSpec;
  view: View;
  onViewChange: (view: View) => void;
}

/** How the chart is drawn: its type, table or chart, sort, size, legend and colours. */
export function ChartToolbar({ spec, onChange, view, onViewChange }: ChartToolbarProps) {
  const drawn = chartType(spec) !== "number";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentedControl
        label="Chart type"
        segments={CHART_TYPES.map((t) => ({
          value: t.value,
          label: t.icon ? (
            <>
              <t.icon aria-hidden /> {t.label}
            </>
          ) : (
            t.label
          ),
        }))}
        value={spec.chart ?? "auto"}
        onChange={(v) => onChange((s) => ({ ...s, chart: v === "auto" ? null : v }))}
      />
      <SegmentedControl
        label="View"
        segments={VIEWS.map((v) => ({
          value: v.value,
          label: (
            <>
              {v.value === "chart" ? <icons.chartBar aria-hidden /> : <icons.table aria-hidden />} {v.label}
            </>
          ),
        }))}
        value={view}
        onChange={onViewChange}
      />
      {spec.x && (
        <ToolbarSelect
          id="dataviz-sort"
          label="Sort"
          width="w-36"
          value={spec.sort ?? "auto"}
          onChange={(v) => onChange((s) => ({ ...s, sort: SORT_ORDERS.find((o) => o === v) }))}
        >
          <SelectItem value="auto">As read</SelectItem>
          {SORT_ORDERS.map((o) => (
            <SelectItem key={o} value={o}>
              {SORT_LABELS[o]}
            </SelectItem>
          ))}
        </ToolbarSelect>
      )}
      {spec.x && !isTimeAxis(spec) && (
        <ToolbarSelect
          id="dataviz-top"
          label="Show top"
          width="w-20"
          value={String(spec.top)}
          onChange={(v) => onChange((s) => ({ ...s, top: Number(v) }))}
        >
          {TOPS.map((n) => (
            <SelectItem key={n} value={String(n)}>
              {n}
            </SelectItem>
          ))}
        </ToolbarSelect>
      )}
      {drawn && (
        <ToolbarSelect
          id="dataviz-legend"
          label="Legend"
          width="w-24"
          value={legendPosition(spec)}
          onChange={(v) => onChange((s) => ({ ...s, legend: LEGEND_POSITIONS.find((p) => p === v) }))}
        >
          {LEGEND_POSITIONS.map((p) => (
            <SelectItem key={p} value={p}>
              {LEGEND_LABELS[p]}
            </SelectItem>
          ))}
        </ToolbarSelect>
      )}
      {drawn && (
        <ToolbarSelect
          id="dataviz-palette"
          label="Colors"
          width="w-40"
          value={palette(spec)}
          onChange={(v) => onChange((s) => ({ ...s, palette: PALETTES.find((p) => p === v && p !== DEFAULT_PALETTE) }))}
        >
          {PALETTES.map((p) => (
            <SelectItem key={p} value={p}>
              <PaletteSwatch name={p} /> {PALETTE_LABELS[p]}
            </SelectItem>
          ))}
        </ToolbarSelect>
      )}
    </div>
  );
}
