import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Battery,
  BatteryCharging,
  Briefcase,
  Calculator,
  Camera,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Flashlight,
  Grid2x2,
  Home,
  LayoutGrid,
  List,
  MessageSquare,
  Pause,
  Pencil,
  Phone,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  StickyNote,
  Timer,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {
  BatteryStatus,
  getNativeBatteryStatus,
  getNativeBridge,
  openExternalUrl,
  triggerHapticTick,
} from '../../logic/androidBridge';
import { getIconShapeRadiusClass } from '../../logic/backup';
import { getSuggestedApps } from '../../logic/frecency';
import { buildWebSearchUrl, evaluateSpotlightMath } from '../../logic/spotlight';
import { getDisplaySubtitle } from '../../logic/systemTools';
import { readLauncherMemory } from '../../logic/tvPerformance';
import { ReleaseInfo } from '../../logic/updater';
import { getNextWeatherCityId, LiveWeatherSnapshot } from '../../logic/weather';
import {
  AppItem,
  LauncherSettings,
  LauncherState,
  NoteEntry,
  PhoneLayoutMode,
} from '../../types/launcher';
import { AppBrandIcon } from '../AppBrandIcon';
import { AppearanceView } from '../AppearanceView';
import { WeatherGlyph } from '../WeatherGlyph';
import { PhoneAppDrawer } from './PhoneAppDrawer';

export type PhoneView = 'home' | 'drawer' | 'settings';

interface PhoneShellProps {
  allApps: AppItem[];
  favoriteApps: AppItem[];
  favoriteAppIds: string[];
  recentApps: AppItem[];
  launchHistory?: Record<string, number[]>;
  notes: NoteEntry[];
  settings: LauncherSettings;
  fullState?: LauncherState;
  focusMinutesToday?: number;
  nativeDeviceType: 'tv' | 'phone' | null;
  availableRelease: ReleaseInfo | null;
  onReleaseDetected: (release: ReleaseInfo | null) => void;
  now: Date;
  liveWeather: LiveWeatherSnapshot;
  timeString: string;
  dateString: string;
  greeting: string;
  activeView: PhoneView;
  onChangeView: (view: PhoneView) => void;
  onLaunchApp: (app: AppItem) => void;
  onToggleFavorite: (appId: string) => void;
  onToggleHiddenApp?: (appId: string) => void;
  onSavePrivacyPin?: (pin: string) => void;
  onImportState?: (nextState: LauncherState) => void;
  onCompleteFocusMinutes?: (minutes: number) => void;
  onOpenAmbientClock?: () => void;
  onMoveFavorite: (appId: string, direction: 'up' | 'down') => void;
  onRemoveFavorite: (appId: string) => void;
  onDeleteCustomApp: (appId: string) => void;
  onOpenCustomApp: () => void;
  onAddNote: (text: string) => { ok: true } | { ok: false; error: string };
  onToggleNote: (noteId: string) => void;
  onDeleteNote: (noteId: string) => void;
  onUpdateSettings: (patch: Partial<LauncherSettings>) => void;
  onToggleSeniorMode: (enabled: boolean) => void;
  onResetAll: () => void;
  onOpenQuickOptimize?: () => void;
}

const FOCUS_PRESETS_MIN = [15, 25, 45];

