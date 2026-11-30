import { useMemo, useState } from "react";
import { create } from "zustand";

import { useClusterId, useNavigation } from "@/app/stores/navigation-store";
import { MOD_KEY } from "@/components/shortcut-hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandShortcut,
} from "@/components/ui/command";
import { useShortcut } from "@/hooks/use-shortcut";
import { useViewValue } from "@/hooks/use-view-state";
import { formatNumber } from "@/lib/format";
import { icons } from "@/lib/icons";
import { matchByName } from "@/lib/name-search";

import { useClusterFavourites, useFavouriteTopics } from "../favourites-store";
import { useTopics } from "../queries";

/** Lets the sidebar button and ⌘K open the same dialog. */
export const useTopicSearch = create<{ open: boolean; setOpen: (open: boolean) => void }>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
}));

/** cmdk renders and scores every item, which freezes the dialog on clusters with tens of thousands of topics. */
const MAX_SHOWN = 100;

/** ⌘K / Ctrl+K: jump to any topic of the current cluster by typing part of its name. */
export function TopicSearch() {
  const { open, setOpen } = useTopicSearch();
  const navigate = useNavigation((s) => s.navigate);
  useShortcut("mod+k", () => setOpen(!useTopicSearch.getState().open));

  function openTopic(topic: string) {
    setOpen(false);
    navigate({ page: "topic", topic });
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title="Search topics"
      description={`Type part of a topic name, then press Enter to open it. ${MOD_KEY}D stars or unstars the highlighted topic. ${MOD_KEY}K toggles this.`}
    >
      <TopicResults onSelect={openTopic} />
    </CommandDialog>
  );
}

/** Mounted only while the dialog is open, so the query starts empty each time. */
function TopicResults({ onSelect }: { onSelect: (topic: string) => void }) {
  // Only fetched while open; the topics page shares the same cached list.
  const clusterId = useClusterId();
  const topics = useTopics(clusterId);
  const favourites = useClusterFavourites(clusterId);
  const toggleFavourite = useFavouriteTopics((s) => s.toggle);
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState("");
  const [favouritesOnly, setFavouritesOnly] = useState(false);
  // Internal topics stay hidden here too unless the topic list's "Show internal" is on.
  const showInternal = useViewValue("topics.showInternal", false);
  const matches = useMemo(() => {
    const starred = new Set(favourites);
    const found = matchByName(
      (topics.data ?? []).filter((t) => (showInternal || !t.internal) && (!favouritesOnly || starred.has(t.name))),
      query,
    );
    // Favourites first, keeping the match order within each group.
    return [...found.filter((t) => starred.has(t.name)), ...found.filter((t) => !starred.has(t.name))];
  }, [topics.data, query, showInternal, favouritesOnly, favourites]);
  const shown = matches.slice(0, MAX_SHOWN);

  return (
    // CommandDialog doesn't provide cmdk's context itself; without <Command> the input throws.
    // Filtering is done above, so cmdk only handles keyboard focus.
    <Command
      shouldFilter={false}
      value={highlighted}
      onValueChange={setHighlighted}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && highlighted) {
          e.preventDefault();
          toggleFavourite(clusterId, highlighted);
        }
      }}
    >
      <CommandInput placeholder="Search topics…" aria-label="Search topics" value={query} onValueChange={setQuery} />
      <div className="flex px-1 pt-1">
        <Button
          variant={favouritesOnly ? "secondary" : "ghost"}
          size="xs"
          aria-pressed={favouritesOnly}
          className={favouritesOnly ? "text-amber-500" : "text-muted-foreground"}
          onClick={() => setFavouritesOnly(!favouritesOnly)}
        >
          <icons.favourite className={favouritesOnly ? "fill-current" : undefined} />
          Favourites only
        </Button>
      </div>
      <CommandList>
        <CommandEmpty>
          {topics.isPending ? "Loading topics…" : favouritesOnly ? "No favourite topics match." : "No matching topics."}
        </CommandEmpty>
        {shown.length > 0 && (
          <CommandGroup heading="Topics">
            {shown.map((t) => (
              <CommandItem key={t.name} value={t.name} onSelect={onSelect}>
                <icons.topic />
                <span className="min-w-0 truncate font-mono">{t.name}</span>
                <FavouriteToggle
                  topic={t.name}
                  on={favourites.includes(t.name)}
                  onToggle={() => toggleFavourite(clusterId, t.name)}
                />
                {t.internal && <Badge variant="outline">internal</Badge>}
                {/* A shortcut slot hides CommandItem's trailing check icon, which would otherwise split the ml-auto space. */}
                <CommandShortcut className="shrink-0 pl-2 tracking-normal whitespace-nowrap tabular-nums">
                  {formatNumber(t.messageCount)} msgs
                </CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {matches.length > shown.length && (
          <p className="px-2 py-1.5 text-xs text-muted-foreground">
            {formatNumber(matches.length - shown.length)} more. Type more of the name to narrow the list.
          </p>
        )}
      </CommandList>
    </Command>
  );
}

/** Out of the tab order so focus stays in the search box; the keyboard route is the shortcut. */
function FavouriteToggle({ topic, on, onToggle }: { topic: string; on: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={on ? `Remove ${topic} from favourites` : `Add ${topic} to favourites`}
      aria-pressed={on}
      className={on ? "text-amber-500" : "text-muted-foreground hover:text-foreground"}
      // Selecting the row would navigate away.
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      onPointerDown={(e) => e.preventDefault()}
    >
      <icons.favourite className={on ? "fill-current" : undefined} />
    </button>
  );
}
