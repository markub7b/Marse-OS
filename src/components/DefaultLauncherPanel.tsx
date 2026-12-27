import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Home, ShieldCheck } from 'lucide-react';
import {
  DefaultLauncherStatus,
  getDefaultLauncherStatus,
  openAccessibilitySettings,
  requestSetDefaultLauncher,
  setHomeOverrideEnabled,
} from '../logic/androidBridge';
import { DeviceMode } from '../types/launcher';

interface DefaultLauncherPanelProps {
  deviceMode: DeviceMode;
}

export function DefaultLauncherPanel({ deviceMode }: DefaultLauncherPanelProps) {
  const [status, setStatus] = useState<DefaultLauncherStatus>(() => getDefaultLauncherStatus());
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showTvAccessibilityGuide, setShowTvAccessibilityGuide] = useState<boolean>(
    deviceMode === 'tv'
  );

  const refreshStatus = useCallback(() => {
    setStatus(getDefaultLauncherStatus());
  }, []);

  useEffect(() => {
    setShowTvAccessibilityGuide(deviceMode === 'tv');
  }, [deviceMode]);

  useEffect(() => {
    refreshStatus();
    const onStatusEvent = () => refreshStatus();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshStatus();
      }
    };
    window.addEventListener('marse-launcher-status-changed', onStatusEvent);
    window.addEventListener('focus', onStatusEvent);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('marse-launcher-status-changed', onStatusEvent);
      window.removeEventListener('focus', onStatusEvent);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [refreshStatus]);

  const isActiveAsDefault =
    status.isDefaultHome || (status.isAccessibilityEnabled && status.homeOverrideEnabled);

  const handleSetDefaultLauncher = () => {
    const result = requestSetDefaultLauncher();
    if (result === 'role_dialog') {
      setFeedback('V okne Androidu vyberte Marse OS a potvrďte ako predvolenú plochu.');
      return;
    }
    if (result === 'home_settings' || result === 'default_apps') {
      setFeedback('V nastaveniach Androidu vyberte Marse OS ako aplikáciu Domov / Launcher.');
      return;
    }
    if (result === 'already_default') {
      setFeedback('Marse OS už je nastavený ako predvolený launcher tohto zariadenia.');
      refreshStatus();
      return;
    }
    if (result === 'unavailable') {
      setShowTvAccessibilityGuide(true);
      setFeedback(
        'Tento televízor skrýva nastavenie predvoleného launchera. Použite tlačidlo nižšie a zapnite službu Prístupnosť pre Marse OS.'
      );
      return;
    }
    setFeedback(
      'Túto voľbu použite priamo v nainštalovanej Android aplikácii Marse OS na televízore alebo telefóne.'
    );
  };

  const handleOpenAccessibility = () => {
    const opened = openAccessibilitySettings();
    if (opened) {
      setFeedback(
        'V Prístupnosti nájdite „Marse OS – Predvolený launcher“ a zapnite ho. Tlačidlo Domov na ovládači potom otvorí Marse OS.'
      );
    } else {
      setFeedback(
        'Otvorte v televízore Nastavenia -> Systém -> Prístupnosť -> Marse OS – Predvolený launcher a zapnite ho.'
      );
    }
  };

  const handleToggleHomeOverride = () => {
    const next = !status.homeOverrideEnabled;
    if (setHomeOverrideEnabled(next)) {
      refreshStatus();
      setFeedback(
        next
          ? 'Prekrytie tlačidla Domov je zapnuté — tlačidlo Domov otvorí Marse OS.'
          : 'Prekrytie tlačidla Domov je pozastavené — tlačidlo Domov otvorí pôvodnú plochu TV.'
      );
    }
  };

  const statusText = status.isDefaultHome
    ? 'Marse OS je predvolený launcher'
    : status.isAccessibilityEnabled && status.homeOverrideEnabled
      ? 'Aktívne prekrytie tlačidla Domov (Android TV)'
      : status.isNative
        ? 'Nie je nastavený ako predvolený'
        : 'Pripravené v Android aplikácii';

  return (
    <div
      data-testid="default-launcher-panel"
      className={`p-6 rounded-2xl border space-y-4 ${
        isActiveAsDefault
          ? 'bg-white/[0.08] border-emerald-400/35'
          : 'bg-zinc-950/75 border-white/12'
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Home className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
          <h2 className="font-display text-xl font-medium text-white">Predvolený launcher</h2>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-medium">
          {isActiveAsDefault && (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          )}
          <span className={isActiveAsDefault ? 'text-emerald-300' : 'text-zinc-400'}>
            {statusText}
          </span>
        </div>
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed">
        {deviceMode === 'phone'
          ? 'Nastavte Marse OS ako predvolenú domovskú obrazovku telefónu, aby sa otváral vždy po stlačení tlačidla Domov.'
          : 'Nastavte Marse OS ako predvolenú domovskú obrazovku televízora. Ak váš Android TV alebo Google TV (napr. TCL) túto možnosť v nastaveniach skrýva, aktivujte prekrytie cez Prístupnosť.'}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          data-tv-id="set-default-launcher-btn"
          onClick={handleSetDefaultLauncher}
          className="tv-focusable inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm font-semibold rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap"
        >
          <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>
            {status.isDefaultHome
              ? 'Zmeniť predvolený launcher'
              : 'Použiť Marse OS ako predvolený'}
          </span>
        </button>

        {(showTvAccessibilityGuide || status.isTv || status.isAccessibilityEnabled) && (
          <button
            type="button"
            data-tv-id="open-tv-accessibility-btn"
            onClick={handleOpenAccessibility}
            className="tv-focusable inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm font-medium rounded-xl bg-white/[0.08] text-white border border-white/15 hover:bg-white/[0.16] whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {status.isAccessibilityEnabled
                ? 'Nastavenia Prístupnosti (Zapnuté)'
                : 'Nastaviť pre Google TV / TCL (Prístupnosť)'}
            </span>
          </button>
        )}
      </div>

      {status.isAccessibilityEnabled && (
        <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.08]">
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-100">
              Presmerovať tlačidlo Domov do Marse OS
            </p>
            <p className="text-xs text-zinc-400">
              Keď je zapnuté, stlačenie tlačidla Domov na ovládači TV okamžite otvorí Marse OS.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            data-tv-id="toggle-home-override"
            aria-checked={status.homeOverrideEnabled}
            aria-label="Presmerovať tlačidlo Domov do Marse OS"
            onClick={handleToggleHomeOverride}
            className={`tv-focusable relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              status.homeOverrideEnabled ? 'bg-white' : 'bg-white/15'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full transition-transform ${
                status.homeOverrideEnabled
                  ? 'translate-x-6 bg-zinc-950'
                  : 'translate-x-1 bg-zinc-300'
              }`}
            />
          </button>
        </div>
      )}

      {(showTvAccessibilityGuide || status.isTv) && !status.isDefaultHome && !status.isAccessibilityEnabled && (
        <p className="text-xs text-zinc-400 leading-relaxed pt-1">
          Postup pre TCL / Google TV: kliknite na{' '}
          <span className="text-zinc-200 font-medium">Nastaviť pre Google TV / TCL</span> → vyberte{' '}
          <span className="text-zinc-200 font-medium">Marse OS – Predvolený launcher</span> → zapnite{' '}
          <span className="text-zinc-200 font-medium">Povoliť</span>.
        </p>
      )}

      {feedback && (
        <p role="status" className="text-xs text-zinc-200 bg-white/[0.06] border border-white/10 rounded-xl px-3.5 py-2.5">
          {feedback}
        </p>
      )}
    </div>
  );
}
