import { useEffect, useState } from 'react';
import { TvTextInput } from './TvTextInput';
import {
  Bell,
  Check,
  Eye,
  Minus,
  Moon,
  Plus,
  Power,
  RotateCcw,
  Subtitles,
  SunDim,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { SLEEP_END_ACTION_LABELS } from '../data/catalog';
import { getNativeBridge, syncNativeVolumeIfAvailable } from '../logic/androidBridge';
import {
  cancelNativeTvSleepTimer,
  readNativeSleepTimerState,
  scheduleNativeTvSleepTimer,
} from '../logic/systemTools';
import {
  ReminderEntry,
  SleepEndAction,
  WidgetConfig,
  WidgetInstance,
} from '../types/launcher';

function formatTimerClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
}

const SLEEP_PRESETS = [15, 30, 45, 60, 90, 120];
const SLEEP_ACTIONS: SleepEndAction[] = ['sleep', 'fadeSleep', 'screenOff'];

export function SleepTimerCard({
  widget,
  seniorMode,
  onUpdate,
  onTriggerScreenOff,
}: {
  widget: WidgetInstance;
  seniorMode: boolean;
  onUpdate: (patch: Partial<WidgetConfig>) => void;
  onTriggerScreenOff: (reason: string, action?: SleepEndAction) => void;
}) {
  const presetMinutes = widget.config.presetMinutes ?? 30;
  const endAction: SleepEndAction = widget.config.endAction ?? 'sleep';
  const [remainingSec, setRemainingSec] = useState(() => {
    const nativeState = readNativeSleepTimerState();
    return nativeState?.running ? nativeState.remainingSec : presetMinutes * 60;
  });
  const [running, setRunning] = useState(() => {
    const nativeState = readNativeSleepTimerState();
    return Boolean(nativeState?.running);
  });

  // Keep UI countdown synced with the native Android TV background timer when returning from apps
  useEffect(() => {
    const syncFromNative = () => {
      const nativeState = readNativeSleepTimerState();
      if (!nativeState) return;
      if (nativeState.running) {
        setRemainingSec(nativeState.remainingSec);
        setRunning(true);
      } else {
        setRunning(false);
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncFromNative();
      }
    };
    window.addEventListener('focus', syncFromNative);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('focus', syncFromNative);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          // On native Android TV, the background Kotlin scheduler already executes standby;
          // in web preview (no bridge), trigger the preview fallback directly.
          if (!getNativeBridge()) {
            onTriggerScreenOff(SLEEP_END_ACTION_LABELS[endAction], endAction);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running, endAction, onTriggerScreenOff]);

  const handleSelectPreset = (min: number) => {
    onUpdate({ presetMinutes: min });
    const nextSec = min * 60;
    setRemainingSec(nextSec);
    if (running) {
      scheduleNativeTvSleepTimer(nextSec, endAction);
    } else {
      cancelNativeTvSleepTimer();
    }
  };

  const adjustMinutes = (deltaMin: number) => {
    setRemainingSec((prev) => {
      const next = Math.max(60, Math.min(180 * 60, prev + deltaMin * 60));
      if (running) {
        scheduleNativeTvSleepTimer(next, endAction);
      }
      return next;
    });
  };

  const cycleEndAction = () => {
    const idx = SLEEP_ACTIONS.indexOf(endAction);
    const next = SLEEP_ACTIONS[(idx + 1) % SLEEP_ACTIONS.length];
    onUpdate({ endAction: next });
    if (running && remainingSec > 0) {
      scheduleNativeTvSleepTimer(remainingSec, next);
    }
  };

  const handleToggleRunning = () => {
    if (running) {
      setRunning(false);
      cancelNativeTvSleepTimer();
    } else {
      const nextSec = remainingSec > 0 ? remainingSec : presetMinutes * 60;
      setRemainingSec(nextSec);
      setRunning(true);
      scheduleNativeTvSleepTimer(nextSec, endAction);
    }
  };

  const handleReset = () => {
    setRunning(false);
    cancelNativeTvSleepTimer();
    setRemainingSec(presetMinutes * 60);
  };

  const handleSleepNow = () => {
    setRunning(false);
    cancelNativeTvSleepTimer();
    onTriggerScreenOff(SLEEP_END_ACTION_LABELS[endAction], endAction);
  };

  return (
    <div className="flex flex-col justify-between h-full gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
            Časovač vypnutia
          </p>
          <p className="mt-0.5 text-xs text-zinc-300">
            {running
              ? `Aktívny aj na pozadí · ${SLEEP_END_ACTION_LABELS[endAction]}`
              : remainingSec === 0
                ? 'Časovač skončil'
                : endAction === 'screenOff'
                  ? 'Len zhasnutie obrazu'
                  : 'Pohotovostný režim (rýchly štart)'}
          </p>
        </div>
        <Timer className="w-5 h-5 text-zinc-300 shrink-0" aria-hidden="true" />
      </div>

      {/* Main Countdown + Fine +/- 5 min */}
      <div className="flex items-center justify-between gap-3">
        <span
          className={`font-mono font-medium tracking-tight text-white tabular-nums ${
            seniorMode ? 'text-4xl' : 'text-3xl'
          }`}
        >
          {formatTimerClock(remainingSec)}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-tv-id={`sleep-minus-${widget.id}`}
            onClick={() => adjustMinutes(-5)}
            aria-label="Ubrať 5 minút z časovača"
            className="tv-focusable px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white/[0.08] text-zinc-100 hover:bg-white/[0.16] tabular-nums"
          >
            −5m
          </button>
          <button
            type="button"
            data-tv-id={`sleep-plus-${widget.id}`}
            onClick={() => adjustMinutes(5)}
            aria-label="Pridať 5 minút k časovaču"
            className="tv-focusable px-2.5 py-1.5 text-xs font-medium rounded-lg bg-white/[0.08] text-zinc-100 hover:bg-white/[0.16] tabular-nums"
          >
            +5m
          </button>
        </div>
      </div>

      {/* Extended Duration Presets */}
      <div className="grid grid-cols-6 gap-1">
        {SLEEP_PRESETS.map((min) => {
          const active = presetMinutes === min;
          return (
            <button
              key={min}
              type="button"
              data-tv-id={`sleep-preset-${min}`}
              onClick={() => handleSelectPreset(min)}
              aria-label={`Nastaviť časovač vypnutia na ${min} minút`}
              className={`tv-focusable py-1.5 text-xs font-medium rounded-md tabular-nums ${
                active
                  ? 'bg-white text-zinc-950'
                  : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.13]'
              }`}
            >
              {min}m
            </button>
          );
        })}
      </div>

      {/* End Action Selector */}
      <button
        type="button"
        data-tv-id={`sleep-action-${widget.id}`}
        onClick={cycleEndAction}
        aria-label={`Zmeniť akciu po vypršaní, aktuálne ${SLEEP_END_ACTION_LABELS[endAction]}`}
        className="tv-focusable w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/[0.08] text-xs text-left"
      >
        <span className="text-zinc-400">Po vypršaní</span>
        <span className="font-medium text-white">{SLEEP_END_ACTION_LABELS[endAction]}</span>
      </button>

      {/* Primary Action Controls */}
      <div className="flex items-center gap-2 pt-2 border-t border-white/[0.08]">
        <button
          type="button"
          data-tv-id={`sleep-toggle-${widget.id}`}
          onClick={handleToggleRunning}
          className={`tv-focusable flex-1 font-medium rounded-lg whitespace-nowrap ${
            seniorMode ? 'py-2.5 px-3 text-sm' : 'py-2 px-3 text-xs'
          } ${
            running
              ? 'bg-white text-zinc-950 hover:bg-zinc-200'
              : 'bg-white/[0.12] text-white hover:bg-white/[0.2]'
          }`}
        >
          {running ? 'Pozastaviť' : 'Spustiť časovač'}
        </button>
        <button
          type="button"
          data-tv-id={`sleep-now-${widget.id}`}
          onClick={handleSleepNow}
          aria-label="Uspať televízor okamžite do pohotovostného režimu"
          title="Uspať TV teraz (rýchly štart)"
          className={`tv-focusable rounded-lg bg-white/[0.07] text-zinc-200 hover:text-white hover:bg-white/[0.16] inline-flex items-center gap-1.5 whitespace-nowrap ${
            seniorMode ? 'px-3 py-2.5 text-sm' : 'px-2.5 py-2 text-xs'
          }`}
        >
          <Power className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Teraz</span>
        </button>
        <button
          type="button"
          data-tv-id={`sleep-reset-${widget.id}`}
          onClick={handleReset}
          aria-label="Resetovať časovač vypnutia"
          className={`tv-focusable rounded-lg bg-white/[0.07] text-zinc-200 hover:text-white hover:bg-white/[0.15] inline-flex items-center gap-1.5 ${
            seniorMode ? 'px-3 py-2.5 text-sm' : 'p-2'
          }`}
        >
          <RotateCcw className="w-4 h-4" aria-hidden="true" />
          {seniorMode && <span>Reset</span>}
        </button>
      </div>
    </div>
  );
}

export function TvControlsCard({
  widget,
  seniorMode,
  onUpdate,
}: {
  widget: WidgetInstance;
  seniorMode: boolean;
  onUpdate: (patch: Partial<WidgetConfig>) => void;
}) {
  const volume = widget.config.volume ?? 42;
  const muted = Boolean(widget.config.muted);
  const subtitlesEnabled = Boolean(widget.config.subtitlesEnabled);
  const voiceBoost = widget.config.voiceBoost ?? true;

  const changeVolume = (delta: number) => {
    const next = Math.max(0, Math.min(100, volume + delta));
    const nextMuted = next === 0;
    onUpdate({ volume: next, muted: nextMuted });
    syncNativeVolumeIfAvailable(next, nextMuted);
  };

  return (
    <div className="flex flex-col justify-between h-full gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
            Ovládanie zvuku a reči
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            {muted ? 'Zvuk je stlmený' : `Hlasitosť ${volume} %`}
          </p>
        </div>
        {muted ? (
          <VolumeX className="w-5 h-5 text-zinc-400 shrink-0" aria-hidden="true" />
        ) : (
          <Volume2 className="w-5 h-5 text-zinc-200 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Big Volume Controls */}
      <div className="space-y-2.5">
        <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-150 ${
              muted ? 'bg-zinc-600' : 'bg-white'
            }`}
            style={{ width: `${muted ? 0 : volume}%` }}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            data-tv-id={`vol-down-${widget.id}`}
            onClick={() => changeVolume(-6)}
            aria-label="Znížiť hlasitosť"
            className="tv-focusable inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-xs font-medium text-white"
          >
            <Minus className="w-4 h-4" aria-hidden="true" />
            <span>Tichšie</span>
          </button>
          <button
            type="button"
            data-tv-id={`vol-mute-${widget.id}`}
            onClick={() => {
              const nextMuted = !muted;
              onUpdate({ muted: nextMuted });
              syncNativeVolumeIfAvailable(volume, nextMuted);
            }}
            aria-label={muted ? 'Zapnúť zvuk' : 'Stlmiť zvuk'}
            className={`tv-focusable inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg text-xs font-medium ${
              muted
                ? 'bg-white text-zinc-950'
                : 'bg-white/[0.08] text-zinc-200 hover:bg-white/[0.16]'
            }`}
          >
            <span>{muted ? 'Zapnúť' : 'Stlmiť'}</span>
          </button>
          <button
            type="button"
            data-tv-id={`vol-up-${widget.id}`}
            onClick={() => changeVolume(6)}
            aria-label="Zvýšiť hlasitosť"
            className="tv-focusable inline-flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.16] text-xs font-medium text-white"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Hlasnejšie</span>
          </button>
        </div>
      </div>

      {/* Senior-helpful speech boost & subtitles toggles */}
      <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.08]">
        <button
          type="button"
          data-tv-id={`voice-boost-${widget.id}`}
          aria-pressed={voiceBoost}
          onClick={() => onUpdate({ voiceBoost: !voiceBoost })}
          className={`tv-focusable px-3 py-2 rounded-lg border text-left ${
            voiceBoost
              ? 'bg-white/[0.14] border-white/30 text-white'
              : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <p className="text-xs font-semibold">Čistý hlas</p>
          <p className="text-[11px] opacity-80 mt-0.5">
            {voiceBoost ? 'Zapnuté' : 'Vypnuté'}
          </p>
        </button>
        <button
          type="button"
          data-tv-id={`subtitles-${widget.id}`}
          aria-pressed={subtitlesEnabled}
          onClick={() => onUpdate({ subtitlesEnabled: !subtitlesEnabled })}
          className={`tv-focusable px-3 py-2 rounded-lg border text-left ${
            subtitlesEnabled
              ? 'bg-white/[0.14] border-white/30 text-white'
              : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <p className="text-xs font-semibold inline-flex items-center gap-1.5">
            <Subtitles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Titulky</span>
          </p>
          <p className="text-[11px] opacity-80 mt-0.5">
            {subtitlesEnabled ? 'Zapnuté' : 'Vypnuté'}
          </p>
        </button>
      </div>
    </div>
  );
}

export function NightModeCard({
  widget,
  seniorMode,
  onUpdate,
  onTriggerScreenOff,
}: {
  widget: WidgetInstance;
  seniorMode: boolean;
  onUpdate: (patch: Partial<WidgetConfig>) => void;
  onTriggerScreenOff: (reason: string) => void;
}) {
  const warmFilter = Boolean(widget.config.warmFilter);
  const dimmedScreen = Boolean(widget.config.dimmedScreen);

  return (
    <div className="flex flex-col justify-between h-full gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
            Ochrana očí a obrazovka
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            Príjemné večerné sledovanie bez oslnenia
          </p>
        </div>
        <Moon className="w-5 h-5 text-zinc-300 shrink-0" aria-hidden="true" />
      </div>

      <div className="space-y-2">
        <button
          type="button"
          data-tv-id={`night-warm-${widget.id}`}
          aria-pressed={warmFilter}
          onClick={() => onUpdate({ warmFilter: !warmFilter })}
          className={`tv-focusable w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border text-left ${
            warmFilter
              ? 'bg-amber-500/20 border-amber-300/40 text-white'
              : 'bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.09]'
          }`}
        >
          <span className="inline-flex items-center gap-2 text-xs font-medium">
            <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Teplý večerný filter</span>
          </span>
          <span className="text-xs font-semibold">
            {warmFilter ? 'Zapnutý' : 'Vypnutý'}
          </span>
        </button>

        <button
          type="button"
          data-tv-id={`night-dim-${widget.id}`}
          aria-pressed={dimmedScreen}
          onClick={() => onUpdate({ dimmedScreen: !dimmedScreen })}
          className={`tv-focusable w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border text-left ${
            dimmedScreen
              ? 'bg-white/[0.15] border-white/30 text-white'
              : 'bg-white/[0.04] border-white/[0.08] text-zinc-200 hover:bg-white/[0.09]'
          }`}
        >
          <span className="inline-flex items-center gap-2 text-xs font-medium">
            <SunDim className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Znížený nočný jas</span>
          </span>
          <span className="text-xs font-semibold">
            {dimmedScreen ? 'Zapnutý' : 'Vypnutý'}
          </span>
        </button>
      </div>

      <button
        type="button"
        data-tv-id={`night-screen-off-${widget.id}`}
        onClick={() => onTriggerScreenOff('Režim zhasnutej obrazovky (len zvuk)')}
        className="tv-focusable w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200"
      >
        <Power className="w-4 h-4" aria-hidden="true" />
        <span>Zhasnúť obrazovku teraz</span>
      </button>
    </div>
  );
}

export function RemindersCard({
  widget,
  seniorMode,
  onUpdate,
}: {
  widget: WidgetInstance;
  seniorMode: boolean;
  onUpdate: (patch: Partial<WidgetConfig>) => void;
}) {
  const reminders: ReminderEntry[] = widget.config.reminders ?? [];
  const [timeDraft, setTimeDraft] = useState('18:00');
  const [labelDraft, setLabelDraft] = useState('');

  const handleToggle = (id: string) => {
    onUpdate({
      reminders: reminders.map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    });
  };

  const handleDelete = (id: string) => {
    onUpdate({
      reminders: reminders.filter((item) => item.id !== id),
    });
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const label = labelDraft.trim();
    if (!label) return;
    onUpdate({
      reminders: [
        ...reminders,
        {
          id: `rem-${Date.now().toString(36)}`,
          time: timeDraft || '18:00',
          label,
          done: false,
        },
      ].slice(0, 6),
    });
    setLabelDraft('');
  };

  return (
    <div className="flex flex-col justify-between h-full gap-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className={`${seniorMode ? 'text-sm font-semibold text-zinc-200' : 'text-xs font-medium text-zinc-400'}`}>
            Denné pripomienky
          </p>
          <p className="mt-0.5 text-xs text-zinc-400">
            Lieky, správy alebo dôležité časy
          </p>
        </div>
        <Bell className="w-5 h-5 text-zinc-300 shrink-0" aria-hidden="true" />
      </div>

      <ul className="space-y-1.5 flex-1">
        {reminders.length === 0 ? (
          <li className="text-xs text-zinc-500 py-2">Žiadne pripomienky na dnes.</li>
        ) : (
          reminders.slice(0, 4).map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-2 py-1 border-b border-white/[0.06] last:border-b-0"
            >
              <button
                type="button"
                data-tv-id={`reminder-toggle-${item.id}`}
                onClick={() => handleToggle(item.id)}
                className="tv-focusable flex items-center gap-2.5 min-w-0 text-left rounded-sm py-0.5"
              >
                <span
                  className={`w-4 h-4 rounded-sm border flex items-center justify-center shrink-0 ${
                    item.done
                      ? 'bg-white border-white text-zinc-950'
                      : 'border-white/35 text-transparent'
                  }`}
                >
                  <Check className="w-3 h-3" aria-hidden="true" />
                </span>
                <span className="font-mono text-xs text-zinc-400 tabular-nums shrink-0">
                  {item.time}
                </span>
                <span
                  className={`text-xs truncate ${
                    item.done ? 'line-through text-zinc-500' : 'text-zinc-100 font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
              <button
                type="button"
                data-tv-id={`reminder-delete-${item.id}`}
                onClick={() => handleDelete(item.id)}
                aria-label={`Odstrániť pripomienku ${item.label}`}
                className="tv-focusable p-1 text-zinc-500 hover:text-zinc-200 rounded-sm shrink-0"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </li>
          ))
        )}
      </ul>

      <form
        onSubmit={handleAdd}
        className="flex items-center gap-1.5 pt-2 border-t border-white/[0.08]"
      >
        <TvTextInput
          tvId={`reminder-time-${widget.id}`}
          showHint={false}
          wrapperClassName="w-[74px] shrink-0"
          type="time"
          value={timeDraft}
          onChange={(e) => setTimeDraft(e.target.value)}
          aria-label="Čas pripomienky"
          className="tv-focusable w-full bg-white/[0.06] border border-white/10 rounded-md px-1.5 py-1 text-xs font-mono text-zinc-200"
        />
        <TvTextInput
          tvId={`reminder-label-${widget.id}`}
          showHint={false}
          wrapperClassName="min-w-0 flex-1"
          type="text"
          value={labelDraft}
          onChange={(e) => setLabelDraft(e.target.value)}
          placeholder="Pridať pripomienku..."
          aria-label="Text novej pripomienky"
          className="tv-focusable w-full bg-transparent text-xs text-white placeholder:text-zinc-500 py-1 px-1.5 rounded-md"
        />
        <button
          type="submit"
          data-tv-id={`reminder-add-${widget.id}`}
          aria-label="Uložiť pripomienku"
          className="tv-focusable px-2.5 py-1 text-xs font-medium rounded-md bg-white/[0.12] text-zinc-100 hover:bg-white/[0.2] shrink-0"
        >
          Pridať
        </button>
      </form>
    </div>
  );
}
