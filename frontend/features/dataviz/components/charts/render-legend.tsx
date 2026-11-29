import { ChartLegend, ChartLegendContent } from "@/components/ui/chart";
import { cn } from "@/lib/utils";

import type { LegendPosition } from "../../spec";

/**
 * The legend on the side the user chose, or nothing. `nameKey` points at per-slice labels.
 * A function rather than a component: Recharts finds the legend among its chart's direct children by type.
 */
export function renderLegend(position: LegendPosition, nameKey?: string) {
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
          className={cn(
            "flex-wrap",
            side && "flex-col items-start gap-2 p-0",
            side && position === "left" && "pr-3",
            side && position === "right" && "pl-3",
          )}
        />
      }
    />
  );
}
