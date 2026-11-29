import { useRef } from "react";

import { useCopy } from "@/components/copy-button";

/**
 * Selecting text inside the element behind `ref` copies it, as in a terminal. A plain click leaves no
 * selection, so it copies nothing. Attach `onMouseUp` to that element.
 */
export function useCopySelection() {
  const ref = useRef<HTMLDivElement>(null);
  const { copied, copy } = useCopy();

  const onMouseUp = () => {
    const selection = window.getSelection();
    const text = selection?.toString();
    if (text && ref.current && selection?.anchorNode && ref.current.contains(selection.anchorNode)) void copy(text);
  };

  return { ref, copied, onMouseUp };
}
