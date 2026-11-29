export const LOADING_PHRASES = [
  "Crunching messages…",
  "Herding partitions…",
  "Counting offsets…",
  "Sifting through the log…",
  "Tallying records…",
  "Brewing your chart…",
  "Wrangling bytes…",
  "Plotting the stream…",
  "Mining the topic…",
  "Connecting the dots…",
  "Rewinding the log…",
  "Squeezing out insights…",
] as const;

/** Returns a random phrase, never the one passed as `previous`, so back-to-back renders differ. */
export function pickLoadingPhrase(previous?: string, random: () => number = Math.random): string {
  const choices = LOADING_PHRASES.filter((phrase) => phrase !== previous);
  return choices[Math.floor(random() * choices.length)] ?? LOADING_PHRASES[0];
}
