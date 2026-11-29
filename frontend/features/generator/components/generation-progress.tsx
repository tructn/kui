import { Spinner } from "@/components/ui/spinner";
import { formatNumber } from "@/lib/format";

import type { GenerationRun } from "../run-store";

/** The bar and counts of a run in progress. */
export function GenerationProgress({ run }: { run: GenerationRun }) {
  const { progress } = run;
  const percent = progress ? ((progress.sent + progress.failed) / progress.total) * 100 : 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="kui-sheen h-full bg-primary transition-[width]" style={{ width: `${percent}%` }} />
      </div>
      <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
        <Spinner className="size-3.5" />
        <span className="kui-shimmer">{run.verb}…</span>
        {progress
          ? `${formatNumber(progress.sent)} / ${formatNumber(progress.total)} sent` +
            (progress.failed ? ` · ${formatNumber(progress.failed)} failed` : "")
          : "warming up"}
      </span>
    </div>
  );
}
