import { cn } from "@/lib/utils";

/**
 * The handle drawn on a draggable divider: a guide line plus a pill with three dots. It is the one
 * look for every resizable edge. Place it inside a `group` element; hover, focus and press styles
 * come from that group. The pill is opaque in every state so nothing behind it shows through.
 */
export function ResizeGrip({ orientation }: { orientation: "vertical" | "horizontal" }) {
  const vertical = orientation === "vertical";
  return (
    <>
      <div
        className={cn(
          "pointer-events-none absolute bg-transparent transition-colors group-hover:bg-ring/40 group-focus-visible:bg-ring/40 group-active:bg-ring/60",
          vertical ? "inset-y-0 left-1/2 w-px -translate-x-1/2" : "inset-x-0 top-0 h-px -translate-y-1/2",
        )}
      />
      <div
        className={cn(
          "pointer-events-none absolute flex items-center justify-center gap-[3px] rounded-full border border-border bg-card shadow-xs transition-all",
          "group-hover:border-ring group-focus-visible:border-ring group-focus-visible:ring-2 group-focus-visible:ring-ring/40 group-active:border-ring group-active:bg-[color-mix(in_oklab,var(--ring)_10%,var(--card))]",
          vertical
            ? "top-1/2 left-1/2 h-10 w-3 -translate-x-1/2 -translate-y-1/2 flex-col group-hover:h-12 group-focus-visible:h-12 group-active:h-12"
            : "top-0 left-1/2 h-3 w-10 -translate-x-1/2 -translate-y-1/2 group-hover:w-12 group-focus-visible:w-12 group-active:w-12",
        )}
      >
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-[3px] rounded-full bg-muted-foreground/50 transition-colors group-hover:bg-ring group-focus-visible:bg-ring group-active:bg-ring"
          />
        ))}
      </div>
    </>
  );
}
