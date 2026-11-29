import { CopyButton } from "@/components/copy-button";
import { JsonCode } from "@/components/json-code";
import { prettyJson } from "@/lib/format";

interface BodyPanelProps {
  /** The raw text; JSON is pretty-printed and highlighted. Null shows `empty`. */
  text: string | null;
  /** Shown when there is no text. */
  empty: string;
  truncated?: boolean;
}

/** The body of a Response / Request / Message value tab: highlighted text with a copy button. */
export function BodyPanel({ text, empty, truncated }: BodyPanelProps) {
  if (text == null) return <p className="py-2 text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="relative flex h-full min-h-0 flex-col">
      <div className="absolute top-1.5 right-1.5">
        <CopyButton value={text} label="Copy" />
      </div>
      <JsonCode text={prettyJson(text)} className="min-h-0 flex-1 rounded-md bg-muted/50 p-3 pr-10" />
      {truncated && <p className="pt-1 text-xs text-muted-foreground">Cut to the first 16 KiB.</p>}
    </div>
  );
}
