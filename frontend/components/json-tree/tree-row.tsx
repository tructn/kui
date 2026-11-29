import type { ReactNode } from "react";

/** A tree line, highlighted on hover. */
export function TreeRow({ children }: { children: ReactNode }) {
  return <div className="flex items-start gap-1 rounded-md px-1 transition-colors hover:bg-accent">{children}</div>;
}

/** The `"key":` or index before a value; nothing for the root. */
export function NodeLabel({ label }: { label: string | number | null }) {
  if (label == null) return null;
  return (
    <>
      {typeof label === "number" ? (
        <span className="text-json-null">{label}</span>
      ) : (
        <span className="text-json-key">"{label}"</span>
      )}
      <span className="text-json-punct">:</span>
    </>
  );
}
