import { create } from "zustand";
import { persist } from "zustand/middleware";

import { applyAccent, applyRibbon, DEFAULT_ACCENT, isAccent, type Accent } from "@/lib/accent";
import { applyCodeTheme, DEFAULT_CODE_THEME, type CodeTheme } from "@/lib/code-theme";
import { settingsStorage } from "@/lib/settings-storage";
import { rememberSplashAccent } from "@/lib/splash";

export { ACCENTS, type Accent } from "@/lib/accent";
export { CODE_THEMES, type CodeTheme } from "@/lib/code-theme";

/** Fonts the user can pick in Settings → Appearance. All but "system" and "sf-mono" ship with the app; SF Mono is Apple's and only exists on macOS. */
export const UI_FONTS = {
  inter: { label: "Inter", stack: "'Inter Variable', ui-sans-serif, system-ui, sans-serif" },
  "mona-sans": { label: "Mona Sans", stack: "'Mona Sans Variable', ui-sans-serif, system-ui, sans-serif" },
  "be-vietnam-pro": { label: "Be Vietnam Pro", stack: "'Be Vietnam Pro', ui-sans-serif, system-ui, sans-serif" },
  "shantell-sans": { label: "Sketch (Shantell Sans)", stack: "'Shantell Sans Variable', 'Comic Sans MS', ui-sans-serif, cursive" },
  system: { label: "System", stack: "ui-sans-serif, system-ui, -apple-system, sans-serif" },
} as const;

export const CODE_FONTS = {
  "jetbrains-mono": { label: "JetBrains Mono", stack: "'JetBrains Mono Variable', ui-monospace, monospace" },
  "fira-code": { label: "Fira Code", stack: "'Fira Code Variable', ui-monospace, monospace" },
  "cascadia-code": { label: "Cascadia Code", stack: "'Cascadia Code Variable', ui-monospace, monospace" },
  "source-code-pro": { label: "Source Code Pro", stack: "'Source Code Pro Variable', ui-monospace, monospace" },
  "victor-mono": { label: "Victor Mono", stack: "'Victor Mono Variable', ui-monospace, monospace" },
  "sf-mono": { label: "SF Mono", stack: "'SF Mono', SFMono-Regular, ui-monospace, Menlo, monospace" },
  system: { label: "System", stack: "ui-monospace, SFMono-Regular, Menlo, monospace" },
} as const;

export type UiFont = keyof typeof UI_FONTS;
export type CodeFont = keyof typeof CODE_FONTS;

/** Root font size in px; Tailwind sizes are rem-based, so this scales text and spacing together. */
export const UI_FONT_SIZES = [13, 14, 15, 16, 17, 18, 20] as const;

export const CODE_FONT_SIZES = [11, 12, 13, 14, 15, 16] as const;

interface Appearance {
  accent: Accent;
  /** A raised, glossy 3D finish on accent-filled buttons, switches and checkboxes. */
  ribbon: boolean;
  /** Syntax colors for payloads, the JSON tree and the editors. */
  codeTheme: CodeTheme;
  uiFont: UiFont;
  codeFont: CodeFont;
  uiFontSize: number;
  /** Font size in px for all code-font text: editors, payloads and data tables. */
  codeFontSize: number;
  /** Programming ligatures like `->`, `=>`, `!=` (JetBrains Mono, Fira Code, Cascadia Code, Victor Mono). */
  codeLigatures: boolean;
}

interface AppearanceState extends Appearance {
  update: (patch: Partial<Appearance>) => void;
  /** Restores the default fonts; the accent color, finish and code theme are kept. */
  resetFonts: () => void;
}

const DEFAULTS: Appearance = {
  accent: DEFAULT_ACCENT,
  ribbon: false,
  codeTheme: DEFAULT_CODE_THEME,
  uiFont: "inter",
  codeFont: "jetbrains-mono",
  uiFontSize: 16,
  codeFontSize: 13,
  codeLigatures: true,
};

export const useAppearance = create<AppearanceState>()(
  persist(
    (set) => ({
      ...DEFAULTS,
      update: (patch) => set(patch),
      resetFonts: () => set(({ accent, ribbon, codeTheme }) => ({ ...DEFAULTS, accent, ribbon, codeTheme })),
    }),
    { name: "kui.appearance", storage: settingsStorage() },
  ),
);

/** `index.css` maps Tailwind's font-sans / font-mono onto these variables. */
function applyAppearance({ accent, ribbon, codeTheme, uiFont, codeFont, uiFontSize, codeFontSize, codeLigatures }: Appearance) {
  const root = document.documentElement;
  const style = root.style;
  // A stale or hand-edited accent falls back to the default.
  applyAccent(root, isAccent(accent) ? accent : DEFAULTS.accent);
  applyRibbon(root, ribbon === true);
  rememberSplashAccent();
  applyCodeTheme(root, codeTheme);
  // A stale persisted key (e.g. a font that was removed) falls back to the default.
  style.setProperty("--app-font-sans", (UI_FONTS[uiFont] ?? UI_FONTS[DEFAULTS.uiFont]).stack);
  style.setProperty("--app-font-mono", (CODE_FONTS[codeFont] ?? CODE_FONTS[DEFAULTS.codeFont]).stack);
  style.setProperty("font-size", `${UI_FONT_SIZES.includes(uiFontSize as never) ? uiFontSize : DEFAULTS.uiFontSize}px`);
  style.setProperty("--app-code-size", `${codeFontSize}px`);
  style.setProperty("--app-code-ligatures", codeLigatures ? "normal" : "none");
}

// Same pattern as the theme store: apply at startup, then on every change.
applyAppearance(useAppearance.getState());
useAppearance.subscribe(applyAppearance);
