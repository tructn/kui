import { memo } from "react";

import { CopyButton } from "@/components/copy-button";
import { Button } from "@/components/ui/button";
import { formatBytes } from "@/lib/format";
import { icons } from "@/lib/icons";

import type { KafkaMessage, Payload } from "../types";
import { NullValue } from "./null-value";
import { encodingLabel, PayloadBody, PayloadViewTabs, TruncationNotice, usePayloadView } from "./payload-view-tabs";

interface MessagePreviewRowProps {
  message: KafkaMessage;
  colSpan: number;
}

/**
 * The row under an expanded message: key, headers and value, for a quick look
 * without opening the side panel. The key is shown as plain text; the value
 * switches between JSON and Base64 and copies like it does there. Pinned to the visible width of the table frame,
 * like `TableStateRow`, so it doesn't scroll away sideways.
 */
// Memoized: expanding one row re-renders the table, but not the previews already open.
export const MessagePreviewRow = memo(function MessagePreviewRow({ message, colSpan }: MessagePreviewRowProps) {
  return (
    // data-preview opts out of the row enter animation (see index.css).
    <tr data-slot="table-row" data-preview="" className="border-b bg-muted/40">
      <td colSpan={colSpan} className="p-0">
        {/* content-visibility skips layout and paint for previews scrolled out of view. */}
        <dl className="sticky left-0 grid [contain-intrinsic-size:auto_10rem] [content-visibility:auto] w-[100cqw] grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-2 pt-1 pr-3 pb-3 pl-10">
          <dt className="text-muted-foreground">Key</dt>
          <dd className="break-all whitespace-pre-wrap">{message.key?.text ?? <NullValue />}</dd>
          <dt className="text-muted-foreground">Headers</dt>
          <dd className="flex flex-wrap gap-x-3 gap-y-0.5">
            {message.headers.length === 0 && <span className="text-muted-foreground italic">none</span>}
            {message.headers.map((h, i) => (
              <span key={i} className="break-all">
                <span className="text-muted-foreground">{h.key}=</span>
                {h.value ?? <NullValue />}
              </span>
            ))}
          </dd>
          <PreviewValue payload={message.value} />
        </dl>
      </td>
    </tr>
  );
});

/** The value in the preview: its Tree / JSON / Base64 switch, encoding, size and a copy button, then the text. */
function PreviewValue({ payload }: { payload: Payload | null }) {
  const { views, shown, setView, text } = usePayloadView(payload);
  return (
    <>
      <dt className="pt-1 text-muted-foreground">Value</dt>
      <dd className="flex min-w-0 flex-col gap-1">
        {payload == null || text == null ? (
          <span className="pt-1">
            <NullValue />
          </span>
        ) : (
          <>
            <div className="flex items-center gap-2 font-sans text-muted-foreground">
              <PayloadViewTabs views={views} value={shown} onChange={setView} compact label="Show value as" />
              <span>
                {encodingLabel(payload)} · {formatBytes(payload.size)}
              </span>
              <CopyValue payload={payload} text={text} />
            </div>
            <TruncationNotice payload={payload} />
            <PayloadBody view={shown} text={text} className="max-h-[70vh] min-h-48 rounded-md border bg-background" />
          </>
        )}
      </dd>
    </>
  );
}

function CopyValue({ payload, text }: { payload: Payload; text: string }) {
  if (!payload.truncated) return <CopyButton value={text} label="Copy value" />;
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      disabled
      aria-label="Copy value (unavailable: payload is truncated)"
      title="Truncated payload: copy would give a partial value"
    >
      <icons.copy />
    </Button>
  );
}
