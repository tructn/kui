import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectTrigger, SelectValue } from "@/components/ui/select";

interface ToolbarSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Tailwind width class for the trigger. */
  width: string;
  /** The `SelectItem`s. */
  children: ReactNode;
}

/** A small labelled dropdown for the chart toolbar. */
export function ToolbarSelect({ id, label, value, onChange, width, children }: ToolbarSelectProps) {
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id} className="text-xs text-muted-foreground">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} size="sm" className={width}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>{children}</SelectContent>
      </Select>
    </div>
  );
}
