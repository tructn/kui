import { useState } from "react";

import type { JsonValue } from "@/lib/json-tree";
import { cn } from "@/lib/utils";

import { InvalidJsonBadge } from "./badges";
import { STRING_CLAMP } from "./constants";
import { NodeLabel, TreeRow } from "./tree-row";

interface LeafNodeProps {
  label: string | number | null;
  value: JsonValue;
  /** Set for a string that looks like JSON but couldn't be parsed. */
  error?: string;
}

/** A plain value. */
export function LeafNode({ label, value, error }: LeafNodeProps) {
  return (
    <TreeRow>
      <div className="flex min-w-0 flex-1 items-baseline gap-1">
        <span className="size-(--text-code) shrink-0" />
        <NodeLabel label={label} />
        {error != null && <InvalidJsonBadge error={error} />}
        {typeof value === "string" ? <StringValue value={value} /> : <ScalarValue value={value} />}
      </div>
    </TreeRow>
  );
}

function StringValue({ value }: { value: string }) {
  const [expanded, setExpanded] = useState(false);
  const clipped = value.length > STRING_CLAMP;
  return (
    <span className="min-w-0 text-json-string break-all whitespace-pre-wrap">
      "{expanded || !clipped ? value : value.slice(0, STRING_CLAMP)}"
      {clipped && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="ml-1 rounded font-sans text-xs text-primary underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/60"
        >
          {expanded ? "less" : `+${value.length - STRING_CLAMP} more`}
        </button>
      )}
    </span>
  );
}

function ScalarValue({ value }: { value: Exclude<JsonValue, string> }) {
  return (
    <span
      className={cn(
        typeof value === "number" && "text-json-number",
        typeof value === "boolean" && "text-json-boolean",
        value === null && "text-json-null italic",
      )}
    >
      {String(value)}
    </span>
  );
}
