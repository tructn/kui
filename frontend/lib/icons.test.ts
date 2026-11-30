import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const FRONTEND = join(import.meta.dir, "..");
const ALLOWED = new Set(["lib/icons.ts", "lib/icons.test.ts"]);

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "node_modules" ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("icons", () => {
  test("glyphs are imported only through lib/icons", () => {
    const offenders = sources(FRONTEND)
      .map((path) => relative(FRONTEND, path).replaceAll("\\", "/"))
      .filter((path) => !ALLOWED.has(path) && !path.startsWith("components/ui/"))
      .filter((path) => readFileSync(join(FRONTEND, path), "utf8").includes('"lucide-react"'));
    expect(offenders).toEqual([]);
  });
});
