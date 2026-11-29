import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { icons } from "@/lib/icons";

import { DESTINATIONS, type AvailableDestination } from "../destinations";
import { DestinationIcon } from "./destination-icon";

export function NewActionMenu({ onSelect }: { onSelect: (destination: AvailableDestination) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm">
          <icons.add /> New action <icons.chevronDown />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>Send to</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {DESTINATIONS.map((d) => (
          <DropdownMenuItem
            key={d.id}
            disabled={d.status === "planned"}
            onSelect={() => d.status === "available" && onSelect(d)}
          >
            <DestinationIcon id={d.id} size="sm" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate">{d.title}</span>
              <span className="truncate text-xs text-muted-foreground">{d.runtime}</span>
            </span>
            {d.status === "planned" && <Badge variant="secondary">Soon</Badge>}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
