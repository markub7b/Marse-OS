import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Layers, Radio, RotateCcw, Sliders } from 'lucide-react';
import { getDefaultLauncherStatus, getNativeBridge, openOverlaySettings } from '../logic/androidBridge';

interface RemoteKeyConfig {
  customKeyCode: number;
  customScanCode: number;
  customKeyName: string;
  lastKeyCode: number;
  lastScanCode: number;
  lastKeyName: string;
  captureActive: boolean;
}

const DEFAULT_CONFIG: RemoteKeyConfig = {
  customKeyCode: 0,
  customScanCode: 0,
  customKeyName: '',
  lastKeyCode: 0,
  lastScanCode: 0,
  lastKeyName: '',
  captureActive: false,
};

function readKeyConfig(): RemoteKeyConfig {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getSettingsKeyConfigJson !== 'function') {
    return DEFAULT_CONFIG;
  }
  try {
    const parsed = JSON.parse(bridge.getSettingsKeyConfigJson()) as Partial<RemoteKeyConfig>;
    return {
      customKeyCode: Number(parsed.customKeyCode) || 0,
      customScanCode: Number(parsed.customScanCode) || 0,
      customKeyName: typeof parsed.customKeyName === 'string' ? parsed.customKeyName : '',
      lastKeyCode: Number(parsed.lastKeyCode) || 0,
      lastScanCode: Number(parsed.lastScanCode) || 0,
      lastKeyName: typeof parsed.lastKeyName === 'string' ? parsed.lastKeyName : '',
      captureActive: Boolean(parsed.captureActive),
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function RemoteKeySettingsCard() {
  const [config, setConfig] = useState<RemoteKeyConfig>(() => readKeyConfig());
  const [capturing, setCapturing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [overlayReady, setOverlayReady] = useState<boolean>(() => {
    const st = getDefaultLauncherStatus();
    return st.isAccessibilityServiceBound || st.isOverlayAllowed;
  });

  const refresh = useCallback(() => {
    setConfig(readKeyConfig());
    const st = getDefaultLauncherStatus();
    setOverlayReady(st.isAccessibilityServiceBound || st.isOverlayAllowed);
  }, []);

  useEffect(() => {
    const onCaptured = () => {
      setCapturing(false);
      const next = readKeyConfig();
      setConfig(next);
      setFeedback(
        next.customKeyCode > 0
          ? `Uložené tlačidlo s kódom ${next.customKeyCode}${next.customKeyName ? ` (${next.customKeyName})` : ''}.`
          : 'Tlačidlo bolo uložené.'
      );
    };
    window.addEventListener('marse-settings-key-captured', onCaptured);
    window.addEventListener('marse-launcher-status-changed', refresh);
    return () => {
      window.removeEventListener('marse-settings-key-captured', onCaptured);
      window.removeEventListener('marse-launcher-status-changed', refresh);
      getNativeBridge()?.cancelSettingsKeyCapture?.();
    };
  }, [refresh]);

  useEffect(() => {
    if (!capturing) return;
    const id = window.setTimeout(() => {
      setCapturing(false);
      getNativeBridge()?.cancelSettingsKeyCapture?.();
      refresh();
    }, 12000);
    return () => window.clearTimeout(id);
  }, [capturing, refresh]);

  const handleCapture = () => {
    const bridge = getNativeBridge();
    if (!bridge || typeof bridge.startSettingsKeyCapture !== 'function') {
      setFeedback('Učenie tlačidla je dostupné priamo na Android TV.');
      return;
    }
    bridge.startSettingsKeyCapture();
    setCapturing(true);
    setFeedback('Stlačte tlačidlo Nastavenia na ovládači…');
  };

  const handleReset = () => {
    getNativeBridge()?.clearCustomSettingsKey?.();
    setCapturing(false);
    refresh();
    setFeedback('Obnovené predvolené mapovanie (kód 4077, SETTINGS a DASHBOARD).');
  };

  const handleOverlaySettings = () => {
    const ok = openOverlaySettings();
    setFeedback(
      ok
        ? 'Otvorené povolenie Zobrazenie cez iné aplikácie.'
        : 'Na Android TV funguje prekrytie automaticky cez Prístupnosť.'
    );
  };

  return (
    <div
      data-testid="remote-key-settings-card"
      className="marse-surface p-6 rounded-[24px] space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Sliders className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
          <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-white">
            Ovládač a bočný panel nad aplikáciami
          </h2>
        </div>

        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300">
          {overlayReady && <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />}
          <span>{overlayReady ? 'Prekrytie aktívne' : 'Prekrytie pripravené'}</span>
        </span>
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed">
        Tlačidlo <span className="font-mono text-white">4077</span> (TCL / Google TV) je prednastavené a
        otvára rýchly bočný panel priamo nad Magio TV, YouTube aj ostatnými aplikáciami bez ich
        zatvorenia.
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 border-t border-white/[0.08]">
        <div className="space-y-1.5 pt-2">
          <p className="text-xs font-medium text-zinc-400">Aktívne tlačidlo bočného panela</p>
          <p className="text-sm font-medium text-white tabular-nums">
            {config.customKeyCode > 0
              ? `Vlastný kód ${config.customKeyCode}${config.customScanCode > 0 ? ` / ${config.customScanCode}` : ''}`
              : 'Kód 4077 · SETTINGS · NOTIFICATION'}
          </p>
          {config.lastKeyCode > 0 && (
            <p className="text-xs font-mono text-zinc-400 tabular-nums">
              Posledný zachytený kláves: {config.lastKeyName || 'KEY'} ({config.lastKeyCode}/{config.lastScanCode})
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center md:justify-end gap-2.5 pt-2">
          <button
            type="button"
            data-tv-id="settings-capture-remote-btn"
            onClick={handleCapture}
            className={`tv-focusable inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-medium border whitespace-nowrap ${
              capturing
                ? 'bg-white text-zinc-950 border-white font-semibold'
                : 'bg-white/[0.08] hover:bg-white/[0.15] border-white/[0.14] text-white'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{capturing ? 'Stlačte tlačidlo…' : 'Zachytiť tlačidlo'}</span>
          </button>

          {config.customKeyCode > 0 && (
            <button
              type="button"
              data-tv-id="settings-reset-remote-btn"
              onClick={handleReset}
              className="tv-focusable inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full text-xs sm:text-sm font-medium bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.10] text-zinc-200 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Obnoviť 4077</span>
            </button>
          )}

          <button
            type="button"
            data-tv-id="settings-overlay-perm-btn"
            onClick={handleOverlaySettings}
            className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-xs sm:text-sm font-medium bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.10] text-zinc-200 whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Prekrytie aplikácií</span>
          </button>
        </div>
      </div>

      {feedback && (
        <p role="status" className="text-xs text-emerald-300">
          {feedback}
        </p>
      )}
    </div>
  );
}
