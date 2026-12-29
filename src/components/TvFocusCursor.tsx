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
 * Zero-lag Living Ambilight controller for Android TV.
 *
 * v3.0 removed the floating DOM border div that chased width/height/border-radius
 * across the screen (which caused frame lag on Mali TV GPUs). Focus rings now render
 * natively and instantaneously on each focused element via CSS outline + GPU scale,
 * while this lightweight listener updates only the ambient horizon tint.
 */
export function TvFocusCursor({ highContrast }: TvFocusCursorProps) {
  const focusedRef = useRef<HTMLElement | null>(null);
  const lastControlRef = useRef<HTMLElement | null>(null);
  const hudRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const readControl = () => (document.activeElement as HTMLElement | null)
      ?.closest<HTMLElement>('[data-tv-id]:not([disabled]):not([aria-disabled="true"])') ?? null;

    const observer = new MutationObserver(() => updateLabel(focusedRef.current));
    const updateLabel = (current: HTMLElement | null) => {
      if (!current || !labelRef.current) return;
      const label = current.dataset.tvFocusLabel || current.getAttribute('aria-label') || current.getAttribute('title') || current.textContent || current.dataset.tvId || '';
      labelRef.current.textContent = label.replace(/\s+/g, ' ').trim().slice(0, 72);
    };
    const refresh = () => {
      const current = readControl();
      if (current !== focusedRef.current) {
        focusedRef.current?.removeAttribute('data-tv-focused');
        observer.disconnect();
        focusedRef.current = current;
        if (current) observer.observe(current, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['aria-label', 'title', 'data-tv-focus-label'] });
      }
      if (current) {
        lastControlRef.current = current;
        // Explicit marker works even on Android TV WebViews with unreliable focus-visible rendering.
        current.setAttribute('data-tv-focused', 'true');
        updateLabel(current);
      }
      if (hudRef.current) hudRef.current.dataset.active =
        current && !current.querySelector('.nova-app-name') && !current.closest('.remote-guide, .marse-nova-stage, .nova-library') ? 'true' : 'false';
    };

    let frame = 0;
    const recover = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const candidate = lastControlRef.current;
        if (!readControl() && candidate?.isConnected && candidate.getClientRects().length > 0 && document.visibilityState === 'visible') {
          const modal = document.querySelector('[aria-modal="true"]');
          if (!modal || modal.contains(candidate)) candidate.focus({ preventScroll: true });
        }
        refresh();
      });
    };
    const afterBlur = () => { queueMicrotask(refresh); };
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
      document.removeEventListener('focusin', refresh, true);
      document.removeEventListener('focusout', afterBlur, true);
      document.removeEventListener('visibilitychange', recover);
      window.removeEventListener('focus', recover);
      window.removeEventListener('marse-tv-focus-refresh', refresh);
    };
  }, []);

  const lastAccentRef = useRef<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (highContrast) {
      lastAccentRef.current = null;
      syncAmbilightDom(null, true);
      return;
    }

    const scheduleAmbilight = (accent: string | null) => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        rafRef.current = window.requestAnimationFrame(() => {
          rafRef.current = null;
          syncAmbilightDom(accent, false);
        });
      }, 130);
    };

    const applyFromEl = (el: HTMLElement | null) => {
      const tvEl = el?.closest<HTMLElement>('[data-tv-id]') ?? null;
      const accent = tvEl?.dataset.tvAccent || null;
      if (lastAccentRef.current === accent) return;
      lastAccentRef.current = accent;
      scheduleAmbilight(accent);
    };

    const handleFocusIn = (e: FocusEvent) => {
      applyFromEl(e.target as HTMLElement | null);
    };

    const handleRefresh = () => {
      applyFromEl(document.activeElement as HTMLElement | null);
    };

    document.addEventListener('focusin', handleFocusIn, true);
    window.addEventListener('marse-tv-focus-refresh', handleRefresh);
    handleRefresh();

    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      document.removeEventListener('focusin', handleFocusIn, true);
      window.removeEventListener('marse-tv-focus-refresh', handleRefresh);
    };
  }, [highContrast]);

  return (
    <div ref={hudRef} className="marse-focus-hud" data-active="false" aria-hidden="true">
      <span className="marse-focus-hud-key">OK</span>
      <span className="marse-focus-hud-caption">Vybrané</span>
      <span ref={labelRef} className="marse-focus-hud-label" />
    </div>
  );
}
