import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  FolderX,
  HardDrive,
  Loader2,
  PackageX,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  formatBytesSk,
  OptimizeResult,
  readSavedAdbEndpoint,
  runNativeQuickOptimize,
} from '../logic/systemTools';

interface QuickOptimizeModalProps {
  onClose: () => void;
  onComplete?: (result: OptimizeResult) => void;
}

type OptimizePhase = 'scanning' | 'stopping' | 'cleaning' | 'done' | 'error';

const PHASE_STEPS: { id: Exclude<OptimizePhase, 'done' | 'error'>; label: string }[] = [
  { id: 'scanning', label: 'Skenujem RAM, procesy a úložisko' },
  { id: 'stopping', label: 'Ukončujem zbytočné aplikácie na pozadí' },
  { id: 'cleaning', label: 'Čistím cache, odpad, staré APK a Download' },
];

export function QuickOptimizeModal({ onClose, onComplete }: QuickOptimizeModalProps) {
  const [phase, setPhase] = useState<OptimizePhase>('scanning');
  const [result, setResult] = useState<OptimizeResult | null>(null);
  const [showLog, setShowLog] = useState(false);
  const [showApps, setShowApps] = useState(false);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;
  const activeRunIdRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  const mountedRef = useRef(false);

  const clearPhaseTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  const runOptimization = useCallback(async () => {
    clearPhaseTimers();
    const runId = ++activeRunIdRef.current;
    setResult(null);
    setShowLog(false);
    setShowApps(false);
    setPhase('scanning');

    const t1 = window.setTimeout(() => {
      if (activeRunIdRef.current === runId) setPhase('stopping');
    }, 520);
    const t2 = window.setTimeout(() => {
      if (activeRunIdRef.current === runId) setPhase('cleaning');
    }, 1150);
    timersRef.current = [t1, t2];

    const { host, port } = readSavedAdbEndpoint();
    const res = await runNativeQuickOptimize(true, host, port);

    if (activeRunIdRef.current !== runId) return;
    clearPhaseTimers();

    setResult(res);
    setPhase(res.ok ? 'done' : 'error');
    if (res.ok) {
      onCompleteRef.current?.(res);
    }

    window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>('[data-tv-id="quick-opt-close-btn"]');
      if (target) {
        target.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      }
    });
  }, [clearPhaseTimers]);

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true;
      previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    }
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Immediately pull focus into the modal so TvFocusCursor never lingers behind it during optimization
    window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>('[data-tv-id="quick-opt-close-btn"]');
      if (target) {
        target.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      }
    });

    void runOptimization();

    return () => {
      activeRunIdRef.current++;
      clearPhaseTimers();
      document.body.style.overflow = prevOverflow;
      const restore = previouslyFocusedRef.current;
      if (restore && restore.isConnected) {
        window.requestAnimationFrame(() => {
          restore.focus({ preventScroll: true });
          window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
        });
      }
    };
  }, [clearPhaseTimers, runOptimization]);

  const isRunning = phase === 'scanning' || phase === 'stopping' || phase === 'cleaning';
  const currentStepIndex = isRunning ? PHASE_STEPS.findIndex((s) => s.id === phase) : 3;
  const progressPct =
    phase === 'scanning' ? 28 : phase === 'stopping' ? 62 : phase === 'cleaning' ? 88 : 100;

  const ramBeforePct = result ? Math.round(((result.ramTotalMb - result.ramBeforeAvailMb) / result.ramTotalMb) * 100) : 0;
  const ramAfterPct = result ? Math.round(((result.ramTotalMb - result.ramAfterAvailMb) / result.ramTotalMb) * 100) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-opt-title"
      data-testid="quick-optimize-modal"
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6 bg-[#040508]/88"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isRunning) onClose();
      }}
    >
      <div className="marse-modal-enter marse-vision-modal relative w-full max-w-[680px] max-h-[88vh] flex flex-col rounded-[28px] overflow-hidden">
        {/* Specular top edge sheen */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 sm:px-8 pt-6 pb-4 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={`w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0 border ${
                phase === 'done'
                  ? 'bg-emerald-400/16 border-emerald-300/35 text-emerald-300'
                  : phase === 'error'
                    ? 'bg-amber-400/16 border-amber-300/35 text-amber-300'
                    : 'bg-sky-400/15 border-sky-300/30 text-sky-200'
              }`}
            >
              {phase === 'done' ? (
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              ) : phase === 'error' ? (
                <ShieldAlert className="w-6 h-6" aria-hidden="true" />
              ) : (
                <Zap className="w-6 h-6" aria-hidden="true" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="quick-opt-title"
                className="font-display text-2xl sm:text-[26px] font-medium tracking-[-0.025em] text-white truncate"
              >
                {isRunning
                  ? 'Optimalizujem televízor…'
                  : phase === 'error'
                    ? 'Optimalizácia sa nedokončila'
                    : 'Televízor je optimalizovaný'}
              </h2>
              <p className="text-xs sm:text-sm text-zinc-400 mt-0.5 truncate">
                {isRunning
                  ? PHASE_STEPS[currentStepIndex]?.label
                  : result?.adbUsed
                    ? result.isPreview
                      ? 'Ukážka výsledku · na TV prebieha cez lokálne ADB'
                      : 'Hĺbková ADB optimalizácia · overené priamo zo systému'
                    : 'Základné čistenie bez ADB · pripojte ADB v Údržbe pre hĺbkový zásah'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-tv-id="quick-opt-x-btn"
            disabled={isRunning}
            onClick={onClose}
            aria-label="Zavrieť výsledok optimalizácie"
            className="tv-focusable w-10 h-10 rounded-full inline-flex items-center justify-center bg-white/[0.07] hover:bg-white/[0.15] border border-white/[0.12] text-zinc-300 hover:text-white disabled:opacity-35 shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div
          data-tv-scroll-container="true"
          className="flex-1 min-h-0 overflow-y-auto px-6 sm:px-8 pb-6 space-y-5"
        >
          {isRunning && (
            <div className="py-5 space-y-4">
              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-sky-300 via-white to-emerald-300 transition-[width] duration-500 ease-out"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="space-y-3">
                {PHASE_STEPS.map((step, idx) => {
                  const done = idx < currentStepIndex;
                  const active = idx === currentStepIndex;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-3.5 px-4 py-3.5 rounded-[18px] border transition-colors duration-300 ${
                        active
                          ? 'bg-white/[0.08] border-white/[0.20] text-white'
                          : done
                            ? 'bg-emerald-400/[0.09] border-emerald-300/22 text-emerald-200'
                            : 'bg-white/[0.025] border-white/[0.06] text-zinc-500'
                      }`}
                    >
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium shrink-0 ${
                          done
                            ? 'bg-emerald-400 text-zinc-950'
                            : active
                              ? 'bg-white text-zinc-950'
                              : 'bg-white/[0.08] text-zinc-500'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        ) : active ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          idx + 1
                        )}
                      </span>
                      <span className="text-sm font-medium">{step.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {phase === 'error' && result && (
            <div className="p-5 rounded-[20px] bg-amber-500/12 border border-amber-400/25 text-sm text-amber-100 leading-relaxed">
              {result.error || result.summary}
            </div>
          )}

          {phase === 'done' && result && (
            <>
              {/* Before → After proof cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="marse-liquid-inset rounded-[22px] p-5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Voľná pamäť RAM</span>
                    <Cpu className="w-4 h-4 text-zinc-400" aria-hidden="true" />
                  </div>
                  <div className="flex items-baseline gap-2.5 tabular-nums">
                    <span className="font-mono text-sm text-zinc-400">
                      {result.ramBeforeAvailMb} MB
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">→</span>
                    <span className="font-display text-[28px] leading-none font-medium text-white">
                      {result.ramAfterAvailMb} MB
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-sky-300 to-emerald-300 transition-all duration-500"
                      style={{ width: `${Math.max(6, Math.min(100, ramAfterPct))}%` }}
                    />
                  </div>
                  <p className="text-xs font-medium text-emerald-300 tabular-nums">
                    {result.freedRamMb > 0
                      ? `+${result.freedRamMb} MB uvoľnenej RAM · ${ramBeforePct} % → ${ramAfterPct} % záťaž`
                      : `Záťaž RAM ${ramAfterPct} % · systém je v ideálnom stave`}
                  </p>
                </div>

                <div className="marse-liquid-inset rounded-[22px] p-5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>Voľné úložisko</span>
                    <HardDrive className="w-4 h-4 text-zinc-400" aria-hidden="true" />
                  </div>
                  <div className="flex items-baseline gap-2.5 tabular-nums">
                    <span className="font-mono text-sm text-zinc-400">
                      {formatBytesSk(result.storageBeforeFreeBytes)}
                    </span>
                    <span className="text-zinc-600" aria-hidden="true">→</span>
                    <span className="font-display text-[28px] leading-none font-medium text-white">
                      {formatBytesSk(result.storageAfterFreeBytes)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-white/70 to-emerald-300 transition-all duration-500"
                      style={{
                        width: `${Math.max(
                          6,
                          Math.min(
                            100,
                            Math.round((result.storageAfterFreeBytes / result.storageTotalBytes) * 100)
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <p className="text-xs font-medium text-emerald-300 tabular-nums">
                    {result.freedBytes > 0
                      ? `+${formatBytesSk(result.freedBytes)} vyčistených dát`
                      : 'Úložisko je už kompletne čisté'}
                  </p>
                </div>
              </div>

              {/* Itemized breakdown */}
              <div className="marse-liquid-inset rounded-[22px] divide-y divide-white/[0.07] overflow-hidden">
                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Zap className="w-4 h-4 text-sky-300 shrink-0" aria-hidden="true" />
                    <span className="text-sm text-zinc-100 truncate">Ukončené procesy na pozadí</span>
                  </div>
                  <span className="font-mono text-sm font-medium text-white tabular-nums shrink-0">
                    {result.killedBgCount} {result.killedBgCount === 1 ? 'appka' : result.killedBgCount >= 2 && result.killedBgCount <= 4 ? 'appky' : 'appiek'}
                  </span>
                </div>

                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Sparkles className="w-4 h-4 text-zinc-300 shrink-0" aria-hidden="true" />
                    <span className="text-sm text-zinc-100 truncate">Cache aplikácií a systému</span>
                  </div>
                  <span className="font-mono text-sm font-medium text-white tabular-nums shrink-0">
                    {formatBytesSk(result.freedCacheBytes)}
                  </span>
                </div>

                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <FolderX className="w-4 h-4 text-zinc-300 shrink-0" aria-hidden="true" />
                    <span className="text-sm text-zinc-100 truncate">
                      Priečinok Download
                      {result.adbUsed && (
                        <span className="text-zinc-400">
                          {result.remainingDownloadCount === 0
                            ? ' · zostáva 0'
                            : ` · zostáva ${result.remainingDownloadCount}`}
                        </span>
                      )}
                    </span>
                  </div>
                  <span className="font-mono text-sm font-medium text-white tabular-nums shrink-0">
                    {formatBytesSk(result.freedDownloadBytes)}
                    {result.deletedDownloads > 0 ? ` · ${result.deletedDownloads} ks` : ''}
                  </span>
                </div>

                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PackageX className="w-4 h-4 text-zinc-300 shrink-0" aria-hidden="true" />
                    <span className="text-sm text-zinc-100 truncate">Staré APK inštalátory</span>
                  </div>
                  <span className="font-mono text-sm font-medium text-white tabular-nums shrink-0">
                    {formatBytesSk(result.freedApkBytes)}
                    {result.deletedApkCount > 0 ? ` · ${result.deletedApkCount} ks` : ''}
                  </span>
                </div>

                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <Trash2 className="w-4 h-4 text-zinc-300 shrink-0" aria-hidden="true" />
                    <span className="text-sm text-zinc-100 truncate">Miniatúry a dočasný odpad</span>
                  </div>
                  <span className="font-mono text-sm font-medium text-white tabular-nums shrink-0">
                    {formatBytesSk(result.freedJunkBytes)}
                    {result.deletedJunkCount > 0 ? ` · ${result.deletedJunkCount} ks` : ''}
                  </span>
                </div>
              </div>

              {/* Expandable proof details */}
              <div className="flex flex-wrap items-center gap-2">
                {result.stoppedApps.length > 0 && (
                  <button
                    type="button"
                    data-tv-id="quick-opt-apps-toggle"
                    onClick={() => setShowApps((v) => !v)}
                    className="tv-focusable inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-zinc-200 whitespace-nowrap"
                  >
                    <span>Zastavené aplikácie ({result.stoppedApps.length})</span>
                    {showApps ? (
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}

                {result.verificationLog.length > 0 && (
                  <button
                    type="button"
                    data-tv-id="quick-opt-log-toggle"
                    onClick={() => setShowLog((v) => !v)}
                    className="tv-focusable inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-full bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.10] text-zinc-200 whitespace-nowrap"
                  >
                    <span>Záznam overenia</span>
                    {showLog ? (
                      <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                  </button>
                )}
              </div>

              {showApps && result.stoppedApps.length > 0 && (
                <div className="marse-liquid-inset rounded-[18px] p-4 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                  {result.stoppedApps.map((app) => (
                    <div
                      key={app.packageId}
                      className="flex items-center justify-between gap-2 text-xs py-1 border-b border-white/[0.05] last:border-b-0"
                    >
                      <span className="text-zinc-100 font-medium truncate">{app.name}</span>
                      <span className="font-mono text-zinc-400 tabular-nums shrink-0">
                        {app.ramMb > 0 ? `${app.ramMb} MB` : 'zastavené'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {showLog && result.verificationLog.length > 0 && (
                <ul className="marse-liquid-inset rounded-[18px] p-4 space-y-1.5">
                  {result.verificationLog.map((line, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-zinc-300 leading-relaxed">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-6 sm:px-8 py-4 border-t border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <button
            type="button"
            data-tv-id="quick-opt-rerun-btn"
            disabled={isRunning}
            onClick={() => void runOptimization()}
            className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-100 disabled:opacity-40 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Spustiť znova</span>
          </button>

          <button
            type="button"
            data-tv-id="quick-opt-close-btn"
            onClick={onClose}
            className="tv-focusable px-6 py-2.5 text-xs sm:text-sm font-semibold rounded-full bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap"
          >
            {isRunning ? 'Skryť' : 'Hotovo'}
          </button>
        </div>
      </div>
    </div>
  );
}
