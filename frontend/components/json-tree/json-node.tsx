import { useMemo } from "react";

import { inspectEmbedded, isContainer, type Embedded, type JsonValue } from "@/lib/json-tree";

import { ContainerNode } from "./container-node";
import { LeafNode } from "./leaf-node";

export interface NodeProps {
  /** Object key or array index; null for the root. */
  label: string | number | null;
  value: JsonValue;
  depth: number;
  openDepth: number;
}

/** One entry of the document: an expandable container (or a string holding one), or a plain value. */
export function JsonNode({ label, value, depth, openDepth }: NodeProps) {
  // Parsed here, once per value, so a big JSON string costs nothing until its row is rendered.
  const embedded = useMemo<Embedded>(
    () => (typeof value === "string" ? inspectEmbedded(value) : { kind: "text" }),
    [value],
  );
  const container = embedded.kind === "json" ? embedded.value : isContainer(value) ? value : undefined;
  return container ? (
    <ContainerNode
      label={label}
      container={container}
      isEmbedded={embedded.kind === "json"}
      depth={depth}
      openDepth={openDepth}
    />
  ) : (
    <LeafNode label={label} value={value} error={embedded.kind === "broken" ? embedded.error : undefined} />
  );
}
