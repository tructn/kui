import { describeSize, type JsonContainer } from "@/lib/json-tree";

/** A collapsed container's contents: its first keys, or an array's size, e.g. `sku, name, price, … }`. */
export function collapsedPreview(container: JsonContainer, showCounts: boolean): string {
  if (Array.isArray(container)) return showCounts ? ` ${describeSize(container)} ` : " … ";
  const keys = Object.keys(container);
  const shown = keys.slice(0, 4).join(", ");
  return keys.length === 0 ? " " : ` ${shown}${keys.length > 4 ? ", …" : ""} `;
}
