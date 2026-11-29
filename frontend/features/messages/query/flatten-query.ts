/** Joins a multi-line filter onto one line. Newlines are only whitespace to the parser. */
export function flattenQuery(text: string): string {
  return text.replace(/\s*\n\s*/g, " ");
}
