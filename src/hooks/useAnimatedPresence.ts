import { useEffect, useState } from 'react';

/**
 * Keeps a modal, drawer, or overlay mounted long enough for its exit transition
 * to finish, and delays the open class by two animation frames so entry transitions
 * always paint from their initial state.
 */
export function useAnimatedPresence(isOpen: boolean, exitDurationMs = 240) {
  const [mounted, setMounted] = useState(isOpen);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setMounted(true);
      let innerId = 0;
      const outerId = window.requestAnimationFrame(() => {
        innerId = window.requestAnimationFrame(() => {
          setVisible(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(outerId);
        window.cancelAnimationFrame(innerId);
      };
    }

    setVisible(false);
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const timeout = window.setTimeout(() => {
      setMounted(false);
    }, reduced ? 0 : exitDurationMs);

    return () => window.clearTimeout(timeout);
  }, [isOpen, exitDurationMs]);

  return { mounted, visible };
}
