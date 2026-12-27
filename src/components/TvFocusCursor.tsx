import { useEffect, useRef, useState } from 'react';

interface CursorRect {
  left: number;
  top: number;
  width: number;
  height: number;
  radius: string;
  accent: string;
  isTile: boolean;
  visible: boolean;
}

interface TvFocusCursorProps {
  highContrast: boolean;
  onAccentChange?: (accentHex: string | null) => void;
}

const DEFAULT_ACCENT = '#E2E8F0';

/**
 * Flagship GPU-composited floating focus frame for Android TV.
 * - Glides smoothly across [data-tv-id] elements via translate3d spring physics.
 * - Adapts its outer aura subtly to the focused element's data-tv-accent color
 *   while maintaining a crisp pearl-white rim (and ice-platinum in high-contrast
 *   mode, completely avoiding harsh yellow outlines).
 * - Syncs accurately with lifted tile transforms so the rim hugs scaled tiles cleanly.
 */
export function TvFocusCursor({ highContrast, onAccentChange }: TvFocusCursorProps) {
  const [rect, setRect] = useState<CursorRect>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    radius: '16px',
    accent: DEFAULT_ACCENT,
    isTile: false,
    visible: false,
  });
  const rafRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);
  const onAccentChangeRef = useRef(onAccentChange);
  onAccentChangeRef.current = onAccentChange;

  useEffect(() => {
    const measureAndApply = (el: HTMLElement | null) => {
      if (!el || !el.isConnected || !el.hasAttribute('data-tv-id')) {
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        onAccentChangeRef.current?.(null);
        return;
      }
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) {
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const rawRadius = Number.parseFloat(window.getComputedStyle(el).borderRadius || '16');
      const accent = el.dataset.tvAccent || DEFAULT_ACCENT;
      const isTile = el.classList.contains('tv-tile');
      const pad = isTile ? 4 : 3;
      const concentricRadius = Number.isFinite(rawRadius)
        ? `${Math.min(rawRadius + pad, 999)}px`
        : '16px';

      setRect({
        left: Math.round(box.left - pad),
        top: Math.round(box.top - pad),
        width: Math.round(box.width + pad * 2),
        height: Math.round(box.height + pad * 2),
        radius: concentricRadius,
        accent,
        isTile,
        visible: true,
      });
      onAccentChangeRef.current?.(el.dataset.tvAccent || null);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            if (activeElRef.current) {
              measureAndApply(activeElRef.current);
            }
          })
        : null;

    const observeElement = (el: HTMLElement | null) => {
      if (!resizeObserver) return;
      resizeObserver.disconnect();
      if (el) {
        resizeObserver.observe(el);
      }
    };

    const syncToElement = (el: HTMLElement | null, scheduleSettle = false) => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
        settleTimerRef.current = null;
      }
      observeElement(el);
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        measureAndApply(el);
        if (scheduleSettle && el) {
          // Re-sync cleanly once tile scale-up or view entrance finishes so rim hugs tightly
          settleTimerRef.current = window.setTimeout(() => {
            if (activeElRef.current === el) {
              measureAndApply(el);
            }
          }, 210);
        }
      });
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const tvEl = target?.closest<HTMLElement>('[data-tv-id]') ?? null;
      activeElRef.current = tvEl;
      syncToElement(tvEl, true);
    };

    const handleFocusOut = () => {
      window.requestAnimationFrame(() => {
        const current = document.activeElement as HTMLElement | null;
        const tvEl = current?.closest<HTMLElement>('[data-tv-id]') ?? null;
        activeElRef.current = tvEl;
        syncToElement(tvEl, false);
      });
    };

    const handleRefresh = () => {
      const current = document.activeElement as HTMLElement | null;
      const tvEl = current?.closest<HTMLElement>('[data-tv-id]') ?? activeElRef.current;
      syncToElement(tvEl, true);
    };

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest('[data-tv-id]')) {
        activeElRef.current = null;
        observeElement(null);
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }
    };

    document.addEventListener('focusin', handleFocusIn, true);
    document.addEventListener('focusout', handleFocusOut, true);
    window.addEventListener('scroll', handleRefresh, { passive: true });
    window.addEventListener('resize', handleRefresh, { passive: true });
    window.addEventListener('marse-tv-focus-refresh', handleRefresh);
    window.addEventListener('pointerdown', handlePointerDown, { passive: true });

    handleRefresh();

    return () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (settleTimerRef.current !== null) window.clearTimeout(settleTimerRef.current);
      resizeObserver?.disconnect();
      document.removeEventListener('focusin', handleFocusIn, true);
      document.removeEventListener('focusout', handleFocusOut, true);
      window.removeEventListener('scroll', handleRefresh);
      window.removeEventListener('resize', handleRefresh);
      window.removeEventListener('marse-tv-focus-refresh', handleRefresh);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [highContrast]);

  if (!rect.visible) return null;

  const boxShadow = highContrast
    ? '0 0 0 2px rgba(125, 211, 252, 0.72), 0 0 28px rgba(186, 230, 253, 0.34)'
    : rect.isTile
      ? `0 0 0 1px rgba(255, 255, 255, 0.22), 0 0 34px ${rect.accent}52`
      : '0 0 0 1px rgba(255, 255, 255, 0.16), 0 0 22px rgba(255, 255, 255, 0.22)';

  return (
    <div
      aria-hidden="true"
      data-testid="tv-focus-cursor"
      className={`marse-focus-cursor fixed top-0 left-0 z-40 pointer-events-none ${
        highContrast ? 'border-[3px] border-white' : 'border-[2px] border-white/95'
      }`}
      style={{
        width: `${rect.width}px`,
        height: `${rect.height}px`,
        borderRadius: rect.radius,
        boxShadow,
        transform: `translate3d(${rect.left}px, ${rect.top}px, 0)`,
      }}
    />
  );
}
