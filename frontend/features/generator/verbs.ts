/** What a run is "doing", shown beside its progress. */
export const RUN_VERBS = [
  "Brewing",
  "Conjuring",
  "Concocting",
  "Fabricating",
  "Hatching",
  "Whipping up",
  "Daydreaming",
  "Forging",
  "Spinning",
  "Sprinkling",
  "Inventing",
  "Cooking up",
  "Dreaming up",
  "Embellishing",
  "Tinkering",
  "Moonlighting",
] as const;

/** A random verb, avoiding ones already on screen while any are left. */
export function pickRunVerb(inUse: readonly string[], random: () => number = Math.random): string {
  const free = RUN_VERBS.filter((v) => !inUse.includes(v));
  const pool = free.length > 0 ? free : RUN_VERBS;
  return pool[Math.floor(random() * pool.length)] ?? RUN_VERBS[0];
}
