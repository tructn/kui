import { cn } from "@/lib/utils";

import type { EndpointTone } from "../endpoint";

const TONE_DOT: Record<EndpointTone, string> = {
  ready: "bg-emerald-500",
  down: "bg-amber-500",
  checking: "bg-muted-foreground/50",
};

/** Decorative: whatever shows it also says the state in words. */
export function EndpointDot({ tone, className }: { tone: EndpointTone; className?: string }) {
  return <span className={cn("size-1.5 shrink-0 rounded-full", TONE_DOT[tone], className)} aria-hidden />;
}
