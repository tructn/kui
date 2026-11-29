import { Annotation } from "@codemirror/state";

/** Marks a transaction that applies the `value` prop, so it isn't echoed back through `onChange`. */
export const fromProps = Annotation.define<boolean>();
