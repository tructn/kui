import { SegmentedControl } from "@/components/segmented-control";
import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";

import { CHART_TYPES } from "../options";
import { DEFAULT_CHART, type ChartSpec, type UpdateSpec } from "../spec";

interface ChartToolbarProps {
  spec: ChartSpec;
  onChange: UpdateSpec;
  optionsOpen: boolean;
  onToggleOptions: () => void;
}

/** The chart type and the options pane toggle. */
export function ChartToolbar({
  spec,
  onChange,
  optionsOpen,
  onToggleOptions,
}: ChartToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentedControl
        label="Chart type"
        segments={CHART_TYPES.map((t) => ({
          value: t.value,
          label: (
            <>
              <t.icon aria-hidden /> {t.label}
            </>
          ),
        }))}
        value={spec.chart ?? DEFAULT_CHART}
        onChange={(chart) => onChange((s) => ({ ...s, chart }))}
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
