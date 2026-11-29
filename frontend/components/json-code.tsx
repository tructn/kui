import { useMemo } from "react";

import { type JsonTokenKind, tokenizeJson } from "@/lib/json-highlight";
import { cn } from "@/lib/utils";

const KIND_CLASS: Record<JsonTokenKind, string | undefined> = {
  key: "text-json-key",
  string: "text-json-string",
  number: "text-json-number",
  boolean: "text-json-boolean",
  null: "text-json-null italic",
  punct: "text-json-punct",
  plain: undefined,
};

/** Text with JSON syntax colours. Tokens are rendered as text nodes, never as HTML. */
export function JsonCode({ text, className }: { text: string; className?: string }) {
  const tokens = useMemo(() => tokenizeJson(text), [text]);
  return (
    <pre className={cn("overflow-auto font-mono text-code leading-relaxed break-all whitespace-pre-wrap", className)}>
      {tokens.map((t, i) => (
        <span key={i} className={KIND_CLASS[t.kind]}>
          {t.text}
        </span>
      ))}
    </pre>
  );
}
