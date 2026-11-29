import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { useEffect, useRef } from "react";

import { cn } from "@/lib/utils";

import type { FieldCatalog } from "../query/catalog";
import { querySuggestions } from "../query/codemirror/completion-source";
import { fromProps } from "../query/codemirror/external-change";
import { highlighting } from "../query/codemirror/highlighting";
import { modeExtensions } from "../query/codemirror/mode-extensions";
import { queryLinter } from "../query/codemirror/query-linter";
import { submitKeymaps } from "../query/codemirror/submit-keymaps";
import { baseTheme } from "../query/codemirror/themes";
import { flattenQuery } from "../query/flatten-query";
import type { QueryProblem } from "../types";

/** Pause in typing before the text is reported to the parent (re-renders the query bar). */
const CHANGE_DELAY_MS = 150;

interface QueryEditorProps {
  value: string;
  onChange: (value: string) => void;
  /** Enter, when no suggestion is open. Gets the text as it is now (`onChange` lags behind typing). */
  onSubmit: (text: string) => void;
  /** Fields learned from sampled messages; called when suggestions are needed. */
  getCatalog: () => FieldCatalog;
  /** The parser's verdict on the current text (null = valid or empty). */
  onProblem: (problem: QueryProblem | null) => void;
  /** First focus: a chance to load a bigger sample for suggestions. */
  onFocus?: () => void;
  /** Editor mode: several lines with line numbers; Enter adds a line and Mod-Enter submits. */
  multiline?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * CodeMirror editor for the message filter: highlighting, suggestions from
 * `query/completion.ts`, and errors underlined by the Rust parser. One line
 * by default; `multiline` turns it into a small SQL-style editor.
 */
export function QueryEditor({
  value,
  onChange,
  onSubmit,
  getCatalog,
  onProblem,
  onFocus,
  multiline = false,
  disabled,
  className,
}: QueryEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  // Extensions are built once; they read the latest props through this ref.
  const props = useRef({ onChange, onSubmit, getCatalog, onProblem, onFocus, multiline });
  props.current = { onChange, onSubmit, getCatalog, onProblem, onFocus, multiline };
  // Swaps the one-line and multi-line extensions without rebuilding the editor (keeps undo and focus).
  const mode = useRef(new Compartment());
  // Typing reports to the parent at most every CHANGE_DELAY_MS; Enter and blur report right away.
  const pendingChange = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The last text sent through `onChange`. When `value` comes back equal to it, that's our own
  // echo, even if more was typed meanwhile, and the editor must keep the newer text.
  const reported = useRef(value);

  useEffect(() => {
    const cancelChange = () => {
      if (pendingChange.current !== null) clearTimeout(pendingChange.current);
      pendingChange.current = null;
    };
    const flushChange = (v: EditorView) => {
      if (pendingChange.current === null) return;
      cancelChange();
      reported.current = v.state.doc.toString();
      props.current.onChange(reported.current);
    };
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: value,
        extensions: [
          mode.current.of(modeExtensions(multiline)),
          history(),
          ...submitKeymaps({
            isMultiline: () => props.current.multiline,
            submit: (v) => {
              flushChange(v);
              props.current.onSubmit(v.state.doc.toString());
            },
          }),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          highlighting,
          querySuggestions(() => props.current.getCatalog()),
          queryLinter((problem) => props.current.onProblem(problem)),
          EditorView.updateListener.of((update) => {
            // Text set from outside (`value`) is already known to the parent.
            const external = update.transactions.some((tr) => tr.annotation(fromProps));
            if (update.docChanged && !external) {
              cancelChange();
              const v = update.view;
              pendingChange.current = setTimeout(() => flushChange(v), CHANGE_DELAY_MS);
            }
            if (update.focusChanged) {
              // Focus only prepares suggestions (loads a sample); it doesn't open them.
              if (update.view.hasFocus) props.current.onFocus?.();
              else flushChange(update.view);
            }
          }),
          EditorView.contentAttributes.of({
            "aria-label": "Message filter",
            spellcheck: "false",
            autocapitalize: "off",
          }),
          baseTheme,
        ],
      }),
    });
    view.current = editor;
    return () => {
      cancelChange();
      editor.destroy();
    };
    // Created once; `value` is synced below.
  }, []);

  // Outside changes (Clear, an example) replace the text, and drop any typing not yet reported.
  useEffect(() => {
    const editor = view.current;
    if (!editor || value === reported.current) return;
    reported.current = value;
    if (editor.state.doc.toString() !== value) {
      if (pendingChange.current !== null) clearTimeout(pendingChange.current);
      pendingChange.current = null;
      editor.dispatch({
        changes: { from: 0, to: editor.state.doc.length, insert: value },
        selection: { anchor: value.length },
        annotations: fromProps.of(true),
      });
    }
  }, [value]);

  // Switching modes. Going back to one line joins the lines, and reports that right away.
  const modeApplied = useRef(multiline);
  useEffect(() => {
    const editor = view.current;
    if (!editor || modeApplied.current === multiline) return;
    modeApplied.current = multiline;
    const text = editor.state.doc.toString();
    const joined = multiline ? text : flattenQuery(text);
    editor.dispatch({
      effects: mode.current.reconfigure(modeExtensions(multiline)),
      ...(joined !== text && {
        changes: { from: 0, to: text.length, insert: joined },
        selection: { anchor: Math.min(editor.state.selection.main.head, joined.length) },
        annotations: fromProps.of(true),
      }),
    });
    if (joined !== text) {
      if (pendingChange.current !== null) clearTimeout(pendingChange.current);
      pendingChange.current = null;
      reported.current = joined;
      props.current.onChange(joined);
    }
    // The toggle button took focus; hand it back to the text.
    editor.focus();
  }, [multiline]);

  useEffect(() => {
    view.current?.contentDOM.setAttribute("contenteditable", disabled ? "false" : "true");
  }, [disabled]);

  return <div ref={host} className={cn("min-w-0 flex-1", disabled && "opacity-50", className)} />;
}
