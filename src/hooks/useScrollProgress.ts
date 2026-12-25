import { useEffect, useRef } from 'react';

export interface ScrollProgressRef {
  target: number;
  current: number;
}

/**
 * Tracks native window scroll position normalized to [0, 1] without causing
 * React re-renders every frame. The 3D loop reads and smoothly damps .current.
 */
export function useScrollProgress(): React.MutableRefObject<ScrollProgressRef> {
  const ref = useRef<ScrollProgressRef>({ target: 0, current: 0 });

  useEffect(() => {
    const compute = () => {
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      const raw = window.scrollY / maxScroll;
      ref.current.target = Math.max(0, Math.min(1, raw));
    };

    compute();
    window.addEventListener('scroll', compute, { passive: true });
    window.addEventListener('resize', compute, { passive: true });
    return () => {
      window.removeEventListener('scroll', compute);
      window.removeEventListener('resize', compute);
    };
  }, []);

  return ref;
}
