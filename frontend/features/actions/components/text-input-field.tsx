import type { ComponentProps } from "react";

import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface TextInputFieldProps extends Omit<ComponentProps<typeof Input>, "id"> {
  id: string;
  label: string;
  /** Marks the field invalid and shows the message under it. */
  error?: string;
  mono?: boolean;
}

/** A label, an input and its validation message. */
export function TextInputField({ id, label, error, mono, className, ...input }: TextInputFieldProps) {
  return (
    <Field data-invalid={error != null || undefined}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} className={cn(mono && "font-mono", className)} aria-invalid={error != null} {...input} />
      {error && <FieldError>{error}</FieldError>}
    </Field>
  );
}
