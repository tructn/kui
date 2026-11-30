import type { ReactNode } from "react";

import { InfoTip } from "@/components/info-tip";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";

interface StatCardProps {
  label: string;
  value: ReactNode;
  /** Explanation shown in a hoverable info icon next to the label. */
  info?: ReactNode;
  /** Highlights the value as a problem (e.g. offline partitions > 0). */
  warning?: boolean;
  /** The value shown is being refreshed. */
  busy?: boolean;
}

export function StatCard({ label, value, info, warning, busy }: StatCardProps) {
  return (
    <Card size="sm" aria-busy={busy}>
      <CardHeader>
        <CardDescription className="flex items-center gap-1.5">
          {label}
          {info && <InfoTip label={`About ${label.toLowerCase()}`}>{info}</InfoTip>}
          {busy && <Spinner aria-label={`Refreshing ${label.toLowerCase()}`} className="ml-auto size-3.5" />}
        </CardDescription>
        <CardTitle
          className={cn(
            "font-mono text-2xl tabular-nums transition-opacity",
            warning && "text-destructive",
            busy && "opacity-50",
          )}
        >
          {value}
        </CardTitle>
      </CardHeader>
    </Card>
  );
}
