import { HugeiconsIcon } from "@hugeicons/react";
import { Accordion as AccordionPrimitive } from "radix-ui";
import { useState } from "react";

import { Spinner } from "@/components/ui/spinner";
import { Accordion, AccordionContent, AccordionItem } from "@/components/ui/accordion";
import {
  SidebarGroup,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { useGeneration, type GenerationRun } from "@/features/generator";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import { useNavigation } from "./stores/navigation-store";

const SECTION = "runs";

/**
 * Sidebar list of running generators: always in view, never over page content, one row per run.
 * It folds away and scrolls past a few rows, so many runs can't crowd out the navigation above.
 */
export function GenerationRuns() {
  const run = useGeneration((s) => s.run);
  const { state, isMobile } = useSidebar();
  const [value, setValue] = useState(SECTION);
  const runs = run ? [run] : [];
  if (runs.length === 0) return null;
  // The collapsed icon rail has no room for a header, so it always shows the spinners.
  const railOnly = state === "collapsed" && !isMobile;
  return (
    <SidebarGroup className="p-0">
      <Accordion
        type="single"
        collapsible
        value={railOnly ? SECTION : value}
        onValueChange={setValue}
      >
        <AccordionItem value={SECTION} className="border-b-0">
          <AccordionPrimitive.Header className="flex group-data-[collapsible=icon]:hidden">
            <AccordionPrimitive.Trigger className="group/runs flex flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-xs font-medium text-sidebar-foreground/70 outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring">
              <Spinner className="size-3" />
              Generating
              <span className="rounded-full bg-sidebar-accent px-1.5 tabular-nums">{runs.length}</span>
              <HugeiconsIcon
                icon={icons.chevronRight}
                className="ml-auto size-3.5 transition-transform group-data-[state=open]/runs:rotate-90"
              />
            </AccordionPrimitive.Trigger>
          </AccordionPrimitive.Header>
          <AccordionContent className="pb-0">
            <SidebarMenu className={cn("max-h-52 overflow-y-auto", railOnly && "max-h-none")}>
              {runs.map((r) => (
                <RunRow key={`${r.clusterId}/${r.topic}`} run={r} />
              ))}
            </SidebarMenu>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </SidebarGroup>
  );
}

function RunRow({ run }: { run: GenerationRun }) {
  const clusterId = useNavigation((s) => s.clusterId);
  const navigate = useNavigation((s) => s.navigate);
  const { progress } = run;
  const done = progress ? progress.sent + progress.failed : 0;
  const percent =
    progress && progress.total > 0 ? (done / progress.total) * 100 : 0;
  const detail = progress
    ? `${formatNumber(progress.sent)} / ${formatNumber(progress.total)}` +
      (progress.failed ? ` · ${formatNumber(progress.failed)} failed` : "")
    : "Starting…";

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        size="lg"
        tooltip={`Generating into ${run.topic}: ${detail}`}
        className="pr-8"
        onClick={() => {
          if (clusterId === run.clusterId)
            navigate({ page: "topic", topic: run.topic });
        }}
      >
        <Spinner />
        <div className="grid min-w-0 flex-1 leading-tight">
          <span className="truncate font-mono text-xs">{run.topic}</span>
          <span className="truncate text-xs text-muted-foreground tabular-nums">
            {detail}
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={`Generating into ${run.topic}`}
          aria-valuenow={Math.round(percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="absolute inset-x-2 bottom-1 h-0.5 overflow-hidden rounded-full bg-sidebar-foreground/10 group-data-[collapsible=icon]:hidden"
        >
          <div
            className="h-full bg-primary transition-[width]"
            style={{ width: `${percent}%` }}
          />
        </div>
      </SidebarMenuButton>
      <SidebarMenuAction
        aria-label={`Stop generating into ${run.topic}`}
        title="Stop"
        onClick={run.cancel}
        className="top-2.5 bg-destructive/10 text-destructive hover:bg-destructive hover:text-white focus-visible:ring-destructive"
      >
        <HugeiconsIcon icon={icons.stop} />
      </SidebarMenuAction>
    </SidebarMenuItem>
  );
}
