import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';

interface IndicatorRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Tracks the active item inside a segmented pill container and returns
 * GPU-friendly transform + size styles for a smoothly sliding pill indicator.
 *
 * Uses scale-normalized bounding rects so measurements stay sub-pixel accurate
 * even while an ancestor container is animating with CSS `scale(...)`.
 */
export function useSlidingIndicator<T extends HTMLElement = HTMLDivElement>(
  activeKey: string,
  deps: readonly unknown[] = [],
) {
  const containerRef = useRef<T | null>(null);
  const itemMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const readyRef = useRef(false);
  const [rect, setRect] = useState<IndicatorRect | null>(null);
  const [animated, setAnimated] = useState(false);

  const setItemRef = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      if (el) {
        itemMapRef.current.set(key, el);
      } else {
        itemMapRef.current.delete(key);
      }
    },
    [],
  );

  const measure = useCallback(() => {
    const container = containerRef.current;
    const activeEl = itemMapRef.current.get(activeKey);
    if (!container || !activeEl) return;

    const layoutW = container.offsetWidth;
    const layoutH = container.offsetHeight;
    if (layoutW === 0 || layoutH === 0 || activeEl.offsetWidth === 0) {
      if (readyRef.current) {
        readyRef.current = false;
        setRect(null);
        setAnimated(false);
      }
      return;
    }

    const containerBox = container.getBoundingClientRect();
    const itemBox = activeEl.getBoundingClientRect();
    if (containerBox.width === 0 || containerBox.height === 0) return;

    const scaleX = containerBox.width / layoutW;
    const scaleY = containerBox.height / layoutH;

    const next: IndicatorRect = {
      left: (itemBox.left - containerBox.left) / scaleX - container.clientLeft,
      top: (itemBox.top - containerBox.top) / scaleY - container.clientTop,
      width: itemBox.width / scaleX,
      height: itemBox.height / scaleY,
    };

    setRect((prev) => {
      if (
        prev &&
        Math.abs(prev.left - next.left) < 0.25 &&
        Math.abs(prev.top - next.top) < 0.25 &&
        Math.abs(prev.width - next.width) < 0.25 &&
        Math.abs(prev.height - next.height) < 0.25
      ) {
        return prev;
      }
      return next;
    });

    if (!readyRef.current) {
      readyRef.current = true;
    }
  }, [activeKey]);

  useLayoutEffect(() => {
    measure();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps]);

  // Enable transitions one frame after the first valid measurement so initial mount snaps into place
  useEffect(() => {
    if (!rect || animated) return;
    const id = window.requestAnimationFrame(() => {
      setAnimated(true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [rect, animated]);

  // Keep aligned across responsive resizes, dynamic badge count changes, and font loading
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => {
      measure();
    });
    observer.observe(container);
    for (const el of itemMapRef.current.values()) {
      observer.observe(el);
    }

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) measure();
    });

    window.addEventListener('resize', measure);
    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps]);

  const indicatorStyle: CSSProperties = rect
    ? {
        transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        opacity: 1,
      }
    : {
        opacity: 0,
      };

  return {
    containerRef,
    setItemRef,
    indicatorStyle,
    ready: rect !== null,
    animated,
  };
}
