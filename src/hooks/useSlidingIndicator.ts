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
 * Only enables sliding transitions when `activeKey` actually changes so tabs
 * and collapsible pills never bounce or stretch when appearing on screen.
 */
export function useSlidingIndicator<T extends HTMLElement = HTMLDivElement>(
  activeKey: string,
  deps: readonly unknown[] = [],
) {
  const containerRef = useRef<T | null>(null);
  const itemMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const activeKeyRef = useRef<string>(activeKey);
  activeKeyRef.current = activeKey;
  const prevKeyRef = useRef<string>(activeKey);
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

  const measure = useCallback((shouldAnimate: boolean) => {
    const container = containerRef.current;
    const activeEl = itemMapRef.current.get(activeKeyRef.current);
    if (!container || !activeEl) return;

    const layoutW = container.offsetWidth;
    const layoutH = container.offsetHeight;
    if (layoutW === 0 || layoutH === 0 || activeEl.offsetWidth === 0) {
      setRect(null);
      setAnimated(false);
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
      const unchanged =
        prev !== null &&
        Math.abs(prev.left - next.left) < 0.25 &&
        Math.abs(prev.top - next.top) < 0.25 &&
        Math.abs(prev.width - next.width) < 0.25 &&
        Math.abs(prev.height - next.height) < 0.25;

      if (shouldAnimate) {
        setAnimated(true);
      } else if (!unchanged) {
        setAnimated(false);
      }

      return unchanged ? prev : next;
    });
  }, []);

  useLayoutEffect(() => {
    const keyChanged = prevKeyRef.current !== activeKey;
    prevKeyRef.current = activeKey;
    measure(keyChanged);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, activeKey, ...deps]);

  // Re-align silently without transition on responsive resizes or font loads
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const snap = () => measure(false);
    const observer = new ResizeObserver(snap);
    observer.observe(container);
    for (const el of itemMapRef.current.values()) {
      observer.observe(el);
    }

    let cancelled = false;
    document.fonts?.ready.then(() => {
      if (!cancelled) snap();
    });

    window.addEventListener('resize', snap);
    return () => {
      cancelled = true;
      observer.disconnect();
      window.removeEventListener('resize', snap);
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
