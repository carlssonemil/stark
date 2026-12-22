import { useRef } from "react";

const DOUBLE_TAP_MS = 400;

/**
 * Finishing a set puts another button under the finger. This tells whether a
 * tap came so soon after the last one that it was meant for the button before.
 */
export function useDoubleTapGuard(): () => boolean {
  const lastTap = useRef(0);
  return () => {
    const isDouble = Date.now() - lastTap.current < DOUBLE_TAP_MS;
    if (!isDouble) lastTap.current = Date.now();
    return isDouble;
  };
}
