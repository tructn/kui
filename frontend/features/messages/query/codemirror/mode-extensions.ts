import { bracketMatching } from "@codemirror/language";
import { EditorState, type Extension } from "@codemirror/state";
import { highlightActiveLine, highlightActiveLineGutter, lineNumbers, placeholder } from "@codemirror/view";

import { flattenQuery } from "../flatten-query";
import { multiLineTheme, singleLineTheme } from "./themes";

/** Keeps the filter on one line: pasted newlines become spaces. */
const singleLine = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || tr.newDoc.lines === 1) return tr;
  const text = flattenQuery(tr.newDoc.toString());
  return [
    tr.startState.update({
      changes: { from: 0, to: tr.startState.doc.length, insert: text },
      selection: { anchor: Math.min(tr.newSelection.main.head, text.length) },
    }),
  ];
});

/** The extensions that differ between the one-line bar and the multi-line editor. */
export function modeExtensions(multiline: boolean): Extension {
  if (!multiline) {
    return [
      singleLine,
      singleLineTheme,
      placeholder("Filter, e.g. value.status = 'shipped' AND headers.x-source IN ('web', 'ios')"),
    ];
  }
  return [
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    bracketMatching(),
    multiLineTheme,
    // One line: on an empty editor the caret takes the placeholder's height, so two lines make it tall.
    placeholder("value.status = 'shipped' AND headers.x-source IN ('web', 'ios')"),
  ];
}
