import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

import { CHART_TYPES, VIEWS, type View } from "../options";
import type { ChartSpec, UpdateSpec } from "../spec";

interface ChartToolbarProps {
  spec: ChartSpec;
  onChange: UpdateSpec;
  view: View;
  onViewChange: (view: View) => void;
  optionsOpen: boolean;
  onToggleOptions: () => void;
}

/** The chart type, the chart or table view, and the options pane toggle. */
export function ChartToolbar({
  spec,
  onChange,
  view,
  onViewChange,
  optionsOpen,
  onToggleOptions,
}: ChartToolbarProps) {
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
        onChange={(v) =>
          onChange((s) => ({ ...s, chart: v === "auto" ? null : v }))
        }
      />
      <SegmentedControl
        label="View"
        segments={VIEWS.map((v) => ({
          value: v.value,
          label: (
            <>
              {v.value === "chart" ? (
                <icons.chartBar aria-hidden />
              ) : (
                <icons.table aria-hidden />
              )}{" "}
              {v.label}
            </>
          ),
        }))}
        value={view}
        onChange={onViewChange}
      />
      <Button
        variant={optionsOpen ? "secondary" : "ghost"}
        size="sm"
        className="ml-auto"
        aria-pressed={optionsOpen}
        onClick={onToggleOptions}
      >
        <icons.toggleDetails /> Options
      </Button>
    </div>
  );
}
