import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { useId, type ReactNode } from "react";

import { cn } from "@/lib/utils";

interface PanelFrameProps {
  title: string;
  icon: IconSvgElement;
  /** Quiet context after the title, such as a count or a state badge. */
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
  children: ReactNode;
}

/** A titled box, so the executions and the console can't be mistaken for each other. */
export function PanelFrame({ title, icon, meta, actions, className, children }: PanelFrameProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cn("flex min-h-0 flex-col overflow-hidden rounded-lg border", className)}>
      <header className="flex h-9 shrink-0 items-center gap-2 border-b bg-muted/50 px-3">
        <HugeiconsIcon icon={icon} className="size-4 text-muted-foreground" />
        <h2 id={headingId} className="text-xs font-semibold tracking-wide uppercase">
          {title}
        </h2>
        {meta}
        {actions && <div className="ml-auto flex items-center gap-1">{actions}</div>}
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </section>
  );
}
