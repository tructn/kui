import { autocompletion, type Completion as CmCompletion, startCompletion } from "@codemirror/autocomplete";
import type { Extension } from "@codemirror/state";

import type { FieldCatalog } from "../catalog";
import { complete, type SuggestionKind } from "../completion";

/** Pause in typing before suggestions are computed. */
const SUGGEST_DELAY_MS = 120;

const COMPLETION_TYPE: Record<SuggestionKind, string> = {
  field: "property",
  function: "function",
  operator: "operator",
  keyword: "keyword",
  value: "text",
};

/** Suggestions from `complete`, using the fields `getCatalog` knows at the moment they are asked for. */
export function querySuggestions(getCatalog: () => FieldCatalog): Extension {
  return autocompletion({
    override: [
      (ctx) => {
        const { from, to, items } = complete(ctx.state.doc.toString(), ctx.pos, getCatalog());
        if (items.length === 0) return null;
        return {
          from,
          to,
          // Ranking already happened in `complete`, which knows the field types.
          filter: false,
          options: items.map(
            (item, i): CmCompletion => ({
              label: item.label,
              detail: item.detail,
              type: COMPLETION_TYPE[item.kind],
              boost: -i,
              apply: (v, _c, applyFrom, applyTo) => {
                const caret = applyFrom + (item.caret ?? item.insert.length);
                v.dispatch({
                  changes: { from: applyFrom, to: applyTo, insert: item.insert },
                  selection: { anchor: caret },
                });
                if (item.retrigger) queueMicrotask(() => startCompletion(v));
              },
            })
          ),
        };
      },
    ],
    icons: false,
    activateOnTyping: true,
    // Wait for a pause in typing before asking for suggestions (CodeMirror's debounce).
    activateOnTypingDelay: SUGGEST_DELAY_MS,
    maxRenderedOptions: 60,
  });
}
