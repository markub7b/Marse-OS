import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Battery,
  BatteryCharging,
  Camera,
  Check,
  ChevronRight,
  Download,
  Eye,
  Flashlight,
  Grid2x2,
  LayoutGrid,
  List,
  MessageSquare,
  Pencil,
  Phone,
  Play,
  Pause,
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
} from '../../logic/androidBridge';
import { getDisplaySubtitle } from '../../logic/systemTools';
import { ReleaseInfo } from '../../logic/updater';
import { getNextWeatherCityId, LiveWeatherSnapshot } from '../../logic/weather';
import {
  AppItem,
  LauncherSettings,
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
  notes: NoteEntry[];
  settings: LauncherSettings;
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
  notes,
  settings,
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

  const [focusMinutes, setFocusMinutes] = useState(25);
  const [focusRemainingSec, setFocusRemainingSec] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  const [battery, setBattery] = useState<BatteryStatus>(() => {
    return getNativeBatteryStatus() ?? { level: 86, isCharging: false };
  });

  useEffect(() => {
    const refreshBattery = () => {
      const next = getNativeBatteryStatus();
      if (next) setBattery(next);
    };
    const id = window.setInterval(refreshBattery, 60000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusRemainingSec((prev) => {
        if (prev <= 1) {
          setFocusRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning]);

  const cycleWeatherCity = () => {
    onUpdateSettings({
      phoneWeatherCityId: getNextWeatherCityId(settings.phoneWeatherCityId),
    });
  };

  const handleToggleFlashlight = () => {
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
          app.name.toLowerCase().includes(q) ||
          app.subtitle.toLowerCase().includes(q) ||
          app.packageId.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [allApps, searchQuery]);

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

  return (
    <div className="relative z-10 flex-1 flex flex-col min-h-screen">
      {/* HOME VIEW */}
      {activeView === 'home' && (
        <main className="marse-view-enter flex-1 w-full max-w-xl mx-auto px-5 pt-safe-header pb-safe-page flex flex-col gap-6">
          {/* Top Zone: Quiet Brand Bar + Sculptural Clock */}
          <div className="space-y-6">
            <header className="flex items-center justify-between gap-3">
              <span className="font-display text-base font-semibold tracking-[-0.02em] text-white whitespace-nowrap shrink-0">
                Marse OS
              </span>

              <div className="flex items-center gap-1">
                <span
                  aria-label={`Batéria ${battery.level} percent${battery.isCharging ? ', nabíja sa' : ''}`}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-300 tabular-nums mr-1"
                >
                  {battery.isCharging ? (
                    <BatteryCharging className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Battery className="w-4 h-4 text-zinc-400" aria-hidden="true" />
                  )}
                  <span>{battery.level} %</span>
                </span>

                {onOpenQuickOptimize && (
                  <button
                    type="button"
                    onClick={onOpenQuickOptimize}
                    aria-label="Zrýchliť a vyčistiť zariadenie"
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-full bg-white/[0.08] border border-white/[0.14] text-xs font-medium text-zinc-100 hover:bg-white/[0.15] active:scale-[0.97] transition-all whitespace-nowrap shrink-0 mr-0.5"
                  >
                    <Zap className="w-3.5 h-3.5 text-sky-300" aria-hidden="true" />
                    <span>Zrýchliť</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setEditMode((v) => !v)}
                  aria-pressed={editMode}
                  aria-label={editMode ? 'Ukončiť úpravy plochy' : 'Upraviť plochu telefónu'}
                  className={`min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-full transition-colors ${
                    editMode
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-300 hover:bg-white/[0.08] hover:text-white'
                  }`}
                >
                  {editMode ? (
                    <Check className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <Pencil className="w-4 h-4" aria-hidden="true" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setEditMode(false);
                    onChangeView('settings');
                  }}
                  aria-label="Nastavenia Marse OS"
                  className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-full text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Monumental Editorial Clock + Animated Weather & Minimalist 3-Day Forecast */}
            {settings.showClockHero && (
              <section aria-label="Čas a počasie" className="space-y-3.5">
                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <h1 className="font-display text-[58px] sm:text-[68px] font-medium tracking-[-0.048em] text-white tabular-nums leading-[0.90]">
                      {timeString}
                    </h1>
                    <p className="text-[13px] text-zinc-300/90 mt-2 truncate">
                      <span>{greeting}</span>
                      <span aria-hidden="true" className="mx-1.5 text-zinc-500">·</span>
                      <span>{dateString}</span>
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={cycleWeatherCity}
                    aria-label={`Počasie ${liveWeather.name} ${liveWeather.tempC} stupňov, kliknutím zmeníte mesto`}
                    className="marse-surface relative overflow-hidden shrink-0 rounded-[22px] px-3.5 py-2.5 flex items-center gap-2.5 text-left active:scale-[0.97] transition-transform"
                  >
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />
                    <WeatherGlyph
                      code={liveWeather.weatherCode}
                      size="md"
                      isNight={now.getHours() >= 19 || now.getHours() < 6}
                    />
                    <div>
                      <p className="font-display text-2xl font-medium leading-none text-white tabular-nums">
                        {liveWeather.tempC}°
                      </p>
                      <p className="text-[11px] text-zinc-300 mt-0.5 max-w-[82px] truncate">
                        {liveWeather.name}
                      </p>
                    </div>
                  </button>
                </div>

                {/* Minimalist 3-day phone forecast strip */}
                {liveWeather.dailyForecast.length > 0 && (
                  <button
                    type="button"
                    onClick={cycleWeatherCity}
                    aria-label="Predpoveď počasia na 3 dni, klepnutím prepnete mesto"
                    className="marse-surface relative overflow-hidden w-full rounded-[20px] px-3.5 py-2.5 grid grid-cols-3 divide-x divide-white/[0.08] text-left active:scale-[0.99] transition-transform"
                  >
                    <span aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/22 to-transparent" />
                    {liveWeather.dailyForecast.slice(0, 3).map((day) => (
                      <span
                        key={day.date}
                        className="flex items-center justify-center gap-1.5 px-1.5 text-xs"
                      >
                        <span className="text-zinc-400 font-medium">{day.dayLabel}</span>
                        <WeatherGlyph code={day.weatherCode} size="sm" />
                        <span className="tabular-nums text-white font-medium">
                          {day.maxTempC}°
                        </span>
                        <span className="tabular-nums text-zinc-500">
                          {day.minTempC}°
                        </span>
                      </span>
                    ))}
                  </button>
                )}

                {availableRelease && (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onChangeView('settings')}
                      className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 transition-colors"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Nová aktualizácia v{availableRelease.version}</span>
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Refined Dark Liquid Glass Quick Actions Bar */}
            <section aria-label="Rýchle nástroje telefónu" className="space-y-3">
              <div className="marse-surface relative overflow-hidden grid grid-cols-4 rounded-[24px] p-1.5 gap-1">
                <span aria-hidden="true" className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                <button
                  type="button"
                  onClick={handleToggleFlashlight}
                  aria-pressed={torchOn}
                  className={`min-h-[58px] px-1.5 py-2 rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.96] ${
                    torchOn
                      ? 'bg-amber-200 text-zinc-950'
                      : 'text-zinc-200 hover:bg-white/[0.08]'
                  }`}
                >
                  <Flashlight className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    {torchOn ? 'Svieti' : 'Svietidlo'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenTool((prev) => (prev === 'focus' ? null : 'focus'))}
                  aria-expanded={openTool === 'focus'}
                  className={`min-h-[58px] px-1.5 py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.96] ${
                    openTool === 'focus' || focusRunning
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-200 hover:bg-white/[0.07]'
                  }`}
                >
                  <Timer className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap tabular-nums">
                    {focusRunning ? formatCountdown(focusRemainingSec) : 'Sústredenie'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenTool((prev) => (prev === 'notes' ? null : 'notes'))}
                  aria-expanded={openTool === 'notes'}
                  className={`min-h-[58px] px-1.5 py-2 rounded-xl flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.96] ${
                    openTool === 'notes'
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-200 hover:bg-white/[0.07]'
                  }`}
                >
                  <StickyNote className="w-[18px] h-[18px]" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap tabular-nums">
                    Poznámky{activeNotesCount > 0 ? ` · ${activeNotesCount}` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={seniorMode}
                  onClick={() => onToggleSeniorMode(!seniorMode)}
                  className={`min-h-[58px] px-1.5 py-2 rounded-[18px] flex flex-col items-center justify-center gap-1 transition-all active:scale-[0.96] ${
                    seniorMode
                      ? 'bg-white text-zinc-950'
                      : 'text-zinc-200 hover:bg-white/[0.08]'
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
                  <span aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-white">Režim sústredenia</p>
                      <p className="text-xs text-zinc-400">
                        Pokojný časovač bez vyrušovania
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
                          className={`min-h-[40px] px-3 rounded-lg text-xs font-medium tabular-nums ${
                            focusMinutes === m
                              ? 'bg-white text-zinc-950 font-semibold'
                              : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12]'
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
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200"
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
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Expandable Quick Phone Notes Drawer */}
              {openTool === 'notes' && (
                <div className="marse-modal-enter marse-surface relative overflow-hidden p-4 rounded-[24px] space-y-3">
                  <span aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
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
                      className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] border border-white/[0.10] text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
                    />
                    <button
                      type="submit"
                      className="min-h-[44px] px-4 rounded-xl bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 whitespace-nowrap shrink-0"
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
                    <p className="text-xs text-zinc-400 py-2">
                      Zatiaľ žiadne poznámky. Pridajte prvú vyššie.
                    </p>
                  ) : (
                    <ul className="divide-y divide-white/[0.06]">
                      {notes.map((note) => (
                        <li key={note.id} className="flex items-center gap-2 py-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleNote(note.id)}
                            aria-pressed={note.done}
                            className="flex-1 min-w-0 min-h-[44px] flex items-center gap-2.5 text-left"
                          >
                            <span
                              className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                                note.done
                                  ? 'bg-white border-white text-zinc-950'
                                  : 'border-white/25 text-transparent'
                              }`}
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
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
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-zinc-500 hover:text-red-300 hover:bg-red-500/10 shrink-0"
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

          {/* Middle & Lower Thumb Zone: Open Favorites + Search */}
          <div className="flex-1 flex flex-col gap-4">
            {searchQuery.trim().length > 0 ? (
              <section aria-label="Výsledky vyhľadávania aplikácií" className="space-y-2">
                <div className="flex items-center justify-between px-0.5">
                  <h2 className="text-xs font-medium text-zinc-400">
                    Výsledky vyhľadávania · {searchResults.length}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="min-h-[36px] px-2 text-xs text-zinc-300 hover:text-white"
                  >
                    Zrušiť
                  </button>
                </div>

                {searchResults.length === 0 ? (
                  <p className="marse-surface p-4 rounded-2xl text-sm text-zinc-400">
                    Žiadna aplikácia nezodpovedá výrazu „{searchQuery}“.
                  </p>
                ) : (
                  <div className="marse-surface rounded-2xl divide-y divide-white/[0.06] overflow-hidden">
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
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/[0.12] overflow-hidden"
                            style={{ backgroundColor: app.surfaceHex }}
                          >
                            <AppBrandIcon
                              icon={app.icon}
                              accentHex={app.accentHex}
                              iconDataUrl={app.iconDataUrl}
                              size="sm"
                            />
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
                          {idx === 0 && (
                            <span className="text-[11px] text-zinc-400 whitespace-nowrap">
                              Enter
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            ) : (
              <section aria-label="Obľúbené aplikácie v telefóne" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
                  <h2 className="text-xs font-medium text-zinc-300 tabular-nums">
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
                      className="min-h-[38px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs text-zinc-300 hover:bg-white/[0.08] hover:text-white"
                    >
                      {phoneLayout === 'list' ? (
                        <>
                          <Grid2x2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Mriežka</span>
                        </>
                      ) : (
                        <>
                          <List className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Zoznam</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onChangeView('drawer')}
                      className="min-h-[38px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-white hover:bg-white/[0.08]"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pridať</span>
                    </button>
                  </div>
                </div>

                {editMode && (
                  <p className="text-xs text-zinc-300 pb-0.5">
                    Režim úprav: klepnutím na „Odobrať“ zmažete aplikáciu z plochy.
                  </p>
                )}

                {favoriteApps.length === 0 ? (
                  <div className="marse-surface p-6 rounded-2xl text-center space-y-3">
                    <p className="text-sm text-zinc-300">
                      Na ploche zatiaľ nemáte pripnuté obľúbené aplikácie.
                    </p>
                    <button
                      type="button"
                      onClick={() => onChangeView('drawer')}
                      className="min-h-[44px] px-4 rounded-xl bg-white text-zinc-950 text-xs font-semibold"
                    >
                      Vybrať z aplikácií
                    </button>
                  </div>
                ) : phoneLayout === 'list' ? (
                  <div className="divide-y divide-white/[0.06]">
                    {favoriteApps.map((app, index) => {
                      const cleanSubtitle = getDisplaySubtitle(app.subtitle);
                      return (
                        <div key={app.id} className="flex items-center gap-2 py-1">
                          <button
                            type="button"
                            onClick={() => {
                              if (editMode) return;
                              onLaunchApp(app);
                            }}
                            className={`flex-1 min-w-0 flex items-center gap-3.5 px-1.5 text-left rounded-xl hover:bg-white/[0.05] active:scale-[0.99] transition-all ${
                              seniorMode ? 'min-h-[68px] py-2' : 'min-h-[58px] py-1.5'
                            }`}
                          >
                            <span
                              className={`rounded-xl flex items-center justify-center shrink-0 border border-white/[0.12] overflow-hidden ${
                                seniorMode ? 'w-12 h-12' : 'w-10 h-10'
                              }`}
                              style={{ backgroundColor: app.surfaceHex }}
                            >
                              <AppBrandIcon
                                icon={app.icon}
                                accentHex={app.accentHex}
                                iconDataUrl={app.iconDataUrl}
                                size={seniorMode ? 'md' : 'sm'}
                              />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block font-display font-medium text-white truncate ${
                                  seniorMode ? 'text-lg' : 'text-[16px]'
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
                                className="w-4 h-4 text-zinc-600 shrink-0"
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
                                className="min-h-[42px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 disabled:opacity-30"
                              >
                                <ArrowUp className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                disabled={index === favoriteApps.length - 1}
                                onClick={() => onMoveFavorite(app.id, 'down')}
                                aria-label={`Posunúť ${app.name} nižšie`}
                                className="min-h-[42px] min-w-[38px] inline-flex items-center justify-center rounded-lg text-zinc-300 hover:bg-white/10 disabled:opacity-30"
                              >
                                <ArrowDown className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemoveFavorite(app.id)}
                                aria-label={`Odobrať ${app.name} z plochy`}
                                className="min-h-[42px] px-2.5 inline-flex items-center justify-center rounded-lg bg-red-500/18 text-red-200 hover:bg-red-500/30 border border-red-400/25 text-xs font-medium"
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
                  <div
                    className={`grid gap-3 ${
                      seniorMode ? 'grid-cols-3' : 'grid-cols-4'
                    }`}
                  >
                    {favoriteApps.map((app) => (
                      <div
                        key={app.id}
                        className={`relative rounded-[22px] border transition-all overflow-hidden flex flex-col ${
                          settings.highContrast
                            ? 'bg-[#08090D] border-white/25'
                            : editMode
                              ? 'bg-[#0D1017]/92 border-white/22'
                              : 'marse-surface border-white/[0.11]'
                        }`}
                      >
                        <span aria-hidden="true" className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-white/26 to-transparent" />
                        <button
                          type="button"
                          onClick={() => {
                            if (editMode) return;
                            onLaunchApp(app);
                          }}
                          className={`relative w-full px-1.5 flex flex-col items-center justify-center gap-2 transition-transform active:scale-[0.94] ${
                            editMode ? 'pt-3.5 pb-2' : 'py-3.5'
                          }`}
                        >
                          <span
                            className={`rounded-[15px] flex items-center justify-center border border-white/[0.18] overflow-hidden shadow-[0_8px_20px_-10px_rgba(0,0,0,0.85)] ${
                              seniorMode ? 'w-12 h-12' : 'w-11 h-11'
                            }`}
                            style={{ backgroundColor: app.surfaceHex }}
                          >
                            <AppBrandIcon
                              icon={app.icon}
                              accentHex={app.accentHex}
                              iconDataUrl={app.iconDataUrl}
                              size={seniorMode ? 'md' : 'sm'}
                            />
                          </span>
                          <span
                            className={`w-full text-center font-medium text-zinc-100 truncate ${
                              seniorMode ? 'text-xs' : 'text-[11px]'
                            }`}
                          >
                            {app.name}
                          </span>
                        </button>

                        {editMode && (
                          <button
                            type="button"
                            data-testid={`phone-grid-remove-${app.id}`}
                            onClick={() => onRemoveFavorite(app.id)}
                            aria-label={`Odobrať ${app.name} z plochy`}
                            className="w-full min-h-[34px] border-t border-red-400/20 bg-red-500/18 text-red-200 hover:bg-red-500/30 active:bg-red-500/40 text-[11px] font-medium flex items-center justify-center gap-1"
                          >
                            <X className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>Odobrať</span>
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Quiet Recently Used Strip when not editing */}
                {!editMode && recentApps.length > 0 && (
                  <div className="pt-3 flex items-center gap-2 overflow-x-auto">
                    <span className="text-[11px] text-zinc-500 whitespace-nowrap shrink-0">
                      Naposledy:
                    </span>
                    {recentApps.slice(0, 4).map((app) => (
                      <button
                        key={`recent-${app.id}`}
                        type="button"
                        onClick={() => onLaunchApp(app)}
                        className="min-h-[34px] px-3 rounded-full bg-white/[0.06] border border-white/[0.09] hover:bg-white/[0.12] text-xs text-zinc-200 whitespace-nowrap shrink-0"
                      >
                        {app.name}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* Instant Universal Search Bar in Natural Lower Thumb Zone */}
            <div className="relative mt-auto pt-1">
              <Search
                className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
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
                placeholder="Rýchlo vyhľadať a spustiť aplikáciu..."
                className="marse-surface w-full min-h-[48px] pl-11 pr-10 py-2.5 rounded-full text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Vymazať vyhľadávanie"
                  className="min-h-[40px] min-w-[40px] absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-white"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </main>
      )}

      {/* A–Z PHONE APP DRAWER */}
      {activeView === 'drawer' && (
        <PhoneAppDrawer
          allApps={allApps}
          favoriteAppIds={favoriteAppIds}
          seniorMode={seniorMode}
          onLaunchApp={(app) => {
            onLaunchApp(app);
          }}
          onToggleFavorite={onToggleFavorite}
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
              className="min-h-[44px] inline-flex items-center gap-2 px-3 -ml-2 rounded-xl text-sm font-medium text-zinc-200 hover:bg-white/[0.08]"
            >
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Späť na plochu</span>
            </button>
          </div>
          <AppearanceView
            deviceMode="phone"
            nativeDeviceType={nativeDeviceType}
            settings={settings}
            availableRelease={availableRelease}
            onReleaseDetected={onReleaseDetected}
            onUpdateSettings={onUpdateSettings}
            onToggleSeniorMode={onToggleSeniorMode}
            onResetAll={onResetAll}
          />
        </main>
      )}

      {/* Floating visionOS Dark Liquid Glass Bottom Dock */}
      <nav
        aria-label="Spodný panel telefónu"
        className="fixed bottom-3 left-3 right-3 z-30 pb-safe-dock pointer-events-none"
      >
        <div className="marse-floating-nav pointer-events-auto max-w-md mx-auto grid grid-cols-4 items-center h-[64px] px-1.5 rounded-full gap-1">
          <button
            type="button"
            onClick={() => handleDockLaunch('dialer')}
            className="min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.08] active:scale-95 transition-all"
          >
            <Phone className="w-[18px] h-[18px]" aria-hidden="true" />
            <span className="text-[10px] font-medium">Telefón</span>
          </button>

          <button
            type="button"
            onClick={() => handleDockLaunch('messages')}
            className="min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.08] active:scale-95 transition-all"
          >
            <MessageSquare className="w-[18px] h-[18px]" aria-hidden="true" />
            <span className="text-[10px] font-medium">Správy</span>
          </button>

          <button
            type="button"
            onClick={() => handleDockLaunch('camera')}
            className="min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-full text-zinc-300 hover:text-white hover:bg-white/[0.08] active:scale-95 transition-all"
          >
            <Camera className="w-[18px] h-[18px]" aria-hidden="true" />
            <span className="text-[10px] font-medium">Fotoaparát</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeView(activeView === 'drawer' ? 'home' : 'drawer')}
            aria-current={activeView === 'drawer' ? 'page' : undefined}
            className={`min-h-[50px] flex flex-col items-center justify-center gap-0.5 rounded-full active:scale-95 transition-all ${
              activeView === 'drawer'
                ? 'bg-white text-zinc-950'
                : 'text-zinc-200 hover:text-white hover:bg-white/[0.08]'
            }`}
          >
            <LayoutGrid className="w-[18px] h-[18px]" aria-hidden="true" />
            <span className="text-[10px] font-medium">Aplikácie</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
