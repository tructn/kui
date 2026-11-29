const ADJECTIVES = [
  "admiring", "bold", "brave", "busy", "calm", "clever", "cool", "dazzling", "eager", "elated",
  "epic", "fervent", "focused", "gallant", "gentle", "happy", "hopeful", "jolly", "keen", "kind",
  "lucid", "magical", "modest", "nifty", "nimble", "peaceful", "quirky", "relaxed", "serene", "sharp",
  "stoic", "swift", "tender", "trusting", "upbeat", "vibrant", "wizardly", "zealous", "zen", "witty",
];

const SURNAMES = [
  "babbage", "bohr", "curie", "darwin", "dijkstra", "einstein", "euler", "faraday", "fermi", "feynman",
  "galileo", "gauss", "goodall", "hamilton", "hawking", "hopper", "hypatia", "johnson", "kepler", "knuth",
  "lamport", "liskov", "lovelace", "maxwell", "meitner", "mendel", "newton", "noether", "pasteur", "planck",
  "ramanujan", "ritchie", "shannon", "tesla", "thompson", "torvalds", "turing", "wozniak", "wu", "yonath",
];

/** A Docker-style name such as `brave-lovelace`, for an Action the user didn't name. */
export function randomActionName(random: () => number = Math.random): string {
  return `${pick(ADJECTIVES, random)}-${pick(SURNAMES, random)}`;
}

function pick(words: readonly string[], random: () => number): string {
  return words[Math.min(Math.floor(random() * words.length), words.length - 1)] ?? "";
}
