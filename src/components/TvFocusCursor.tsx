import { useEffect, useRef } from 'react';

interface TvFocusCursorProps {
  highContrast: boolean;
}

function syncAmbilightDom(accentHex: string | null, highContrast: boolean) {
  const layer = document.querySelector<HTMLElement>('[data-testid="tv-ambilight-layer"]');
  if (!layer) return;
  if (highContrast || !accentHex) {
    layer.style.opacity = '0';
    return;
  }
  layer.style.background = `radial-gradient(ellipse 78% 54% at 50% -6%, ${accentHex}3C 0%, ${accentHex}12 40%, transparent 72%)`;
  layer.style.opacity = '1';
}

/**
 * Zero-lag TV focus marker, HUD caption, and Living Ambilight controller.
 *
 * Uses a single unified focusin/refresh listener to minimize DOM queries on
 * low-RAM Android TV WebViews while keeping focus rings 100% CSS-driven.
 */
export function TvFocusCursor({ highContrast }: TvFocusCursorProps) {
  const focusedRef = useRef<HTMLElement | null>(null);
  const lastControlRef = useRef<HTMLElement | null>(null);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);
  const highContrastRef = useRef(highContrast);
  const lastAccentRef = useRef<string | null>(null);
  const ambilightTimerRef = useRef<number | null>(null);
  const ambilightRafRef = useRef<number | null>(null);

  useEffect(() => {
    highContrastRef.current = highContrast;
    if (highContrast) {
      if (ambilightTimerRef.current !== null) {
        window.clearTimeout(ambilightTimerRef.current);
        ambilightTimerRef.current = null;
      }
      if (ambilightRafRef.current !== null) {
        window.cancelAnimationFrame(ambilightRafRef.current);
        ambilightRafRef.current = null;
      }
      lastAccentRef.current = null;
      syncAmbilightDom(null, true);
    } else {
      const accent = focusedRef.current?.dataset.tvAccent || null;
      lastAccentRef.current = accent;
      syncAmbilightDom(accent, false);
    }
  }, [highContrast]);

  useEffect(() => {
    const readControl = () =>
      (document.activeElement as HTMLElement | null)
        ?.closest<HTMLElement>('[data-tv-id]:not([disabled]):not([aria-disabled="true"])') ?? null;

    const updateLabel = (current: HTMLElement | null) => {
      if (!current || !labelRef.current) return;
      const label =
        current.dataset.tvFocusLabel ||
        current.getAttribute('aria-label') ||
        current.getAttribute('title') ||
        current.textContent ||
        current.dataset.tvId ||
        '';
      labelRef.current.textContent = label.replace(/\s+/g, ' ').trim().slice(0, 72);
    };

    const scheduleAmbilight = (current: HTMLElement | null) => {
      if (highContrastRef.current) return;
      const accent = current?.dataset.tvAccent || null;
      if (lastAccentRef.current === accent) return;
      lastAccentRef.current = accent;
      if (ambilightTimerRef.current !== null) {
        window.clearTimeout(ambilightTimerRef.current);
      }
      if (ambilightRafRef.current !== null) {
        window.cancelAnimationFrame(ambilightRafRef.current);
      }
      ambilightTimerRef.current = window.setTimeout(() => {
        ambilightTimerRef.current = null;
        ambilightRafRef.current = window.requestAnimationFrame(() => {
          ambilightRafRef.current = null;
          syncAmbilightDom(accent, false);
        });
      }, 130);
    };

    const observer = new MutationObserver(() => updateLabel(focusedRef.current));

    const refresh = () => {
      const current = readControl();
      if (current !== focusedRef.current) {
        focusedRef.current?.removeAttribute('data-tv-focused');
        observer.disconnect();
        focusedRef.current = current;
        if (current) {
          observer.observe(current, {
            childList: true,
            subtree: true,
            characterData: true,
            attributes: true,
            attributeFilter: ['aria-label', 'title', 'data-tv-focus-label'],
          });
        }
      }
      if (current) {
        lastControlRef.current = current;
        // Explicit marker works even on Android TV WebViews with unreliable focus-visible rendering.
        current.setAttribute('data-tv-focused', 'true');
        updateLabel(current);
      }
      if (hudRef.current) {
        hudRef.current.dataset.active =
          current &&
          !current.querySelector('.nova-app-name') &&
          !current.closest('.remote-guide, .marse-nova-stage, .nova-library')
            ? 'true'
            : 'false';
      }
      scheduleAmbilight(current);
    };

    let frame = 0;
    const recover = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const candidate = lastControlRef.current;
        if (
          !readControl() &&
          candidate?.isConnected &&
          candidate.getClientRects().length > 0 &&
          document.visibilityState === 'visible'
        ) {
          const modal = document.querySelector('[aria-modal="true"]');
          if (!modal || modal.contains(candidate)) candidate.focus({ preventScroll: true });
        }
        refresh();
      });
    };

    const afterBlur = () => {
      queueMicrotask(refresh);
    };

    document.addEventListener('focusin', refresh, true);
    document.addEventListener('focusout', afterBlur, true);
    document.addEventListener('visibilitychange', recover);
    window.addEventListener('focus', recover);
    window.addEventListener('marse-tv-focus-refresh', refresh);
    refresh();

    return () => {
      focusedRef.current?.removeAttribute('data-tv-focused');
      observer.disconnect();
      window.cancelAnimationFrame(frame);
      if (ambilightTimerRef.current !== null) window.clearTimeout(ambilightTimerRef.current);
      if (ambilightRafRef.current !== null) window.cancelAnimationFrame(ambilightRafRef.current);
      document.removeEventListener('focusin', refresh, true);
      document.removeEventListener('focusout', afterBlur, true);
      document.removeEventListener('visibilitychange', recover);
      window.removeEventListener('focus', recover);
      window.removeEventListener('marse-tv-focus-refresh', refresh);
    };
  }, []);

  return (
    <div ref={hudRef} className="marse-focus-hud" data-active="false" aria-hidden="true">
      <span className="marse-focus-hud-key">OK</span>
      <span className="marse-focus-hud-caption">Vybrané</span>
      <span ref={labelRef} className="marse-focus-hud-label" />
    </div>
  );
}
