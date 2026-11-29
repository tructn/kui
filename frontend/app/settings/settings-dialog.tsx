import type { ReactNode } from "react";

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useShortcut } from "@/hooks/use-shortcut";
import { type IconComponent, icons } from "@/lib/icons";

import { useSettingsDialog } from "../stores/settings-dialog-store";
import { AppearanceSettings } from "./appearance-settings";
import { GeneralSettings } from "./general-settings";
import { KeyboardShortcuts } from "./keyboard-shortcuts";
import { UpdateSettings } from "./update-settings";

interface Section {
  id: string;
  label: string;
  icon: IconComponent;
  description: string;
  content: () => ReactNode;
}

const SECTIONS: Section[] = [
  {
    id: "general",
    label: "General",
    icon: icons.generalSettings,
    description: "How KUI behaves as you move around it, and what it hides.",
    content: () => <GeneralSettings />,
  },
  {
    id: "appearance",
    label: "Appearance",
    icon: icons.appearance,
    description: "Applies right away and is remembered on this machine.",
    content: () => <AppearanceSettings />,
  },
  {
    id: "updates",
    label: "Updates",
    icon: icons.updates,
    description: "Which versions KUI offers to install, and when it looks for them.",
    content: () => <UpdateSettings />,
  },
  {
    id: "shortcuts",
    label: "Shortcuts",
    icon: icons.shortcuts,
    description: "Move around KUI without the mouse.",
    content: () => <KeyboardShortcuts />,
  },
];

/** The app's one Settings dialog. Open it from anywhere with `useSettingsDialog().show()`, or ⌘,. */
export function SettingsDialog() {
  const { open, setOpen } = useSettingsDialog();
  const show = useSettingsDialog((s) => s.show);
  // ⌘, is the macOS convention for preferences.
  useShortcut("mod+,", show);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {/* Fixed height, one section at a time: switching sections doesn't make the dialog jump. */}
      <DialogContent className="flex h-[min(48.5rem,92vh)] gap-0 overflow-hidden p-0 sm:max-w-4xl">
        <Tabs orientation="vertical" defaultValue={SECTIONS[0].id} className="min-h-0 min-w-0 flex-1 gap-0">
          <div className="flex w-48 shrink-0 flex-col gap-3 border-r bg-muted/40 p-3">
            <DialogTitle className="px-2 pt-1.5 text-base">Settings</DialogTitle>
            <DialogDescription className="sr-only">
              General behavior, appearance, updates and keyboard shortcuts.
            </DialogDescription>
            <TabsList className="w-full items-stretch gap-0.5 bg-transparent p-0">
              {SECTIONS.map(({ id, label, icon: Icon }) => (
                <TabsTrigger key={id} value={id} className="h-8 flex-none px-2 font-normal data-active:font-medium">
                  <Icon /> {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>

          {SECTIONS.map((section) => (
            <TabsContent key={section.id} value={section.id} className="min-h-0 min-w-0 overflow-y-auto px-6 pt-5 pb-6">
              <header className="mb-5 pr-8">
                <h2 className="text-base font-semibold">{section.label}</h2>
                <p className="text-sm text-muted-foreground">{section.description}</p>
              </header>
              {section.content()}
            </TabsContent>
          ))}
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}
