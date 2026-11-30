import { useState } from "react";
import { toast } from "sonner";

import { useManualSetup } from "../manual-setup-store";
import {
  useFunctionProject,
  useLinkPickedFolder,
  usePickFolder,
  useSetHandler,
  useSetUpFunction,
  useStartTestTool,
} from "../queries";
import type { Action, Language, PickedFolder } from "../types";

/** What the form needs to know about the folder, whether just opened for a new Action or linked to a saved one. */
export interface Folder {
  dir: string;
  language: Language;
  handler: string;
  needsHandler: boolean;
}

/**
 * The function's folder for the editor form. A saved Action links a folder as soon as it is trusted; a new
 * one keeps it until the Action is saved, then links it.
 */
export function useFunctionFolder(
  action: Action | null,
  endpoint: string,
  onNewFolder: (found: PickedFolder) => void,
) {
  const pick = usePickFolder();
  const link = useLinkPickedFolder();
  const setHandler = useSetHandler();
  const setUp = useSetUpFunction();
  const startTestTool = useStartTestTool();
  const project = useFunctionProject(action?.id ?? null);
  const [picked, setPicked] = useState<PickedFolder | null>(null);
  // Picked but not yet trusted; nothing is linked or shown until the user says they trust it.
  const [untrusted, setUntrusted] = useState<PickedFolder | null>(null);
  const [handlerEdit, setHandlerEdit] = useState<string | null>(null);

  const folder: Folder | null = (action ? project.data : picked) ?? null;
  const handler = handlerEdit ?? folder?.handler ?? "";
  const handlerChanged = folder != null && handler.trim() !== folder.handler;

  /** The launch settings are only for debugging from an IDE, so a failure doesn't undo the save. */
  async function writeLaunchSettings(actionId: string) {
    try {
      const result = await setUp.mutateAsync(actionId);
      if (result.kind === "manual") useManualSetup.setState({ manual: result });
    } catch (error) {
      toast.warning("Couldn't write the launch settings", {
        description: error instanceof Error ? error.message : String(error),
        action: { label: "Retry", onClick: () => void writeLaunchSettings(actionId) },
      });
    }
  }

  /** A .NET class library only runs under the Test Tool, so creating its Action starts it unless it already answers. */
  async function ensureTestTool() {
    try {
      const result = await startTestTool.mutateAsync(endpoint);
      if (result.kind === "started") toast.success("Started the Lambda Test Tool", { description: endpoint });
    } catch (error) {
      toast.warning("Couldn't start the Lambda Test Tool", {
        description: error instanceof Error ? error.message : String(error),
        action: { label: "Retry", onClick: () => void ensureTestTool() },
      });
    }
  }

  function open() {
    pick.mutate(undefined, { onSuccess: (found) => found && setUntrusted(found) });
  }

  function trust(found: PickedFolder) {
    setUntrusted(null);
    setHandlerEdit(null);
    if (action) {
      link.mutate({ actionId: action.id, dir: found.dir }, { onSuccess: () => void writeLaunchSettings(action.id) });
      return;
    }
    setPicked(found);
    onNewFolder(found);
  }

  /** Links a new Action's folder and applies an edited handler, once the Action itself is saved. */
  async function applyAfterSave(savedId: string) {
    if (picked) await link.mutateAsync({ actionId: savedId, dir: picked.dir });
    if (handlerChanged) await setHandler.mutateAsync({ actionId: savedId, handler });
    if (picked || handlerChanged) await writeLaunchSettings(savedId);
    if (picked?.language === "dotnet") void ensureTestTool();
    setPicked(null);
  }

  return {
    folder,
    handler,
    onHandlerChange: setHandlerEdit,
    untrusted,
    open,
    trust,
    cancelTrust: () => setUntrusted(null),
    applyAfterSave,
    picking: pick.isPending || link.isPending,
    busy: link.isPending || setHandler.isPending,
    error: (link.error ?? setHandler.error ?? pick.error)?.message,
  };
}
