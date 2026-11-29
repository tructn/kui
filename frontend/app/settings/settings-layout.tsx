import type { ReactNode } from "react";

import { Field, FieldContent, FieldDescription, FieldLabel } from "@/components/ui/field";

/** Rows on one card, split by hairlines, like the grouped lists of macOS System Settings. */
export function SettingsGroup({ children }: { children: ReactNode }) {
  return <div className="divide-y overflow-hidden rounded-lg border bg-card">{children}</div>;
}

interface SettingRowProps {
  label: string;
  description?: ReactNode;
  htmlFor?: string;
  children: ReactNode;
}

export function SettingRow({ label, description, htmlFor, children }: SettingRowProps) {
  return (
    // Field top-aligns controls next to a FieldContent; center them on the label instead.
    <Field
      orientation="horizontal"
      className="justify-between gap-6 px-4 py-3 has-[>[data-slot=field-content]]:items-center"
    >
      <FieldContent>
        <FieldLabel htmlFor={htmlFor}>{label}</FieldLabel>
        {description && <FieldDescription>{description}</FieldDescription>}
      </FieldContent>
      {children}
    </Field>
  );
}
