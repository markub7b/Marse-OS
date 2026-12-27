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
} from 'lucide-react';
import { WEATHER_CITIES } from '../../data/catalog';
import {
  BatteryStatus,
  getNativeBatteryStatus,
  getNativeBridge,
} from '../../logic/androidBridge';
import { getDisplaySubtitle } from '../../logic/systemTools';
import { ReleaseInfo } from '../../logic/updater';
import {
  AppItem,
  LauncherSettings,
  NoteEntry,
  PhoneLayoutMode,
} from '../../types/launcher';
import { AppBrandIcon } from '../AppBrandIcon';
import { AppearanceView } from '../AppearanceView';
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
}: PhoneShellProps) {
  const [editMode, setEditMode] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [torchOn, setTorchOn] = useState(false);
  const [openTool, setOpenTool] = useState<'focus' | 'notes' | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteError, setNoteError] = useState<string | null>(null);

  // Focus / Calm Mode timer state (mobile-specific productivity tool)
  const [focusMinutes, setFocusMinutes] = useState(25);
  const [focusRemainingSec, setFocusRemainingSec] = useState(25 * 60);
  const [focusRunning, setFocusRunning] = useState(false);

  // Real Android BatteryManager status when running as APK, calm fallback in browser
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

  const weatherCity = useMemo(() => {
    return (
      WEATHER_CITIES.find((c) => c.id === settings.phoneWeatherCityId) ?? WEATHER_CITIES[0]
    );
  }, [settings.phoneWeatherCityId]);

  const cycleWeatherCity = () => {
    const idx = WEATHER_CITIES.findIndex((c) => c.id === weatherCity.id);
    const next = WEATHER_CITIES[(idx + 1) % WEATHER_CITIES.length];
    onUpdateSettings({ phoneWeatherCityId: next.id });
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
        <main className="marse-view-enter flex-1 w-full max-w-xl mx-auto px-5 pt-safe-header pb-safe-page flex flex-col gap-5">
          {/* Top Zone: Minimal Status & Editorial Clock */}
          <div className="space-y-5">
            <header className="flex items-center justify-between gap-3">
              <span className="font-display text-base font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
                Marse OS
              </span>

              <div className="flex items-center gap-1.5">
                <span
                  aria-label={`Batéria ${battery.level} percent${battery.isCharging ? ', nabíja sa' : ''}`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-300 tabular-nums mr-1.5"
                >
                  {battery.isCharging ? (
                    <BatteryCharging className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Battery className="w-4 h-4 text-zinc-400" aria-hidden="true" />
                  )}
                  <span>{battery.level} %</span>
                </span>

                <button
                  type="button"
                  onClick={() => setEditMode((v) => !v)}
                  aria-pressed={editMode}
                  aria-label={editMode ? 'Ukončiť úpravy plochy' : 'Upraviť plochu telefónu'}
                  className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl transition-colors ${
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
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/[0.08] hover:text-white transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Glanceable Editorial Clock + Date + Inline Weather */}
            {settings.showClockHero && (
              <section aria-label="Čas a počasie" className="pt-1 space-y-1.5">
                <h1 className="font-display text-5xl sm:text-6xl font-medium tracking-tight text-white tabular-nums leading-none">
                  {timeString}
                </h1>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-zinc-300">
                  <span>{greeting}</span>
                  <span aria-hidden="true" className="text-zinc-600">
                    ·
                  </span>
                  <span>{dateString}</span>
                  <span aria-hidden="true" className="text-zinc-600">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={cycleWeatherCity}
                    aria-label={`Počasie ${weatherCity.name} ${weatherCity.tempC} stupňov, kliknutím zmeníte mesto`}
                    className="text-zinc-200 hover:text-white underline-offset-4 hover:underline tabular-nums"
                  >
                    {weatherCity.tempC}° {weatherCity.name}
                  </button>
                </div>

                {availableRelease && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onChangeView('settings')}
                      className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200 transition-colors"
                    >
                      <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Nová aktualizácia v{availableRelease.version}</span>
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* Mobile-Native Quick Actions Strip (Flashlight, Focus, Notes, Senior Mode) */}
            <section aria-label="Rýchle nástroje telefónu" className="space-y-3">
              <div className="grid grid-cols-4 gap-2">
                <button
                  type="button"
                  onClick={handleToggleFlashlight}
                  aria-pressed={torchOn}
                  className={`min-h-[64px] px-2 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${
                    torchOn
                      ? 'bg-amber-200 text-zinc-950 border-amber-200'
                      : 'bg-zinc-950/70 text-zinc-200 border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <Flashlight className="w-5 h-5" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    {torchOn ? 'Svieti' : 'Svietidlo'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenTool((prev) => (prev === 'focus' ? null : 'focus'))}
                  aria-expanded={openTool === 'focus'}
                  className={`min-h-[64px] px-2 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${
                    openTool === 'focus' || focusRunning
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-zinc-950/70 text-zinc-200 border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <Timer className="w-5 h-5" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap tabular-nums">
                    {focusRunning ? formatCountdown(focusRemainingSec) : 'Sústredenie'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setOpenTool((prev) => (prev === 'notes' ? null : 'notes'))}
                  aria-expanded={openTool === 'notes'}
                  className={`min-h-[64px] px-2 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${
                    openTool === 'notes'
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-zinc-950/70 text-zinc-200 border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <StickyNote className="w-5 h-5" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap tabular-nums">
                    Poznámky{activeNotesCount > 0 ? ` (${activeNotesCount})` : ''}
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={seniorMode}
                  onClick={() => onToggleSeniorMode(!seniorMode)}
                  className={`min-h-[64px] px-2 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.97] ${
                    seniorMode
                      ? 'bg-white text-zinc-950 border-white'
                      : 'bg-zinc-950/70 text-zinc-200 border-white/10 hover:bg-white/[0.08]'
                  }`}
                >
                  <Eye className="w-5 h-5" aria-hidden="true" />
                  <span className="text-[11px] font-medium whitespace-nowrap">
                    Prehľadný
                  </span>
                </button>
              </div>

              {/* Expandable Focus Timer Drawer */}
              {openTool === 'focus' && (
                <div className="marse-modal-enter p-4 rounded-2xl bg-[#101218]/92 border border-white/12 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-white">Režim sústredenia</p>
                      <p className="text-xs text-zinc-400">
                        Pokojný časovač bez vyrušovania pre prácu alebo čítanie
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
                          className={`min-h-[40px] px-3 rounded-xl text-xs font-medium tabular-nums ${
                            focusMinutes === m
                              ? 'bg-white text-zinc-950'
                              : 'bg-white/[0.07] text-zinc-300 hover:bg-white/[0.12]'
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
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-xl bg-white text-zinc-950 text-xs font-semibold hover:bg-zinc-200"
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
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]"
                      >
                        <RotateCcw className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Expandable Quick Phone Notes Drawer */}
              {openTool === 'notes' && (
                <div className="marse-modal-enter p-4 rounded-2xl bg-[#101218]/92 border border-white/12 space-y-3">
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
                      className="flex-1 min-w-0 min-h-[44px] px-3.5 rounded-xl bg-zinc-900 border border-white/12 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/40"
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
                            className="flex-1 min-w-0 min-h-[40px] flex items-center gap-2.5 text-left"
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
                            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-zinc-500 hover:text-red-300 hover:bg-red-500/10 shrink-0"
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

          {/* Middle & Lower Thumb Zone: Favorite Apps (or Live Search Results) + Instant Search */}
          <div className="flex-1 flex flex-col gap-4">
            {searchQuery.trim().length > 0 ? (
              <section aria-label="Výsledky vyhľadávania aplikácií" className="space-y-2">
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-medium text-zinc-400">
                    Výsledky vyhľadávania · {searchResults.length}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="text-xs text-zinc-300 hover:text-white"
                  >
                    Zrušiť
                  </button>
                </div>

                {searchResults.length === 0 ? (
                  <p className="p-4 rounded-2xl bg-zinc-950/75 border border-white/10 text-sm text-zinc-400">
                    Žiadna aplikácia nezodpovedá výrazu „{searchQuery}“.
                  </p>
                ) : (
                  <div className="rounded-2xl bg-zinc-950/80 border border-white/10 divide-y divide-white/[0.06] overflow-hidden">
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
                          className={`w-full min-h-[56px] px-3.5 py-2 flex items-center gap-3 text-left transition-colors ${
                            idx === 0 ? 'bg-white/[0.08]' : 'hover:bg-white/[0.05]'
                          }`}
                        >
                          <span
                            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-white/12 overflow-hidden"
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
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h2 className="text-xs font-medium text-zinc-400">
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
                      className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 rounded-lg text-xs text-zinc-300 hover:bg-white/[0.08] hover:text-white"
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
                      className="min-h-[36px] px-2.5 inline-flex items-center gap-1 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/[0.08]"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pridať</span>
                    </button>
                  </div>
                </div>

                {favoriteApps.length === 0 ? (
                  <div className="p-5 rounded-2xl bg-zinc-950/75 border border-white/10 text-center space-y-3">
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
                  <div className="space-y-1.5">
                    {favoriteApps.map((app, index) => {
                      const cleanSubtitle = getDisplaySubtitle(app.subtitle);
                      return (
                        <div
                          key={app.id}
                          className={`flex items-center gap-2 rounded-2xl border transition-colors ${
                            settings.highContrast
                              ? 'bg-zinc-950 border-white/25'
                              : 'marse-glass border-white/[0.10]'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onLaunchApp(app)}
                            className={`flex-1 min-w-0 flex items-center gap-3.5 px-3.5 text-left hover:bg-white/[0.05] rounded-2xl active:scale-[0.99] transition-all ${
                              seniorMode ? 'min-h-[68px] py-2.5' : 'min-h-[58px] py-2'
                            }`}
                          >
                            <span
                              className={`rounded-2xl flex items-center justify-center shrink-0 border border-white/14 overflow-hidden ${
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
                                className={`block font-medium text-white truncate ${
                                  seniorMode ? 'text-lg' : 'text-[15px]'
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
                          <div className="flex items-center gap-1 pr-2 shrink-0">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => onMoveFavorite(app.id, 'up')}
                              aria-label={`Posunúť ${app.name} vyššie`}
                              className="min-h-[40px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 disabled:opacity-30"
                            >
                              <ArrowUp className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={index === favoriteApps.length - 1}
                              onClick={() => onMoveFavorite(app.id, 'down')}
                              aria-label={`Posunúť ${app.name} nižšie`}
                              className="min-h-[40px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-zinc-300 hover:bg-white/10 disabled:opacity-30"
                            >
                              <ArrowDown className="w-4 h-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveFavorite(app.id)}
                              aria-label={`Odobrať ${app.name} z plochy`}
                              className="min-h-[40px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-red-300 hover:bg-red-500/15"
                            >
                              <X className="w-4 h-4" aria-hidden="true" />
                            </button>
                          </div>
                        )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div
                    className={`grid gap-2.5 ${
                      seniorMode ? 'grid-cols-3' : 'grid-cols-4'
                    }`}
                  >
                    {favoriteApps.map((app) => (
                      <div key={app.id} className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            if (editMode) return;
                            onLaunchApp(app);
                          }}
                          className={`w-full px-1.5 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1.5 transition-transform active:scale-[0.96] ${
                            settings.highContrast
                              ? 'bg-zinc-950 border-white/25'
                              : editMode
                                ? 'bg-zinc-950/85 border-white/22'
                                : 'bg-zinc-950/70 border-white/10 hover:bg-white/[0.08]'
                          }`}
                        >
                          <span
                            className={`rounded-2xl flex items-center justify-center border border-white/14 overflow-hidden ${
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
                            onClick={(e) => {
                              e.stopPropagation();
                              onRemoveFavorite(app.id);
                            }}
                            aria-label={`Odobrať ${app.name} z plochy`}
                            className="absolute -top-2 -right-2 z-20 w-8 h-8 rounded-full bg-red-500 text-white border-2 border-[#07090E] shadow-lg active:scale-90 transition-transform flex items-center justify-center"
                          >
                            <X className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Quiet Recently Used Strip when not editing */}
                {!editMode && recentApps.length > 0 && (
                  <div className="pt-2 flex items-center gap-2 overflow-x-auto">
                    <span className="text-[11px] text-zinc-500 whitespace-nowrap shrink-0">
                      Naposledy:
                    </span>
                    {recentApps.slice(0, 4).map((app) => (
                      <button
                        key={`recent-${app.id}`}
                        type="button"
                        onClick={() => onLaunchApp(app)}
                        className="min-h-[36px] px-2.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs text-zinc-300 whitespace-nowrap shrink-0"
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
                className="w-full min-h-[48px] pl-11 pr-10 py-2.5 rounded-2xl bg-zinc-950/85 border border-white/12 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/40"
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

      {/* Fixed Minimal Bottom Quick Dock (72px height + gesture bar safe area) */}
      <nav
        aria-label="Spodný panel telefónu"
        className="fixed bottom-0 left-0 right-0 z-30 pb-safe-dock bg-[#060709]/92 backdrop-blur-md border-t border-white/[0.08]"
      >
        <div className="max-w-xl mx-auto grid grid-cols-4 items-center h-[72px] px-2">
          <button
            type="button"
            onClick={() => handleDockLaunch('dialer')}
            className="min-h-[54px] flex flex-col items-center justify-center gap-1 rounded-2xl text-zinc-300 hover:text-white hover:bg-white/[0.06] active:scale-95 transition-all"
          >
            <Phone className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium">Telefón</span>
          </button>

          <button
            type="button"
            onClick={() => handleDockLaunch('messages')}
            className="min-h-[54px] flex flex-col items-center justify-center gap-1 rounded-2xl text-zinc-300 hover:text-white hover:bg-white/[0.06] active:scale-95 transition-all"
          >
            <MessageSquare className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium">Správy</span>
          </button>

          <button
            type="button"
            onClick={() => handleDockLaunch('camera')}
            className="min-h-[54px] flex flex-col items-center justify-center gap-1 rounded-2xl text-zinc-300 hover:text-white hover:bg-white/[0.06] active:scale-95 transition-all"
          >
            <Camera className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium">Fotoaparát</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeView(activeView === 'drawer' ? 'home' : 'drawer')}
            aria-current={activeView === 'drawer' ? 'page' : undefined}
            className={`min-h-[54px] flex flex-col items-center justify-center gap-1 rounded-2xl active:scale-95 transition-all ${
              activeView === 'drawer'
                ? 'bg-white text-zinc-950'
                : 'text-zinc-200 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <LayoutGrid className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] font-medium">Aplikácie</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
