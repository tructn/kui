import { useMemo, useState } from "react";

import { describeSize, parseTree } from "@/lib/json-tree";
import { cn } from "@/lib/utils";

import { DEFAULT_OPEN_DEPTH } from "./constants";
import { JsonNode } from "./json-node";
import { ShowCountsProvider } from "./show-counts";
import { TreeToolbar } from "./tree-toolbar";
import { useCopySelection } from "./use-copy-selection";

interface JsonTreeProps {
  /** The payload's text; renders nothing unless it holds a JSON object or array (or a string holding one). */
  text: string;
  /** Containers at this depth or deeper start collapsed. */
  openDepth?: number;
  className?: string;
}

/**
 * A JSON document as a tree that expands and collapses. A string that holds JSON, however deep
 * in the document, is shown as the object it holds, tagged JSON.
 */
export function JsonTree({ text, openDepth = DEFAULT_OPEN_DEPTH, className }: JsonTreeProps) {
  const root = useMemo(() => parseTree(text), [text]);
  const [showCounts, setShowCounts] = useState(true);
  // Remounting the nodes resets every one to `openDepth`; that's how Expand/Collapse all work.
  const [fold, setFold] = useState({ openDepth, epoch: 0 });
  const foldTo = (depth: number) => setFold((f) => ({ openDepth: depth, epoch: f.epoch + 1 }));
  const selection = useCopySelection();
  if (!root) return null;

  return (
    <div className={cn("flex min-h-0 flex-col overflow-hidden rounded-lg bg-muted", className)}>
      <TreeToolbar
        size={showCounts ? describeSize(root) : null}
        showCounts={showCounts}
        onToggleCounts={() => setShowCounts(!showCounts)}
        copiedSelection={selection.copied}
        onExpandAll={() => foldTo(Infinity)}
        onCollapseAll={() => foldTo(1)}
      />
      <div
        ref={selection.ref}
        onMouseUp={selection.onMouseUp}
        className="min-h-0 flex-1 overflow-auto p-2 font-mono text-code leading-relaxed"
      >
        <ShowCountsProvider value={showCounts}>
          <JsonNode key={fold.epoch} label={null} value={root} depth={0} openDepth={fold.openDepth} />
        </ShowCountsProvider>
      </div>
    </div>
  );
}
