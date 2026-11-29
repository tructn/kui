import { describe, expect, test } from "bun:test";

import { maskAddress, maskClusterName, maskPort, newMaskSeed } from "./mask";

const SEEDS = Array.from({ length: 50 }, (_, i) => i * 7919);

describe("maskAddress", () => {
  test("returns the value when not hidden", () => {
    expect(maskAddress("broker-1:9092", null)).toBe("broker-1:9092");
  });

  test("hides it behind a fake that is stable for one seed", () => {
    const masked = maskAddress("broker-1:9092", 1);
    expect(masked).not.toContain("broker-1");
    expect(maskAddress("broker-1:9092", 1)).toBe(masked);
  });

  test("a new seed picks other fakes", () => {
    const fakes = new Set(SEEDS.map((seed) => maskAddress("broker-1:9092", seed)));
    expect(fakes.size).toBeGreaterThan(1);
  });

  test("the fake doesn't track the real length", () => {
    const lengths = new Set(["a", "ab", "abc", "abcd", "abcde"].map((v) => maskAddress(v, 1).length));
    expect(lengths.size).toBeGreaterThan(1);
    expect(maskAddress("x".repeat(500), 1).length).toBeLessThan(40);
  });
});

describe("maskPort", () => {
  test("returns the port when not hidden", () => {
    expect(maskPort(9092, null)).toBe("9092");
  });

  test("hides it", () => {
    expect(maskPort(9092, 1)).not.toBe("9092");
  });
});

describe("maskClusterName", () => {
  test("returns the name when not hidden", () => {
    expect(maskClusterName("prod", 0, null)).toBe("prod");
  });

  test("never shows the real name", () => {
    expect(maskClusterName("prod", 0, 1)).not.toContain("prod");
  });

  test("keeps every position distinct, even past the end of the list", () => {
    for (const seed of [0, 1, newMaskSeed()]) {
      const names = Array.from({ length: 25 }, (_, i) => maskClusterName("c", i, seed));
      expect(new Set(names).size).toBe(25);
    }
  });

  test("a new seed picks other fakes", () => {
    const fakes = new Set(SEEDS.map((seed) => maskClusterName("prod", 0, seed)));
    expect(fakes.size).toBeGreaterThan(1);
  });

  test("tolerates a missing position", () => {
    expect(maskClusterName("prod", -1, 1)).toBeString();
  });
});
