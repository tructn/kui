import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import type { FunctionOutput, OutputStream } from "../types";

const STREAM_CLASSES: Record<OutputStream, string> = {
  stdout: "",
  stderr: "text-amber-700 dark:text-amber-400",
  kui: "text-muted-foreground",
};

/** Pixels from the bottom that still count as following the output. */
const FOLLOW_SLACK = 24;

/** The function's output, newest at the bottom. Rendered as text: a function may print anything. */
export function FunctionConsole({ output, className }: { output: FunctionOutput | undefined; className?: string }) {
  const ref = useRef<HTMLPreElement>(null);
  const following = useRef(true);
  const lines = output?.lines ?? [];
  const last = lines.at(-1)?.seq;

  useEffect(() => {
    const el = ref.current;
    if (el && following.current) el.scrollTop = el.scrollHeight;
  }, [last]);

  return (
    <pre
      ref={ref}
      role="log"
      aria-label="Console"
      tabIndex={0}
      onScroll={(e) => {
        const el = e.currentTarget;
        following.current = el.scrollHeight - el.scrollTop - el.clientHeight < FOLLOW_SLACK;
      }}
      className={cn(
        "min-h-0 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-code leading-relaxed whitespace-pre-wrap break-all",
        className,
      )}
    >
      {lines.map((line) => (
        <div key={line.seq} className={STREAM_CLASSES[line.stream]}>
          {line.text || " "}
        </div>
      ))}
    </pre>
  );
}
