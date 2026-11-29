import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface TextFieldProps {
  id: string;
  label: string;
  value: string | null;
  onChange: (value: string) => void;
  type?: "text" | "password";
  placeholder?: string;
  description?: string;
  required?: boolean;
  mono?: boolean;
  autoFocus?: boolean;
}

export function TextField({
  id,
  label,
  value,
  onChange,
  type = "text",
  placeholder,
  description,
  required,
  mono,
  autoFocus,
}: TextFieldProps) {
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        required={required}
        autoFocus={autoFocus}
        autoComplete="off"
        spellCheck={false}
        className={mono ? "font-mono" : undefined}
        placeholder={placeholder}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
      />
      {description && <FieldDescription>{description}</FieldDescription>}
    </Field>
  );
}
