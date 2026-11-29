import { type Diagnostic, linter } from "@codemirror/lint";
import type { Extension } from "@codemirror/state";

import { messagesApi } from "../../api";
import type { QueryProblem } from "../../types";

/** Pause in typing before the Rust parser checks the text. */
const CHECK_DELAY_MS = 250;

/** Underlines what the Rust parser rejects, and reports its verdict (null = valid or empty) to `onProblem`. */
export function queryLinter(onProblem: (problem: QueryProblem | null) => void): Extension {
  return linter(
    async (v): Promise<Diagnostic[]> => {
      const text = v.state.doc.toString();
      if (!text.trim()) {
        onProblem(null);
        return [];
      }
      const problem = await messagesApi.checkQuery(text).catch(() => null);
      // The text may have changed while the check ran.
      if (v.state.doc.toString() !== text) return [];
      onProblem(problem);
      if (!problem) return [];
      const length = v.state.doc.length;
      const from = Math.min(problem.start, length);
      // Underline at least one character, even at the end of the text.
      const to = Math.min(Math.max(problem.end, from + 1), length);
      return [{ from: Math.max(0, Math.min(from, to - 1)), to, severity: "error", message: problem.message }];
    },
    { delay: CHECK_DELAY_MS }
  );
}
