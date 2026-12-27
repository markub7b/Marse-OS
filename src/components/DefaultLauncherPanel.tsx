import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Home,
  Layers,
  Power,
  RotateCcw,
  Settings,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  DefaultLauncherStatus,
  getDefaultLauncherStatus,
  getNativeBridge,
  openAccessibilitySettings,
  openOverlaySettings,
  requestSetDefaultLauncher,
  setBootAutoStartEnabled,
  setHomeOverrideEnabled,
} from '../logic/androidBridge';
import {
  forceDefaultLauncherViaAdb,
  restoreStockLauncherViaAdb,
} from '../logic/systemTools';
import { DeviceMode } from '../types/launcher';

interface DefaultLauncherPanelProps {
  deviceMode: DeviceMode;
}

export function DefaultLauncherPanel({ deviceMode }: DefaultLauncherPanelProps) {
  const [status, setStatus] = useState<DefaultLauncherStatus>(() => getDefaultLauncherStatus());
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [adbBusy, setAdbBusy] = useState<'activate' | 'restore' | null>(null);

  const isTvFlow = deviceMode === 'tv' || status.isTv;

  const refreshStatus = useCallback(() => {
    setStatus(getDefaultLauncherStatus());
  }, []);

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

  const isSafeModeActive =
    status.isDefaultHome ||
    (status.isAccessibilityEnabled && status.homeOverrideEnabled);

  const handleActivateSafeMode = async () => {
    if (adbBusy !== null) return;
    setAdbBusy('activate');
    const res = await forceDefaultLauncherViaAdb(false);
    setAdbBusy(null);
    setFeedback({ ok: res.ok, text: res.message });

    if (res.isPreview) {
      setStatus((prev) => ({
        ...prev,
        isAccessibilityEnabled: true,
        homeOverrideEnabled: true,
        bootAutoStartEnabled: true,
        isOverlayAllowed: true,
        hasWriteSecureSettings: true,
        isBatteryExempt: true,
        anyStockLauncherEnabled: true,
      }));
    } else {
      refreshStatus();
    }
  };

  const handleRestoreStockLauncher = async () => {
    if (adbBusy !== null) return;
    setAdbBusy('restore');
    const res = await restoreStockLauncherViaAdb();
    setAdbBusy(null);
    setFeedback({ ok: res.ok, text: res.message });

    if (res.isPreview) {
      setStatus((prev) => ({
        ...prev,
        isDefaultHome: false,
        isAccessibilityEnabled: false,
        homeOverrideEnabled: false,
        bootAutoStartEnabled: false,
        anyStockLauncherEnabled: true,
        currentHomePackage: res.currentHomePackage || 'com.google.android.apps.tv.launcherx',
      }));
    } else {
      refreshStatus();
    }
  };

  const handleSetDefaultLauncher = () => {
    const result = requestSetDefaultLauncher();
    if (result === 'role_dialog') {
      setFeedback({
        ok: true,
        text: 'V okne Androidu vyberte Marse OS a potvrďte ako predvolenú plochu.',
      });
      return;
    }
    if (result === 'home_settings' || result === 'default_apps') {
      setFeedback({
        ok: true,
        text: 'V nastaveniach Androidu vyberte Marse OS ako aplikáciu Domov / Launcher.',
      });
      return;
    }
    if (result === 'already_default') {
      setFeedback({
        ok: true,
        text: 'Marse OS už je nastavený ako predvolený launcher tohto zariadenia.',
      });
      refreshStatus();
      return;
    }
    if (result === 'unavailable') {
      setFeedback({
        ok: false,
        text: 'Tento televízor skrýva klasické nastavenie predvoleného launchera. Použite tlačidlo „Aktivovať bezpečne cez ADB“ vyššie.',
      });
      return;
    }
    setFeedback({
      ok: true,
      text: 'Túto voľbu použite priamo v nainštalovanej Android aplikácii Marse OS na televízore alebo telefóne.',
    });
  };

  const handleOpenAccessibility = () => {
    const opened = openAccessibilitySettings();
    if (opened) {
      setFeedback({
        ok: true,
        text: 'V Prístupnosti nájdite „Marse OS – Predvolený launcher“ a zapnite ho.',
      });
    } else {
      setFeedback({
        ok: true,
        text: 'Otvorte v televízore Nastavenia -> Systém -> Prístupnosť -> Marse OS – Predvolený launcher a zapnite ho.',
      });
    }
  };

  const handleOpenOverlaySettings = () => {
    const opened = openOverlaySettings();
    if (opened) {
      setFeedback({
        ok: true,
        text: 'Povoľte pre Marse OS možnosť „Zobraziť nad inými aplikáciami“, aby sa launcher vždy otvoril po reštarte TV.',
      });
    } else {
      setFeedback({
        ok: true,
        text: 'Na televízore otvorí povolenie „Zobraziť nad inými aplikáciami“ pre spoľahlivý štart po reštarte.',
      });
    }
  };

  const handleOpenTvSettings = () => {
    const bridge = getNativeBridge();
    if (bridge?.openSystemSettings?.()) return;
    setFeedback({
      ok: true,
      text: 'Na televízore okamžite otvorí systémové nastavenia Android TV.',
    });
  };

  const handleToggleHomeOverride = () => {
    const next = !status.homeOverrideEnabled;
    if (setHomeOverrideEnabled(next)) {
      refreshStatus();
    } else {
      setStatus((prev) => ({ ...prev, homeOverrideEnabled: next }));
    }
    setFeedback({
      ok: true,
      text: next
        ? 'Presmerovanie tlačidla Domov na Marse OS je zapnuté.'
        : 'Presmerovanie tlačidla Domov je pozastavené.',
    });
  };

  const handleToggleBootAutoStart = () => {
    const next = !status.bootAutoStartEnabled;
    if (setBootAutoStartEnabled(next)) {
      refreshStatus();
    } else {
      setStatus((prev) => ({ ...prev, bootAutoStartEnabled: next }));
    }
    setFeedback({
      ok: true,
      text: next
        ? 'Automatické spustenie Marse OS po reštarte TV je zapnuté.'
        : 'Automatické spustenie Marse OS po reštarte TV je vypnuté.',
    });
  };

  const statusText = isSafeModeActive
    ? 'Aktívne · Google TV zostáva zapnutý'
    : status.isNative
      ? 'Čaká na aktiváciu'
      : 'Bezpečný režim (pripravené pre TV)';

  return (
    <div
      data-testid="default-launcher-panel"
      className={`marse-surface p-6 rounded-2xl space-y-5 ${
        isSafeModeActive ? 'border-emerald-400/35' : ''
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Home className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
          <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-white">
            Auto-štart po reštarte a tlačidlo Domov
          </h2>
        </div>

        <div className="inline-flex items-center gap-2 text-xs font-medium">
          {isSafeModeActive && (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          )}
          <span
            data-testid="default-launcher-status-text"
            className={isSafeModeActive ? 'text-emerald-300' : 'text-zinc-400'}
          >
            {statusText}
          </span>
        </div>
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed">
        {isTvFlow
          ? 'Google TV sa nikdy nevypína (úplná ochrana pred čiernou obrazovkou po reštarte). Jedným klikom cez lokálne ADB zapnete automatické spustenie Marse OS po každom reštarte TV, výnimku pre pozadie, samoopravovanie Prístupnosti aj okamžité držanie tlačidla Domov.'
          : 'Nastavte Marse OS ako predvolenú domovskú obrazovku telefónu, aby sa otváral vždy po stlačení tlačidla Domov.'}
      </p>

      {isTvFlow ? (
        <>
          {/* Live Protection Layer Checklist (hairline grid, zero nested box soup) */}
          <div
            data-testid="safe-launcher-checklist"
            className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-y border-white/[0.08]"
          >
            <div className="py-3.5 sm:pr-4 flex items-center gap-3">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">Google TV launcher</p>
                <p className="text-[11px] text-emerald-300 truncate">Chránený · vždy zapnutý</p>
              </div>
            </div>

            <div className="py-3.5 sm:px-4 flex items-center gap-3">
              <Home
                className={`w-4 h-4 shrink-0 ${
                  status.isAccessibilityEnabled && status.homeOverrideEnabled
                    ? 'text-emerald-400'
                    : 'text-zinc-400'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">Tlačidlo Domov</p>
                <p
                  className={`text-[11px] truncate ${
                    status.isAccessibilityEnabled && status.homeOverrideEnabled
                      ? 'text-emerald-300'
                      : 'text-zinc-400'
                  }`}
                >
                  {status.isAccessibilityEnabled && status.homeOverrideEnabled
                    ? status.hasWriteSecureSettings
                      ? 'Aktívne (samoopravné)'
                      : 'Aktívne'
                    : 'Zapnúť cez ADB / ručne'}
                </p>
              </div>
            </div>

            <div className="py-3.5 sm:pl-4 flex items-center gap-3">
              <Power
                className={`w-4 h-4 shrink-0 ${
                  status.bootAutoStartEnabled && status.isOverlayAllowed
                    ? 'text-emerald-400'
                    : 'text-zinc-400'
                }`}
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-white truncate">Štart po reštarte TV</p>
                <p
                  className={`text-[11px] truncate ${
                    status.bootAutoStartEnabled && status.isOverlayAllowed
                      ? 'text-emerald-300'
                      : 'text-zinc-400'
                  }`}
                >
                  {!status.bootAutoStartEnabled
                    ? 'Vypnutý'
                    : status.isOverlayAllowed
                      ? 'Plne povolený'
                      : 'Čaká na povolenie okna'}
                </p>
              </div>
            </div>
          </div>

          {/* Primary Safe ADB Setup Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-tv-id="force-default-adb-safe-btn"
              aria-disabled={adbBusy !== null}
              onClick={handleActivateSafeMode}
              className={`tv-focusable inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm font-semibold rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap ${
                adbBusy !== null ? 'opacity-60' : ''
              }`}
            >
              <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {adbBusy === 'activate'
                  ? 'Aktivujem bezpečne...'
                  : 'Aktivovať bezpečne cez ADB'}
              </span>
            </button>

            <button
              type="button"
              data-tv-id="restore-stock-launcher-adb-btn"
              aria-disabled={adbBusy !== null}
              onClick={handleRestoreStockLauncher}
              className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-medium rounded-xl bg-white/[0.07] text-zinc-100 border border-white/12 hover:bg-white/[0.14] whitespace-nowrap ${
                adbBusy !== null ? 'opacity-55' : ''
              }`}
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{adbBusy === 'restore' ? 'Pozastavujem...' : 'Pozastaviť a nechať Google TV'}</span>
            </button>
          </div>

          {/* Toggle Switches */}
          <div className="divide-y divide-white/[0.07] border-t border-white/[0.08] pt-1">
            <div className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-100">
                  Automaticky spustiť Marse OS po reštarte TV
                </p>
                <p className="text-xs text-zinc-400">
                  Po zapnutí zo siete alebo reštarte sa Marse OS otvorí hneď nad Google TV.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                data-tv-id="toggle-boot-autostart"
                aria-checked={status.bootAutoStartEnabled}
                aria-label="Automaticky spustiť Marse OS po reštarte TV"
                onClick={handleToggleBootAutoStart}
                className={`tv-focusable relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                  status.bootAutoStartEnabled ? 'bg-white' : 'bg-white/15'
                }`}
              >
                <span
                  className={`block w-4 h-4 rounded-full transition-transform ${
                    status.bootAutoStartEnabled
                      ? 'translate-x-6 bg-zinc-950'
                      : 'translate-x-1 bg-zinc-300'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-zinc-100">
                  Ostať v Marse OS po stlačení tlačidla Domov
                </p>
                <p className="text-xs text-zinc-400">
                  Zadrží tlačidlo Domov a vráti vás sem bez vypínania Google TV.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                data-tv-id="toggle-home-override"
                aria-checked={status.homeOverrideEnabled}
                aria-label="Ostať v Marse OS po stlačení tlačidla Domov"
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
          </div>

          {/* Manual Fallback Buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              data-tv-id="open-tv-accessibility-btn"
              onClick={handleOpenAccessibility}
              className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {status.isAccessibilityEnabled ? 'Prístupnosť (Zapnutá)' : 'Prístupnosť ručne'}
              </span>
            </button>

            <button
              type="button"
              data-tv-id="open-tv-overlay-btn"
              onClick={handleOpenOverlaySettings}
              className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
            >
              <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {status.isOverlayAllowed
                  ? 'Okno nad aplikáciami (OK)'
                  : 'Povoliť okno nad aplikáciami'}
              </span>
            </button>

            <button
              type="button"
              data-tv-id="default-panel-tv-settings-btn"
              onClick={handleOpenTvSettings}
              className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Nastavenia TV</span>
            </button>

            <button
              type="button"
              data-tv-id="set-default-launcher-btn"
              onClick={handleSetDefaultLauncher}
              className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
            >
              <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Systémový výber</span>
            </button>
          </div>
        </>
      ) : (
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
        </div>
      )}

      {feedback && (
        <p
          role="status"
          data-testid="default-launcher-feedback"
          className={`text-xs rounded-xl px-3.5 py-2.5 border leading-relaxed ${
            feedback.ok
              ? 'text-zinc-100 bg-white/[0.07] border-white/12'
              : 'text-amber-100 bg-amber-500/12 border-amber-400/30'
          }`}
        >
          {feedback.text}
        </p>
      )}
    </div>
  );
}
