import type { ComponentType } from "react";

import { cn } from "@/lib/utils";

import { type DestinationId, destinationOf } from "../destinations";
import { useFunctionProject } from "../queries";
import type { Action, Language } from "../types";
import { AwsLambdaLogo, AzureFunctionLogo, HttpLogo } from "./destination-logos";
import { LANGUAGE_LOGOS } from "./language-logos";

// The Lambda mark is a full orange tile, so it fills the badge; the others sit on a neutral one.
const LOGOS: Record<DestinationId, { Logo: ComponentType<{ className?: string }>; fill: boolean }> = {
  localLambda: { Logo: AwsLambdaLogo, fill: true },
  localAzureFunction: { Logo: AzureFunctionLogo, fill: false },
  http: { Logo: HttpLogo, fill: false },
};

interface DestinationIconProps {
  id: DestinationId;
  /** The function's language, shown as a corner badge over the destination's logo. */
  language?: Language;
  size?: "sm" | "md";
  className?: string;
}

export function DestinationIcon({ id, language, size = "md", className }: DestinationIconProps) {
  const { Logo, fill } = LOGOS[id];
  const LanguageLogo = language ? LANGUAGE_LOGOS[language] : null;
  return (
    <span aria-hidden className={cn("relative flex shrink-0", size === "md" ? "size-9" : "size-6", className)}>
      <span
        className={cn("flex size-full items-center justify-center overflow-hidden rounded-md", !fill && "bg-muted")}
      >
        {/* The size sits on the svg itself: menus size any svg without a `size-` class, which would shrink the logo. */}
        <Logo className={fill ? "size-full" : size === "md" ? "size-5" : "size-3.5"} />
      </span>
      {LanguageLogo && (
        // The ring takes the surface colour so the badge reads as cut out of the logo beneath it.
        <span
          className={cn(
            "absolute flex items-center justify-center overflow-hidden rounded-[3px] bg-background ring-2 ring-background",
            size === "md" ? "-right-1 -bottom-1 size-4" : "-right-1 -bottom-1 size-3",
          )}
        >
          <LanguageLogo className={size === "md" ? "size-4" : "size-3"} />
        </span>
      )}
    </span>
  );
}

/** A saved Action's icon, badged with the language of the folder linked to it on this machine. */
export function ActionIcon({ action, size, className }: { action: Action; size?: "sm" | "md"; className?: string }) {
  const project = useFunctionProject(action.id);
  return (
    <DestinationIcon
      id={destinationOf(action.executor).id}
      language={project.data?.language}
      size={size}
      className={className}
    />
  );
}
