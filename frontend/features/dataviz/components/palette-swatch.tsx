import type { Palette } from "../spec";

/** The first four series colours of a palette, drawn by the same CSS the chart uses. */
export function PaletteSwatch({ name }: { name: Palette }) {
  return (
    <span data-palette={name === "default" ? undefined : name} aria-hidden className="flex gap-0.5">
      {[1, 2, 3, 4].map((n) => (
        <span key={n} className="size-2.5 rounded-full" style={{ backgroundColor: `var(--chart-${n})` }} />
      ))}
    </span>
  );
}
