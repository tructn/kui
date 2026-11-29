import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** An icon button sized for a data-table row: large enough to hit easily without making dense rows taller. */
export function RowIconButton({ className, variant = "ghost", ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      variant={variant}
      size="icon-xs"
      // Same selector as the `icon-xs` glyph rule so tailwind-merge replaces it; a plain `[&_svg]` loses on specificity.
      className={cn("-my-0.5 size-7 [&_svg:not([class*='size-'])]:size-4", className)}
      {...props}
    />
  );
}
