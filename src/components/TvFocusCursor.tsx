import { useEffect, useRef, useState } from 'react';

interface CursorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: string;
  visible: boolean;
}

interface TvFocusCursorProps {
  highContrast: boolean;
}

/**
 * GPU-composited floating focus frame inspired by Apple TV & Projectivy Launcher.
 * Glides smoothly across [data-tv-id] targets using translate3d so Android TV
 * Mali GPUs animate at a steady 60fps without repainting box-shadows on every tile.
 */
export function TvFocusCursor({ highContrast }: TvFocusCursorProps) {
  const [rect, setRect] = useState<CursorRect>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    radius: '16px',
    visible: false,
  });
  const rafRef = useRef<number | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const syncToElement = (el: HTMLElement | null) => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        if (!el || !el.isConnected || !el.hasAttribute('data-tv-id')) {
          setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
          return;
        }
        const box = el.getBoundingClientRect();
        if (box.width <= 0 || box.height <= 0) {
          setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
          return;
        }
        const computedRadius = window.getComputedStyle(el).borderRadius || '16px';
        setRect({
          left: Math.round(box.left - 3),
          top: Math.round(box.top - 3),
          width: Math.round(box.width + 6),
          height: Math.round(box.height + 6),
          radius: computedRadius,
          visible: true,
        });
      });
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const tvEl = target?.closest<HTMLElement>('[data-tv-id]') ?? null;
      activeElRef.current = tvEl;
      syncToElement(tvEl);
    };

    const handleFocusOut = () => {
      window.requestAnimationFrame(() => {
        const current = document.activeElement as HTMLElement | null;
        const tvEl = current?.closest<HTMLElement>('[data-tv-id]') ?? null;
        activeElRef.current = tvEl;
        syncToElement(tvEl);
      });
    };

    const handleRefresh = () => {
      const current = document.activeElement as HTMLElement | null;
      const tvEl = current?.closest<HTMLElement>('[data-tv-id]') ?? activeElRef.current;
      syncToElement(tvEl);
    };

    // Hide sliding frame when pointer is actively dragged/clicked on non-TV elements
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-tv-id]')) {
        activeElRef.current = null;
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    window.addEventListener('scroll', handleRefresh, { passive: true });
    window.addEventListener('resize', handleRefresh, { passive: true });
    window.addEventListener('marse-tv-focus-refresh', handleRefresh);
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    // Sync immediately if an element is already focused
    handleRefresh();

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      window.removeEventListener('scroll', handleRefresh);
      window.removeEventListener('resize', handleRefresh);
      window.removeEventListener('marse-tv-focus-refresh', handleRefresh);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, []);

  if (!rect.visible) return null;

  return (
    <div
      aria-hidden="true"
      data-testid="tv-focus-cursor"
      className={`marse-focus-cursor fixed top-0 left-0 z-40 pointer-events-none ${
        highContrast
          ? 'border-[3px] border-yellow-400 shadow-[0_0_24px_rgba(250,204,21,0.42)]'
          : 'border-2 border-white/95 shadow-[0_0_28px_rgba(255,255,255,0.22)]'
      }`}
      style={{
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        borderRadius: rect.radius,
        transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
      }}
    />
  );
}