function formatCountdown(totalSec: number): string {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function PhoneShell({
  allApps,
  favoriteApps,
  favoriteAppIds,
  recentApps,
  launchHistory,
  notes,
  settings,
  fullState,
  focusMinutesToday = 0,
  nativeDeviceType,
  availableRelease,
  onReleaseDetected,
  liveWeather,
  timeString,
  dateString,
  greeting,
  activeView,
  onChangeView,
  onLaunchApp,
  onToggleFavorite,
  onToggleHiddenApp,
  onSavePrivacyPin,
  onImportState,
  onCompleteFocusMinutes,
  onOpenAmbientClock,
  onMoveFavorite,
  onRemoveFavorite,
  onDeleteCustomApp,
  onOpenCustomApp,
  onAddNote,
  onToggleNote,
  onDeleteNote,
  onUpdateSettings,
  onToggleSeniorMode,
  onResetAll,
  onOpenQuickOptimize,
  now,
}: PhoneShellProps) {
  const [editMode, setEditMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [openTool, setOpenTool] = useState<'focus' | 'notes' | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [mathCopied, setMathCopied] = useState(false);

  const [focusMinutes, setFocusMinutes] = useState(25);
  const [focusRemainingSec, setFocusRemainingSec] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const touchGestureRef = useRef<{
    startX: number;
    startY: number;
    startScrollY: number;
    active: boolean;
  }>({ startX: 0, startY: 0, startScrollY: 0, active: false });

  const [ramPercent, setRamPercent] = useState<number | null>(() => {
    const memory = readLauncherMemory();
    return memory ? Math.max(0, Math.min(100, Math.round((1 - memory.availRamMb / memory.totalRamMb) * 100))) : null;
  });

  const [battery, setBattery] = useState<BatteryStatus>(() => {
    return getNativeBatteryStatus() ?? { level: 86, isCharging: false };
  });

  useEffect(() => {
    const refreshStatus = () => {
      const next = getNativeBatteryStatus();
      if (next) setBattery(next);
      if (document.visibilityState !== 'visible') return;
      const memory = readLauncherMemory();
      if (memory) setRamPercent(Math.max(0, Math.min(100, Math.round((1 - memory.availRamMb / memory.totalRamMb) * 100))));
    };
    const id = window.setInterval(refreshStatus, 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusRemainingSec((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          onCompleteFocusMinutes?.(focusMinutes);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusMinutes, focusRunning, onCompleteFocusMinutes]);

  const iconRadiusMd = getIconShapeRadiusClass(settings.iconShape, 'md');
  const showLabels = settings.showIconLabels !== false;
  const hiddenSet = useMemo(() => new Set(fullState?.hiddenAppIds ?? []), [fullState?.hiddenAppIds]);

  const cycleWeatherCity = () => {
    triggerHapticTick();
    onUpdateSettings({
      phoneWeatherCityId: getNextWeatherCityId(settings.phoneWeatherCityId),
    });
  };

  const handleToggleFlashlight = () => {
    triggerHapticTick();
    const bridge = getNativeBridge();
    if (bridge && typeof bridge.toggleFlashlight === 'function') {
      try {
        const result = bridge.toggleFlashlight();
        setTorchOn(Boolean(result));
        return;
      } catch {
        // Fallback to local state toggle if camera flash unavailable
      }
    }
    setTorchOn((v) => !v);
  };

  const handleDockLaunch = (kind: 'dialer' | 'messages' | 'camera') => {
    triggerHapticTick();
    const bridge = getNativeBridge();
    if (bridge) {
      if (kind === 'dialer' && bridge.openDialer?.()) return;
      if (kind === 'messages' && bridge.openMessages?.()) return;
      if (kind === 'camera' && bridge.openCamera?.()) return;
    }

    const fallbackId =
      kind === 'dialer'
        ? 'phone-dialer'
        : kind === 'messages'
          ? 'phone-messages'
          : 'phone-camera';
    const match =
      allApps.find((a) => a.id === fallbackId) ??
      allApps.find((a) =>
        kind === 'dialer'
          ? a.packageId.includes('dialer') || a.name.toLowerCase().includes('telef')
          : kind === 'messages'
            ? a.packageId.includes('messag') || a.name.toLowerCase().includes('správ')
            : a.packageId.includes('camera') || a.name.toLowerCase().includes('foto')
      );
    if (match) {
      onLaunchApp(match);
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return allApps
      .filter(
        (app) =>
          !hiddenSet.has(app.id) &&
          (app.name.toLowerCase().includes(q) ||
            app.subtitle.toLowerCase().includes(q) ||
            app.packageId.toLowerCase().includes(q))
      )
      .slice(0, 8);
  }, [allApps, hiddenSet, searchQuery]);

  const mathResult = useMemo(() => evaluateSpotlightMath(searchQuery), [searchQuery]);
  const webSearchUrl = useMemo(
    () => (searchQuery.trim().length > 0 ? buildWebSearchUrl(searchQuery) : ''),
    [searchQuery]
  );

  const smartSuggestions = useMemo(() => {
    const visible = allApps.filter((a) => !hiddenSet.has(a.id));
    return getSuggestedApps(
      visible,
      launchHistory,
      recentApps.map((r) => r.id),
      4,
      now.getTime()
    );
  }, [allApps, hiddenSet, launchHistory, now, recentApps]);

  const handleCopyMath = async () => {
    if (!mathResult) return;
    triggerHapticTick();
    try {
      await navigator.clipboard.writeText(mathResult.formatted);
      setMathCopied(true);
      window.setTimeout(() => setMathCopied(false), 1600);
    } catch {
      // Clipboard may be unavailable inside restricted webviews
    }
  };

  const handleAddNoteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAddNote(noteDraft);
    if (!res.ok) {
      setNoteError(res.error);
      return;
    }
    setNoteDraft('');
    setNoteError(null);
  };

  const selectFocusMinutes = (mins: number) => {
    setFocusRunning(false);
    setFocusMinutes(mins);
    setFocusRemainingSec(mins * 60);
  };

  const activeNotesCount = notes.filter((n) => !n.done).length;
  const seniorMode = settings.seniorMode;
  const phoneLayout: PhoneLayoutMode = settings.phoneLayout;
  const isNight = now.getHours() >= 19 || now.getHours() < 6;

  const handleHomeTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (editMode || e.touches.length !== 1) {
      touchGestureRef.current.active = false;
      return;
    }
    const target = e.target as HTMLElement | null;
    if (target?.closest('input, textarea, select, [data-no-gesture="true"]')) {
      touchGestureRef.current.active = false;
      return;
    }
    const touch = e.touches[0];
    touchGestureRef.current = {
      startX: touch.clientX,
      startY: touch.clientY,
      startScrollY: window.scrollY,
      active: true,
    };
  };

  const handleHomeTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = touchGestureRef.current;
    touchGestureRef.current.active = false;
    if (!start.active || e.changedTouches.length !== 1) return;
    const touch = e.changedTouches[0];
    const dx = touch.clientX - start.startX;
    const dy = touch.clientY - start.startY;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);
    if (absY < 75 || absY < absX * 1.45) return;

    if (dy < 0) {
      // Swipe UP opens the full App Drawer (classic flagship launcher gesture)
      triggerHapticTick();
      onChangeView('drawer');
    } else if (start.startScrollY <= 8) {
      // Swipe DOWN at top focuses Spotlight Search immediately
      triggerHapticTick();
      searchInputRef.current?.focus();
    }
  };

  return (
    <div className="nova-phone-shell relative z-10 flex-1 flex flex-col min-h-screen">
      {/* HOME VIEW — Marse OS Mobile v3.0 Liquid Glass */}
      {activeView === 'home' && (
        <main
          onTouchStart={handleHomeTouchStart}
          onTouchEnd={handleHomeTouchEnd}
          className="nova-phone-home marse-view-enter flex-1 w-full max-w-xl mx-auto px-4 pt-safe-header pb-safe-page flex flex-col gap-4"
        >
          {/* Top Zone: Minimal Frosted Status Bar + Sculptural iOS 26 Clock */}
          <div className="space-y-5">
            <header className="nova-phone-header flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="nova-phone-brand whitespace-nowrap shrink-0">
                  <span className="nova-phone-logo" aria-hidden="true">M</span>
                  <span>
                    <strong>MARSE</strong>
                    <small>OS</small>
                  </span>
                </span>
                <span
                  aria-label={`Batéria ${battery.level} percent${battery.isCharging ? ', nabíja sa' : ''}`}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/35 border border-white/[0.14] text-[11px] font-medium text-zinc-100 tabular-nums shrink-0"
                >
                  {battery.isCharging ? (
                    <BatteryCharging className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Battery className="w-3.5 h-3.5 text-zinc-300" aria-hidden="true" />
                  )}
                  <span>{battery.level} %</span>
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onOpenQuickOptimize && (
                  <button
                    type="button"
                    onClick={onOpenQuickOptimize}
                    aria-label="Zrýchliť a vyčistiť zariadenie"
                    className="marse-surface min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-full text-xs font-medium text-white active:scale-95 transition-transform whitespace-nowrap"
                  >
                    <span
                      aria-hidden="true"
                      className={`w-1.5 h-1.5 rounded-full ${
                        (ramPercent ?? 0) >= 82
                          ? 'bg-rose-400'
                          : (ramPercent ?? 0) >= 65
                            ? 'bg-amber-300'
                            : 'bg-emerald-400'
                      }`}
                    />
                    <Zap className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    <span className="tabular-nums">{ramPercent === null ? 'RAM –' : ramPercent + ' %'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    triggerHapticTick();
                    setEditMode((v) => !v);
                  }}
                  aria-pressed={editMode}
                  aria-label={editMode ? 'Ukončiť úpravy plochy' : 'Upraviť plochu telefónu'}
                  className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full active:scale-95 transition-all ${
                    editMode
                      ? 'bg-white text-zinc-950'
                      : 'marse-surface text-zinc-200'
                  }`}
                >
                  {editMode ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditMode(false);
                    onChangeView('settings');
                  }}
                  aria-label="Nastavenia Marse OS"
                  className="marse-surface min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full text-zinc-200 active:scale-95 transition-transform"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Open Frameless Luminous Clock + Sculpted Weather & Focus Ring Glass Card */}
            {settings.showClockHero && (
              <section aria-label="Čas a počasie" className="nova-phone-stage space-y-3 pt-1">
                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    {onOpenAmbientClock ? (
                      <button
                        type="button"
                        onClick={onOpenAmbientClock}
                        aria-label={`Otvoriť nočné hodiny, aktuálny čas ${timeString}`}
                        className="text-left active:opacity-80 transition-opacity"
                      >
                        <h1 className="marse-clock-luminous font-display text-[72px] sm:text-[80px] font-medium tracking-[-0.055em] text-white tabular-nums leading-[0.86]">
                          {timeString}
                        </h1>
                      </button>
                    ) : (
                      <h1 className="marse-clock-luminous font-display text-[72px] sm:text-[80px] font-medium tracking-[-0.055em] text-white tabular-nums leading-[0.86]">
                        {timeString}
                      </h1>
                    )}
                    <p className="text-[13.5px] text-zinc-100/90 mt-2.5 truncate">
                      <span>{greeting}</span>
                      <span aria-hidden="true" className="mx-1.5 text-zinc-400">·</span>
                      <span>{dateString}</span>
                    </p>
                  </div>

                  {/* Interactive Focus Goal / Live Countdown SVG Ring */}
                  <button
                    type="button"
                    onClick={() => setOpenTool((prev) => (prev === 'focus' ? null : 'focus'))}
                    aria-label={
                      focusRunning
                        ? `Aktívne sústredenie ${formatCountdown(focusRemainingSec)}`
                        : `Dnes sústredené ${focusMinutesToday} minút, otvoriť časovač sústredenia`
                    }
                    className="marse-surface shrink-0 w-[68px] h-[68px] rounded-[22px] flex flex-col items-center justify-center relative active:scale-95 transition-transform"
                  >
                    <svg viewBox="0 0 48 48" className="w-[52px] h-[52px] -rotate-90" aria-hidden="true">
                      <circle
                        cx="24"
                        cy="24"
                        r="19"
                        fill="none"
                        stroke="rgba(255,255,255,0.14)"
                        strokeWidth="3"
                      />
                      <circle
                        cx="24"
                        cy="24"
                        r="19"
                        fill="none"
                        stroke={focusRunning ? 'var(--marse-accent, #f5dfb8)' : 'var(--marse-accent, #7dd3fc)'}
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeDasharray={119.38}
                        strokeDashoffset={
                          119.38 *
                          (1 -
                            (focusRunning
                              ? Math.max(0.03, focusRemainingSec / Math.max(1, focusMinutes * 60))
                              : Math.max(0.06, Math.min(1, focusMinutesToday / 60))))
                        }
                      />
                    </svg>
                    <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
                      <span className="text-[11px] font-mono font-semibold text-white tabular-nums">
                        {focusRunning ? `${Math.ceil(focusRemainingSec / 60)}m` : `${focusMinutesToday}m`}
                      </span>
                    </span>
                  </button>
                </div>

                {/* Sculpted Frosted Weather + 3-Day Horizon Card */}
                <button
                  type="button"
                  onClick={cycleWeatherCity}
                  aria-label={`Počasie ${liveWeather.name} ${liveWeather.tempC} stupňov, klepnutím zmeníte mesto`}
                  className="marse-surface relative overflow-hidden w-full p-4 rounded-[24px] flex flex-col gap-3 text-left active:scale-[0.985] transition-transform"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-white/38 to-transparent"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <WeatherGlyph code={liveWeather.weatherCode} size="md" isNight={isNight} />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{liveWeather.name}</p>
                        <p className="text-xs text-zinc-300/85 truncate">{liveWeather.condition}</p>
                      </div>
                    </div>
                    <span className="font-display text-[36px] font-medium leading-none text-white tabular-nums tracking-[-0.035em] shrink-0">
                      {liveWeather.tempC}°
                    </span>
                  </div>

                  {liveWeather.dailyForecast.length > 0 && (
                    <div className="pt-2.5 border-t border-white/[0.11] flex items-center justify-between gap-2">
                      {liveWeather.dailyForecast.slice(0, 3).map((day) => (
                        <span
                          key={day.date}
                          className="inline-flex items-center gap-1.5 text-xs"
                        >
                          <span className="text-zinc-300/85 font-medium">{day.dayLabel}</span>
                          <WeatherGlyph code={day.weatherCode} size="sm" />
                          <span className="tabular-nums text-white font-semibold">
                            {day.maxTempC}°
                          </span>
                          <span className="tabular-nums text-zinc-400">
                            {day.minTempC}°
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </button>

                {availableRelease && (
                  <div className="pt-0.5">
                    <button
                      type="button"
                      onClick={() => onChangeView('settings')}
                      className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-semibold active:scale-95 transition-transform"
                    >
                      <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Nová aktualizácia v{availableRelease.version}</span>
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Sculpted Liquid Glass Quick Action Tiles */}
            <section aria-label="Rýchle nástroje telefónu" className="space-y-3">
              <div className="grid grid-cols-4 gap-2.5">
                <button
                  type="button"
                  onClick={handleToggleFlashlight}
                  aria-pressed={torchOn}
                  className={`min-h-[64px] px-1.5 py-2 rounded-[20px] flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 ${
                    torchOn
                      ? 'bg-amber-200 text-zinc-950 border border-amber-100'
                      : 'marse-surface text-zinc-100'
                  }`}
                >
                  <Flashlight className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    {torchOn ? 'Svieti' : 'Svietidlo'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHapticTick();
                    setOpenTool((prev) => (prev === 'focus' ? null : 'focus'));
                  }}
                  aria-expanded={openTool === 'focus'}
                  className={`relative min-h-[64px] px-1.5 py-2 rounded-[20px] flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 ${
                    openTool === 'focus' || focusRunning
                      ? 'bg-white text-zinc-950 border border-white'
                      : 'marse-surface text-zinc-100'
                  }`}
                >
                  <Timer className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap tabular-nums">
                    {focusRunning ? formatCountdown(focusRemainingSec) : 'Sústred.'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHapticTick();
                    setOpenTool((prev) => (prev === 'notes' ? null : 'notes'));
                  }}
                  aria-expanded={openTool === 'notes'}
                  className={`relative min-h-[64px] px-1.5 py-2 rounded-[20px] flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 ${
                    openTool === 'notes'
                      ? 'bg-white text-zinc-950 border border-white'
                      : 'marse-surface text-zinc-100'
                  }`}
                >
                  {activeNotesCount > 0 && openTool !== 'notes' && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2.5 w-2 h-2 rounded-full bg-sky-400"
                    />
                  )}
                  <StickyNote className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap tabular-nums">
                    Poznámky
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={seniorMode}
                  onClick={() => {
                    triggerHapticTick();
                    onToggleSeniorMode(!seniorMode);
                  }}
                  className={`min-h-[64px] px-1.5 py-2 rounded-[20px] flex flex-col items-center justify-center gap-1.5 transition-all active:scale-95 ${
                    seniorMode
                      ? 'bg-white text-zinc-950 border border-white'
                      : 'marse-surface text-zinc-100'
                  }`}
                >
                  <Eye className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    Prehľadný
                  </span>
                </button>
              </div>

              {/* Expandable Focus Timer Drawer */}
              {openTool === 'focus' && (
                <div className="marse-modal-enter marse-surface relative overflow-hidden p-4 rounded-[24px] space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-white">Režim sústredenia</p>
                      <p className="text-xs text-zinc-400 tabular-nums">
                        {focusMinutesToday > 0
                          ? `Dnes sústredené: ${focusMinutesToday} min`
                          : 'Pokojný časovač bez vyrušovania'}
                      </p>
                    </div>
                    <span className="font-display text-2xl font-medium text-white tabular-nums">
                      {formatCountdown(focusRemainingSec)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      {FOCUS_PRESETS_MIN.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => selectFocusMinutes(m)}
                          className={`min-h-[38px] px-3 rounded-full text-xs font-medium tabular-nums transition-all active:scale-95 ${
                            focusMinutes === m
                              ? 'bg-white text-zinc-950 font-semibold'
                              : 'bg-white/[0.07] text-zinc-300'
                          }`}
                        >
                          {m} min
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          if (focusRemainingSec === 0) {
                            setFocusRemainingSec(focusMinutes * 60);
                          }
                          setFocusRunning((r) => !r);
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-white text-zinc-950 text-xs font-semibold active:scale-95 transition-transform"
                      >
                        {focusRunning ? (
                          <>
                            <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pozastaviť</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Spustiť</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        aria-label="Resetovať časovač sústredenia"
                        onClick={() => {
                          setFocusRunning(false);
                          setFocusRemainingSec(focusMinutes * 60);
                        }}
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-full bg-white/[0.09] text-zinc-200 active:scale-95 transition-transform"
                      >
                        <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Expandable Quick Phone Notes Drawer */}
              {openTool === 'notes' && (
                <div className="marse-modal-enter marse-surface relative overflow-hidden p-4 rounded-[24px] space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium text-white">Rýchle poznámky</p>
                    <span className="text-xs text-zinc-400 tabular-nums">
                      {activeNotesCount} nesplnených
                    </span>
                  </div>

                  <form onSubmit={handleAddNoteSubmit} className="flex gap-2">
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => {
                        setNoteDraft(e.target.value);
                        if (noteError) setNoteError(null);
                      }}
                      aria-label="Nová rýchla poznámka"
                      placeholder="Zapísať úlohu alebo nápad..."
                      className="flex-1 min-w-0 min-h-[42px] px-4 rounded-full bg-white/[0.06] border border-white/[0.11] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
                    />
                    <button
                      type="submit"
                      className="min-h-[42px] px-4 rounded-full bg-white text-zinc-950 text-xs font-semibold active:scale-95 transition-transform whitespace-nowrap shrink-0"
                    >
                      Pridať
                    </button>
                  </form>

                  {noteError && (
                    <p role="alert" className="text-xs text-red-300">
                      {noteError}
                    </p>
                  )}

                  {notes.length === 0 ? (
                    <p className="text-xs text-zinc-400 py-1.5">
                      Zatiaľ žiadne poznámky. Pridajte prvú vyššie.
                    </p>
                  ) : (
                    <ul className="divide-y divide-white/[0.06]">
                      {notes.map((note) => (
                        <li key={note.id} className="flex items-center gap-2 py-1">
                          <button
                            type="button"
                            onClick={() => onToggleNote(note.id)}
                            aria-pressed={note.done}
                            className="flex-1 min-w-0 min-h-[42px] flex items-center gap-2.5 text-left"
                          >
                            <span
                              className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 ${
                                note.done
                                  ? 'bg-white border-white text-zinc-950'
                                  : 'border-white/25 text-transparent'
                              }`}
                            >
                              <Check className="w-3 h-3" aria-hidden="true" />
                            </span>
                            <span
                              className={`text-sm truncate ${
                                note.done ? 'line-through text-zinc-500' : 'text-zinc-100'
                              }`}
                            >
                              {note.text}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteNote(note.id)}
                            aria-label={`Odstrániť poznámku ${note.text}`}
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-zinc-500 hover:text-red-300 shrink-0"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </div>

          {/* Middle & Lower Thumb Zone: Open Frameless Favorites + Recent Icons + Spotlight Search */}
          <div className="flex-1 flex flex-col gap-5">
            {searchQuery.trim().length > 0 ? (
              <section aria-label="Výsledky vyhľadávania aplikácií" className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-medium text-zinc-300">
                    Výsledky · {searchResults.length}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-[34px] px-2 text-xs text-zinc-300 hover:text-white"
                  >
                    Zrušiť
                  </button>
                </div>

                {mathResult && (
                  <button
                    type="button"
                    onClick={handleCopyMath}
                    className="marse-surface w-full p-4 rounded-[22px] flex items-center justify-between gap-3 text-left border border-white/20 active:scale-[0.985] transition-transform"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 border border-white/20"
                        style={{
                          background: 'var(--marse-accent-soft, rgba(245, 223, 184, 0.24))',
                          color: 'var(--marse-accent, #f5dfb8)',
                        }}
                      >
                        <Calculator className="w-4 h-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] text-zinc-400 truncate">
                          {mathResult.expression} =
                        </p>
                        <p className="font-display text-2xl font-medium text-white tabular-nums leading-tight">
                          {mathResult.formatted}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300 shrink-0">
                      {mathCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                          <span className="text-emerald-300">Skopírované</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Kopírovať</span>
                        </>
                      )}
                    </span>
                  </button>
                )}

                {searchResults.length === 0 ? (
                  !mathResult && (
                    <p className="marse-surface p-4 rounded-[22px] text-sm text-zinc-400">
                      Žiadna aplikácia nezodpovedá výrazu „{searchQuery}“.
                    </p>
                  )
                ) : (
                  <div className="marse-surface rounded-[24px] divide-y divide-white/[0.06] overflow-hidden">
                    {searchResults.map((app, idx) => {
                      const cleanSubtitle = getDisplaySubtitle(app.subtitle);
                      return (
                        <button
                          key={app.id}
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            onLaunchApp(app);
                          }}
                          className={`w-full min-h-[58px] px-4 py-2 flex items-center gap-3.5 text-left transition-colors ${
                            idx === 0 ? 'bg-white/[0.07]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <span className="relative shrink-0">
                            <span
                              className={`w-10 h-10 rounded-[13px] flex items-center justify-center border border-white/[0.14] overflow-hidden ${
                                app.isPaused ? 'opacity-55 grayscale' : ''
                              }`}
                              style={{ backgroundColor: app.surfaceHex }}
                            >
                              <AppBrandIcon
                                icon={app.icon}
                                accentHex={app.accentHex}
                                iconDataUrl={app.iconDataUrl}
                                size="sm"
                              />
                            </span>
                            {app.isWorkProfile && (
                              <span
                                aria-hidden="true"
                                className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center border border-[#0b0e15] ${
                                  app.isPaused
                                    ? 'bg-zinc-600 text-zinc-200'
                                    : 'bg-sky-500 text-white'
                                }`}
                              >
                                <Briefcase className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-white truncate">
                              {app.name}
                            </span>
                            {cleanSubtitle && (
                              <span className="block text-xs text-zinc-400 truncate">
                                {cleanSubtitle}
                              </span>
                            )}
                          </span>
                          <ChevronRight className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {webSearchUrl && !mathResult && (
                  <a
                    href={webSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      triggerHapticTick();
                      if (openExternalUrl(webSearchUrl)) {
                        e.preventDefault();
                        setSearchQuery('');
                      }
                    }}
                    className="marse-surface w-full min-h-[48px] px-4 rounded-[20px] flex items-center justify-between gap-3 text-sm text-zinc-200 hover:text-white active:scale-[0.985] transition-transform"
                  >
                    <span className="truncate">
                      Hľadať „<span className="text-white font-medium">{searchQuery.trim()}</span>“ na webe
                    </span>
                    <ExternalLink className="w-4 h-4 text-zinc-400 shrink-0" aria-hidden="true" />
                  </a>
                )}
              </section>
            ) : (
              <section aria-label="Obľúbené aplikácie v telefóne" className="space-y-3">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2 className="text-xs font-medium text-zinc-300/90 tabular-nums">
                    Obľúbené · {favoriteApps.length}
                  </h2>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSettings({
                          phoneLayout: phoneLayout === 'list' ? 'grid' : 'list',
                        })
                      }
                      aria-label={
                        phoneLayout === 'list'
                          ? 'Prepnúť obľúbené na mriežku'
                          : 'Prepnúť obľúbené na zoznam'
                      }
                      className="min-h-[34px] px-2.5 inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/[0.09] text-[11.5px] text-zinc-200 active:scale-95 transition-transform"
                    >
                      {phoneLayout === 'list' ? (
                        <>
                          <Grid2x2 className="w-3 h-3" aria-hidden="true" />
                          <span>Mriežka</span>
                        </>
                      ) : (
                        <>
                          <List className="w-3 h-3" aria-hidden="true" />
                          <span>Zoznam</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onChangeView('drawer')}
                      className="min-h-[34px] px-2.5 inline-flex items-center gap-1 rounded-full bg-white/[0.08] border border-white/[0.11] text-[11.5px] font-medium text-white active:scale-95 transition-transform"
                    >
                      <Plus className="w-3 h-3" aria-hidden="true" />
                      <span>Pridať</span>
                    </button>
                  </div>
                </div>

                {editMode && (
                  <div className="flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl bg-white/[0.08] border border-white/[0.14]">
                    <p className="text-xs text-zinc-200">
                      Režim úprav: zmeňte poradie alebo odoberte aplikáciu.
                    </p>
                    <button
                      type="button"
                      onClick={() => setEditMode(false)}
                      className="px-3 py-1 rounded-full bg-white text-zinc-950 text-[11px] font-semibold shrink-0"
                    >
                      Hotovo
                    </button>
                  </div>
                )}

                {favoriteApps.length === 0 ? (
                  <div className="marse-surface p-6 rounded-[24px] text-center space-y-3">
                    <p className="text-sm text-zinc-300">
                      Na ploche zatiaľ nemáte pripnuté obľúbené aplikácie.
                    </p>
                    <button
                      type="button"
                      onClick={() => onChangeView('drawer')}
                      className="min-h-[42px] px-5 rounded-full bg-white text-zinc-950 text-xs font-semibold active:scale-95 transition-transform"
                    >
                      Vybrať z aplikácií
                    </button>
                  </div>
                ) : phoneLayout === 'list' ? (
                  <div className="marse-surface rounded-[24px] divide-y divide-white/[0.06] overflow-hidden">
                    {favoriteApps.map((app, index) => {
                      const cleanSubtitle = getDisplaySubtitle(app.subtitle);
                      return (
                        <div key={app.id} className="flex items-center gap-1.5 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (editMode) return;
                              onLaunchApp(app);
                            }}
                            className={`flex-1 min-w-0 flex items-center gap-3.5 px-2 text-left rounded-2xl hover:bg-white/[0.05] active:scale-[0.985] transition-all ${
                              seniorMode ? 'min-h-[66px] py-2' : 'min-h-[56px] py-1.5'
                            }`}
                          >
                            <span className="relative shrink-0">
                              <span
                                className={`marse-icon-lens ${iconRadiusMd} flex items-center justify-center border border-white/[0.24] overflow-hidden ${
                                  seniorMode ? 'w-12 h-12' : 'w-11 h-11'
                                } ${app.isPaused ? 'opacity-55 grayscale' : ''}`}
                                style={{
                                  background: `radial-gradient(circle at 22% 18%, ${app.accentHex}3C 0%, transparent 65%), ${app.surfaceHex}`,
                                }}
                              >
                                <AppBrandIcon
                                  icon={app.icon}
                                  accentHex={app.accentHex}
                                  iconDataUrl={app.iconDataUrl}
                                  size={seniorMode ? 'md' : 'sm'}
                                />
                              </span>
                              {app.isWorkProfile && (
                                <span
                                  aria-hidden="true"
                                  className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center border border-[#0b0e15] ${
                                    app.isPaused
                                      ? 'bg-zinc-600 text-zinc-200'
                                      : 'bg-sky-500 text-white'
                                  }`}
                                >
                                  <Briefcase className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block font-display font-medium text-white truncate ${
                                  seniorMode ? 'text-lg' : 'text-[15.5px]'
                                }`}
                              >
                                {app.name}
                              </span>
                              {cleanSubtitle && (
                                <span className="block text-xs text-zinc-400 truncate">
                                  {cleanSubtitle}
                                </span>
                              )}
                            </span>
                            {!editMode && (
                              <ChevronRight
                                className="w-4 h-4 text-zinc-500 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                          </button>

                          {editMode && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={index === 0}
                                onClick={() => onMoveFavorite(app.id, 'up')}
                                aria-label={`Posunúť ${app.name} vyššie`}
                                className="min-h-[38px] min-w-[36px] inline-flex items-center justify-center rounded-full text-zinc-200 bg-white/[0.07] disabled:opacity-30"
                              >
                                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={index === favoriteApps.length - 1}
                                onClick={() => onMoveFavorite(app.id, 'down')}
                                aria-label={`Posunúť ${app.name} nižšie`}
                                className="min-h-[38px] min-w-[36px] inline-flex items-center justify-center rounded-full text-zinc-200 bg-white/[0.07] disabled:opacity-30"
                              >
                                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveFavorite(app.id)}
                                aria-label={`Odobrať ${app.name} z plochy`}
                                className="min-h-[38px] px-2.5 inline-flex items-center justify-center rounded-full bg-red-500/20 text-red-200 border border-red-400/25 text-xs font-medium"
                              >
                                Odobrať
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  /* Frameless iOS 26 Floating Squircle Icon Grid — lets the wallpaper breathe */
                  <div
                    className={`grid gap-x-2.5 gap-y-5 pt-1 ${
                      seniorMode ? 'grid-cols-3' : 'grid-cols-4'
                    }`}
                  >
                    {favoriteApps.map((app) => (
                      <div key={app.id} className="relative flex flex-col items-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (editMode) return;
                            onLaunchApp(app);
                          }}
                          className="w-full flex flex-col items-center gap-1.5 transition-transform active:scale-[0.90]"
                        >
                          <span className="relative">
                            <span
                              className={`marse-icon-lens relative ${iconRadiusMd} flex items-center justify-center border border-white/[0.26] overflow-hidden ${
                                seniorMode ? 'w-[66px] h-[66px]' : 'w-[60px] h-[60px]'
                              } ${app.isPaused ? 'opacity-55 grayscale' : ''}`}
                              style={{
                                background: settings.highContrast
                                  ? '#08090D'
                                  : `radial-gradient(circle at 22% 18%, ${app.accentHex}44 0%, transparent 62%), linear-gradient(155deg, ${app.surfaceHex}EE 0%, #0b0e16 100%)`,
                              }}
                            >
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute inset-x-2.5 top-0 h-px bg-gradient-to-r from-transparent via-white/50 to-transparent"
                              />
                              <AppBrandIcon
                                icon={app.icon}
                                accentHex={app.accentHex}
                                iconDataUrl={app.iconDataUrl}
                                size={seniorMode ? 'lg' : 'md'}
                              />
                            </span>
                            {app.isWorkProfile && (
                              <span
                                aria-hidden="true"
                                className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full inline-flex items-center justify-center border border-[#0b0e15] ${
                                  app.isPaused
                                    ? 'bg-zinc-600 text-zinc-200'
                                    : 'bg-sky-500 text-white'
                                }`}
                              >
                                <Briefcase className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </span>
                          {(showLabels || seniorMode) && (
                            <span
                              className={`w-full text-center font-medium text-zinc-100 leading-tight truncate px-0.5 drop-shadow-[0_1px_6px_rgba(0,0,0,0.85)] ${
                                seniorMode ? 'text-xs' : 'text-[11.5px]'
                              }`}
                            >
                              {app.name}
                            </span>
                          )}
                        </button>

                        {editMode && (
                          <button
                            type="button"
                            data-testid={`phone-grid-remove-${app.id}`}
                            onClick={() => onRemoveFavorite(app.id)}
                            aria-label={`Odobrať ${app.name} z plochy`}
                            className="absolute -top-1.5 right-0.5 w-6 h-6 rounded-full bg-red-500 border border-red-300 text-white inline-flex items-center justify-center active:scale-90 transition-transform"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Smart Time-Aware Frecency Suggestions Strip */}
                {!editMode && smartSuggestions.apps.length > 0 && (
                  <div className="pt-2 space-y-1.5">
                    {smartSuggestions.isSmartRanked && (
                      <p className="text-[11px] font-medium text-zinc-400 px-1">
                        {smartSuggestions.bucketLabel}
                      </p>
                    )}
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                      {smartSuggestions.apps.map((app) => (
                        <button
                          key={`recent-${app.id}`}
                          type="button"
                          onClick={() => {
                            triggerHapticTick();
                            onLaunchApp(app);
                          }}
                          className="min-h-[36px] pl-1.5 pr-3 rounded-full bg-white/[0.07] border border-white/[0.11] inline-flex items-center gap-2 text-xs text-zinc-100 whitespace-nowrap shrink-0 active:scale-95 transition-transform"
                        >
                          <span
                            className="w-6 h-6 rounded-full flex items-center justify-center overflow-hidden border border-white/[0.14] shrink-0"
                            style={{ backgroundColor: app.surfaceHex }}
                          >
                            <AppBrandIcon
                              icon={app.icon}
                              accentHex={app.accentHex}
                              iconDataUrl={app.iconDataUrl}
                              size="sm"
                            />
                          </span>
                          <span>{app.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Spotlight Search Bar in Natural Lower Thumb Zone */}
            <div className="relative mt-auto pt-1">
              <Search
                className="w-4 h-4 text-zinc-300 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchResults.length > 0) {
                    e.preventDefault();
                    const top = searchResults[0];
                    setSearchQuery('');
                    onLaunchApp(top);
                  }
                }}
                aria-label="Rýchle spustenie aplikácie"
                placeholder="Hľadať aplikáciu..."
                className="marse-surface w-full min-h-[48px] pl-11 pr-10 py-2.5 rounded-full text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-white/40"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Vymazať vyhľadávanie"
                  className="min-h-[40px] min-w-[40px] absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-full text-zinc-300 hover:text-white"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </main>
      )}

      {/* A–Z & GRID PHONE APP DRAWER */}
      {activeView === 'drawer' && (
        <PhoneAppDrawer
          allApps={allApps}
          favoriteAppIds={favoriteAppIds}
          hiddenAppIds={fullState?.hiddenAppIds ?? []}
          launchHistory={launchHistory}
          privacyPin={settings.privacyPin ?? ''}
          iconShape={settings.iconShape}
          showIconLabels={settings.showIconLabels}
          seniorMode={seniorMode}
          onLaunchApp={(app) => {
            onLaunchApp(app);
          }}
          onToggleFavorite={onToggleFavorite}
          onToggleHiddenApp={onToggleHiddenApp}
          onDeleteCustomApp={onDeleteCustomApp}
          onOpenCustomApp={onOpenCustomApp}
          onClose={() => onChangeView('home')}
        />
      )}

      {/* PHONE SETTINGS & APPEARANCE VIEW */}
      {activeView === 'settings' && (
        <main className="marse-view-enter flex-1 w-full max-w-2xl mx-auto px-4 pt-safe-header pb-safe-page">
          <div className="mb-4">
            <button
              type="button"
              onClick={() => onChangeView('home')}
              className="marse-surface min-h-[42px] inline-flex items-center gap-2 px-4 rounded-full text-sm font-medium text-white active:scale-95 transition-transform"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Späť na plochu</span>
            </button>
          </div>
          <AppearanceView
            deviceMode="phone"
            nativeDeviceType={nativeDeviceType}
            settings={settings}
            fullState={fullState}
            allApps={allApps}
            availableRelease={availableRelease}
            onReleaseDetected={onReleaseDetected}
            onUpdateSettings={onUpdateSettings}
            onToggleSeniorMode={onToggleSeniorMode}
            onToggleHiddenApp={onToggleHiddenApp}
            onSavePrivacyPin={onSavePrivacyPin}
            onImportState={onImportState}
            onOpenAmbientClock={onOpenAmbientClock}
            onResetAll={onResetAll}
          />
        </main>
      )}

      {/* Floating iOS 26 Liquid Glass Bottom Dock */}
      <nav
        aria-label="Spodný panel telefónu"
        className="fixed bottom-3 left-3 right-3 z-30 pb-safe-dock pointer-events-none"
      >
        <div className="nova-phone-dock marse-dock-lens pointer-events-auto max-w-md mx-auto grid grid-cols-5 items-center min-h-[66px] px-1.5 rounded-[24px] gap-1 relative overflow-hidden">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
          <button
            type="button"
            onClick={() => onChangeView('home')}
            aria-label="Domov telefónu"
            aria-current={activeView === 'home' ? 'page' : undefined}
            className="min-h-[52px] flex flex-col items-center justify-center gap-0.5 rounded-[22px] active:scale-92 transition-all"
          >
            <span
              className={`marse-icon-lens w-10 h-10 rounded-[14px] inline-flex items-center justify-center border transition-colors ${
                activeView === 'home'
                  ? 'bg-white border-white text-zinc-950'
                  : 'bg-white/[0.09] border-white/20 text-zinc-200'
              }`}
            >
              <Home className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <span className="nova-dock-caption">Domov</span>
          </button>

          <button
            type="button"
            onClick={() => handleDockLaunch('dialer')}
            aria-label="Telefón"
            className="min-h-[52px] flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-zinc-100 hover:bg-white/[0.08] active:scale-92 transition-all"
          >
            <span className="marse-icon-lens w-10 h-10 rounded-[14px] bg-gradient-to-br from-emerald-400/32 to-emerald-600/18 border border-emerald-300/35 inline-flex items-center justify-center text-emerald-200">
              <Phone className="w-[18px] h-[18px]" aria-hidden="true" />
            </span><span className="nova-dock-caption">Hovory</span>
          </button>

          <button
            type="button"
            onClick={() => handleDockLaunch('messages')}
            aria-label="Správy"
            className="min-h-[52px] flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-zinc-100 hover:bg-white/[0.08] active:scale-92 transition-all"
          >
            <span className="marse-icon-lens w-10 h-10 rounded-[14px] bg-gradient-to-br from-sky-400/32 to-sky-600/18 border border-sky-300/35 inline-flex items-center justify-center text-sky-200">
              <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
            </span><span className="nova-dock-caption">Správy</span>
          </button>

          <button
            type="button"
            onClick={() => handleDockLaunch('camera')}
            aria-label="Fotoaparát"
            className="min-h-[52px] flex flex-col items-center justify-center gap-0.5 rounded-[22px] text-zinc-100 hover:bg-white/[0.08] active:scale-92 transition-all"
          >
            <span className="marse-icon-lens w-10 h-10 rounded-[14px] bg-gradient-to-br from-white/22 to-white/08 border border-white/28 inline-flex items-center justify-center text-white">
              <Camera className="w-[18px] h-[18px]" aria-hidden="true" />
            </span><span className="nova-dock-caption">Foto</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHapticTick();
              onChangeView(activeView === 'drawer' ? 'home' : 'drawer');
            }}
            aria-label={activeView === 'drawer' ? 'Domov' : 'Aplikácie'}
            aria-current={activeView === 'drawer' ? 'page' : undefined}
            className="min-h-[52px] flex flex-col items-center justify-center gap-0.5 rounded-[22px] active:scale-92 transition-all"
          >
            <span
              className={`marse-icon-lens w-10 h-10 rounded-[14px] inline-flex items-center justify-center border transition-colors ${
                activeView === 'drawer'
                  ? 'bg-white border-white text-zinc-950'
                  : 'bg-white/[0.10] border-white/25'
              }`}
              style={
                activeView === 'drawer'
                  ? undefined
                  : {
                      borderColor: 'var(--marse-accent-soft, rgba(245, 223, 184, 0.38))',
                      color: 'var(--marse-accent, #f5dfb8)',
                      background:
                        'linear-gradient(145deg, var(--marse-accent-soft, rgba(245,223,184,0.28)) 0%, rgba(255,255,255,0.06) 100%)',
                    }
              }
            >
              <LayoutGrid className="w-[18px] h-[18px]" aria-hidden="true" />
            </span><span className="nova-dock-caption">Appky</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
