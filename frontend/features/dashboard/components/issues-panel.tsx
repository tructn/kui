import { useState } from "react";

import { useNavigation } from "@/app/stores/navigation-store";
import { Spinner } from "@/components/ui/spinner";
import { useIsSlow } from "@/hooks/use-is-slow";
import { icons } from "@/lib/icons";
import { cn } from "@/lib/utils";

import type { Issue } from "../summary";

/** Past this many, the rest are summarized so a sick cluster can't push the whole dashboard off screen. */
const MAX_SHOWN = 6;

export function IssuesPanel({
  issues,
  loading,
}: {
  issues: Issue[];
  loading: boolean;
}) {
  const navigate = useNavigation((s) => s.navigate);
  const [collapsed, setCollapsed] = useState(false);
  const slow = useIsSlow(loading);

  if (loading && issues.length === 0) {
    return (
      <section
        aria-label="Cluster health"
        aria-busy
        className="flex items-center gap-3 rounded-xl bg-muted/50 px-4 py-3 text-sm ring-1 ring-border"
      >
        <Spinner aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <div role="status">
          <p className="font-medium">{slow ? "Still waiting on the cluster…" : "Checking the cluster…"}</p>
          <p className="text-xs text-muted-foreground">
            {slow
              ? "The brokers are slow to respond. Each tile fills in as its answer arrives."
              : "Reading brokers, topics, consumer groups and Actions."}
          </p>
        </div>
      </section>
    );
  }

  if (issues.length === 0) {
    return (
      <section
        aria-label="Cluster health"
        className="flex items-center gap-3 rounded-xl bg-emerald-500/10 px-4 py-3 text-sm ring-1 ring-emerald-500/25"
      >
        <icons.success className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <div>
          <p className="font-medium">All clear</p>
          <p className="text-xs text-muted-foreground">
            Every partition has a leader, replicas are in sync and nothing is failing.
          </p>
        </div>
      </section>
    );
  }

  const critical = issues.some((i) => i.severity === "critical");
  const hidden = issues.length - MAX_SHOWN;

  return (
    <section
      aria-label="Cluster health"
      className={cn(
        "rounded-xl px-4 py-3 ring-1",
        critical
          ? "bg-destructive/10 ring-destructive/30"
          : "bg-amber-500/10 ring-amber-500/30"
      )}
    >
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={() => setCollapsed((c) => !c)}
        className={cn(
          "flex w-full cursor-pointer items-center gap-2 rounded-md text-left text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
          !collapsed && "mb-2"
        )}
      >
        {critical ? (
          <icons.error className="size-5 text-destructive" />
        ) : (
          <icons.warning className="size-5 text-amber-600 dark:text-amber-400" />
        )}
        {issues.length === 1
          ? "1 thing needs attention"
          : `${issues.length} things need attention`}
        <icons.chevronDown
          className={cn(
            "ml-auto size-4 text-muted-foreground transition-transform",
            collapsed && "-rotate-90"
          )}
        />
      </button>
      {!collapsed && (
        <>
          <ul className="flex flex-col">
            {issues.slice(0, MAX_SHOWN).map((issue) => (
              <li key={issue.id}>
                <button
                  type="button"
                  onClick={() => navigate(issue.target)}
                  className="flex w-full cursor-pointer items-baseline gap-3 rounded-md px-2 py-1 text-left text-sm outline-none hover:bg-background/60 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span
                    aria-label={issue.severity}
                    className={cn(
                      "size-2 shrink-0 translate-y-[-1px] rounded-full",
                      issue.severity === "critical"
                        ? "bg-destructive"
                        : "bg-amber-500"
                    )}
                  />
                  <span className="shrink-0 font-medium">{issue.title}</span>
                  <span className="min-w-0 truncate text-xs text-muted-foreground">
                    {issue.detail}
                  </span>
                  <icons.open className="ml-auto size-3.5 shrink-0 self-center text-muted-foreground" />
                </button>
              </li>
            ))}
          </ul>
          {hidden > 0 && (
            <p className="mt-1 px-2 text-xs text-muted-foreground">
              and {hidden} more
            </p>
          )}
        </>
      )}
    </section>
  );
}
