import { useEffect, useMemo, useState } from 'react';
import type { LauncherSettings, TvPerformanceMode } from '../types/launcher';
import {
  Accessibility,
  Bluetooth,
  HardDrive,
  Monitor,
  Moon,
  Palette,
  Play,
  Sunrise,
  Settings,
  Tv2,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import {
  getNativeBridge,
  getNativeTvInputs,
  switchNativeTvInput,
  TvInputSource,
} from '../logic/androidBridge';

type Scene = LauncherSettings['horizonScene'];
const scenes: Record<Scene, string> = {auto:'Podľa času', sunrise:'Svitanie', forest:'Horské jazero', moon:'Mesačná noc'};

interface TvQuickSettingsPanelProps {
  scene: Scene;
  onScene: (scene: Scene) => void;
  seniorMode: boolean;
  onToggleSenior: () => void;
  performanceMode: TvPerformanceMode;
  onCyclePerformance: () => void;
  evening: boolean;
  highContrast: boolean;
  onToggleEvening: () => void;
  onClose: () => void;
  onQuickOptimize: () => void;
  onOpenAppearance: () => void;
  onOpenAmbientClock?: () => void;
  volumePercent: number;
  muted: boolean;
  onChangeVolume: (nextPercent: number) => void;
  onToggleMute: () => void;
  onFeedback: (message: string) => void;
}

interface SettingsRow {
  id: string;
  section: string;
  label: string;
  hint: string;
  icon: typeof Wifi;
}

const SETTINGS_ROWS: SettingsRow[] = [
  { id: 'qs-wifi', section: 'wifi', label: 'Wi-Fi a sieť', hint: 'Pripojenie a Ethernet', icon: Wifi },
  {
    id: 'qs-bluetooth',
    section: 'bluetooth',
    label: 'Bluetooth a ovládače',
    hint: 'Párovanie príslušenstva',
    icon: Bluetooth,
  },
  {
    id: 'qs-accessibility',
    section: 'accessibility',
    label: 'Prístupnosť',
    hint: 'Služba Marse OS a uľahčenie',
    icon: Accessibility,
  },
  {
    id: 'qs-display',
    section: 'display',
    label: 'Obraz a displej',
    hint: 'Rozlíšenie, HDR, jas',
    icon: Monitor,
  },
  {
    id: 'qs-sound',
    section: 'sound',
    label: 'Zvuk a výstup',
    hint: 'HDMI audio a efekty',
    icon: Volume2,
  },
  {
    id: 'qs-storage',
    section: 'storage',
    label: 'Úložisko',
    hint: 'Miesto a pamäť TV',
    icon: HardDrive,
  },
  {
    id: 'qs-all',
    section: 'all',
    label: 'Všetky nastavenia TV',
    hint: 'Kompletné systémové menu',
    icon: Settings,
  },
];

export function TvQuickSettingsPanel({
  scene, onScene, seniorMode, onToggleSenior, performanceMode, onCyclePerformance, evening, highContrast, onToggleEvening,
  onClose,
  onQuickOptimize,
  onOpenAppearance,
  onOpenAmbientClock,
  volumePercent,
  muted,
  onChangeVolume,
  onToggleMute,
  onFeedback,
}: TvQuickSettingsPanelProps) {
  const tvInputs: TvInputSource[] = useMemo(() => getNativeTvInputs(), []);

  const native = getNativeBridge();
  const [wake, setWake] = useState(() => native?.isWakeVideoEnabled?.() ?? true);
  const mode = { auto: 'Auto', speed: 'Lite', quality: 'Kvalita' }[performanceMode];

  useEffect(() => {
    const previous = document.activeElement;
    const frame = window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>('[data-tv-id="qs-performance"]');
      if (target) {
        target.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      }
    });
    return () => {
      window.cancelAnimationFrame(frame);
      if (previous instanceof HTMLElement && previous.isConnected && !document.querySelector('[aria-modal="true"]')) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  const handleOpenSection = (row: SettingsRow) => {
    const bridge = getNativeBridge();
    if (bridge && typeof bridge.openSettingsSection === 'function') {
      const ok = bridge.openSettingsSection(row.section);
      if (ok) {
        onClose();
        return;
      }
    }
    if (bridge && typeof bridge.openSystemSettings === 'function' && bridge.openSystemSettings()) {
      onClose();
      return;
    }
    onFeedback(`Otváram: ${row.label} (dostupné na Android TV)`);
  };

  const displayVol = muted ? 0 : volumePercent;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rýchle nastavenia TV"
      data-testid="tv-quick-settings-panel"
      className="fixed inset-0 z-[65] flex justify-end bg-[#040508]/70"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="marse-vision-modal marse-qs-enter relative w-full max-w-[392px] h-full flex flex-col border-l border-white/[0.14] overflow-hidden">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/38 to-transparent"
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-6 pt-6 pb-4 shrink-0 border-b border-white/[0.08]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[14px] bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
              <Settings className="w-5 h-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-xl font-medium tracking-[-0.02em] text-white truncate">
                Rýchle nastavenia
              </h2>
              <p className="text-xs text-cyan-200 tracking-widest">MARSE OS · HORIZON</p>
            </div>
          </div>

          <button
            type="button"
            data-tv-id="qs-close-btn"
            onClick={onClose}
            aria-label="Zavrieť rýchle nastavenia"
            className="tv-focusable w-9 h-9 rounded-full inline-flex items-center justify-center bg-white/[0.07] hover:bg-white/[0.16] border border-white/[0.12] text-zinc-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Clean Uncluttered Body (remote key mapping moved to Launcher Settings) */}
        <div
          data-tv-scroll-container="true"
          className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-4"
        >
          <div className="nova-controls">
            <button data-tv-id="qs-performance" onClick={onCyclePerformance}>
              <Zap /><span>Výkon</span><strong>{mode}</strong>
            </button>
            <button data-tv-id="qs-evening" aria-pressed={evening && !highContrast}
              onClick={() => highContrast ? onFeedback('Najprv vypni vysoký kontrast') : onToggleEvening()}>
              <Moon /><span>Večerný režim</span><strong>{evening && !highContrast ? 'Zap.' : 'Vyp.'}</strong>
            </button>
            {native?.setWakeVideoEnabled && (
              <button data-tv-id="qs-intro" aria-pressed={wake} onClick={() => {
                native.setWakeVideoEnabled?.(!wake);
                setWake(!wake);
              }}>
                <Sunrise /><span>Pri prebudení</span><strong>{wake ? 'Video' : 'Bez videa'}</strong>
              </button>
            )}
            {native?.previewWakeVideo && (
              <button data-tv-id="qs-preview" onClick={() => native.previewWakeVideo?.()}>
                <Play /><span>Prehrať úvod</span><strong>2,8 s</strong>
              </button>
            )}
          </div>
          <button data-tv-id="qs-readable" className="tv-focusable horizon-more" aria-pressed={seniorMode} onClick={onToggleSenior}>
            {seniorMode ? 'Vrátiť pôvodný vzhľad' : 'Veľké písmo a jednoduchá plocha'}
          </button>
          {!highContrast && <div className="scene-picker">
            {(Object.keys(scenes) as Scene[]).map(id => (
              <button key={id} className="tv-focusable" data-tv-id={'scene-' + id}
                aria-pressed={scene === id} onClick={() => onScene(id)}>
                <span data-landscape={id} />{scenes[id]}
              </button>
            ))}
          </div>}
          {/* Quick Volume Control */}
          <div className="marse-liquid-inset rounded-[20px] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-300">Hlasitosť TV</span>
              <span className="font-mono text-xs text-white tabular-nums">
                {muted ? 'Stlmené' : `${displayVol} %`}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-tv-id="qs-vol-mute"
                onClick={onToggleMute}
                aria-label={muted ? 'Zapnúť zvuk' : 'Stlmiť zvuk'}
                className="tv-focusable w-9 h-9 rounded-full inline-flex items-center justify-center bg-white/[0.07] hover:bg-white/[0.16] border border-white/[0.12] text-zinc-100 shrink-0"
              >
                {muted ? (
                  <VolumeX className="w-4 h-4 text-amber-300" aria-hidden="true" />
                ) : (
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                data-tv-id="qs-vol-down"
                onClick={() => onChangeVolume(Math.max(0, displayVol - 10))}
                className="tv-focusable px-3 py-1.5 rounded-full text-xs font-medium bg-white/[0.07] hover:bg-white/[0.16] border border-white/[0.12] text-zinc-100 shrink-0"
              >
                −10
              </button>
              <div className="flex-1 h-1.5 rounded-full bg-white/[0.10] overflow-hidden">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-150"
                  style={{ width: `${Math.max(0, Math.min(100, displayVol))}%` }}
                />
              </div>
              <button
                type="button"
                data-tv-id="qs-vol-up"
                onClick={() => onChangeVolume(Math.min(100, displayVol + 10))}
                className="tv-focusable px-3 py-1.5 rounded-full text-xs font-medium bg-white/[0.07] hover:bg-white/[0.16] border border-white/[0.12] text-zinc-100 shrink-0"
              >
                +10
              </button>
            </div>
          </div>

          {/* Fast Actions */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-tv-id="qs-quick-optimize"
                onClick={() => {
                  onClose();
                  onQuickOptimize();
                }}
                className="tv-focusable flex items-center justify-center gap-2 px-3.5 py-3 rounded-[18px] bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold"
              >
                <Zap className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Zrýchliť TV</span>
              </button>

              <button
                type="button"
                data-tv-id="qs-appearance"
                onClick={() => {
                  onClose();
                  onOpenAppearance();
                }}
                className="tv-focusable flex items-center justify-center gap-2 px-3.5 py-3 rounded-[18px] bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-100 text-xs font-medium"
              >
                <Palette className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">Nastavenia</span>
              </button>
            </div>

            {onOpenAmbientClock && (
              <button
                type="button"
                data-tv-id="qs-ambient-clock"
                onClick={() => {
                  onClose();
                  onOpenAmbientClock();
                }}
                className="tv-focusable w-full flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-[16px] bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.10] text-zinc-200 text-xs font-medium"
              >
                <Moon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Ambientné nočné hodiny (OLED)</span>
              </button>
            )}
          </div>

          {/* Real Android TV HDMI & External Inputs */}
          {tvInputs.length > 0 && (
            <div className="marse-liquid-inset rounded-[20px] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-medium text-zinc-300">Vstupy HDMI a zdroje</span>
                <Tv2 className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                {tvInputs.slice(0, 6).map((input) => (
                  <button
                    key={input.id}
                    type="button"
                    data-tv-id={`qs-input-${input.id}`}
                    onClick={() => {
                      if (switchNativeTvInput(input.id)) {
                        onClose();
                      } else {
                        onFeedback(`Nepodarilo sa prepnúť na ${input.label}`);
                      }
                    }}
                    className="tv-focusable flex items-center gap-2 px-3 py-2.5 rounded-[14px] bg-white/[0.06] hover:bg-white/[0.15] border border-white/[0.10] text-left min-w-0"
                  >
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        input.connected ? 'bg-emerald-400' : 'bg-zinc-600'
                      }`}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-medium text-white truncate">
                        {input.label}
                      </span>
                      <span className="block text-[10.5px] text-zinc-400">
                        {input.connected ? 'Pripojené' : 'Bez signálu'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Android TV Settings Sections */}
          <div className="marse-liquid-inset rounded-[20px] divide-y divide-white/[0.07] overflow-hidden">
            {SETTINGS_ROWS.map((row) => {
              const Icon = row.icon;
              return (
                <button
                  key={row.id}
                  type="button"
                  data-tv-id={row.id}
                  onClick={() => handleOpenSection(row)}
                  className="tv-focusable w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-white/[0.07] transition-colors"
                >
                  <span className="w-9 h-9 rounded-[12px] bg-white/[0.06] border border-white/[0.09] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-zinc-100" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-white truncate">{row.label}</span>
                    <span className="block text-xs text-zinc-400 truncate">{row.hint}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </aside>
    </div>
  );
}
