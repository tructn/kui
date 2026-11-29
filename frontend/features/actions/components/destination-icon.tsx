import type { ComponentType } from "react";

import { cn } from "@/lib/utils";

import type { DestinationId } from "../destinations";
import { AwsLambdaLogo, AzureFunctionLogo, HttpLogo } from "./destination-logos";

// The Lambda mark is a full orange tile, so it fills the badge; the others sit on a neutral one.
const LOGOS: Record<DestinationId, { Logo: ComponentType<{ className?: string }>; fill: boolean }> = {
  localLambda: { Logo: AwsLambdaLogo, fill: true },
  localAzureFunction: { Logo: AzureFunctionLogo, fill: false },
  http: { Logo: HttpLogo, fill: false },
};

export function DestinationIcon({ id, size = "md", className }: { id: DestinationId; size?: "sm" | "md"; className?: string }) {
  const { Logo, fill } = LOGOS[id];
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center overflow-hidden rounded-md",
        size === "md" ? "size-9" : "size-6",
        !fill && "bg-muted",
        className,
      )}
    >
      {/* The size sits on the svg itself: menus size any svg without a `size-` class, which would shrink the logo. */}
      <Logo className={fill ? "size-full" : size === "md" ? "size-5" : "size-3.5"} />
    </span>
  );
}
