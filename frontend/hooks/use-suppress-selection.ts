import { useEffect } from "react";

/** Stops text selection across the whole page while a drag is in progress, wherever the pointer travels. */
export function useSuppressSelection(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const previous = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    return () => {
      document.body.style.userSelect = previous;
    };
  }, [active]);
}
