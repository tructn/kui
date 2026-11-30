import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { icons } from "@/lib/icons";

interface TopicFilterBarProps {
  value: string;
  onChange: (value: string) => void;
  regex: boolean;
  onRegexChange: (regex: boolean) => void;
  showInternal: boolean;
  onShowInternalChange: (show: boolean) => void;
  favouritesOnly: boolean;
  onFavouritesOnlyChange: (only: boolean) => void;
  /** Why the pattern doesn't compile, when it doesn't. */
  error: string | null;
}

/** The topic name filter, with toggles for regular expressions and internal topics. */
export function TopicFilterBar({
  value,
  onChange,
  regex,
  onRegexChange,
  showInternal,
  onShowInternalChange,
  favouritesOnly,
  onFavouritesOnlyChange,
  error,
}: TopicFilterBarProps) {
  return (
    <div className="flex w-full max-w-sm flex-col gap-1">
      <InputGroup>
        <InputGroupAddon>
          <icons.search />
        </InputGroupAddon>
        <InputGroupInput
          placeholder={regex ? "Filter topics by regex" : "Filter topics"}
          aria-label="Filter topics"
          aria-invalid={error !== null}
          aria-describedby={error ? "topics-filter-error" : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <InputGroupAddon align="inline-end">
          <ToggleButton
            label="Use regular expression"
            pressed={regex}
            onToggle={() => onRegexChange(!regex)}
            icon={<icons.regex />}
          />
          <ToggleButton
            label="Favourites only"
            pressed={favouritesOnly}
            onToggle={() => onFavouritesOnlyChange(!favouritesOnly)}
            icon={<icons.favourite className={favouritesOnly ? "fill-current text-amber-500" : undefined} />}
          />
          <ToggleButton
            label="Show internal"
            pressed={showInternal}
            onToggle={() => onShowInternalChange(!showInternal)}
            icon={<icons.internalTopics />}
          />
        </InputGroupAddon>
      </InputGroup>
      {error && (
        <p id="topics-filter-error" className="text-xs text-destructive">
          Invalid regex: {error}
        </p>
      )}
    </div>
  );
}

interface ToggleButtonProps {
  label: string;
  pressed: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
}

function ToggleButton({ label, pressed, onToggle, icon }: ToggleButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <InputGroupButton
          size="icon-xs"
          variant={pressed ? "secondary" : "ghost"}
          aria-label={label}
          aria-pressed={pressed}
          onClick={onToggle}
        >
          {icon}
        </InputGroupButton>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
