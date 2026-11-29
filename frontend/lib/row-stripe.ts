/**
 * Tailwind classes that tint every other table row. Rows can be interleaved with preview rows or
 * prepended over time, so `even:` striping would drift; stripe by a stable index instead.
 * (Both variants carry `even:` so they replace the row's own `even:` stripe.)
 */
export function rowStripe(odd: boolean): string {
  return odd
    ? "[--row-tint:var(--color-row-stripe)] even:[--row-tint:var(--color-row-stripe)]"
    : "even:[--row-tint:transparent]";
}
