import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  FolderX,
  Gauge,
  HardDrive,
  Info,
  PackageX,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  Trash2,
  Zap,
} from 'lucide-react';
import { getNativeBridge } from '../logic/androidBridge';
import {
  ADB_HOST_STORAGE_KEY,
  ensureNativeAdbConnected,
  fetchRunningProcesses,
  formatBytesSk,
  ManageablePackage,
  OptimizeResult,
  readManageablePackages,
  readNativeAdbConnectionState,
  readSavedAdbEndpoint,
  readSystemHealth,
  runNativeAdbAction,
  runNativeQuickOptimize,
  RunningProcessItem,
  stopRunningProcessViaAdb,
  SystemHealthSnapshot,
} from '../logic/systemTools';
import { TvTextInput } from './TvTextInput';

type DebloatFilter = 'recommended' | 'system' | 'disabled' | 'all';

interface SystemOptimizerViewProps {
  onShowToast?: (message: string) => void;
}

export function SystemOptimizerView({ onShowToast }: SystemOptimizerViewProps) {
  const initialEndpoint = useMemo(() => readSavedAdbEndpoint(), []);
  const initialAdbState = useMemo(() => readNativeAdbConnectionState(), []);
  const [health, setHealth] = useState<SystemHealthSnapshot>(() => readSystemHealth());
  const [packages, setPackages] = useState<ManageablePackage[]>(() => readManageablePackages());

  const [includeDownloads, setIncludeDownloads] = useState(true);
  const [optimizing, setOptimizing] = useState(false);
  const [lastCleanSummary, setLastCleanSummary] = useState<string | null>(null);
  const [lastOptimizeResult, setLastOptimizeResult] = useState<OptimizeResult | null>(null);
  const [showVerifyLog, setShowVerifyLog] = useState(false);

  const [runningProcs, setRunningProcs] = useState<RunningProcessItem[]>([]);
  const [procsLoading, setProcsLoading] = useState(false);
  const [procsAdbUsed, setProcsAdbUsed] = useState(false);
  const [stoppingPkg, setStoppingPkg] = useState<string | null>(null);

  const [adbHost, setAdbHost] = useState(initialEndpoint.host || initialAdbState.host);
  const [adbPort, setAdbPort] = useState(String(initialEndpoint.port || initialAdbState.port));
  const [adbConnected, setAdbConnected] = useState(initialAdbState.connected);
  const [adbAutoConnecting, setAdbAutoConnecting] = useState(false);
  const [adbBusy, setAdbBusy] = useState<string | null>(null);
  const [adbMessage, setAdbMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [fastAnimationsActive, setFastAnimationsActive] = useState(false);

  const [filter, setFilter] = useState<DebloatFilter>('recommended');
  const [searchQuery, setSearchQuery] = useState('');

  const parsedPort = Math.max(1, Math.min(65535, parseInt(adbPort, 10) || 5555));
  const cleanHost = adbHost.trim() || '127.0.0.1';

  // Auto-reconnect Local ADB silently when opening Maintenance or returning from sleep/apps
  useEffect(() => {
    const onAdbStatus = (event: Event) => {
      const detail = (event as CustomEvent<{ connected?: boolean }>).detail;
      if (detail && typeof detail.connected === 'boolean') {
        setAdbConnected(detail.connected);
      }
    };
    window.addEventListener('marse-adb-status', onAdbStatus);

    const bridge = getNativeBridge();
    let cancelled = false;
    if (bridge) {
      setAdbAutoConnecting(true);
      void ensureNativeAdbConnected(cleanHost, parsedPort).then((res) => {
        if (cancelled) return;
        setAdbAutoConnecting(false);
        setAdbConnected(res.ok);
      });
    }

    return () => {
      cancelled = true;
      window.removeEventListener('marse-adb-status', onAdbStatus);
    };
  }, [cleanHost, parsedPort]);

  const saveEndpoint = useCallback((host: string, port: number) => {
    try {
      window.localStorage.setItem(ADB_HOST_STORAGE_KEY, JSON.stringify({ host, port }));
    } catch {
      // Ignore storage error
    }
  }, []);

  const loadRunningProcesses = useCallback(async () => {
    setProcsLoading(true);
    const res = await fetchRunningProcesses(cleanHost, parsedPort);
    setProcsLoading(false);
    if (res.ok) {
      setRunningProcs(res.processes);
      setProcsAdbUsed(res.adbUsed);
    }
  }, [cleanHost, parsedPort]);

  useEffect(() => {
    void loadRunningProcesses();
  }, [loadRunningProcesses]);

  const refreshSystemData = useCallback(() => {
    const bridge = getNativeBridge();
    if (bridge) {
      setHealth(readSystemHealth());
      setPackages(readManageablePackages());
    }
    void loadRunningProcesses();
  }, [loadRunningProcesses]);

  const handleStopProcess = async (proc: RunningProcessItem) => {
    if (stoppingPkg === proc.packageId) return;
    setStoppingPkg(proc.packageId);
    saveEndpoint(cleanHost, parsedPort);
    const res = await stopRunningProcessViaAdb(proc.packageId, proc.name, cleanHost, parsedPort);
    setStoppingPkg(null);
    setAdbMessage({ ok: res.ok, text: res.message });
    if (res.ok) {
      const bridge = getNativeBridge();
      setRunningProcs((prev) => prev.filter((item) => item.packageId !== proc.packageId));
      if (bridge) {
        setHealth(readSystemHealth());
        void loadRunningProcesses();
      } else {
        setHealth((prev) => ({
          ...prev,
          usedRamMb: Math.max(520, prev.usedRamMb - proc.ramMb),
          availRamMb: Math.min(prev.totalRamMb - 520, prev.availRamMb + proc.ramMb),
        }));
      }
      onShowToast?.(`${proc.name} zastavená`);
    }
  };

  const handleQuickOptimize = async () => {
    if (optimizing) return;
    setOptimizing(true);
    setLastCleanSummary(null);
    setLastOptimizeResult(null);
    setShowVerifyLog(false);
    saveEndpoint(cleanHost, parsedPort);

    const res = await runNativeQuickOptimize(includeDownloads, cleanHost, parsedPort);
    setOptimizing(false);

    if (res.ok) {
      if (res.adbUsed) setAdbConnected(true);
      setLastOptimizeResult(res);
      const bridge = getNativeBridge();
      if (bridge) {
        refreshSystemData();
      } else {
        setHealth((prev) => ({
          ...prev,
          usedRamMb: Math.max(520, prev.usedRamMb - res.freedRamMb),
          availRamMb: Math.min(prev.totalRamMb - 520, prev.availRamMb + res.freedRamMb),
          downloadsFileCount: includeDownloads ? 0 : prev.downloadsFileCount,
          downloadsBytes: includeDownloads ? 0 : prev.downloadsBytes,
          junkFileCount: 0,
          junkBytes: 0,
          oldApkCount: 0,
          oldApkBytes: 0,
          appCacheBytes: 0,
        }));
        setRunningProcs([]);
      }
      const metrics: string[] = [];
      if (res.freedBytes > 0) metrics.push(`uvoľnených ${formatBytesSk(res.freedBytes)}`);
      if (res.freedRamMb > 0) metrics.push(`+${res.freedRamMb} MB RAM`);
      const metricsSuffix = metrics.length > 0 ? ` (${metrics.join(' · ')})` : '';
      const msg = `${res.summary}${metricsSuffix}`;
      setLastCleanSummary(msg);
      onShowToast?.('Televízor bol vyčistený a zrýchlený');
    } else {
      setLastOptimizeResult(res);
      setLastCleanSummary(res.error || res.summary);
    }
  };

  const handleCleanDownloadsOnly = async () => {
    if (adbBusy === 'downloads') return;
    setAdbBusy('downloads');
    saveEndpoint(cleanHost, parsedPort);
    const bridge = getNativeBridge();
    const res = await runNativeAdbAction(
      (reqId) => bridge?.cleanDownloadsOnly?.(cleanHost, parsedPort, reqId),
      'Priečinok Download bol vyprázdnený (ukážkový režim).'
    );
    setAdbBusy(null);
    setAdbMessage({ ok: res.ok, text: res.message });
    if (res.ok) {
      if (bridge) {
        refreshSystemData();
      } else {
        setHealth((prev) => ({ ...prev, downloadsFileCount: 0, downloadsBytes: 0 }));
      }
      onShowToast?.('Priečinok Download vyčistený');
    }
  };

  const handleConnectAdb = async () => {
    if (adbBusy === 'connect') return;
    setAdbBusy('connect');
    saveEndpoint(cleanHost, parsedPort);
    const bridge = getNativeBridge();
    const res = await runNativeAdbAction(
      (reqId) => bridge?.connectLocalAdb?.(cleanHost, parsedPort, reqId),
      `Lokálne ADB pripravené pre ${cleanHost}:${parsedPort} (na TV vyžaduje zapnuté Ladenie cez USB / Sieťové ladenie).`
    );
    setAdbBusy(null);
    setAdbConnected(res.ok);
    setAdbMessage({ ok: res.ok, text: res.message });
    if (res.ok) {
      onShowToast?.('Lokálne ADB pripojené');
    }
  };

  const handleToggleStockLauncher = async (disable: boolean) => {
    if (adbBusy === 'stock-launcher' || (disable && !health.anyStockLauncherEnabled)) return;
    setAdbBusy('stock-launcher');
    saveEndpoint(cleanHost, parsedPort);
    const bridge = getNativeBridge();
    const res = await runNativeAdbAction(
      (reqId) => bridge?.setStockLauncherDisabled?.(disable, cleanHost, parsedPort, reqId),
      disable
        ? 'Pôvodný TV launcher bol zakázaný (ukážkový režim). Na reálnej TV sa vykoná cez lokálne ADB.'
        : 'Pôvodný TV launcher bol znova zapnutý (ukážkový režim).'
    );
    setAdbBusy(null);
    setAdbMessage({ ok: res.ok, text: res.message });
    if (res.ok) {
      setAdbConnected(true);
      if (bridge) {
        refreshSystemData();
      } else {
        setHealth((prev) => ({
          ...prev,
          anyStockLauncherEnabled: !disable,
          stockLaunchers: prev.stockLaunchers.map((s) => ({ ...s, enabled: !disable })),
        }));
        setPackages((prev) =>
          prev.map((p) => (p.isStockLauncher ? { ...p, isEnabled: !disable } : p))
        );
      }
      onShowToast?.(disable ? 'Pôvodný launcher vypnutý' : 'Pôvodný launcher obnovený');
    }
  };

  const handleToggleFastAnimations = async (fast: boolean) => {
    if (adbBusy === 'animations') return;
    setAdbBusy('animations');
    saveEndpoint(cleanHost, parsedPort);
    const bridge = getNativeBridge();
    const res = await runNativeAdbAction(
      (reqId) => bridge?.setTvAnimationsFast?.(fast, cleanHost, parsedPort, reqId),
      fast
        ? 'Systémové animácie TV zrýchlené na 0,5× (ukážkový režim).'
        : 'Systémové animácie vrátené na 1,0× (ukážkový režim).'
    );
    setAdbBusy(null);
    setAdbMessage({ ok: res.ok, text: res.message });
    if (res.ok) {
      setAdbConnected(true);
      setFastAnimationsActive(fast);
      onShowToast?.(fast ? 'Animácie zrýchlené na 0,5×' : 'Animácie vrátené na 1,0×');
    }
  };

  const handleTogglePackage = async (pkg: ManageablePackage) => {
    if (adbBusy === pkg.packageId) return;
    const nextEnabled = !pkg.isEnabled;
    setAdbBusy(pkg.packageId);
    saveEndpoint(cleanHost, parsedPort);
    const bridge = getNativeBridge();
    const res = await runNativeAdbAction(
      (reqId) => bridge?.setPackageEnabledViaAdb?.(pkg.packageId, nextEnabled, cleanHost, parsedPort, reqId),
      nextEnabled
        ? `Aplikácia ${pkg.name} bola znova zapnutá.`
        : `Aplikácia ${pkg.name} bola zakázaná cez ADB a už nespotrebováva pamäť TV.`
    );
    setAdbBusy(null);
    setAdbMessage({ ok: res.ok, text: res.message });
    if (res.ok) {
      setAdbConnected(true);
      if (bridge) {
        refreshSystemData();
      } else {
        setPackages((prev) =>
          prev.map((item) =>
            item.packageId === pkg.packageId ? { ...item, isEnabled: nextEnabled } : item
          )
        );
        if (pkg.isStockLauncher) {
          setHealth((prev) => ({
            ...prev,
            anyStockLauncherEnabled: nextEnabled,
          }));
        }
      }
      onShowToast?.(nextEnabled ? `${pkg.name} zapnutá` : `${pkg.name} vypnutá`);
    }
  };

  const handleOpenDevSettings = () => {
    const bridge = getNativeBridge();
    if (bridge?.openDeveloperSettings?.()) return;
    setAdbMessage({
      ok: true,
      text: 'Na TV otvorte: Nastavenia -> Systém -> O zariadení -> 7× kliknite na Číslo zostavy -> Vývojárske možnosti -> Ladenie cez USB / Sieťové ladenie.',
    });
  };

  const handleOpenStorageSettings = () => {
    const bridge = getNativeBridge();
    if (bridge?.openStorageSettings?.()) return;
    setAdbMessage({
      ok: true,
      text: 'Na TV sa otvorí systémový správca úložiska a dočasných súborov.',
    });
  };

  const ramPercent = Math.min(100, Math.round((health.usedRamMb / health.totalRamMb) * 100));
  const storagePercent = Math.min(
    100,
    Math.round((health.usedStorageBytes / health.totalStorageBytes) * 100)
  );

  const filteredPackages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return packages.filter((pkg) => {
      if (filter === 'recommended' && (!pkg.isRecommendedBloat || pkg.isStockLauncher)) {
        return false;
      }
      if (filter === 'system' && !pkg.isSystem) return false;
      if (filter === 'disabled' && pkg.isEnabled) return false;
      if (!q) return true;
      return pkg.name.toLowerCase().includes(q) || pkg.packageId.toLowerCase().includes(q);
    });
  }, [filter, packages, searchQuery]);

  const disabledCount = useMemo(() => packages.filter((p) => !p.isEnabled).length, [packages]);

  return (
    <section aria-labelledby="optimizer-heading" className="space-y-8 max-w-6xl">
      {/* Page Title & Quick Refresh */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <h1
            id="optimizer-heading"
            className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white"
          >
            Údržba a zrýchlenie TV
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5">
            Vyčistite dočasnú pamäť, vyprázdnite priečinok Download a vypnite nepotrebné systémové aplikácie cez lokálne ADB.
          </p>
        </div>

        <button
          type="button"
          data-tv-id="opt-refresh-btn"
          onClick={refreshSystemData}
          className="tv-focusable inline-flex items-center gap-2 px-4 py-2 min-h-[42px] text-xs font-medium rounded-full bg-white/[0.06] text-zinc-200 hover:text-white hover:bg-white/[0.12] border border-white/[0.12] whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Obnoviť údaje</span>
        </button>
      </div>

      {/* 1. Hero 1-Click Cleaner & Hairline System Health Metrics */}
      <div
        data-testid="optimizer-hero-card"
        className="marse-surface relative overflow-hidden rounded-[24px] p-6 sm:p-7 space-y-6"
      >
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 divide-y sm:divide-y-0 lg:divide-x divide-white/[0.08]">
          {/* RAM */}
          <div className="py-4 sm:py-2 lg:pr-6 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Operačná pamäť (RAM)</span>
              <Cpu className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            </div>
            <p className="font-display text-2xl font-medium text-white tabular-nums">
              {ramPercent} %
            </p>
            <div className="h-1.5 w-full bg-white/[0.08] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  ramPercent > 80 ? 'bg-amber-400' : 'bg-white'
                }`}
                style={{ width: `${ramPercent}%` }}
              />
            </div>
            <p className="text-xs text-zinc-400 tabular-nums">
              Voľných {health.availRamMb} MB z {health.totalRamMb} MB
            </p>
          </div>

          {/* Storage */}
          <div className="py-4 sm:py-2 sm:pl-6 lg:px-6 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Interné úložisko</span>
              <HardDrive className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            </div>
            <p className="font-display text-2xl sm:text-3xl font-medium text-white tabular-nums">
              {formatBytesSk(health.freeStorageBytes)}
            </p>
            <div className="h-1 w-full bg-white/[0.08] rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  storagePercent > 85 ? 'bg-amber-400' : 'bg-white'
                }`}
                style={{ width: `${storagePercent}%` }}
              />
            </div>
            <p className="text-xs text-zinc-400 tabular-nums">
              Voľné z {formatBytesSk(health.totalStorageBytes)} ({storagePercent} % obsadené)
            </p>
          </div>

          {/* Download folder */}
          <div className="py-4 sm:py-2 lg:px-6 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Priečinok Download</span>
              <FolderX className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            </div>
            <p
              data-testid="downloads-size-metric"
              className="font-display text-2xl sm:text-3xl font-medium text-white tabular-nums"
            >
              {formatBytesSk(health.downloadsBytes)}
            </p>
            <p className="text-xs text-zinc-400 tabular-nums">
              {health.downloadsFileCount === 0
                ? 'Žiadne zbytočné súbory'
                : `${health.downloadsFileCount} stiahnutých súborov (APK, archívy)`}
            </p>
          </div>

          {/* Cache & Disabled apps */}
          <div className="py-4 sm:py-2 sm:pl-6 lg:px-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Dočasná pamäť (Cache)</span>
              <Zap className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            </div>
            <p className="font-display text-2xl font-medium text-white tabular-nums">
              {formatBytesSk(health.appCacheBytes)}
            </p>
            <p className="text-xs text-zinc-400 tabular-nums">
              {disabledCount > 0
                ? `${disabledCount} zakázaných systémových aplikácií`
                : 'S ADB vyčistí cache všetkých aplikácií'}
            </p>
          </div>

          {/* Junk & old APK */}
          <div className="py-4 sm:py-2 lg:pl-5 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Odpad a staré APK</span>
              <PackageX className="w-4 h-4 text-zinc-400" aria-hidden="true" />
            </div>
            <p
              data-testid="junk-apk-metric"
              className="font-display text-2xl font-medium text-white tabular-nums"
            >
              {formatBytesSk(health.junkBytes + health.oldApkBytes)}
            </p>
            <p className="text-xs text-zinc-400 tabular-nums">
              {health.oldApkCount + health.junkFileCount === 0
                ? 'Čisté — žiadny odpad'
                : `${health.oldApkCount} APK · ${health.junkFileCount} dočasných súborov`}
            </p>
          </div>
        </div>

        {/* Primary 1-Click Clean Controls */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-3 border-t border-white/[0.08]">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-tv-id="opt-quick-clean-btn"
              aria-disabled={optimizing}
              onClick={handleQuickOptimize}
              className={`tv-focusable inline-flex items-center justify-center gap-2.5 px-6 py-3.5 min-h-[50px] text-sm font-semibold rounded-full bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap ${
                optimizing ? 'opacity-65' : ''
              }`}
            >
              <Zap className={`w-4 h-4 shrink-0 ${optimizing ? 'animate-pulse' : ''}`} aria-hidden="true" />
              <span>{optimizing ? 'Čistím a optimalizujem TV...' : 'Vyčistiť a zrýchliť TV'}</span>
            </button>

            <button
              type="button"
              data-tv-id="opt-clean-downloads-btn"
              aria-disabled={adbBusy === 'downloads'}
              onClick={handleCleanDownloadsOnly}
              className={`tv-focusable inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[50px] text-sm font-medium rounded-full bg-white/[0.08] text-zinc-100 hover:bg-white/[0.15] border border-white/12 whitespace-nowrap ${
                adbBusy === 'downloads' ? 'opacity-60' : ''
              }`}
            >
              <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{adbBusy === 'downloads' ? 'Mažem Download...' : 'Vyprázdniť Download'}</span>
            </button>

            <button
              type="button"
              data-tv-id="opt-storage-settings-btn"
              onClick={handleOpenStorageSettings}
              className="tv-focusable inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[50px] text-sm font-medium rounded-full bg-white/[0.05] text-zinc-300 hover:text-white hover:bg-white/[0.12] border border-white/10 whitespace-nowrap"
            >
              <HardDrive className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Úložisko TV</span>
            </button>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={includeDownloads}
            data-tv-id="opt-include-downloads-toggle"
            onClick={() => setIncludeDownloads((v) => !v)}
            className="tv-focusable inline-flex items-center gap-3 px-4 py-2.5 rounded-full bg-white/[0.05] border border-white/10 text-xs text-zinc-200 hover:bg-white/[0.10] self-start lg:self-auto"
          >
            <span>Pri optimalizácii vymazať aj Download</span>
            <span
              className={`relative inline-flex w-9 h-5 rounded-full transition-colors shrink-0 ${
                includeDownloads ? 'bg-white' : 'bg-white/20'
              }`}
            >
              <span
                className={`w-3.5 h-3.5 mt-[3px] rounded-full transition-transform ${
                  includeDownloads ? 'translate-x-[19px] bg-zinc-950' : 'translate-x-[3px] bg-zinc-300'
                }`}
              />
            </span>
          </button>
        </div>

        {/* Itemized Before -> After Proof Panel */}
        {lastOptimizeResult && lastOptimizeResult.ok && (
          <div
            role="status"
            data-testid="optimizer-summary"
            className="marse-liquid-inset rounded-[20px] p-4 sm:p-5 space-y-4 border border-emerald-400/20"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium text-emerald-100">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <span>{lastOptimizeResult.summary}</span>
              </div>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-white/[0.07] text-zinc-300">
                {lastOptimizeResult.isPreview
                  ? 'Ukážkový režim'
                  : lastOptimizeResult.adbUsed
                    ? 'Overené cez ADB'
                    : 'Štandardný režim (bez ADB)'}
              </span>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] p-3 space-y-1">
                <p className="text-zinc-400">Voľná RAM</p>
                <p className="text-sm font-semibold text-white tabular-nums">
                  {lastOptimizeResult.ramBeforeAvailMb} → {lastOptimizeResult.ramAfterAvailMb} MB
                </p>
                <p className="text-emerald-300 tabular-nums">+{lastOptimizeResult.freedRamMb} MB</p>
              </div>
              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] p-3 space-y-1">
                <p className="text-zinc-400">Voľné úložisko</p>
                <p className="text-sm font-semibold text-white tabular-nums">
                  {formatBytesSk(lastOptimizeResult.storageBeforeFreeBytes)} →{' '}
                  {formatBytesSk(lastOptimizeResult.storageAfterFreeBytes)}
                </p>
                <p className="text-emerald-300 tabular-nums">
                  +{formatBytesSk(lastOptimizeResult.freedBytes)}
                </p>
              </div>
              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] p-3 space-y-1">
                <p className="text-zinc-400">Ukončené procesy</p>
                <p className="text-sm font-semibold text-white tabular-nums">
                  {lastOptimizeResult.killedBgCount} aplikácií
                </p>
                <p className="text-zinc-400 tabular-nums">
                  Cache: {formatBytesSk(lastOptimizeResult.freedCacheBytes)}
                </p>
              </div>
              <div className="rounded-2xl bg-white/[0.04] border border-white/[0.07] p-3 space-y-1">
                <p className="text-zinc-400">Súbory a odpad</p>
                <p className="text-sm font-semibold text-white tabular-nums">
                  DL {lastOptimizeResult.deletedDownloads} · APK {lastOptimizeResult.deletedApkCount} · Odpad {lastOptimizeResult.deletedJunkCount}
                </p>
                <p className="text-zinc-400 tabular-nums">
                  Zostáva v Download: {lastOptimizeResult.remainingDownloadCount}
                </p>
              </div>
            </div>

            {lastOptimizeResult.verificationLog.length > 0 && (
              <div>
                <button
                  type="button"
                  onClick={() => setShowVerifyLog((v) => !v)}
                  className="tv-focusable inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white px-2 py-1 rounded-full"
                >
                  {showVerifyLog ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{showVerifyLog ? 'Skryť záznam overenia' : 'Zobraziť záznam overenia'}</span>
                </button>
                {showVerifyLog && (
                  <ul className="mt-2 space-y-1 text-xs font-mono text-zinc-300 bg-black/30 rounded-xl p-3 border border-white/[0.06]">
                    {lastOptimizeResult.verificationLog.map((line, i) => (
                      <li key={i}>• {line}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {lastCleanSummary && (!lastOptimizeResult || !lastOptimizeResult.ok) && (
          <div
            role="status"
            data-testid="optimizer-summary"
            className="flex items-start gap-2.5 px-4 py-3 rounded-2xl bg-amber-500/12 border border-amber-400/25 text-sm text-amber-100"
          >
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{lastCleanSummary}</span>
          </div>
        )}
      </div>

      {/* 1.5 Live Running Background Processes */}
      <div className="marse-surface relative overflow-hidden rounded-[24px] p-6 space-y-4">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-sky-300 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl font-medium text-white">
                Bežiace aplikácie na pozadí
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                {procsAdbUsed
                  ? 'Skutočné aktívne procesy zistené cez ADB (aktívna aplikácia sa nezastavuje).'
                  : getNativeBridge()
                    ? 'Bez ADB vidí Android len obmedzený zoznam procesov.'
                    : 'Ukážka procesov na pozadí — na TV sa čítajú priamo z pamäte.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-tv-id="opt-refresh-procs-btn"
            onClick={() => void loadRunningProcesses()}
            className="tv-focusable inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] text-xs font-medium rounded-full bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12] border border-white/[0.10] whitespace-nowrap shrink-0 self-start sm:self-auto"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${procsLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{procsLoading ? 'Načítavam...' : 'Obnoviť procesy'}</span>
          </button>
        </div>

        {runningProcs.length === 0 ? (
          <p className="text-sm text-zinc-400 py-4">
            {procsLoading
              ? 'Zisťujem aktívne procesy v pamäti TV...'
              : 'Momentálne na pozadí nebežia žiadne zbytočné aplikácie.'}
          </p>
        ) : (
          <div className="divide-y divide-white/[0.07] border-t border-white/[0.07]">
            {runningProcs.slice(0, 12).map((proc) => {
              const busy = stoppingPkg === proc.packageId;
              return (
                <div
                  key={proc.packageId}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{proc.name}</p>
                    <p className="text-xs text-zinc-400 tabular-nums mt-0.5">
                      {proc.ramMb > 0 ? `${proc.ramMb} MB RAM` : 'Aktívny proces'}
                      {proc.isSystem ? ' · Systémová' : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-tv-id={`stop-proc-${proc.packageId}`}
                    aria-disabled={busy}
                    onClick={() => void handleStopProcess(proc)}
                    className={`tv-focusable px-3.5 py-2 min-h-[38px] text-xs font-semibold rounded-full whitespace-nowrap shrink-0 bg-white/[0.08] text-zinc-100 hover:bg-red-500/25 hover:text-red-100 border border-white/12 ${
                      busy ? 'opacity-60' : ''
                    }`}
                  >
                    {busy ? 'Zastavujem...' : 'Zastaviť'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Two-column ADB Power Tools: Local ADB Connection + Stock Launcher Disabler & Speed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Local ADB Connection Card */}
        <div className="marse-surface relative overflow-hidden rounded-[24px] p-6 space-y-4">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Terminal className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
              <h2 className="font-display text-xl font-medium text-white">
                Lokálne ADB pripojenie
              </h2>
            </div>
            <span
              data-testid="adb-connection-badge"
              className={`text-xs font-medium ${
                adbConnected ? 'text-emerald-300' : 'text-zinc-400'
              }`}
            >
              {adbConnected
                ? 'Pripojené (automaticky)'
                : adbAutoConnecting
                  ? 'Overujem ADB...'
                  : 'Nepripojené (auto-pokus pri štarte)'}
            </span>
          </div>

          <p className="text-sm text-zinc-300 leading-relaxed">
            Marse OS sa pri štarte a po prebudení TV automaticky pripája k lokálnemu ADB (a pri výpadku sa sám znovu pripojí). Umožňuje hĺbkové čistenie cache, uspanie pôvodného launchera, reálne uspanie TV aj debloat bez počítača.
          </p>

          <div className="grid grid-cols-3 gap-2.5">
            <div className="col-span-2 space-y-1">
              <label htmlFor="adb-host-input" className="block text-xs text-zinc-400">
                Adresa (lokálna TV)
              </label>
              <TvTextInput
                id="adb-host-input"
                tvId="opt-adb-host-input"
                type="text"
                value={adbHost}
                onChange={(e) => setAdbHost(e.target.value)}
                className="tv-focusable w-full px-3 pr-20 py-2 text-sm font-mono rounded-xl bg-white/[0.05] border border-white/12 text-white"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="adb-port-input" className="block text-xs text-zinc-400">
                Port
              </label>
              <TvTextInput
                id="adb-port-input"
                tvId="opt-adb-port-input"
                showHint={false}
                type="text"
                inputMode="numeric"
                value={adbPort}
                onChange={(e) => setAdbPort(e.target.value)}
                className="tv-focusable w-full px-3 py-2 text-sm font-mono rounded-xl bg-white/[0.05] border border-white/12 text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              data-tv-id="opt-connect-adb-btn"
              aria-disabled={adbBusy === 'connect'}
              onClick={handleConnectAdb}
              className={`tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap ${
                adbBusy === 'connect' ? 'opacity-65' : ''
              }`}
            >
              <Terminal className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {adbBusy === 'connect'
                  ? 'Pripájam...'
                  : adbConnected
                    ? 'Overiť pripojenie ADB'
                    : 'Pripojiť lokálne ADB'}
              </span>
            </button>

            <button
              type="button"
              data-tv-id="opt-dev-settings-btn"
              onClick={handleOpenDevSettings}
              className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-medium rounded-xl bg-white/[0.08] text-zinc-100 hover:bg-white/[0.15] border border-white/12 whitespace-nowrap"
            >
              <Settings className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Vývojárske možnosti TV</span>
            </button>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            Postup raz na TCL / Android TV: Nastavenia → Systém → O zariadení → 7× kliknite na{' '}
            <span className="text-zinc-200">Číslo zostavy</span> → vo Vývojárskych možnostiach zapnite{' '}
            <span className="text-zinc-200">Ladenie cez USB</span> (alebo Sieťové ladenie) a potvrďte okno{' '}
            <span className="text-zinc-200">Vždy povoliť</span>.
          </p>
        </div>

        {/* Safe Stock Launcher Protection Card */}
        <div className="marse-surface relative overflow-hidden rounded-[24px] p-6 space-y-5 flex flex-col justify-between">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0" aria-hidden="true" />
                <h2 className="font-display text-xl font-medium text-white">
                  Ochrana Google TV launchera
                </h2>
              </div>
              <span
                className={`text-xs font-medium ${
                  health.anyStockLauncherEnabled ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {health.anyStockLauncherEnabled ? 'Zapnutý (chránený)' : 'POZOR: vypnutý!'}
              </span>
            </div>

            <p className="text-sm text-zinc-300 leading-relaxed">
              Vypnutie pôvodného Google TV launchera spôsobuje po reštarte televízora čiernu obrazovku, preto je vypínanie z bezpečnostných dôvodov natrvalo zablokované. Marse OS namiesto toho používa bezpečný auto-štart po reštarte a okamžité držanie tlačidla Domov v sekcii <span className="text-white font-medium">Vzhľad</span>.
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-tv-id="opt-enable-stock-launcher-btn"
                aria-disabled={adbBusy === 'stock-launcher'}
                onClick={() => handleToggleStockLauncher(false)}
                className={`tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl whitespace-nowrap ${
                  health.anyStockLauncherEnabled
                    ? 'bg-white/[0.08] text-zinc-100 hover:bg-white/[0.15] border border-white/12'
                    : 'bg-emerald-400 text-zinc-950 hover:bg-emerald-300'
                } ${adbBusy === 'stock-launcher' ? 'opacity-60' : ''}`}
              >
                <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {adbBusy === 'stock-launcher'
                    ? 'Overujem...'
                    : health.anyStockLauncherEnabled
                      ? 'Overiť / zapnúť Google TV (ADB)'
                      : 'Okamžite obnoviť Google TV (ADB)'}
                </span>
              </button>
            </div>
          </div>

          {/* Bonus TV Speed Boost: Animation Scale 0.5x */}
          <div className="pt-4 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Gauge className="w-4 h-4 text-zinc-300 shrink-0" aria-hidden="true" />
                <p className="text-sm font-medium text-white">Rýchlejšie animácie TV (0,5×)</p>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Skráti čakanie pri prepínaní okien a aplikácií v systéme Android TV na polovicu.
              </p>
            </div>
            <button
              type="button"
              data-tv-id="opt-fast-animations-btn"
              aria-disabled={adbBusy === 'animations'}
              onClick={() => handleToggleFastAnimations(!fastAnimationsActive)}
              className={`tv-focusable px-4 py-2.5 min-h-[44px] text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 border ${
                fastAnimationsActive
                  ? 'bg-white text-zinc-950 border-white'
                  : 'bg-white/[0.08] text-white border-white/15 hover:bg-white/[0.15]'
              } ${adbBusy === 'animations' ? 'opacity-60' : ''}`}
            >
              {fastAnimationsActive ? 'Obnoviť 1,0×' : 'Zrýchliť na 0,5×'}
            </button>
          </div>
        </div>
      </div>

      {/* Shared ADB Action Status Banner */}
      {adbMessage && (
        <div
          role="status"
          data-testid="adb-action-status"
          className={`flex items-start gap-2.5 px-4 py-3 rounded-2xl border text-sm ${
            adbMessage.ok
              ? 'bg-white/[0.07] border-white/15 text-zinc-100'
              : 'bg-amber-500/12 border-amber-400/30 text-amber-100'
          }`}
        >
          {adbMessage.ok ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <span>{adbMessage.text}</span>
        </div>
      )}

      {/* 3. System App & Bloatware Manager (Debloater via ADB) */}
      <div className="marse-surface relative overflow-hidden rounded-[24px] p-6 space-y-5">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-medium text-white">
              Správca predinštalovaných aplikácií (Debloater)
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Bezpečne vypnite nepoužívané systémové aplikácie, ktoré sa bežne nedajú odinštalovať. Kritické časti Androidu sú automaticky chránené.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10"
              aria-hidden="true"
            />
            <TvTextInput
              tvId="debloat-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Hľadať systémovú aplikáciu..."
              aria-label="Hľadať systémovú aplikáciu"
              className="tv-focusable w-full pl-10 pr-20 py-2 text-sm bg-white/[0.05] border border-white/12 rounded-xl text-white placeholder:text-zinc-500"
            />
          </div>
        </div>

        {/* Interactive Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter správcu aplikácií"
          className="flex flex-wrap items-center gap-2"
        >
          {(
            [
              { id: 'recommended', label: 'Odporúčané na vypnutie' },
              { id: 'system', label: 'Systémové' },
              { id: 'disabled', label: `Zakázané (${disabledCount})` },
              { id: 'all', label: `Všetky (${packages.length})` },
            ] as { id: DebloatFilter; label: string }[]
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-tv-id={`debloat-filter-${tab.id}`}
                onClick={() => setFilter(tab.id)}
                className={`tv-focusable px-3.5 py-2 text-xs font-medium rounded-xl whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-white text-zinc-950'
                    : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.12] border border-white/[0.08]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* App Rows */}
        {filteredPackages.length === 0 ? (
          <p className="text-sm text-zinc-400 py-8 text-center">
            V tejto kategórii sa nenašli žiadne aplikácie.
          </p>
        ) : (
          <div
            data-testid="debloat-app-list"
            className="divide-y divide-white/[0.07] border-t border-white/[0.07]"
          >
            {filteredPackages.slice(0, 30).map((pkg) => {
              const busy = adbBusy === pkg.packageId;
              return (
                <div
                  key={pkg.packageId}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-white truncate">{pkg.name}</p>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {pkg.isStockLauncher
                        ? 'Pôvodný TV launcher'
                        : pkg.isRecommendedBloat
                          ? 'Odporúčané na vypnutie · Systémová'
                          : pkg.isSystem
                            ? 'Predinštalovaná systémová'
                            : 'Používateľská aplikácia'}
                      {' · '}
                      <span className={pkg.isEnabled ? 'text-zinc-300' : 'text-emerald-300'}>
                        {pkg.isEnabled ? 'Aktívna' : 'Zakázaná (nečerpá RAM)'}
                      </span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {pkg.isStockLauncher && pkg.isEnabled ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] text-xs font-medium rounded-xl bg-emerald-500/12 text-emerald-300 border border-emerald-400/25 whitespace-nowrap">
                        <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Chránené</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        data-tv-id={`debloat-toggle-${pkg.packageId}`}
                        aria-disabled={busy}
                        onClick={() => handleTogglePackage(pkg)}
                        className={`tv-focusable px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-xl whitespace-nowrap border ${
                          pkg.isEnabled
                            ? 'bg-red-500/18 text-red-200 border-red-400/25 hover:bg-red-500/30'
                            : 'bg-emerald-500/18 text-emerald-200 border-emerald-400/25 hover:bg-emerald-500/30'
                        } ${busy ? 'opacity-60' : ''}`}
                      >
                        {busy
                          ? 'Pracujem...'
                          : pkg.isEnabled
                            ? 'Vypnúť (ADB)'
                            : 'Znova zapnúť'}
                      </button>
                    )}

                    <button
                      type="button"
                      data-tv-id={`debloat-info-${pkg.packageId}`}
                      aria-label={`Otvoriť nastavenia aplikácie ${pkg.name}`}
                      onClick={() => {
                        const bridge = getNativeBridge();
                        if (!bridge?.openAppInfo?.(pkg.packageId)) {
                          setAdbMessage({
                            ok: true,
                            text: `Na zariadení otvorí systémové nastavenia aplikácie ${pkg.name} (vymazať cache / odinštalovať).`,
                          });
                        }
                      }}
                      className="tv-focusable min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white hover:bg-white/[0.14] border border-white/10"
                    >
                      <Info className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
