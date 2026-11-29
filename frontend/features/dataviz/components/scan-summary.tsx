import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { isCounting, measureLabel, type ChartSpec } from "../spec";
import type { ChartData } from "../types";

/** How much of the topic the chart stands for, and which numbers were missing. */
export function ScanSummary({ data, spec }: { data: ChartData; spec: ChartSpec }) {
  const read = `Read ${formatNumber(data.scanned)} messages`;
  const kept = spec.filter ? `, ${formatNumber(data.matched)} matched the filter` : "";
  const stopped =
    data.stop === "limit"
      ? "Stopped at the message limit; pick a larger range for more."
      : data.stop === "time"
        ? "Stopped after 20 seconds, so this is a partial chart; narrow the range or filter for a complete one."
        : null;
  const gaps = spec.measures.flatMap((m, i) =>
    !isCounting(m.aggregate) && (data.missing[i] ?? 0) > 0
      ? [`${formatNumber(data.missing[i])} had no number for ${measureLabel(m)}`]
      : [],
  );

  return (
    <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
      <p>
        {read}
        {kept}.
        {gaps.length > 0 && ` ${gaps.join("; ")}.`}
      </p>
      {data.approximate && (
        <p className="flex items-center gap-1.5">
          <icons.warning aria-hidden className="size-3.5 shrink-0" /> Too many different values to track them all, so a
          median or distinct count may be slightly off.
        </p>
      )}
      {stopped && (
        <p className={cn("flex items-center gap-1.5", data.stop === "time" && "text-foreground")}>
          <icons.warning aria-hidden className="size-3.5 shrink-0" /> {stopped}
        </p>
      )}
    </div>
  );
}
