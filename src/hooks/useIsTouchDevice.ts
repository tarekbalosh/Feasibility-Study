import { useEffect, useState } from 'react';

/**
 * Detects touch-primary devices (phones/tablets) on the client
 * without causing SSR hydration mismatches.
 */
export function useIsTouchDevice(): boolean {
  const [isTouch, setIsTouch] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const coarseQuery = window.matchMedia('(hover: none) and (pointer: coarse)');
    const check = () => {
      setIsTouch(coarseQuery.matches || navigator.maxTouchPoints > 0);
    };

    check();
    if (typeof coarseQuery.addEventListener === 'function') {
      coarseQuery.addEventListener('change', check);
      return () => coarseQuery.removeEventListener('change', check);
    }
    coarseQuery.addListener(check);
    return () => coarseQuery.removeListener(check);
  }, []);

  return isTouch;
}
