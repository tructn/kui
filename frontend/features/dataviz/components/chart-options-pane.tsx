import { SelectItem } from "@/components/ui/select";

import { LEGEND_LABELS, PALETTE_LABELS, SORT_LABELS, TOPS } from "../options";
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

interface ChartOptionsPaneProps {
  spec: ChartSpec;
  onChange: UpdateSpec;
}

/** The right pane: how the chart's data is ordered, trimmed and coloured. */
export function ChartOptionsPane({ spec, onChange }: ChartOptionsPaneProps) {
  const drawn = chartType(spec) !== "number";

  return (
    <aside
      aria-label="Chart options"
      className="flex w-60 shrink-0 flex-col gap-3 overflow-y-auto border-l p-3"
    >
      {spec.x && (
        <ToolbarSelect
          id="dataviz-sort"
          label="Sort"
          width="w-full"
          stacked
          value={spec.sort ?? "auto"}
          onChange={(v) =>
            onChange((s) => ({ ...s, sort: SORT_ORDERS.find((o) => o === v) }))
          }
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
          width="w-full"
          stacked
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
          width="w-full"
          stacked
          value={legendPosition(spec)}
          onChange={(v) =>
            onChange((s) => ({
              ...s,
              legend: LEGEND_POSITIONS.find((p) => p === v),
            }))
          }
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
          width="w-full"
          stacked
          value={palette(spec)}
          onChange={(v) =>
            onChange((s) => ({
              ...s,
              palette: PALETTES.find((p) => p === v && p !== DEFAULT_PALETTE),
            }))
          }
        >
          {PALETTES.map((p) => (
            <SelectItem key={p} value={p}>
              <PaletteSwatch name={p} /> {PALETTE_LABELS[p]}
            </SelectItem>
          ))}
        </ToolbarSelect>
      )}
    </aside>
  );
}
