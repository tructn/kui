import { Accordion as AccordionPrimitive } from "radix-ui";
import { type ReactNode, useState } from "react";
import { useShallow } from "zustand/react/shallow";

import { Accordion, AccordionContent, AccordionItem } from "@/components/ui/accordion";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { Spinner } from "@/components/ui/spinner";
import { useGeneration } from "@/features/generator";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";
import { formatClock, formatCompact, runStats } from "@/lib/run-stats";

import { useNavigation } from "./stores/navigation-store";

const SECTION = "runs";

/**
 * Sidebar list of running generators: always in view, never over page content, one row per run.
 * It folds away and scrolls past a few rows, so many runs can't crowd out the navigation above.
 */
export function GenerationRuns() {
  // Only the keys: a progress tick then redraws its own row, not the list.
  const runs = useGeneration(useShallow((s) => Object.keys(s.runs)));
  const { state, isMobile } = useSidebar();
  const [value, setValue] = useState(SECTION);
  if (runs.length === 0) return null;
  // The collapsed icon rail has no room for a header, so it always shows the spinners.
  const railOnly = state === "collapsed" && !isMobile;
  return (
    <SidebarGroup className="p-0">
      {/* A card while the sidebar is open; on the icon rail it falls back to bare icons. */}
      <div className="relative overflow-hidden rounded-lg border border-sidebar-border bg-linear-to-b from-sidebar-accent/60 to-sidebar/40 shadow-sm before:absolute before:inset-x-0 before:top-0 before:h-px before:bg-linear-to-r before:from-transparent before:via-primary/70 before:to-transparent group-data-[collapsible=icon]:rounded-none group-data-[collapsible=icon]:border-0 group-data-[collapsible=icon]:bg-none group-data-[collapsible=icon]:shadow-none group-data-[collapsible=icon]:before:hidden">
        <Accordion type="single" collapsible value={railOnly ? SECTION : value} onValueChange={setValue}>
          <AccordionItem value={SECTION} className="border-b-0">
            <AccordionPrimitive.Header className="flex group-data-[collapsible=icon]:hidden">
              <AccordionPrimitive.Trigger className="group/runs flex flex-1 items-center gap-2 px-3 py-2 text-[10px] font-semibold tracking-widest text-sidebar-foreground/70 uppercase outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset data-[state=open]:border-b data-[state=open]:border-sidebar-border/70">
                <span aria-hidden className="relative flex size-1.5">
                  <span className="absolute inset-0 rounded-full bg-primary opacity-75 motion-safe:animate-ping" />
                  <span className="relative size-1.5 rounded-full bg-primary" />
                </span>
                Data generation
                <span className="rounded-full bg-primary/15 px-1.5 font-mono tracking-normal text-primary tabular-nums">
                  {runs.length}
                </span>
                <icons.chevronRight className="ml-auto size-3.5 transition-transform group-data-[state=open]/runs:rotate-90" />
              </AccordionPrimitive.Trigger>
            </AccordionPrimitive.Header>
            {/* h-auto: the default height is measured once on open, which would clip runs started after it. */}
            <AccordionContent className="h-auto pb-0">
              <SidebarMenu className="max-h-72 overflow-y-auto p-1 group-data-[collapsible=icon]:p-0">
                {runs.map((key) => (
                  <RunRow key={key} runKey={key} />
                ))}
              </SidebarMenu>
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </div>
    </SidebarGroup>
  );
}

function RunRow({ runKey }: { runKey: string }) {
  const run = useGeneration((s) => s.runs[runKey]);
  const clusterId = useNavigation((s) => s.clusterId);
  const navigate = useNavigation((s) => s.navigate);
  if (!run) return null;
  const { progress } = run;
  const stats = progress ? runStats(progress) : null;
  const percent = stats?.percent ?? 0;
  const counts = progress
    ? `${formatNumber(progress.sent)} / ${formatNumber(progress.total)}` +
      (progress.failed ? ` · ${formatNumber(progress.failed)} failed` : "")
    : "warming up";

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        tooltip={`${run.verb} ${run.topic}: ${counts}`}
        className="pr-16"
        onClick={() => {
          if (clusterId === run.clusterId)
            navigate({ page: "topic", topic: run.topic });
        }}
      >
        <Spinner />
        <span className="truncate font-mono text-xs">{run.topic}</span>
      </SidebarMenuButton>
      <span className="pointer-events-none absolute top-1.5 right-8 font-mono text-xs font-semibold tabular-nums text-primary leading-5 group-data-[collapsible=icon]:hidden">
        {Math.floor(percent)}%
      </span>
      <SidebarMenuAction
        aria-label={`Stop generating into ${run.topic}`}
        title="Stop"
        onClick={run.cancel}
        className="bg-destructive/10 text-destructive hover:bg-destructive hover:text-white focus-visible:ring-destructive"
      >
        <icons.stop />
      </SidebarMenuAction>

      <div className="px-2 pb-2 group-data-[collapsible=icon]:hidden">
        <dl className="mb-2 grid grid-cols-3 divide-x divide-sidebar-border/70 rounded-md border border-sidebar-border/50 bg-sidebar-accent/40 py-1.5">
          <Stat label="Sent" title={progress ? counts : undefined}>
            {progress ? (
              <>
                {formatCompact(progress.sent)}
                <span className="text-muted-foreground">/{formatCompact(progress.total)}</span>
              </>
            ) : (
              "—"
            )}
          </Stat>
          <Stat label="Rate">
            {stats?.rate != null ? (
              <>
                {formatCompact(stats.rate)}
                <span className="text-muted-foreground">/s</span>
              </>
            ) : (
              "—"
            )}
          </Stat>
          <Stat label={stats?.etaMs != null ? "ETA" : "Elapsed"}>
            {stats?.etaMs != null
              ? formatClock(stats.etaMs)
              : formatClock(progress?.elapsedMs ?? 0)}
          </Stat>
        </dl>
        <div
          role="progressbar"
          aria-label={`Generating into ${run.topic}`}
          aria-valuenow={Math.round(percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1 overflow-hidden rounded-full bg-sidebar-foreground/10"
        >
          <div
            className="kui-sheen h-full rounded-full bg-primary transition-[width]"
            style={{ width: `${percent}%` }}
          />
        </div>
        <p className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
          <span className="kui-shimmer">{run.verb}…</span>
          {progress?.failed ? (
            <span className="font-medium text-destructive">
              {formatNumber(progress.failed)} failed
            </span>
          ) : null}
        </p>
      </div>
    </SidebarMenuItem>
  );
}

function Stat({ label, title, children }: { label: string; title?: string; children: ReactNode }) {
  return (
    <div className="min-w-0 px-2" title={title}>
      <dt className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">{label}</dt>
      <dd className="truncate font-mono text-sm leading-tight font-semibold tabular-nums">{children}</dd>
    </div>
  );
}
