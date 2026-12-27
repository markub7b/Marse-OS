import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Home,
  PowerOff,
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
  requestSetDefaultLauncher,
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
  const [adbBusy, setAdbBusy] = useState<'safe' | 'disable' | 'restore' | null>(null);
  const [needsStockDisable, setNeedsStockDisable] = useState(false);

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

  const isActiveAsDefault =
    status.isDefaultHome || (status.isAccessibilityEnabled && status.homeOverrideEnabled);

  const handleForceDefaultAdb = async (disableStock: boolean) => {
    if (adbBusy !== null) return;
    if (disableStock && !status.anyStockLauncherEnabled && status.isDefaultHome) return;
    setAdbBusy(disableStock ? 'disable' : 'safe');
    const res = await forceDefaultLauncherViaAdb(disableStock);
    setAdbBusy(null);

    setNeedsStockDisable(res.needsStockDisable);
    setFeedback({ ok: res.ok, text: res.message });

    if (res.isPreview) {
      setStatus((prev) => ({
        ...prev,
        isDefaultHome: res.isDefaultHome,
        anyStockLauncherEnabled: !res.stockDisabled,
        currentHomePackage: res.currentHomePackage || prev.currentHomePackage,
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
    setNeedsStockDisable(false);
    setFeedback({ ok: res.ok, text: res.message });

    if (res.isPreview) {
      setStatus((prev) => ({
        ...prev,
        isDefaultHome: false,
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
        text: 'Tento televízor skrýva klasické nastavenie predvoleného launchera. Použite tlačidlo „Vynútiť cez ADB“ vyššie.',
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
        text: 'V Prístupnosti nájdite „Marse OS – Predvolený launcher“ a zapnite ho (záloha bez ADB).',
      });
    } else {
      setFeedback({
        ok: true,
        text: 'Otvorte v televízore Nastavenia -> Systém -> Prístupnosť -> Marse OS – Predvolený launcher a zapnite ho.',
      });
    }
  };

  const handleOpenTvSettings = () => {
    const bridge = getNativeBridge();
    if (bridge?.openSystemSettings?.()) return;
    setFeedback({
      ok: true,
      text: 'Na televízore okamžite otvorí systémové nastavenia Android TV (nezávisle od launchera).',
    });
  };

  const handleToggleHomeOverride = () => {
    const next = !status.homeOverrideEnabled;
    if (setHomeOverrideEnabled(next)) {
      refreshStatus();
      setFeedback({
        ok: true,
        text: next
          ? 'Prekrytie tlačidla Domov cez Prístupnosť je zapnuté.'
          : 'Prekrytie tlačidla Domov cez Prístupnosť je pozastavené.',
      });
    }
  };

  const statusText = status.isDefaultHome
    ? 'Marse OS je natívny predvolený launcher'
    : status.isAccessibilityEnabled && status.homeOverrideEnabled
      ? 'Aktívne prekrytie cez Prístupnosť'
      : status.isNative
        ? 'Predvolený je pôvodný launcher'
        : 'Pripravené v Android aplikácii';

  return (
    <div
      data-testid="default-launcher-panel"
      className={`p-6 rounded-2xl border space-y-4 ${
        status.isDefaultHome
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
          <span
            data-testid="default-launcher-status-text"
            className={isActiveAsDefault ? 'text-emerald-300' : 'text-zinc-400'}
          >
            {statusText}
          </span>
        </div>
      </div>

      <p className="text-sm text-zinc-300 leading-relaxed">
        {isTvFlow
          ? 'Na Google TV a TCL je najspoľahlivejšie vynútiť Marse OS cez lokálne ADB (bez čakania na Prístupnosť). Najprv nastaví systémovú rolu Domov bez vypnutia Google TV; ak televízor Google TV aj tak vracia späť, použite bezpečné uspanie pôvodného launchera.'
          : 'Nastavte Marse OS ako predvolenú domovskú obrazovku telefónu, aby sa otváral vždy po stlačení tlačidla Domov.'}
      </p>

      {isTvFlow ? (
        <>
          {/* Primary ADB Default Launcher Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              data-tv-id="force-default-adb-safe-btn"
              aria-disabled={adbBusy !== null}
              onClick={() => handleForceDefaultAdb(false)}
              className={`tv-focusable inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm font-semibold rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap ${
                adbBusy !== null ? 'opacity-60' : ''
              }`}
            >
              <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {adbBusy === 'safe'
                  ? 'Nastavujem cez ADB...'
                  : 'Vynútiť cez ADB (bez vypnutia Google TV)'}
              </span>
            </button>

            <button
              type="button"
              data-tv-id="force-default-adb-disable-btn"
              aria-disabled={adbBusy !== null || (!status.anyStockLauncherEnabled && status.isDefaultHome)}
              onClick={() => handleForceDefaultAdb(true)}
              className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-semibold rounded-xl border whitespace-nowrap ${
                adbBusy !== null || (!status.anyStockLauncherEnabled && status.isDefaultHome)
                  ? 'opacity-50'
                  : ''
              } ${
                needsStockDisable
                  ? 'bg-emerald-400/20 text-emerald-100 border-emerald-400/45 hover:bg-emerald-400/30'
                  : 'bg-white/[0.09] text-white border-white/15 hover:bg-white/[0.16]'
              }`}
            >
              <PowerOff className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {adbBusy === 'disable'
                  ? 'Overujem a prepínam...'
                  : !status.anyStockLauncherEnabled && status.isDefaultHome
                    ? 'Google TV launcher je uspaný'
                    : 'Bezpečne uspať Google TV launcher (ADB)'}
              </span>
            </button>

            <button
              type="button"
              data-tv-id="restore-stock-launcher-adb-btn"
              aria-disabled={adbBusy !== null}
              onClick={handleRestoreStockLauncher}
              className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-medium rounded-xl bg-white/[0.06] text-zinc-200 border border-white/12 hover:bg-white/[0.13] whitespace-nowrap ${
                adbBusy !== null ? 'opacity-55' : ''
              }`}
            >
              <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{adbBusy === 'restore' ? 'Obnovujem...' : 'Obnoviť Google TV'}</span>
            </button>
          </div>

          {/* Built-in Safety & Recovery Reassurance */}
          <div className="p-4 rounded-xl bg-white/[0.04] border border-white/[0.09] space-y-2.5">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 text-xs text-zinc-300 leading-relaxed">
                <p className="font-medium text-white">
                  Automatická ochrana pred zablokovaním televízora
                </p>
                <p>
                  Google TV sa nikdy neodinštaluje (len dočasne uspí). Marse OS najprv overí funkčnosť
                  domovskej obrazovky aj nastavení TV a ak Android nepotvrdí Marse OS, Google TV sa
                  automaticky sám obnoví. Tlačidlo Nastavenia (ozubené koliesko) na ovládači aj tlačidlo{' '}
                  <span className="text-zinc-100 font-medium">Obnoviť Google TV</span> fungujú vždy.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                data-tv-id="default-panel-tv-settings-btn"
                onClick={handleOpenTvSettings}
                className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
              >
                <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Otvoriť nastavenia TV</span>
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

              <button
                type="button"
                data-tv-id="open-tv-accessibility-btn"
                onClick={handleOpenAccessibility}
                className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {status.isAccessibilityEnabled
                    ? 'Prístupnosť (Zapnutá)'
                    : 'Prístupnosť (záloha bez ADB)'}
                </span>
              </button>
            </div>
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

      {status.isAccessibilityEnabled && (
        <div className="flex items-center justify-between gap-4 pt-3 border-t border-white/[0.08]">
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-100">
              Presmerovať tlačidlo Domov cez Prístupnosť
            </p>
            <p className="text-xs text-zinc-400">
              Záloha pre prípad, že nepoužívate lokálne ADB pripojenie.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            data-tv-id="toggle-home-override"
            aria-checked={status.homeOverrideEnabled}
            aria-label="Presmerovať tlačidlo Domov cez Prístupnosť"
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
