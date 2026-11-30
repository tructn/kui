import type { ReactNode } from "react";

import { emptyText } from "@/components/query-states";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { type IconComponent, icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

interface PanelProps {
  title: string;
  icon: IconComponent;
  description?: ReactNode;
  /** Opens the page this panel summarizes. */
  onViewAll?: () => void;
  children: ReactNode;
  className?: string;
  /** The rows shown are being refreshed. */
  busy?: boolean;
}

/** `Skeleton`'s own `bg-muted` is almost the card's colour, so on a card it barely shows. */
export const CARD_SKELETON = "bg-muted-foreground/15";

export function Panel({ title, icon: Icon, description, onViewAll, children, className, busy }: PanelProps) {
  return (
    <Card size="sm" aria-busy={busy} className={cn("min-w-0", className)}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Icon className="size-4 text-muted-foreground" />
          {title}
          {busy && <Spinner aria-label={`Refreshing ${title.toLowerCase()}`} className="size-3.5 text-muted-foreground" />}
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
        {onViewAll && (
          <CardAction>
            <Button variant="ghost" size="xs" onClick={onViewAll} aria-label={`View all ${title.toLowerCase()}`}>
              View all <icons.open />
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className={cn("flex flex-col gap-1 transition-opacity", busy && "opacity-60")}>{children}</CardContent>
    </Card>
  );
}

/** One line of a panel: a label with a value and a bar showing its share of the panel's largest value. */
export function BarRow({
  label,
  value,
  percent,
  trailing,
  onSelect,
  tone = "primary",
}: {
  label: ReactNode;
  value: ReactNode;
  percent: number;
  trailing?: ReactNode;
  onSelect?: () => void;
  tone?: "primary" | "warning";
}) {
  const content = (
    <>
      <span className="flex items-center justify-between gap-3 text-sm">
        <span className="min-w-0 truncate font-mono text-xs">{label}</span>
        <span className="flex shrink-0 items-center gap-2">
          {trailing}
          <span className="font-mono text-xs tabular-nums">{value}</span>
        </span>
      </span>
      <span aria-hidden className="h-1 overflow-hidden rounded-full bg-muted">
        <span
          className={cn("block h-full rounded-full", tone === "warning" ? "bg-amber-500" : "bg-primary")}
          style={{ width: `${percent}%` }}
        />
      </span>
    </>
  );
  const rowClass = "flex w-full flex-col gap-1 rounded-md px-2 py-1.5 text-left";
  return onSelect ? (
    <button
      type="button"
      onClick={onSelect}
      className={cn(rowClass, "cursor-pointer outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring")}
    >
      {content}
    </button>
  ) : (
    <div className={rowClass}>{content}</div>
  );
}

/** A muted line under a panel's rows, such as "and 3 more". */
export function PanelEmpty({ children }: { children: ReactNode }) {
  return <p className="px-2 py-3 text-sm text-muted-foreground">{children}</p>;
}

const PLACEHOLDER_WIDTHS = ["w-2/3", "w-1/2", "w-3/5"];

/** What a panel shows when it has no rows: placeholder rows while loading, otherwise failed or empty. */
export function PanelStatus({
  query,
  empty,
}: {
  query: { isPending: boolean; isError: boolean };
  empty: ReactNode;
}) {
  if (query.isPending) {
    return (
      <div role="status" aria-label="Loading" className="flex flex-col gap-1">
        {PLACEHOLDER_WIDTHS.map((width) => (
          <div key={width} className="flex flex-col gap-2 px-2 py-1.5">
            <span className="flex items-center justify-between gap-3">
              <Skeleton className={cn("h-3", CARD_SKELETON, width)} />
              <Skeleton className={cn("h-3 w-10", CARD_SKELETON)} />
            </span>
            <Skeleton className={cn("h-1 w-full rounded-full", CARD_SKELETON)} />
          </div>
        ))}
      </div>
    );
  }
  return <PanelEmpty>{emptyText(query, empty)}</PanelEmpty>;
}
