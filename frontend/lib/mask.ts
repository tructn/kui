const FAKE_HOSTS = [
  "ねこ.local",
  "侘び寂び.internal",
  "totally-not-prod.invalid",
  "(╯°□°)╯︵ ┻━┻",
  "hunter2.example",
  "おにぎり-broker-1",
  "nothing-to-see.here",
  "¯\\_(ツ)_/¯",
  "宇宙.cluster",
  "ninja-mode.on",
] as const;

const FAKE_PORTS = ["1337", "42", "8008", "31337", "9001"] as const;

const FAKE_CLUSTER_NAMES = [
  "Sir Reginald Offsetworth",
  "暗号の森",
  "“It works on my machine”",
  "Captain Lag",
  "東京ラーメン",
  "“Have you tried turning it off and on?”",
  "Baron von Rebalance",
  "猫の部屋",
  "“This is fine”",
  "Duchess Partitiona",
] as const;

/**
 * A fresh seed for the fakes. Each `mask*` function takes a seed when the value is hidden and
 * null when it is shown, so a new seed gives every hidden value a new fake.
 */
export function newMaskSeed(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] ?? 0;
}

function pick<T>(list: readonly T[], n: number): T {
  return list[((n % list.length) + list.length) % list.length] as T;
}

// FNV-1a. Hashing the seed with the real value keeps each fake stable across renders and
// different per broker, while a few-bucket pick leaks only a few bits (never the length).
function hash(value: string, seed: number): number {
  let h = (0x811c9dc5 ^ seed) >>> 0;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

// Fisher–Yates with a mulberry32 stream: a seeded order that still has no repeats.
function shuffled<T>(list: readonly T[], seed: number): T[] {
  const out = [...list];
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** Shown in place of a hidden address: a made-up host, unrelated to the real one's length. */
export function maskAddress(value: string, seed: number | null): string {
  return seed === null ? value : pick(FAKE_HOSTS, hash(value, seed));
}

export function maskPort(port: number, seed: number | null): string {
  return seed === null ? String(port) : pick(FAKE_PORTS, hash(String(port), seed));
}

/**
 * Shown in place of a hidden cluster name. Picked by position in a seeded order so the clusters
 * in a list stay tellable apart; past the end of the list a number keeps them distinct.
 */
export function maskClusterName(name: string, index: number, seed: number | null): string {
  if (seed === null) return name;
  const round = Math.floor(Math.max(index, 0) / FAKE_CLUSTER_NAMES.length);
  const fake = pick(shuffled(FAKE_CLUSTER_NAMES, seed), index);
  return round === 0 ? fake : `${fake} ${round + 1}`;
}
