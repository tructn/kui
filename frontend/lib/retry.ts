const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Runs `attempt`, and after each failure waits the next of `delays` (milliseconds) before trying again.
 * The last try comes after the final delay and its error is the one thrown.
 */
export async function retryWithDelays<T>(attempt: () => Promise<T>, delays: readonly number[]): Promise<T> {
  for (const delay of delays) {
    try {
      return await attempt();
    } catch {
      await sleep(delay);
    }
  }
  return attempt();
}
