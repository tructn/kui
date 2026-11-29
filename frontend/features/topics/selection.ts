/** `checked` with every name on the page selected, or, when all of them already were, deselected. */
export function togglePage(checked: ReadonlySet<string>, page: readonly string[]): Set<string> {
  const next = new Set(checked);
  const allSelected = page.length > 0 && page.every((name) => checked.has(name));
  for (const name of page) {
    if (allSelected) next.delete(name);
    else next.add(name);
  }
  return next;
}

export function toggleOne(checked: ReadonlySet<string>, name: string, on: boolean): Set<string> {
  const next = new Set(checked);
  if (on) next.add(name);
  else next.delete(name);
  return next;
}
