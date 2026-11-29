import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { icons } from "@/lib/icons";
import { describeSize, entriesOf, type JsonContainer } from "@/lib/json-tree";
import { cn } from "@/lib/utils";

import { JsonBadge } from "./badges";
import { collapsedPreview } from "./collapsed-preview";
import { PAGE_SIZE } from "./constants";
import { JsonNode, type NodeProps } from "./json-node";
import { useShowCounts } from "./show-counts";
import { NodeLabel, TreeRow } from "./tree-row";

interface ContainerNodeProps extends Omit<NodeProps, "value"> {
  container: JsonContainer;
  /** The container was parsed out of a string. */
  isEmbedded: boolean;
}

export function ContainerNode({ label, container, isEmbedded, depth, openDepth }: ContainerNodeProps) {
  const [open, setOpen] = useState(depth < openDepth);
  // Children mount on first open and stay, so collapsing can animate them away.
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const entries = useMemo(() => (mounted ? entriesOf(container) : []), [mounted, container]);
  const isArray = Array.isArray(container);
  const closing = isArray ? "]" : "}";
  const showCounts = useShowCounts();
  const remaining = entries.length - visible;

  const toggle = () => {
    setMounted(true);
    setOpen(!open);
  };

  return (
    <div>
      <TreeRow>
        {/* Not a <button>: WebKit can't select text inside one. The chevron is the keyboard target. */}
        <div
          onClick={() => {
            // Dragging across the row to select its text ends in a click; that shouldn't fold it.
            if (!window.getSelection()?.toString()) toggle();
          }}
          className="flex min-w-0 flex-1 cursor-pointer items-baseline gap-1 rounded select-text"
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggle();
            }}
            aria-expanded={open}
            aria-label={open ? "Collapse" : "Expand"}
            className="shrink-0 rounded outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
          >
            <icons.chevronRight
              className={cn(
                "size-(--text-code) translate-y-0.5 text-muted-foreground transition-transform duration-200",
                open && "rotate-90 text-primary",
              )}
            />
          </button>
          <NodeLabel label={label} />
          <span className="text-json-punct">{isArray ? "[" : "{"}</span>
          {isEmbedded && <JsonBadge />}
          {open ? (
            showCounts && <span className="px-1 font-sans text-xs text-muted-foreground">{describeSize(container)}</span>
          ) : (
            <span className="min-w-0 truncate text-muted-foreground">
              {collapsedPreview(container, showCounts)}
              <span className="text-json-punct">{closing}</span>
            </span>
          )}
        </div>
      </TreeRow>
      {/* 0fr -> 1fr animates to the content's own height, which a plain height transition can't. */}
      <div
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-200 ease-out",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {mounted && (
            <div className="ml-[calc(var(--text-code)/2)] border-l border-border pl-3 transition-colors hover:border-primary/50">
              {entries.slice(0, visible).map(([key, child], i) => (
                <div
                  key={key}
                  className="animate-in duration-200 fill-mode-backwards fade-in-0 slide-in-from-top-1"
                  style={{ animationDelay: `${Math.min(i, 12) * 18}ms` }}
                >
                  <JsonNode label={key} value={child} depth={depth + 1} openDepth={openDepth} />
                </div>
              ))}
              {remaining > 0 && (
                <Button variant="ghost" size="xs" className="my-0.5" onClick={() => setVisible((v) => v + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, remaining)} more · {remaining} left
                </Button>
              )}
              <span className="text-json-punct">{closing}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
