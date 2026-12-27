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
  const lastAccentRef = useRef<string | null>(null);

  useEffect(() => {
    if (highContrast) {
      lastAccentRef.current = null;
      syncAmbilightDom(null, true);
      return;
    }

    const applyFromEl = (el: HTMLElement | null) => {
      const tvEl = el?.closest<HTMLElement>('[data-tv-id]') ?? null;
      const accent = tvEl?.dataset.tvAccent || null;
      if (lastAccentRef.current === accent) return;
      lastAccentRef.current = accent;
      syncAmbilightDom(accent, false);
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
      document.removeEventListener('focusin', handleFocusIn, true);
      window.removeEventListener('marse-tv-focus-refresh', handleRefresh);
    };
  }, [highContrast]);

  return null;
}
