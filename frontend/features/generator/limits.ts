/** Messages per second to start from, and the most the backend accepts. */
export const DEFAULT_RATE = "1";
export const MAX_RATE = 1000;
export const DEFAULT_COUNT = "1000";

export function isRateTooHigh(rate: string): boolean {
  return Number(rate) > MAX_RATE;
}

/** The rate to send: at least 1, at most `MAX_RATE`, and 1 for text that isn't a number. */
export function clampRate(rate: string): number {
  return Math.min(Math.max(Number(rate) || 1, 1), MAX_RATE);
}
