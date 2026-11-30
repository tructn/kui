import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface ToolbarSelectProps {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  /** Tailwind width class for the trigger. */
  width: string;
  /** Put the label above the dropdown instead of beside it. */
  stacked?: boolean;
  /** The `SelectItem`s. */
  children: ReactNode;
}

/** A small labelled dropdown for the chart toolbar or options pane. */
export function ToolbarSelect({
  id,
  label,
  value,
  onChange,
  width,
  stacked,
  children,
}: ToolbarSelectProps) {
  return (
    <div className={stacked ? "grid gap-1.5" : "flex items-center gap-2"}>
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
