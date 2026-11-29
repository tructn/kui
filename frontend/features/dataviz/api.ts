// Mirrors `chart_messages` and `export_chart` in `crates/kui_desktop/src/features/messages/commands.rs`.
import { callCommand } from "@/lib/invoke";

import type { ChartData, ChartExport, ChartRequest } from "./types";

export const dataVizApi = {
  /** Reads a range of the topic and aggregates it. Read-only, like browsing. */
  chart: (clusterId: string, request: ChartRequest) => callCommand<ChartData>("chart_messages", { clusterId, request }),
  /** Asks where to save, then writes the file. The path, or null when the user cancels. */
  exportChart: (chartExport: ChartExport) => callCommand<string | null>("export_chart", { export: chartExport }),
};
