import { BodyPanel } from "@/components/body-panel";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { formatDuration } from "../draft";
import { decodedMskValue } from "../msk";
import type { Body, ExecutionDetail } from "../types";
import { ExecutionStatusBadge } from "./status-badges";

/** One finished invocation: status, error, and the response, request and decoded value in tabs. */
export function ExecutionView({ detail }: { detail: ExecutionDetail }) {
  const decoded = detail.request ? decodedMskValue(detail.request.text) : null;

  return (
    <section aria-label="Execution" className="flex min-h-0 flex-1 flex-col gap-3 p-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <ExecutionStatusBadge status={detail.status} />
        <span className="font-mono">{detail.function}</span>
        <span className="text-muted-foreground">
          partition {detail.partition} · offset {detail.offset} · {formatDuration(detail.durationMs)}
        </span>
      </div>
      {detail.error && (
        <p className="rounded-md bg-destructive/10 p-2.5 font-mono text-code break-all whitespace-pre-wrap text-destructive">
          {detail.error}
        </p>
      )}
      <Tabs defaultValue={detail.response ? "response" : "request"} className="min-h-0 flex-1">
        <TabsList>
          <TabsTrigger value="response">Response</TabsTrigger>
          <TabsTrigger value="request">Request</TabsTrigger>
          {decoded != null && <TabsTrigger value="value">Message value</TabsTrigger>}
        </TabsList>
        <TabsContent value="response" className="min-h-0">
          <BodyView body={detail.response} empty="No response." />
        </TabsContent>
        <TabsContent value="request" className="min-h-0">
          <BodyView body={detail.request} empty="Not sent: the payload couldn't be built." />
        </TabsContent>
        {decoded != null && (
          <TabsContent value="value" className="min-h-0">
            <BodyView body={{ text: decoded, truncated: false }} empty="" />
          </TabsContent>
        )}
      </Tabs>
    </section>
  );
}

function BodyView({ body, empty }: { body: Body | null; empty: string }) {
  return <BodyPanel text={body?.text ?? null} truncated={body?.truncated} empty={empty} />;
}
