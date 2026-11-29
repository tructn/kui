import { acceptCompletion, completionStatus, startCompletion } from "@codemirror/autocomplete";
import { Prec, type Extension } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";

interface SubmitKeymapOptions {
  isMultiline: () => boolean;
  /** Sends any typing not yet reported, then the text, to the parent. */
  submit: (view: EditorView) => void;
}

/** Enter and Mod-Enter submit; Tab accepts a suggestion; Cmd-L opens the suggestions on macOS. */
export function submitKeymaps({ isMultiline, submit }: SubmitKeymapOptions): Extension[] {
  return [
    Prec.high(
      keymap.of([
        {
          key: "Enter",
          run: (v) => {
            // A new line in the multi-line editor (the default keymap handles it).
            if (isMultiline() || completionStatus(v.state) === "active") return false;
            submit(v);
            return true;
          },
        },
      ])
    ),
    // Mod-Enter runs in both modes. Highest precedence: the default keymap binds it to "insert blank line".
    Prec.highest(
      keymap.of([
        {
          key: "Mod-Enter",
          run: (v) => {
            submit(v);
            return true;
          },
          preventDefault: true,
        },
      ])
    ),
    // Suggestions open only when asked: Ctrl+Space everywhere (CodeMirror's default keymap),
    // plus Cmd+L on macOS, where Cmd+Space belongs to Spotlight. Highest precedence, because
    // the default keymap binds Mod-l to "select line".
    Prec.highest(keymap.of([{ mac: "Mod-l", run: startCompletion, preventDefault: true }])),
    // Tab accepts the highlighted suggestion, like Enter. With no list open it returns false,
    // so Tab still moves focus out of the editor.
    Prec.highest(keymap.of([{ key: "Tab", run: acceptCompletion }])),
  ];
}
