import { useEffect, useState } from "react";

/** True once `active` has stayed true for `afterMs`; false again as soon as it turns false. */
export function useIsSlow(active: boolean, afterMs = 5_000): boolean {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => setSlow(true), afterMs);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [active, afterMs]);
  return active && slow;
}
