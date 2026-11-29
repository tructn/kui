import { AccordionTrigger } from "@/components/ui/accordion";
import { cn } from "@/lib/utils";

interface SectionTriggerProps {
  title: string;
  summary: string;
  warn?: boolean;
}

export function SectionTrigger({ title, summary, warn }: SectionTriggerProps) {
  return (
    <AccordionTrigger className="items-center px-3 hover:no-underline">
      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3 pr-2">
        <span>{title}</span>
        <span className={cn("truncate text-xs font-normal", warn ? "text-destructive" : "text-muted-foreground")}>
          {summary}
        </span>
      </span>
    </AccordionTrigger>
  );
}
