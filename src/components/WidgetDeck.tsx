import { memo, useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe2,
  ListChecks,
  MapPin,
  Pause,
  Play,
  Plus,
  SkipBack,
  SkipForward,
  Trash2,
  Tv2,
  X,
} from 'lucide-react';
import {
  AMBIENT_TRACKS,
  TV_INPUT_SOURCES,
  WIDGET_CATALOG,
} from '../data/catalog';
import { getNativeTvInputs, switchNativeTvInput } from '../logic/androidBridge';
import { getNextWeatherCityId, LiveWeatherSnapshot } from '../logic/weather';
import { NoteEntry, SleepEndAction, WidgetConfig, WidgetInstance } from '../types/launcher';
import {
  NightModeCard,
  RemindersCard,
  SleepTimerCard,
  TvControlsCard,
} from './ComfortWidgets';
import { TvTextInput } from './TvTextInput';
import { WeatherGlyph } from './WeatherGlyph';

interface WidgetDeckProps {
  widgets: WidgetInstance[];
  editMode: boolean;
  seniorMode: boolean;
  highContrast: boolean;
  now: Date;
  liveWeather: LiveWeatherSnapshot;
  onOpenAddWidget: () => void;
  onMoveWidget: (widgetId: string, dir: 'left' | 'right') => void;
  onRemoveWidget: (widgetId: string) => void;
  onUpdateWidgetConfig: (widgetId: string, patch: Partial<WidgetConfig>) => void;
  onTriggerScreenOff: (reason: string, action?: SleepEndAction) => void;
}

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function WeatherCard({
  widget,
  liveWeather,
  seniorMode,
  onUpdate,
}: {
  widget: WidgetInstance;
  liveWeather: LiveWeatherSnapshot;
  seniorMode: boolean;
  onUpdate: (patch: Partial<WidgetConfig>) => void;
}) {
  const handleCycleCity = () => {
    onUpdate({ cityId: getNextWeatherCityId(widget.config.cityId) });
  };

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
            Počasie {liveWeather.isAuto ? '· Podľa polohy' : ''}
          </p>
          <button
            type="button"
            data-tv-id={`widget-city-${widget.id}`}
            data-testid="widget-weather-city"
            onClick={handleCycleCity}
            aria-label={`Zmeniť mesto počasia, aktuálne ${liveWeather.name}`}
            className={`tv-focusable mt-0.5 inline-flex items-center gap-1.5 font-semibold text-white hover:text-zinc-200 rounded-sm text-left max-w-full ${
              seniorMode ? 'text-lg underline decoration-white/30 underline-offset-4' : 'text-base'
            }`}
          >
            {liveWeather.isAuto && (
              <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{liveWeather.name}</span>
          </button>
        </div>
        {liveWeather.isLive && <WeatherGlyph code={liveWeather.weatherCode} size="md" />}
      </div>

      {!liveWeather.isLive ? <p className="py-4">Počasie zatiaľ nie je dostupné.</p> : <>
      <div className="my-3.5 flex items-baseline justify-between gap-4">
        <span
          className={`font-display font-medium tracking-tight text-white tabular-nums ${
            seniorMode ? 'text-5xl' : 'text-4xl'
          }`}
        >
          {liveWeather.tempC}°
        </span>
        <div className="text-right text-xs text-zinc-300">
          <p className="text-white font-medium">{liveWeather.condition}</p>
          <p className="mt-0.5 text-zinc-400 tabular-nums">
            Pocitovo {liveWeather.feelsLikeC}° · {liveWeather.windKmh} km/h
          </p>
        </div>
      </div>

      <small>Aktualizované {new Date(liveWeather.updatedAt).toLocaleString('sk-SK')}</small>
      </>}
      <div className="space-y-2.5 pt-3 border-t border-white/[0.08]">
        <div className="grid grid-cols-3 gap-2">
          {liveWeather.isLive && liveWeather.forecast.map((slot) => (
            <div key={slot.time} className="text-center">
              <p className="text-[11px] text-zinc-400 tabular-nums">{slot.time}</p>
              <p className="mt-0.5 text-sm font-medium text-zinc-100 tabular-nums">
                {slot.tempC}°
              </p>
            </div>
          ))}
        </div>

        {liveWeather.isLive && liveWeather.dailyForecast.length > 0 && (
          <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-white/[0.07]">
            {liveWeather.dailyForecast.slice(0, 3).map((day) => (
              <div key={day.date} className="flex flex-col items-center gap-0.5 text-center">
                <span className="text-[11px] text-zinc-400 font-medium">{day.dayLabel}</span>
                <WeatherGlyph code={day.weatherCode} size="sm" />
                <span className="text-[11px] tabular-nums text-zinc-200">
                  <span className="font-semibold text-white">{day.maxTempC}°</span>{' '}
                  <span className="text-zinc-500">{day.minTempC}°</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function MediaCard({
  widget,
  seniorMode,
  onUpdate,
}: {
  widget: WidgetInstance;
  seniorMode: boolean;
  onUpdate: (patch: Partial<WidgetConfig>) => void;
}) {
  const trackIndex = widget.config.trackIndex ?? 0;
  const isPlaying = Boolean(widget.config.isPlaying);
  const track = AMBIENT_TRACKS[trackIndex % AMBIENT_TRACKS.length] ?? AMBIENT_TRACKS[0];

  const [progressSec, setProgressSec] = useState(track.initialProgressSec);
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setProgressSec(track.initialProgressSec);
    setImgFailed(false);
  }, [track.id, track.initialProgressSec]);

  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setProgressSec((prev) => (prev + 1 >= track.durationSec ? 0 : prev + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, track.durationSec]);

  const progressPct = Math.min(100, Math.round((progressSec / track.durationSec) * 100));

  const switchTrack = (delta: number) => {
    const nextIdx = (trackIndex + delta + AMBIENT_TRACKS.length) % AMBIENT_TRACKS.length;
    onUpdate({ trackIndex: nextIdx });
  };

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-2">
        <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
          Práve hrá · {isPlaying ? 'Prehráva sa' : 'Pozastavené'}
        </p>
      </div>

      <div className="my-3.5 flex items-center gap-3.5">
        <div
          className="relative w-14 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10"
          style={{
            background: `radial-gradient(circle at 30% 30%, ${track.accentHex}55, #111318 75%)`,
          }}
        >
          {track.coverUrl && !imgFailed ? (
            <img
              src={track.coverUrl}
              alt={`Obal albumu ${track.album}`}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover object-center scale-[1.58]"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div
                className="w-6 h-6 rounded-full border-2"
                style={{ borderColor: track.accentHex }}
              />
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white truncate">{track.title}</p>
          <p className="text-xs text-zinc-400 truncate mt-0.5">
            {track.artist} · {track.album}
          </p>
        </div>
      </div>

      <div>
        <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-white transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <span className="text-xs text-zinc-400 font-mono tabular-nums">
            {formatDuration(progressSec)} / {formatDuration(track.durationSec)}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-tv-id={`media-prev-${widget.id}`}
              onClick={() => switchTrack(-1)}
              aria-label="Predchádzajúca skladba"
              className="tv-focusable p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10"
            >
              <SkipBack className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-tv-id={`media-toggle-${widget.id}`}
              onClick={() => onUpdate({ isPlaying: !isPlaying })}
              aria-label={isPlaying ? 'Pozastaviť prehrávanie' : 'Spustiť prehrávanie'}
              className="tv-focusable inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold"
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4" aria-hidden="true" />
                  {seniorMode && <span>Pauza</span>}
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" aria-hidden="true" />
                  {seniorMode && <span>Prehrať</span>}
                </>
              )}
            </button>
            <button
              type="button"
              data-tv-id={`media-next-${widget.id}`}
              onClick={() => switchTrack(1)}
              aria-label="Nasledujúca skladba"
              className="tv-focusable p-1.5 rounded-md text-zinc-300 hover:text-white hover:bg-white/10"
            >
              <SkipForward className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function NotesCard({
  widget,
  seniorMode,
  onUpdate,
}: {
  widget: WidgetInstance;
  seniorMode: boolean;
  onUpdate: (patch: Partial<WidgetConfig>) => void;
}) {
  const items: NoteEntry[] = widget.config.items ?? [];
  const [draft, setDraft] = useState('');

  const handleToggle = (id: string) => {
    onUpdate({
      items: items.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    });
  };

  const handleDelete = (id: string) => {
    onUpdate({
      items: items.filter((item) => item.id !== id),
    });
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;
    onUpdate({
      items: [
        ...items,
        { id: `note-${Date.now().toString(36)}`, text: trimmed, done: false },
      ].slice(0, 6),
    });
    setDraft('');
  };

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-2">
        <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
          Večerný zoznam
        </p>
        <ListChecks className="w-4 h-4 text-zinc-400" aria-hidden="true" />
      </div>

      <ul className="my-2.5 space-y-1.5 flex-1">
        {items.length === 0 ? (
          <li className="text-xs text-zinc-500 py-2">Zoznam je zatiaľ prázdny.</li>
        ) : (
          items.slice(0, 4).map((item) => (
            <li key={item.id} className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                data-tv-id={`note-toggle-${item.id}`}
                onClick={() => handleToggle(item.id)}
                className="tv-focusable flex items-center gap-2 min-w-0 text-left rounded-sm py-0.5"
              >
                <span
                  className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                    item.done
                      ? 'bg-white border-white text-zinc-950'
                      : 'border-white/35 text-transparent'
                  }`}
                >
                  <Check className="w-2.5 h-2.5" aria-hidden="true" />
                </span>
                <span
                  className={`truncate ${
                    item.done ? 'line-through text-zinc-500' : 'text-zinc-200'
                  }`}
                >
                  {item.text}
                </span>
              </button>
              <button
                type="button"
                data-tv-id={`note-delete-${item.id}`}
                onClick={() => handleDelete(item.id)}
                aria-label={`Odstrániť položku ${item.text}`}
                className="tv-focusable p-1 text-zinc-500 hover:text-zinc-200 rounded-sm shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </li>
          ))
        )}
      </ul>

      <form onSubmit={handleAdd} className="flex items-center gap-1.5 pt-2 border-t border-white/[0.08]">
        <TvTextInput
          tvId={`note-input-${widget.id}`}
          showHint={false}
          wrapperClassName="min-w-0 flex-1"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Pridať film alebo poznámku..."
          aria-label="Nová položka do večerného zoznamu"
          className="tv-focusable w-full bg-transparent text-xs text-white placeholder:text-zinc-500 py-1 px-1.5 rounded-md"
        />
        <button
          type="submit"
          data-tv-id={`note-add-${widget.id}`}
          aria-label="Pridať do večerného zoznamu"
          className="tv-focusable px-2.5 py-1 text-xs font-medium rounded-md bg-white/[0.1] text-zinc-100 hover:bg-white/[0.18] shrink-0"
        >
          Pridať
        </button>
      </form>
    </div>
  );
}

function InputsCard({
  widget,
  seniorMode,
  onUpdate,
}: {
  widget: WidgetInstance;
  seniorMode: boolean;
  onUpdate: (patch: Partial<WidgetConfig>) => void;
}) {
  const nativeInputs = getNativeTvInputs();
  const useNative = nativeInputs.length > 0;
  const activeId = widget.config.activeInputId ?? (useNative ? nativeInputs[0].id : 'hdmi1');

  const displaySources = useNative
    ? nativeInputs.slice(0, 4).map((src) => ({
        id: src.id,
        label: src.label,
        port: src.type.toUpperCase(),
        signal: src.connected ? 'Pripojené' : 'Pohotovosť',
        connected: src.connected,
      }))
    : TV_INPUT_SOURCES.map((src) => ({ ...src, connected: src.id === activeId }));

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-2 mb-2.5">
        <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
          HDMI vstupy
        </p>
        <Tv2 className="w-4 h-4 text-zinc-400" aria-hidden="true" />
      </div>

      <div className="space-y-1.5">
        {displaySources.map((source) => {
          const active = source.id === activeId;
          return (
            <button
              key={source.id}
              type="button"
              data-tv-id={`input-${source.id}`}
              onClick={() => {
                onUpdate({ activeInputId: source.id });
                if (useNative) {
                  switchNativeTvInput(source.id);
                }
              }}
              className={`tv-focusable w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-left ${
                active
                  ? 'bg-white text-zinc-950'
                  : 'bg-white/[0.05] text-zinc-200 hover:bg-white/[0.11]'
              }`}
            >
              <div className="min-w-0 flex items-center gap-2">
                {useNative && (
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      source.connected ? 'bg-emerald-400' : 'bg-zinc-500'
                    }`}
                  />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-semibold truncate">{source.label}</p>
                  <p
                    className={`text-[11px] truncate ${
                      active ? 'text-zinc-600' : 'text-zinc-400'
                    }`}
                  >
                    {source.port} · {source.signal}
                  </p>
                </div>
              </div>
              <span
                className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                  active ? 'text-zinc-900' : 'text-zinc-400'
                }`}
              >
                {active ? 'Aktívny' : 'Prepnúť'}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WorldClockCard({ now, seniorMode }: { now: Date; seniorMode: boolean }) {
  const zones = [
    { city: 'Bratislava', tz: 'Europe/Bratislava' },
    { city: 'Londýn', tz: 'Europe/London' },
    { city: 'Tokio', tz: 'Asia/Tokyo' },
  ];

  const formatTz = (tz: string) => {
    try {
      return new Intl.DateTimeFormat('sk-SK', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: tz,
      }).format(now);
    } catch {
      return '--:--';
    }
  };

  return (
    <div className="flex flex-col justify-between h-full">
      <div className="flex items-center justify-between gap-2 mb-3">
        <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
          Svetový čas
        </p>
        <Globe2 className="w-4 h-4 text-zinc-400" aria-hidden="true" />
      </div>

      <div className="space-y-2.5">
        {zones.map((z) => (
          <div
            key={z.city}
            className="flex items-center justify-between gap-4 pb-2 border-b border-white/[0.06] last:border-b-0 last:pb-0"
          >
            <span className="text-sm text-zinc-200">{z.city}</span>
            <span className="font-mono text-base font-medium text-white tabular-nums">
              {formatTz(z.tz)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export const WidgetDeck = memo(function WidgetDeck({
  widgets,
  editMode,
  seniorMode,
  highContrast,
  now,
  liveWeather,
  onOpenAddWidget,
  onMoveWidget,
  onRemoveWidget,
  onUpdateWidgetConfig,
  onTriggerScreenOff,
}: WidgetDeckProps) {
  const catalogNameMap = new Map(WIDGET_CATALOG.map((w) => [w.type, w.name]));

  return (
    <section aria-labelledby="widgets-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-1">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2
            id="widgets-heading"
            className="font-display text-lg sm:text-[20px] font-medium tracking-[-0.02em] text-white"
          >
            Widgety a ovládanie
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
            {widgets.length} z {WIDGET_CATALOG.length}
          </span>
        </div>

        <button
          type="button"
          data-tv-id="add-widget-btn"
          onClick={onOpenAddWidget}
          className={`tv-focusable inline-flex items-center gap-1.5 font-medium text-zinc-200 hover:text-white rounded-full whitespace-nowrap shrink-0 transition-colors ${
            highContrast
              ? 'border border-white/35 bg-white/[0.08]'
              : 'marse-floating-nav hover:bg-white/[0.12]'
          } ${seniorMode ? 'px-4 py-2 text-sm' : 'px-4 py-1.5 text-xs'}`}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Pridať widget</span>
        </button>
      </div>

      {widgets.length === 0 ? (
        <div className="marse-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 rounded-[24px] border-dashed border-white/[0.20]">
          <div className="flex items-center gap-3">
            <Clock className="w-5 h-5 text-zinc-400 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-medium text-zinc-100">Žiadne aktívne widgety</p>
              <p className="text-xs text-zinc-400 mt-0.5">
                Pridajte si časovač vypnutia, ovládanie zvuku a reči, ochranu očí alebo pripomienky.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-tv-id="empty-add-widget-btn"
            onClick={onOpenAddWidget}
            className="tv-focusable px-5 py-2 text-xs font-semibold rounded-full bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
          >
            Pridať prvý widget
          </button>
        </div>
      ) : (
        <div
          data-testid="widget-grid"
          className={`grid gap-4 sm:gap-5 ${
            seniorMode
              ? 'grid-cols-1 lg:grid-cols-2'
              : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {widgets.map((widget, index) => {
            const label = catalogNameMap.get(widget.type) ?? widget.type;
            return (
              <article
                key={widget.id}
                data-testid={`widget-card-${widget.type}`}
                className={`relative rounded-[24px] p-5 sm:p-6 border transition-colors min-h-[214px] flex flex-col overflow-hidden ${
                  highContrast
                    ? 'bg-[#08090D] border-white/28'
                    : editMode
                      ? 'bg-[#0E121B]/95 border-white/28'
                      : 'marse-surface border-white/[0.11]'
                }`}
              >
                {!highContrast && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-7 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
                  />
                )}
                {editMode && (
                  <div className="flex items-center justify-between gap-2 pb-3 mb-3 border-b border-white/12">
                    <span className="text-xs font-medium text-zinc-300 truncate">
                      {index + 1}. {label}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        data-tv-id={`widget-move-left-${widget.id}`}
                        disabled={index === 0}
                        onClick={() => onMoveWidget(widget.id, 'left')}
                        aria-label={`Posunúť widget ${label} doľava`}
                        className="tv-focusable min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-white/[0.1] text-zinc-100 hover:bg-white/[0.2] disabled:opacity-30"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tv-id={`widget-move-right-${widget.id}`}
                        disabled={index === widgets.length - 1}
                        onClick={() => onMoveWidget(widget.id, 'right')}
                        aria-label={`Posunúť widget ${label} doprava`}
                        className="tv-focusable min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg bg-white/[0.1] text-zinc-100 hover:bg-white/[0.2] disabled:opacity-30"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tv-id={`widget-remove-${widget.id}`}
                        onClick={() => onRemoveWidget(widget.id)}
                        aria-label={`Odstrániť widget ${label}`}
                        className="tv-focusable min-h-[36px] inline-flex items-center gap-1.5 px-2.5 rounded-lg bg-red-500/20 text-red-200 hover:bg-red-500/35 border border-red-400/25 text-xs font-medium whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Odstrániť</span>
                      </button>
                    </div>
                  </div>
                )}

                <div
                  data-edit-inactive={editMode ? 'true' : undefined}
                  aria-hidden={editMode ? true : undefined}
                  className={`flex-1 transition-opacity duration-150 ${
                    editMode ? 'pointer-events-none opacity-55 select-none' : ''
                  }`}
                >
                  {widget.type === 'sleepTimer' && (
                    <SleepTimerCard
                      widget={widget}
                      seniorMode={seniorMode}
                      onUpdate={(patch) => onUpdateWidgetConfig(widget.id, patch)}
                      onTriggerScreenOff={onTriggerScreenOff}
                    />
                  )}
                  {widget.type === 'tvControls' && (
                    <TvControlsCard
                      widget={widget}
                      seniorMode={seniorMode}
                      onUpdate={(patch) => onUpdateWidgetConfig(widget.id, patch)}
                    />
                  )}
                  {widget.type === 'nightMode' && (
                    <NightModeCard
                      widget={widget}
                      seniorMode={seniorMode}
                      onUpdate={(patch) => onUpdateWidgetConfig(widget.id, patch)}
                      onTriggerScreenOff={onTriggerScreenOff}
                    />
                  )}
                  {widget.type === 'reminders' && (
                    <RemindersCard
                      widget={widget}
                      seniorMode={seniorMode}
                      onUpdate={(patch) => onUpdateWidgetConfig(widget.id, patch)}
                    />
                  )}
                  {widget.type === 'weather' && (
                    <WeatherCard
                      widget={widget}
                      liveWeather={liveWeather}
                      seniorMode={seniorMode}
                      onUpdate={(patch) => onUpdateWidgetConfig(widget.id, patch)}
                    />
                  )}
                  {widget.type === 'media' && (
                    <MediaCard
                      widget={widget}
                      seniorMode={seniorMode}
                      onUpdate={(patch) => onUpdateWidgetConfig(widget.id, patch)}
                    />
                  )}
                  {widget.type === 'notes' && (
                    <NotesCard
                      widget={widget}
                      seniorMode={seniorMode}
                      onUpdate={(patch) => onUpdateWidgetConfig(widget.id, patch)}
                    />
                  )}
                  {widget.type === 'inputs' && (
                    <InputsCard
                      widget={widget}
                      seniorMode={seniorMode}
                      onUpdate={(patch) => onUpdateWidgetConfig(widget.id, patch)}
                    />
                  )}
                  {widget.type === 'worldClock' && (
                    <WorldClockCard now={now} seniorMode={seniorMode} />
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
});
