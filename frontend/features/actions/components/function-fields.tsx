import { LANGUAGES } from "../functions";
import { FolderField } from "./folder-field";
import { FormSection } from "./form-section";
import { TextInputField } from "./text-input-field";
import type { useFunctionFolder } from "./use-function-folder";

interface FunctionFieldsProps {
  folder: ReturnType<typeof useFunctionFolder>;
  folderError?: string;
  handlerError?: string;
}

/** Where the function's code lives, and the handler to call when its language needs one. */
export function FunctionFields({ folder, folderError, handlerError }: FunctionFieldsProps) {
  return (
    <FormSection title="Function">
      <FolderField folder={folder.folder} pending={folder.picking} error={folderError} onOpen={folder.open} />
      {folder.folder?.needsHandler && (
        <TextInputField
          id="action-handler"
          label="Handler"
          mono
          placeholder={LANGUAGES[folder.folder.language].handlerPlaceholder}
          value={folder.handler}
          error={handlerError}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => folder.onHandlerChange(e.target.value)}
        />
      )}
    </FormSection>
  );
}
