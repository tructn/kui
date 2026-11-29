import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { cleanName, MAX_NAME_LENGTH } from "../saved";

export type Naming = { mode: "create" | "rename"; initial: string };

interface NameDialogProps {
  naming: Naming | null;
  onCancel: () => void;
  onSubmit: (name: string) => void;
}

/** Asks for a saved chart's name, when saving a new one or renaming. */
export function NameDialog({ naming, onCancel, onSubmit }: NameDialogProps) {
  return (
    <Dialog open={naming !== null} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-md">
        {/* Keyed so each opening starts from its own suggested name. */}
        {naming && <NameForm key={`${naming.mode}/${naming.initial}`} naming={naming} onSubmit={onSubmit} />}
      </DialogContent>
    </Dialog>
  );
}

function NameForm({ naming, onSubmit }: { naming: Naming; onSubmit: (name: string) => void }) {
  const [name, setName] = useState(naming.initial);
  const clean = cleanName(name);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (clean) onSubmit(clean);
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{naming.mode === "rename" ? "Rename chart" : "Save chart"}</DialogTitle>
      </DialogHeader>
      <div className="grid gap-1.5">
        <Label htmlFor="chart-name">Name</Label>
        <Input
          id="chart-name"
          value={name}
          maxLength={MAX_NAME_LENGTH}
          onChange={(e) => setName(e.target.value)}
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
        />
      </div>
      <DialogFooter>
        <Button type="submit" disabled={!clean}>
          {naming.mode === "rename" ? "Rename" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
