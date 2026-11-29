import { EditorView } from "@codemirror/view";

/** Blends the editor into the surrounding input group and themes the popups. */
export const baseTheme = EditorView.theme({
  "&": { fontSize: "var(--text-code)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.5" },
  ".cm-content": { caretColor: "var(--foreground)" },
  ".cm-placeholder": { color: "var(--muted-foreground)" },
  ".cm-tooltip": {
    backgroundColor: "var(--popover)",
    color: "var(--popover-foreground)",
    border: "1px solid var(--border)",
    borderRadius: "8px",
    overflow: "hidden",
    boxShadow: "0 8px 24px rgb(0 0 0 / 0.12)",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul": {
    fontFamily: "var(--font-mono)",
    fontSize: "var(--text-code)",
    maxHeight: "18rem",
    minWidth: "22rem",
  },
  ".cm-tooltip.cm-tooltip-autocomplete > ul > li": { padding: "3px 10px", display: "flex", gap: "16px" },
  ".cm-tooltip-autocomplete ul li[aria-selected]": {
    backgroundColor: "var(--accent)",
    color: "var(--accent-foreground)",
  },
  ".cm-completionLabel": { flex: "1" },
  ".cm-completionDetail": {
    fontStyle: "normal",
    color: "var(--muted-foreground)",
    marginLeft: "auto",
    fontFamily: "var(--font-sans)",
    fontSize: "11.5px",
  },
  ".cm-completionMatchedText": { textDecoration: "none", fontWeight: "600" },
  ".cm-diagnostic": { padding: "4px 10px", fontSize: "12px" },
  ".cm-diagnostic-error": { borderLeft: "3px solid var(--destructive)" },
  ".cm-lintRange-error": {
    backgroundImage: "none",
    textDecoration: "underline wavy var(--destructive)",
    textUnderlineOffset: "3px",
  },
});

export const singleLineTheme = EditorView.theme({
  ".cm-scroller": { overflowX: "auto", scrollbarWidth: "none" },
  ".cm-content": { padding: "5px 0" },
  ".cm-line": { padding: "0 8px" },
});

/** Fills the resizable box it sits in, with a gutter of line numbers like a SQL console. */
export const multiLineTheme = EditorView.theme({
  "&": { height: "100%" },
  ".cm-scroller": { overflow: "auto", scrollbarWidth: "thin" },
  ".cm-content": { padding: "8px 0" },
  ".cm-line": { padding: "0 12px 0 10px" },
  ".cm-gutters": {
    backgroundColor: "color-mix(in oklab, var(--muted) 45%, transparent)",
    color: "var(--muted-foreground)",
    borderRight: "1px solid var(--border)",
  },
  ".cm-lineNumbers .cm-gutterElement": {
    padding: "0 8px 0 12px",
    minWidth: "32px",
    fontSize: "0.9em",
    opacity: "0.7",
  },
  ".cm-activeLine": { backgroundColor: "color-mix(in oklab, var(--muted) 40%, transparent)" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--foreground)" },
  ".cm-activeLineGutter.cm-gutterElement": { opacity: "1" },
  "&.cm-focused .cm-matchingBracket": {
    backgroundColor: "color-mix(in oklab, var(--primary) 18%, transparent)",
    outline: "1px solid color-mix(in oklab, var(--primary) 40%, transparent)",
    borderRadius: "2px",
  },
  "&.cm-focused .cm-nonmatchingBracket": {
    backgroundColor: "color-mix(in oklab, var(--destructive) 20%, transparent)",
  },
});
