import { type Range } from "@codemirror/state";
import { Decoration, type DecorationSet, type EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

import { FUNCTIONS, isKeyword, ROOTS, tokenize } from "../lexer";

const mark = (className: string) => Decoration.mark({ class: className });
const MARKS = {
  keyword: mark("font-semibold text-json-keyword"),
  root: mark("text-json-key"),
  function: mark("text-json-function"),
  string: mark("text-json-string"),
  number: mark("text-json-number"),
  punct: mark("text-json-punct"),
};

function decorate(view: EditorView): DecorationSet {
  const ranges: Range<Decoration>[] = [];
  const tokens = tokenize(view.state.doc.toString());
  tokens.forEach((t, i) => {
    const previous = tokens[i - 1];
    let m: Decoration | undefined;
    // After a dot it's a field name, even if it reads like a keyword.
    if (previous?.kind === "dot") m = undefined;
    else if (isKeyword(t)) m = MARKS.keyword;
    else if (t.kind === "ident" && (ROOTS as readonly string[]).includes(t.text.toLowerCase())) m = MARKS.root;
    else if (
      t.kind === "ident" &&
      tokens[i + 1]?.kind === "lparen" &&
      (FUNCTIONS as readonly string[]).includes(t.text.toLowerCase())
    ) {
      m = MARKS.function;
    } else if (t.kind === "string") m = MARKS.string;
    else if (t.kind === "number") m = MARKS.number;
    else if (t.kind === "op" || t.kind === "lparen" || t.kind === "rparen" || t.kind === "comma") m = MARKS.punct;
    if (m && t.end > t.start) ranges.push(m.range(t.start, t.end));
  });
  return Decoration.set(ranges);
}

export const highlighting = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;
    constructor(view: EditorView) {
      this.decorations = decorate(view);
    }
    update(update: ViewUpdate) {
      if (update.docChanged) this.decorations = decorate(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations }
);
