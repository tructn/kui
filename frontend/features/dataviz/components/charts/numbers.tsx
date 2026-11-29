import { StatCard } from "@/components/stat-card";
import { formatNumber } from "@/lib/format";

import type { Plot } from "../../plot";

/** With nothing on the x axis there is one group: show its numbers. */
export function Numbers({ plot }: { plot: Plot }) {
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
