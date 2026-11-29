/**
 * Syntax color schemes for payloads, the JSON tree and the editors. Each preset's
 * light and dark colors live in `index.css` under `data-code-theme`.
 */
export const CODE_THEMES = {
  default: { label: "KUI" },
  github: { label: "GitHub" },
  one: { label: "One" },
  solarized: { label: "Solarized" },
  gruvbox: { label: "Gruvbox" },
} as const;

export type CodeTheme = keyof typeof CODE_THEMES;

export const DEFAULT_CODE_THEME: CodeTheme = "default";

export const isCodeTheme = (value: unknown): value is CodeTheme =>
  typeof value === "string" && Object.hasOwn(CODE_THEMES, value);

export function applyCodeTheme(root: HTMLElement, theme: unknown) {
  root.dataset.codeTheme = isCodeTheme(theme) ? theme : DEFAULT_CODE_THEME;
}
