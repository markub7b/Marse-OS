import { useCallback, useEffect, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Clock,
  Home,
  Layers,
  Play,
  Power,
  Repeat2,
  RotateCcw,
  Settings,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import {
  DefaultLauncherStatus,
  formatAutoLaunchSourceLabel,
  getDefaultLauncherStatus,
  getNativeBridge,
  openAccessibilitySettings,
  openBatteryOptimizationSettings,
  openOverlaySettings,
  requestSetDefaultLauncher,
  setBootAutoStartEnabled,
  setHomeOverrideEnabled,
  setWakeAutoStartEnabled,
  testAutoStartNow,
} from '../logic/androidBridge';
import {
  forceDefaultLauncherViaAdb,
  restoreStockLauncherViaAdb,
} from '../logic/systemTools';
import { DeviceMode } from '../types/launcher';

interface DefaultLauncherPanelProps {
  deviceMode: DeviceMode;
}

function formatAutoLaunchTime(atMs: number): string {
  if (!atMs || atMs <= 0) return '';
  try {
    return new Intl.DateTimeFormat('sk-SK', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(atMs));
  } catch {
    return '';
  }
}

export function DefaultLauncherPanel({ deviceMode }: DefaultLauncherPanelProps) {
  const [status, setStatus] = useState<DefaultLauncherStatus>(() => getDefaultLauncherStatus());
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [adbBusy, setAdbBusy] = useState<'switch' | 'safe' | 'restore' | null>(null);
  const [confirmSwitchOpen, setConfirmSwitchOpen] = useState(false);
  const [showAdvancedSwitch, setShowAdvancedSwitch] = useState(false);
  const [testBusy, setTestBusy] = useState(false);

  const isTvFlow = deviceMode === 'tv' || status.isTv;

  const closeSwitchConfirmation = useCallback(() => {
    setConfirmSwitchOpen(false);
    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('[data-tv-id="launcher-switch-adb-btn"]')?.focus();
      window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
    });
  }, []);

  useEffect(() => {
    if (!confirmSwitchOpen || !isTvFlow) return;
    const frame = window.requestAnimationFrame(() => {
      // Always start on Cancel; repeated remote OK never confirms a risky action by accident.
      const cancel = document.querySelector<HTMLElement>('[data-tv-id="cancel-launcher-switch-btn"]');
      cancel?.focus({ preventScroll: true });
      cancel?.scrollIntoView({ block: 'center', behavior: 'auto' });
      window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeSwitchConfirmation();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [confirmSwitchOpen, isTvFlow, closeSwitchConfirmation]);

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

  const isNativeSwitchActive = status.isDefaultHome && !status.anyStockLauncherEnabled;
  const isSafeModeActive =
    status.isDefaultHome ||
    (status.isAccessibilityEnabled && (status.homeOverrideEnabled || status.bootAutoStartEnabled));

  const handleActivateSafeMode = async () => {
    if (adbBusy !== null) return;
    setConfirmSwitchOpen(false);
    setAdbBusy('safe');
    const res = await forceDefaultLauncherViaAdb(false);
    setAdbBusy(null);
    setFeedback({ ok: res.ok, text: res.message });

    if (res.isPreview) {
      setStatus((prev) => ({
        ...prev,
        isAccessibilityEnabled: true,
        isAccessibilityServiceBound: true,
        homeOverrideEnabled: true,
        bootAutoStartEnabled: true,
        wakeAutoStartEnabled: true,
        isOverlayAllowed: true,
        hasWriteSecureSettings: true,
        isBatteryExempt: true,
        anyStockLauncherEnabled: true,
        setupWraithEnabled: true,
      }));
    } else {
      refreshStatus();
    }
  };

  const handleConfirmLauncherSwitch = async () => {
    if (adbBusy !== null) return;
    setConfirmSwitchOpen(false);
    setAdbBusy('switch');
    const res = await forceDefaultLauncherViaAdb(true);
    setAdbBusy(null);
    setFeedback({ ok: res.ok, text: res.message });

    if (res.isPreview) {
      setStatus((prev) => ({
        ...prev,
        isDefaultHome: true,
        isAccessibilityEnabled: true,
        isAccessibilityServiceBound: true,
        homeOverrideEnabled: true,
        bootAutoStartEnabled: true,
        wakeAutoStartEnabled: true,
        isOverlayAllowed: true,
        hasWriteSecureSettings: true,
        isBatteryExempt: true,
        anyStockLauncherEnabled: false,
        hasSetupWraith: true,
        setupWraithEnabled: false,
        currentHomePackage: 'os.marse.launcher',
      }));
    } else {
      refreshStatus();
    }
  };

  const handleRestoreStockLauncher = async () => {
    if (adbBusy !== null) return;
    setConfirmSwitchOpen(false);
    setAdbBusy('restore');
    const res = await restoreStockLauncherViaAdb();
    setAdbBusy(null);
    setFeedback({ ok: res.ok, text: res.message });

    if (res.isPreview) {
      setStatus((prev) => ({
        ...prev,
        isDefaultHome: false,
        isAccessibilityEnabled: false,
        isAccessibilityServiceBound: false,
        homeOverrideEnabled: false,
        bootAutoStartEnabled: false,
        wakeAutoStartEnabled: false,
        anyStockLauncherEnabled: true,
        setupWraithEnabled: true,
        currentHomePackage: res.currentHomePackage || 'com.google.android.apps.tv.launcherx',
      }));
    } else {
      refreshStatus();
    }
  };

  const handleTestAutoStart = () => {
    if (testBusy) return;
    setTestBusy(true);
    const ok = testAutoStartNow(1200);
    if (ok) {
      setFeedback({
        ok: true,
        text: 'Spúšťam test auto-štartu (1,2 s). Výsledok sa o chvíľu zapíše nižšie.',
      });
      window.setTimeout(() => {
        refreshStatus();
        setTestBusy(false);
      }, 1700);
      return;
    }

    window.setTimeout(() => {
      setStatus((prev) => ({
        ...prev,
        lastAutoLaunchAtMs: Date.now(),
        lastAutoLaunchSource: 'TEST',
        lastAutoLaunchResult: 'OK',
        lastAutoLaunchDetail: 'Testovací záznam z ukážky (v APK otestuje reálny štart).',
      }));
      setFeedback({
        ok: true,
        text: 'Ukážka testu dokončená. V nainštalovanej Android aplikácii otestuje reálne otvorenie Marse OS.',
      });
      setTestBusy(false);
    }, 900);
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
        text: 'Tento televízor skrýva klasické nastavenie predvoleného launchera. Použite „Prepnúť cez Launcher Switch“ vyššie.',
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
        text: 'Otvorte Nastavenia -> Systém -> Prístupnosť -> Marse OS – Predvolený launcher a zapnite ho.',
      });
    }
  };

  const handleOpenOverlaySettings = () => {
    const opened = openOverlaySettings();
    if (opened) {
      setFeedback({
        ok: true,
        text: 'Povoľte pre Marse OS možnosť „Zobraziť nad inými aplikáciami“, aby sa launcher vždy otvoril po reštarte.',
      });
    } else {
      setFeedback({
        ok: true,
        text: 'Na zariadení otvorí povolenie „Zobraziť nad inými aplikáciami“ pre spoľahlivý štart po reštarte.',
      });
    }
  };

  const handleOpenBatterySettings = () => {
    const opened = openBatteryOptimizationSettings();
    if (opened) {
      setFeedback({
        ok: true,
        text: 'Vyberte pre Marse OS možnosť „Neoptimalizovať“ / „Bez obmedzení“, aby ho systém neuspal.',
      });
    } else {
      setFeedback({
        ok: true,
        text: 'Na zariadení otvorí výnimku z optimalizácie batérie pre spoľahlivý auto-štart na pozadí.',
      });
    }
  };

  const handleOpenTvSettings = () => {
    const bridge = getNativeBridge();
    if (bridge?.openSystemSettings?.()) return;
    setFeedback({
      ok: true,
      text: 'Na zariadení okamžite otvorí systémové nastavenia.',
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
        ? 'Automatické spustenie Marse OS po reštarte je zapnuté.'
        : 'Automatické spustenie Marse OS po reštarte je vypnuté.',
    });
  };

  const handleToggleWakeAutoStart = () => {
    const next = !status.wakeAutoStartEnabled;
    if (setWakeAutoStartEnabled(next)) {
      refreshStatus();
    } else {
      setStatus((prev) => ({ ...prev, wakeAutoStartEnabled: next }));
    }
    setFeedback({
      ok: true,
      text: next
        ? isTvFlow
          ? 'Auto-štart po prebudení TV zo spánku je zapnutý.'
          : 'Auto-štart po odomknutí telefónu je zapnutý (bez zasahovania do uzamknutej obrazovky).'
        : 'Auto-štart po prebudení zo spánku je vypnutý.',
    });
  };

  const statusText = isNativeSwitchActive
    ? 'Launcher Switch aktívny · predvolený HOME'
    : isSafeModeActive
      ? isTvFlow
        ? 'Režim Prístupnosti · Google TV zapnutý'
        : 'Aktívne'
      : status.isNative
        ? 'Čaká na aktiváciu'
        : 'Pripravené (ukážka)';

  const accessibilityLabel = !status.isAccessibilityEnabled
    ? 'Zapnúť cez ADB / ručne'
    : status.isNative && !status.isAccessibilityServiceBound
      ? 'Zapnutá (čaká na spojenie)'
      : status.hasWriteSecureSettings
        ? 'Aktívna · samoopravná'
        : 'Aktívna';

  const lastLaunchOk = status.lastAutoLaunchResult === 'OK';
  const lastLaunchBlocked =
    status.lastAutoLaunchResult === 'BAL_BLOCKED' || status.lastAutoLaunchResult === 'ERROR';
  const lastLaunchTimeText = formatAutoLaunchTime(status.lastAutoLaunchAtMs);
  const lastLaunchSourceText = formatAutoLaunchSourceLabel(status.lastAutoLaunchSource);

  const stockLabel = !status.anyStockLauncherEnabled
    ? status.hasSetupWraith && status.setupWraithEnabled
      ? 'Google TV vypnutý · setupwraith ešte beží!'
      : 'Prepnuté na Marse OS'
    : status.isDefaultHome
      ? 'Marse OS predvolený · Google TV v zálohe'
      : 'Google TV aktívny (predvolený)';

  if (!isTvFlow) {
    const phoneActive = status.isDefaultHome;
    return (
      <div
        data-testid="default-launcher-panel"
        className={`marse-surface p-5 sm:p-6 rounded-[24px] space-y-4 ${
          phoneActive ? 'border-emerald-400/35' : ''
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <h2 className="font-display text-lg font-medium tracking-[-0.015em] text-white">
              Predvolený launcher
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              {phoneActive
                ? 'Marse OS je nastavený ako predvolená domovská obrazovka telefónu.'
                : 'Nastavte Marse OS ako predvolenú domovskú obrazovku pre okamžité spúšťanie.'}
            </p>
          </div>
          <span
            data-testid="default-launcher-status-text"
            className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
              phoneActive
                ? 'bg-emerald-400/12 border-emerald-300/30 text-emerald-300'
                : 'bg-white/[0.05] border-white/[0.12] text-zinc-400'
            }`}
          >
            {phoneActive && <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
            <span>{phoneActive ? 'Aktívne' : status.isNative ? 'Nenastavené' : 'Ukážka'}</span>
          </span>
        </div>

        <button
          type="button"
          data-testid="set-default-launcher-btn"
          onClick={handleSetDefaultLauncher}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white text-zinc-950 text-xs sm:text-sm font-semibold hover:bg-zinc-200 transition-colors"
        >
          <Home className="w-4 h-4" aria-hidden="true" />
          <span>
            {phoneActive ? 'Zmeniť predvolený launcher' : 'Nastaviť ako predvolený launcher'}
          </span>
        </button>

        {feedback && (
          <p
            role="status"
            data-testid="default-launcher-feedback"
            className={`text-xs leading-relaxed ${
              feedback.ok ? 'text-emerald-300' : 'text-amber-300'
            }`}
          >
            {feedback.text}
          </p>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="default-launcher-panel"
      className={`marse-surface p-6 rounded-2xl space-y-5 ${
        isSafeModeActive ? 'border-emerald-400/35' : ''
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Repeat2 className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
          <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-white">
            Launcher Switch a auto-štart po reštarte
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
          ? 'Odporúčaný a 100 % bezpečný spôsob pre TCL / Google TV je Režim Prístupnosti: pôvodný Google TV launcher zostáva zapnutý (nulové riziko čiernej obrazovky po reštarte) a Marse OS bezpečne zachytáva tlačidlo Domov aj štart po prebudení. Vstavaný Watchdog navyše automaticky ponúkne núdzovú obnovu a 3× stlačenie Nastavení na ovládači vždy otvorí systémové Nastavenia TV.'
          : 'Marse OS sa spustí po reštarte aj po odomknutí telefónu — vždy až po odblokovaní obrazovky, takže nikdy neprekáža PIN kódu, hovoru ani práve otvorenej aplikácii.'}
      </p>

      {/* Live Permission & Resolver Checklist (hairline grid, zero nested box soup) */}
      <div
        data-testid="safe-launcher-checklist"
        className={`grid grid-cols-1 sm:grid-cols-2 ${
          isTvFlow ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        } divide-y sm:divide-y-0 sm:divide-x divide-white/[0.08] border-y border-white/[0.08]`}
      >
        {isTvFlow && (
          <div className="py-3.5 sm:pr-4 flex items-center gap-3">
            <ShieldCheck
              className={`w-4 h-4 shrink-0 ${
                !status.anyStockLauncherEnabled && (!status.hasSetupWraith || !status.setupWraithEnabled)
                  ? 'text-emerald-400'
                  : status.hasSetupWraith && status.setupWraithEnabled && !status.anyStockLauncherEnabled
                    ? 'text-amber-400'
                    : 'text-zinc-300'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">Google TV & setupwraith</p>
              <p
                className={`text-[11px] truncate ${
                  !status.anyStockLauncherEnabled && (!status.hasSetupWraith || !status.setupWraithEnabled)
                    ? 'text-emerald-300'
                    : status.hasSetupWraith && status.setupWraithEnabled && !status.anyStockLauncherEnabled
                      ? 'text-amber-300'
                      : 'text-zinc-400'
                }`}
              >
                {stockLabel}
              </p>
            </div>
          </div>
        )}

        <div className={`py-3.5 ${isTvFlow ? 'sm:px-4' : 'sm:pr-4'} flex items-center gap-3`}>
          <Home
            className={`w-4 h-4 shrink-0 ${
              status.isAccessibilityEnabled ? 'text-emerald-400' : 'text-zinc-400'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">Prístupnosť a Domov</p>
            <p
              className={`text-[11px] truncate ${
                status.isAccessibilityEnabled ? 'text-emerald-300' : 'text-zinc-400'
              }`}
            >
              {accessibilityLabel}
            </p>
          </div>
        </div>

        <div className="py-3.5 sm:px-4 flex items-center gap-3">
          <Layers
            className={`w-4 h-4 shrink-0 ${
              status.isOverlayAllowed ? 'text-emerald-400' : 'text-zinc-400'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">Okno nad aplikáciami</p>
            <p
              className={`text-[11px] truncate ${
                status.isOverlayAllowed ? 'text-emerald-300' : 'text-zinc-400'
              }`}
            >
              {status.isOverlayAllowed ? 'Povolené pre štart' : 'Odporúčané povoliť'}
            </p>
          </div>
        </div>

        <div className="py-3.5 sm:pl-4 flex items-center gap-3">
          <BatteryCharging
            className={`w-4 h-4 shrink-0 ${
              status.isBatteryExempt ? 'text-emerald-400' : 'text-zinc-400'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-medium text-white truncate">Výnimka z batérie</p>
            <p
              className={`text-[11px] truncate ${
                status.isBatteryExempt ? 'text-emerald-300' : 'text-zinc-400'
              }`}
            >
              {status.isBatteryExempt ? 'Bez uspania na pozadí' : 'Zapnúť pre istotu'}
            </p>
          </div>
        </div>
      </div>

      {/* Last Auto-Launch Diagnostic Row */}
      <div
        data-testid="last-autolaunch-row"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-400 py-2.5 border-b border-white/[0.08]"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Clock
            className={`w-3.5 h-3.5 shrink-0 ${
              lastLaunchOk
                ? 'text-emerald-400'
                : lastLaunchBlocked
                  ? 'text-amber-400'
                  : 'text-zinc-500'
            }`}
            aria-hidden="true"
          />
          <span className="font-medium text-zinc-200 whitespace-nowrap">
            Posledný auto-štart:
          </span>
          <span className="truncate">
            {status.lastAutoLaunchAtMs > 0
              ? `${lastLaunchSourceText}${lastLaunchTimeText ? ` · ${lastLaunchTimeText}` : ''}`
              : 'Zatiaľ nebol zaznamenaný'}
          </span>
        </div>

        {status.lastAutoLaunchAtMs > 0 && (
          <span
            className={`shrink-0 font-medium ${
              lastLaunchOk
                ? 'text-emerald-300'
                : lastLaunchBlocked
                  ? 'text-amber-300'
                  : 'text-zinc-300'
            }`}
          >
            {status.lastAutoLaunchDetail || status.lastAutoLaunchResult}
          </span>
        )}
      </div>

      {/* Primary Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        {isTvFlow ? (
          <>
            <button
              type="button"
              data-tv-id="force-default-adb-safe-btn"
              aria-disabled={adbBusy !== null}
              onClick={handleActivateSafeMode}
              className={`tv-focusable inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[48px] text-sm font-semibold rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap ${
                adbBusy !== null ? 'opacity-60' : ''
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {adbBusy === 'safe'
                  ? 'Aktivujem bezpečný režim...'
                  : 'Zapnúť bezpečný režim (odporúčané)'}
              </span>
            </button>
          </>
        ) : (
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
        )}

        <button
          type="button"
          data-tv-id="test-autostart-btn"
          aria-disabled={testBusy}
          onClick={handleTestAutoStart}
          className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-medium rounded-xl bg-white/[0.06] text-zinc-100 border border-white/12 hover:bg-white/[0.13] whitespace-nowrap ${
            testBusy ? 'opacity-60' : ''
          }`}
        >
          <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{testBusy ? 'Testujem...' : 'Otestovať auto-štart'}</span>
        </button>

        {isTvFlow && (
          <button
            type="button"
            data-tv-id="restore-stock-launcher-adb-btn"
            aria-disabled={adbBusy !== null}
            onClick={handleRestoreStockLauncher}
            className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-sm font-medium rounded-xl bg-white/[0.08] text-zinc-100 border border-white/16 hover:bg-white/[0.15] whitespace-nowrap ${
              adbBusy !== null ? 'opacity-55' : ''
            }`}
          >
            <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{adbBusy === 'restore' ? 'Obnovujem...' : 'Obnoviť Google TV'}</span>
          </button>
        )}

        {isTvFlow && (
          <button
            type="button"
            data-tv-id="launcher-switch-advanced-toggle"
            aria-expanded={showAdvancedSwitch}
            onClick={() => {
              setShowAdvancedSwitch((prev) => !prev);
              setConfirmSwitchOpen(false);
            }}
            className="tv-focusable inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[48px] text-xs font-medium rounded-xl bg-white/[0.03] text-zinc-300 border border-white/10 hover:bg-white/[0.10] whitespace-nowrap"
          >
            <Terminal className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{showAdvancedSwitch ? 'Skryť pokročilé ADB' : 'Pokročilé (Launcher Switch)'}</span>
          </button>
        )}
      </div>

      {/* Advanced Optional Native Launcher Switch (explicitly separated from safe default) */}
      {isTvFlow && showAdvancedSwitch && (
        <div className="rounded-xl p-4 bg-white/[0.04] border border-white/12 space-y-3">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-300">
              Pokročilý režim · iba s lokálnym ADB a Watchdog ochranou
            </p>
            <p className="text-xs text-zinc-300 leading-relaxed">
              Použite iba vtedy, ak vám nevyhovuje bezpečný Režim Prístupnosti. Natívny Launcher Switch
              atomicky prepne HOME na Marse OS a vypne Google TV aj setupwraith s okamžitým rollbackom
              a vstavaným štartovacím Watchdogom (ak Marse OS zlyhá pri štarte, automaticky spustí
              núdzovú obnovu a znova zapne Google TV).
            </p>
          </div>
          <button
            type="button"
            data-tv-id="launcher-switch-adb-btn"
            aria-disabled={adbBusy !== null}
            onClick={() => setConfirmSwitchOpen((prev) => !prev)}
            className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl bg-amber-300/15 text-amber-100 border border-amber-300/35 hover:bg-amber-300/25 whitespace-nowrap ${
              adbBusy !== null ? 'opacity-60' : ''
            }`}
          >
            <Repeat2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {adbBusy === 'switch'
                ? 'Prepínam launcher...'
                : 'Prepnúť cez Launcher Switch (pokročilé)'}
            </span>
          </button>
        </div>
      )}

      {/* Inline Safety Confirmation for True Launcher Switch */}
      {isTvFlow && confirmSwitchOpen && (
        <div
          data-testid="launcher-switch-confirm"
          role="alertdialog"
          aria-modal="true"
          aria-label="Potvrdenie Launcher Switch"
          className="marse-nova-confirm rounded-xl p-4 bg-white/[0.06] border border-amber-300/35 space-y-3"
        >
          <p className="text-sm font-medium text-white">
            Potvrdiť natívne prepnutie cez Launcher Switch?
          </p>
          <p className="text-xs text-zinc-300 leading-relaxed">
            Predtým nastala čierna obrazovka preto, že bol vypnutý iba Google TV bez balíka{' '}
            <span className="text-white font-medium">setupwraith</span> a Marse OS nemal{' '}
            <span className="text-white font-medium">Direct Boot + LEANBACK_HOME</span>.
            Teraz prepnutie prebehne v bezpečnom poradí: najprv nastaví Marse OS ako HOME, potom vypne
            Google TV aj setupwraith naraz a overí výsledok — ak by systém neukazoval na Marse OS,
            automaticky oba balíky hneď zapne späť. Pred prvým prepnutím sa uisti, že máš
            nainštalovanú najnovšiu verziu APK.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-tv-id="confirm-launcher-switch-btn"
              onClick={handleConfirmLauncherSwitch}
              className="tv-focusable inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[42px] text-xs font-semibold rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap"
            >
              <Repeat2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Áno, prepnúť bezpečne s rollbackom</span>
            </button>
            <button
              type="button"
              data-tv-id="cancel-launcher-switch-btn"
              onClick={closeSwitchConfirmation}
              className="tv-focusable inline-flex items-center justify-center px-4 py-2.5 min-h-[42px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 border border-white/10 hover:bg-white/[0.12] whitespace-nowrap"
            >
              Zrušiť
            </button>
          </div>
        </div>
      )}

      {/* Toggle Switches */}
      <div className="divide-y divide-white/[0.07] border-t border-white/[0.08] pt-1">
        <div className="flex items-center justify-between gap-4 py-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-zinc-100">
              Automaticky spustiť po reštarte
            </p>
            <p className="text-xs text-zinc-400">
              {isTvFlow
                ? 'Po zapnutí zo siete alebo reštarte otvorí Marse OS (pri Launcher Switchi okamžite bez záblesku Google TV).'
                : 'Po reštarte telefónu sa Marse OS otvorí hneď po prvom odomknutí.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            data-tv-id="toggle-boot-autostart"
            aria-checked={status.bootAutoStartEnabled}
            aria-label="Automaticky spustiť po reštarte"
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
              Spustiť aj po prebudení zo spánku
            </p>
            <p className="text-xs text-zinc-400">
              {isTvFlow
                ? 'Pri rýchlom štarte z pohotovostného režimu okamžite obnoví Marse OS.'
                : 'Po odomknutí vráti Marse OS, ak nebeží iná otvorená aplikácia.'}
            </p>
          </div>
          <button
            type="button"
            role="switch"
            data-tv-id="toggle-wake-autostart"
            aria-checked={status.wakeAutoStartEnabled}
            aria-label="Spustiť aj po prebudení zo spánku"
            onClick={handleToggleWakeAutoStart}
            className={`tv-focusable relative w-11 h-6 rounded-full transition-colors shrink-0 ${
              status.wakeAutoStartEnabled ? 'bg-white' : 'bg-white/15'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full transition-transform ${
                status.wakeAutoStartEnabled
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
              {isTvFlow
                ? 'Slúži ako okamžitá záloha tlačidla Domov, aj keď Google TV ostane zapnutý.'
                : 'Pri stlačení Domov sa vráti späť na Marse OS.'}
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
          data-tv-id="open-battery-exempt-btn"
          onClick={handleOpenBatterySettings}
          className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
        >
          <Power className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>
            {status.isBatteryExempt ? 'Batéria (OK)' : 'Výnimka batérie'}
          </span>
        </button>

        <button
          type="button"
          data-tv-id="default-panel-tv-settings-btn"
          onClick={handleOpenTvSettings}
          className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
        >
          <Settings className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>{isTvFlow ? 'Nastavenia TV' : 'Nastavenia'}</span>
        </button>

        {isTvFlow && (
          <button
            type="button"
            data-tv-id="set-default-launcher-btn"
            onClick={handleSetDefaultLauncher}
            className="tv-focusable inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-200 hover:bg-white/[0.13] border border-white/10 whitespace-nowrap"
          >
            <Home className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Systémový výber</span>
          </button>
        )}
      </div>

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
