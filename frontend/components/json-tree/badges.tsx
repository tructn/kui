const BADGE = "rounded px-1 font-sans text-[0.65rem] leading-4 font-medium tracking-wide uppercase";

/** Marks a string whose text is JSON that the tree has parsed. */
export function JsonBadge() {
  return (
    <span title="This string holds JSON, shown parsed." className={`${BADGE} bg-primary/15 text-primary`}>
      json
    </span>
  );
}

/** Marks a string that looks like JSON but doesn't parse; it is shown as the text it is. */
export function InvalidJsonBadge({ error }: { error: string }) {
  return (
    <span
      title={`Looks like JSON but can't be parsed: ${error}`}
      className={`${BADGE} bg-destructive/15 text-destructive`}
    >
      invalid json
    </span>
  );
}
