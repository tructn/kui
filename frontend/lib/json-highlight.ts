export type JsonTokenKind = "key" | "string" | "number" | "boolean" | "null" | "punct" | "plain";

export interface JsonToken {
  kind: JsonTokenKind;
  text: string;
}

/** Past this size the text is shown unhighlighted, so a huge payload can't freeze the panel with span nodes. */
export const MAX_HIGHLIGHT_CHARS = 200_000;

const TOKEN = /"(?:[^"\\\n]|\\.)*"?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|\btrue\b|\bfalse\b|\bnull\b|[{}[\],:]/g;

/** Splits JSON-ish text into coloured runs. Never throws: text that isn't JSON just yields more `plain` runs. */
export function tokenizeJson(text: string): JsonToken[] {
  if (text.length > MAX_HIGHLIGHT_CHARS) return [{ kind: "plain", text }];
  const tokens: JsonToken[] = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const start = m.index;
    if (start > last) tokens.push({ kind: "plain", text: text.slice(last, start) });
    const value = m[0];
    last = start + value.length;
    tokens.push({ kind: kindOf(value, text, last), text: value });
  }
  if (last < text.length) tokens.push({ kind: "plain", text: text.slice(last) });
  return tokens;
}

function kindOf(value: string, text: string, end: number): JsonTokenKind {
  switch (value[0]) {
    case '"':
      return /^\s*:/.test(text.slice(end, end + 32)) ? "key" : "string";
    case "t":
    case "f":
      return "boolean";
    case "n":
      return "null";
    case "{":
    case "}":
    case "[":
    case "]":
    case ",":
    case ":":
      return "punct";
    default:
      return "number";
  }
}
