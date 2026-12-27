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
}

const DEFAULT_ACCENT = '#E2E8F0';

function syncAmbilightDom(accentHex: string | null, highContrast: boolean) {
  const layer = document.querySelector<HTMLElement>('[data-testid="tv-ambilight-layer"]');
  if (!layer) return;
  if (highContrast || !accentHex) {
    layer.style.opacity = '0';
    return;
  }
  layer.style.background = `radial-gradient(ellipse 80% 56% at 50% -4%, ${accentHex}40 0%, ${accentHex}14 38%, transparent 72%)`;
  layer.style.opacity = '1';
}

/**
 * Lightweight 60fps GPU-composited floating focus frame for Android TV.
 * - Updates Living Ambilight directly on its DOM node so D-pad moves trigger ZERO App re-renders.
 * - Sits at z-[70] so it renders cleanly ABOVE modals (z-50) as well as the Home Stage.
 * - Avoids animated box-shadow / border-radius repaints on Mali TV GPUs.
 */
export function TvFocusCursor({ highContrast }: TvFocusCursorProps) {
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
  const lastAccentRef = useRef<string | null>(null);

  useEffect(() => {
    if (highContrast) {
      lastAccentRef.current = null;
      syncAmbilightDom(null, true);
    }

    const applyAccent = (accent: string | null) => {
      if (lastAccentRef.current === accent) return;
      lastAccentRef.current = accent;
      syncAmbilightDom(accent, highContrast);
    };

    const measureAndApply = (el: HTMLElement | null) => {
      if (document.querySelector('[data-testid="marse-boot-splash"]')) {
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      if (!el || !el.isConnected || !el.hasAttribute('data-tv-id')) {
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      if ((el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') {
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const dialogs = document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]');
      const topDialog = dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;
      if (topDialog && !topDialog.contains(el)) {
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) {
        setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }

      const scrollHost = el.closest<HTMLElement>('[data-tv-scroll-container="true"]');
      if (scrollHost) {
        const hostBox = scrollHost.getBoundingClientRect();
        if (box.bottom < hostBox.top + 4 || box.top > hostBox.bottom - 4) {
          setRect((prev) => (prev.visible ? { ...prev, visible: false } : prev));
          return;
        }
      }

      const rawRadius = Number.parseFloat(window.getComputedStyle(el).borderRadius || '16');
      const accent = el.dataset.tvAccent || DEFAULT_ACCENT;
      const isTile = el.classList.contains('tv-tile');
      const pad = isTile ? 4 : 3;
      const concentricRadius = Number.isFinite(rawRadius)
        ? `${Math.min(rawRadius + pad, 999)}px`
        : '16px';

      const nextLeft = Math.round(box.left - pad);
      const nextTop = Math.round(box.top - pad);
      const nextWidth = Math.round(box.width + pad * 2);
      const nextHeight = Math.round(box.height + pad * 2);

      setRect((prev) => {
        if (
          prev.visible &&
          prev.left === nextLeft &&
          prev.top === nextTop &&
          prev.width === nextWidth &&
          prev.height === nextHeight &&
          prev.radius === concentricRadius &&
          prev.accent === accent &&
          prev.isTile === isTile
        ) {
          return prev;
        }
        return {
          left: nextLeft,
          top: nextTop,
          width: nextWidth,
          height: nextHeight,
          radius: concentricRadius,
          accent,
          isTile,
          visible: true,
        };
      });

      applyAccent(el.dataset.tvAccent || null);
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
          settleTimerRef.current = window.setTimeout(() => {
            if (activeElRef.current === el) {
              measureAndApply(el);
            }
          }, 180);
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

    const handleScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        const current = document.activeElement as HTMLElement | null;
        const tvEl = current?.closest<HTMLElement>('[data-tv-id]') ?? activeElRef.current;
        measureAndApply(tvEl);
      });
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
    document.addEventListener('scroll', handleScroll, { passive: true, capture: true });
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
      document.removeEventListener('scroll', handleScroll, true);
      window.removeEventListener('resize', handleRefresh);
      window.removeEventListener('marse-tv-focus-refresh', handleRefresh);
      window.removeEventListener('pointerdown', handlePointerDown);
    };
  }, [highContrast]);

  if (!rect.visible) return null;

  const boxShadow = highContrast
    ? '0 0 0 2px rgba(255, 255, 255, 0.55)'
    : rect.isTile
      ? `0 0 36px -8px ${rect.accent}78, inset 0 1px 0 rgba(255, 255, 255, 0.35)`
      : '0 0 22px -6px rgba(186, 218, 255, 0.38), inset 0 1px 0 rgba(255, 255, 255, 0.25)';

  return (
    <div
      aria-hidden="true"
      data-testid="tv-focus-cursor"
      className={`marse-focus-cursor fixed top-0 left-0 z-[70] pointer-events-none ${
        highContrast ? 'border-[2.5px] border-white' : 'border-[1.5px] border-white/90'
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
