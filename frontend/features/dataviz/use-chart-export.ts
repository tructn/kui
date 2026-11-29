import type { RefObject } from "react";
import { toast } from "sonner";

import { toCsv } from "@/lib/csv";
import { svgToPng } from "@/lib/svg-image";

import { chartBackground, chartSvg, csvParts } from "./chart-export";
import type { Plot } from "./plot";
import { useExportChart } from "./queries";
import { suggestName } from "./saved";
import type { ChartSpec } from "./spec";

/** Saves the plot as CSV, or the chart drawn inside `cardRef` as PNG, and reports the outcome. */
export function useChartExport(plot: Plot | null, spec: ChartSpec, cardRef: RefObject<HTMLElement | null>) {
  const exporter = useExportChart();

  async function exportAs(format: "csv" | "png") {
    if (!plot) return;
    // Read at click time: the card remounts when the chart goes from incomplete to ready.
    const card = cardRef.current;
    try {
      const data =
        format === "csv" ? toCsv(...csvParts(plot, spec)) : await svgToPng(chartSvg(card), chartBackground(card));
      const path = await exporter.mutateAsync({ name: suggestName(spec), format, data });
      if (path) toast.success("Exported the chart", { description: path });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not export the chart");
    }
  }

  return { exportAs, isPending: exporter.isPending };
}
