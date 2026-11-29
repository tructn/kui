export interface RunProgress {
  total: number;
  sent: number;
  failed: number;
  elapsedMs: number;
}

export interface RunStats {
  percent: number;
  /** Messages per second, counting failures; `null` until a second has passed, as early samples swing wildly. */
  rate: number | null;
  /** Milliseconds left at the current rate, `null` while the rate is unknown. */
  etaMs: number | null;
}

export function runStats({ total, sent, failed, elapsedMs }: RunProgress): RunStats {
  const done = sent + failed;
  const percent = total > 0 ? Math.min(100, (done / total) * 100) : 0;
  const rate = elapsedMs >= 1000 ? (done / elapsedMs) * 1000 : null;
  const etaMs = rate ? (Math.max(0, total - done) / rate) * 1000 : null;
  return { percent, rate, etaMs };
}

/** Compact count for tight readouts: `950`, `12.3k`, `4.1M`. */
export function formatCompact(value: number): string {
  if (value < 1000) return String(Math.round(value));
  if (value < 1_000_000) return `${trim(value / 1000)}k`;
  return `${trim(value / 1_000_000)}M`;
}

function trim(value: number): string {
  return value >= 100 ? value.toFixed(0) : value.toFixed(1).replace(/\.0$/, "");
}

/** Clock-style duration: `0:42`, `3:05`, `1:02:09`. */
export function formatClock(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}
