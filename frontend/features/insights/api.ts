// Mirrors `chart_messages` in `crates/kui_desktop/src/features/messages/commands.rs`.
import { callCommand } from "@/lib/invoke";

import type { ChartData, ChartRequest } from "./types";

export const insightsApi = {
  /** Reads a range of the topic and aggregates it. Read-only, like browsing. */
  chart: (clusterId: string, request: ChartRequest) => callCommand<ChartData>("chart_messages", { clusterId, request }),
};
