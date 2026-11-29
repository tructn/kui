import { useMemo, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

import { type PayloadView, payloadViews, renderPayload, truncationNotice } from "../payload-view";
import type { Payload } from "../types";
import { JsonCode } from "@/components/json-code";
import { JsonTree, JsonTreeBoundary } from "@/components/json-tree";

const VIEW_LABELS: Record<PayloadView, string> = { json: "JSON", tree: "Tree", base64: "Base64" };

/**
 * Which view (Tree / JSON / Base64) a payload is shown in, and its text in that view.
 * The choice is kept when `payload` changes, unless the new payload can't show it (a JSON document has
 * no JSON tab, plain text has no tree, binary only has base64); it then takes its first view.
 */
export function usePayloadView(payload: Payload | null) {
  const [view, setView] = useState<PayloadView>("tree");
  const views = payload ? payloadViews(payload) : [];
  const shown = views.includes(view) ? view : (views[0] ?? "base64");
  const text = useMemo(() => (payload ? renderPayload(payload, shown) : null), [payload, shown]);
  return { views, shown, setView, text };
}

interface PayloadViewTabsProps {
  views: PayloadView[];
  value: PayloadView;
  onChange: (view: PayloadView) => void;
  /** Smaller tabs, for inside a table row. */
  compact?: boolean;
  /** Names the payload for screen readers, e.g. "Show value as". */
  label?: string;
}

/** The Tree / JSON / Base64 switch above a payload. */
export function PayloadViewTabs({ views, value, onChange, compact, label = "Show as" }: PayloadViewTabsProps) {
  return (
    <Tabs value={value} onValueChange={(v) => onChange(v as PayloadView)}>
      <TabsList aria-label={label} className={cn(compact && "group-data-horizontal/tabs:h-6 p-0.5")}>
        {views.map((v) => (
          <TabsTrigger key={v} value={v} className={cn(compact && "px-1.5 font-sans text-xs")}>
            {VIEW_LABELS[v]}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  );
}

/** "UTF-8" or "Binary": how the payload's bytes are encoded. */
export function encodingLabel(payload: Payload) {
  return payload.encoding === "utf8" ? "UTF-8" : "Binary";
}

/** A payload's text in the chosen view: the JSON tree, or plain text. `className` styles either. */
export function PayloadBody({ view, text, className }: { view: PayloadView; text: string; className?: string }) {
  const plain = <JsonCode text={text} className={cn("p-3", className)} />;
  // `key` gives each payload a fresh boundary, so one failure doesn't stick to the next message.
  return view === "tree" ? (
    <JsonTreeBoundary key={text} fallback={plain}>
      <JsonTree text={text} className={className} />
    </JsonTreeBoundary>
  ) : (
    plain
  );
}

/** Warns that a payload is cut off, and where its full bytes are. Renders nothing for a complete one. */
export function TruncationNotice({ payload, className }: { payload: Payload; className?: string }) {
  const notice = truncationNotice(payload);
  if (!notice) return null;
  return (
    <p
      role="status"
      className={cn(
        "rounded-md border border-amber-500/50 bg-amber-500/10 px-2 py-1 font-sans text-xs text-foreground",
        className,
      )}
    >
      <Badge variant="outline" className="mr-2">
        {notice}
      </Badge>
      Copy is off for a partial payload. Use Copy to topic or export for the full bytes.
    </p>
  );
}
