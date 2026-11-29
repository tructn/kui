import { formatKeyValueLines, parseKeyValueLines } from "@/lib/key-value";

import type { Locale, RecordTemplate } from "./types";

/** The template as edited: key, value and headers as the text of their fields. */
export interface Draft {
  key: string;
  value: string;
  headers: string;
}

export function toDraft(template: Omit<RecordTemplate, "locale">): Draft {
  return {
    key: template.key ?? "",
    value: template.value,
    headers: formatKeyValueLines(Object.fromEntries(template.headers.map((h) => [h.key, h.value]))),
  };
}

export function sameDraft(a: Draft, b: Draft): boolean {
  return a.key === b.key && a.value === b.value && a.headers === b.headers;
}

export function toTemplate(draft: Draft, locale: Locale): RecordTemplate {
  return {
    key: draft.key || null,
    value: draft.value,
    headers: parseKeyValueLines(draft.headers).map(([key, value]) => ({ key, value })),
    locale,
  };
}

/** `text` with `snippet` replacing the range `start`..`end`, and where the cursor belongs afterwards. */
export function spliceSnippet(text: string, start: number, end: number, snippet: string) {
  return { text: text.slice(0, start) + snippet + text.slice(end), cursor: start + snippet.length };
}
