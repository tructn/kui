/**
 * Accent colors. A preset's light/dark values live in `index.css` per `data-accent`.
 * Anything else is a custom `#rrggbb` color picked by the user, applied as
 * inline CSS variables.
 */
export const ACCENTS = {
  aurora: { label: "Aurora" },
  sunset: { label: "Sunset" },
  ocean: { label: "Ocean" },
  indigo: { label: "Electric Indigo" },
  violet: { label: "Hyper Violet" },
  blue: { label: "Digital Blue" },
  cyan: { label: "Bright Cyan" },
  mint: { label: "Laser Mint" },
  orange: { label: "Sunset Orange" },
  pink: { label: "Punch Pink" },
  neutral: { label: "Neutral" },
} as const;

export type AccentPreset = keyof typeof ACCENTS;
/** A preset name, or a custom color as `#rrggbb`. */
export type Accent = AccentPreset | `#${string}`;

export const DEFAULT_ACCENT: AccentPreset = "mint";

export const isPreset = (value: string): value is AccentPreset => Object.hasOwn(ACCENTS, value);
export const isCustomColor = (value: string): value is `#${string}` => /^#[0-9a-f]{6}$/i.test(value);
export const isAccent = (value: unknown): value is Accent =>
  typeof value === "string" && (isPreset(value) || isCustomColor(value));

// The same near-white and near-black the presets use for text on the accent.
const LIGHT_TEXT = "oklch(0.985 0 0)";
const DARK_TEXT = "oklch(0.205 0 0)";
/**
 * Above this luminance, text turns dark. Strict WCAG contrast flips to dark text
 * near 0.18, which puts black on mid-tone blues, reds and purples where white reads
 * better. 0.4 keeps white on those and only goes dark on yellows, limes and pastels.
 */
const DARK_TEXT_ABOVE = 0.4;

/** WCAG relative luminance of a `#rrggbb` color. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** White text on the accent, unless the accent is light enough to need dark text. */
export function readableForeground(hex: string): string {
  return luminance(hex) > DARK_TEXT_ABOVE ? DARK_TEXT : LIGHT_TEXT;
}

/**
 * Presets switch on `data-accent` (see `index.css`). A custom color sets
 * `--brand` inline, which beats those rules, and is the same in light and dark.
 */
export function applyAccent(root: HTMLElement, accent: Accent) {
  if (isCustomColor(accent)) {
    root.dataset.accent = "custom";
    root.style.setProperty("--brand", accent);
    root.style.setProperty("--brand-foreground", readableForeground(accent));
  } else {
    root.dataset.accent = isPreset(accent) ? accent : DEFAULT_ACCENT;
    root.style.removeProperty("--brand");
    root.style.removeProperty("--brand-foreground");
  }
}

/** The glossy, folded "ribbon" finish on accent fills; see `[data-ribbon]` in `index.css`. */
export function applyRibbon(root: HTMLElement, ribbon: boolean) {
  root.toggleAttribute("data-ribbon", ribbon);
}
