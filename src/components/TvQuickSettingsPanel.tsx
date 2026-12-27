import { useCallback, useEffect, useState } from 'react';
import {
  Accessibility,
  Bluetooth,
  CheckCircle2,
  HardDrive,
  Monitor,
  Palette,
  Radio,
  RotateCcw,
  Settings,
  Volume2,
  VolumeX,
  Wifi,
  X,
  Zap,
} from 'lucide-react';
import { getNativeBridge } from '../logic/androidBridge';

interface TvQuickSettingsPanelProps {
  onClose: () => void;
  onQuickOptimize: () => void;
  onOpenAppearance: () => void;
  volumePercent: number;
  muted: boolean;
  onChangeVolume: (nextPercent: number) => void;
  onToggleMute: () => void;
  onFeedback: (message: string) => void;
}

interface RemoteKeyConfig {
  customKeyCode: number;
  customScanCode: number;
  customKeyName: string;
  lastKeyCode: number;
  lastScanCode: number;
  lastKeyName: string;
  captureActive: boolean;
}

const DEFAULT_KEY_CONFIG: RemoteKeyConfig = {
  customKeyCode: 0,
  customScanCode: 0,
  customKeyName: '',
  lastKeyCode: 0,
  lastScanCode: 0,
  lastKeyName: '',
  captureActive: false,
};

function readKeyConfig(): RemoteKeyConfig {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getSettingsKeyConfigJson !== 'function') {
    return DEFAULT_KEY_CONFIG;
  }
  try {
    const parsed = JSON.parse(bridge.getSettingsKeyConfigJson()) as Partial<RemoteKeyConfig>;
    return {
      customKeyCode: Number(parsed.customKeyCode) || 0,
      customScanCode: Number(parsed.customScanCode) || 0,
      customKeyName: typeof parsed.customKeyName === 'string' ? parsed.customKeyName : '',
      lastKeyCode: Number(parsed.lastKeyCode) || 0,
      lastScanCode: Number(parsed.lastScanCode) || 0,
      lastKeyName: typeof parsed.lastKeyName === 'string' ? parsed.lastKeyName : '',
      captureActive: Boolean(parsed.captureActive),
    };
  } catch {
    return DEFAULT_KEY_CONFIG;
  }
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
  onClose,
  onQuickOptimize,
  onOpenAppearance,
  volumePercent,
  muted,
  onChangeVolume,
  onToggleMute,
  onFeedback,
}: TvQuickSettingsPanelProps) {
  const [keyConfig, setKeyConfig] = useState<RemoteKeyConfig>(() => readKeyConfig());
  const [capturing, setCapturing] = useState(false);

  const refreshKeyConfig = useCallback(() => {
    setKeyConfig(readKeyConfig());
  }, []);

  useEffect(() => {
    window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>('[data-tv-id="qs-wifi"]');
      if (target) {
        target.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      }
    });

    const onCaptured = () => {
      setCapturing(false);
      const next = readKeyConfig();
      setKeyConfig(next);
      onFeedback(
        next.customKeyName
          ? `Tlačidlo uložené (${next.customKeyName})`
          : 'Tlačidlo Nastavenia bolo uložené'
      );
    };

    window.addEventListener('marse-settings-key-captured', onCaptured);
    return () => {
      window.removeEventListener('marse-settings-key-captured', onCaptured);
      const bridge = getNativeBridge();
      bridge?.cancelSettingsKeyCapture?.();
    };
  }, [onFeedback]);

  useEffect(() => {
    if (!capturing) return;
    const timeout = window.setTimeout(() => {
      setCapturing(false);
      getNativeBridge()?.cancelSettingsKeyCapture?.();
      refreshKeyConfig();
    }, 12000);
    return () => window.clearTimeout(timeout);
  }, [capturing, refreshKeyConfig]);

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

  const handleStartCapture = () => {
    const bridge = getNativeBridge();
    if (!bridge || typeof bridge.startSettingsKeyCapture !== 'function') {
      onFeedback('Učenie tlačidla je dostupné v aplikácii na Android TV');
      return;
    }
    bridge.startSettingsKeyCapture();
    setCapturing(true);
    onFeedback('Stlačte tlačidlo Nastavenia na ovládači…');
  };

  const handleResetCustomKey = () => {
    const bridge = getNativeBridge();
    bridge?.clearCustomSettingsKey?.();
    setCapturing(false);
    refreshKeyConfig();
    onFeedback('Obnovené predvolené mapovanie tlačidla');
  };

  const displayVol = muted ? 0 : volumePercent;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Rýchle nastavenia TV"
      data-testid="tv-quick-settings-panel"
      className="fixed inset-0 z-[65] flex justify-end bg-[#040508]/72"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="marse-vision-modal marse-qs-enter relative w-full max-w-[400px] h-full flex flex-col border-l border-white/[0.16] overflow-hidden">
        {/* Specular top edge */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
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
              <p className="text-xs text-zinc-400 truncate">Android TV a Marse OS</p>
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

        {/* Scrollable Content */}
        <div
          data-tv-scroll-container="true"
          className="flex-1 min-h-0 overflow-y-auto px-5 py-5 space-y-4"
        >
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
                  className="h-full rounded-full bg-white transition-[width] duration-200"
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

          {/* Fast Marse OS Actions */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-tv-id="qs-quick-optimize"
              onClick={() => {
                onClose();
                onQuickOptimize();
              }}
              className="tv-focusable flex items-center gap-2.5 px-3.5 py-3 rounded-[18px] bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold"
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
              className="tv-focusable flex items-center gap-2.5 px-3.5 py-3 rounded-[18px] bg-white/[0.07] hover:bg-white/[0.14] border border-white/[0.12] text-zinc-100 text-xs font-medium"
            >
              <Palette className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">Vzhľad</span>
            </button>
          </div>

          {/* Android TV Settings Sections (mirrors Google TV side panel) */}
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

          {/* Remote Gear Button Learning / Remap */}
          <div className="marse-liquid-inset rounded-[20px] p-4 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <p className="text-xs font-semibold text-white">Tlačidlo Nastavenia na ovládači</p>
                <p className="text-[11px] text-zinc-400 leading-relaxed">
                  {keyConfig.customKeyCode > 0
                    ? `Namapované: ${keyConfig.customKeyName || `KEY_${keyConfig.customKeyCode}`} (kód ${keyConfig.customKeyCode})`
                    : 'Automaticky: SETTINGS a DASHBOARD. Ak ovládač používa vlastný kód, stlačte Zachytiť.'}
                </p>
              </div>
              {keyConfig.customKeyCode > 0 && (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" aria-hidden="true" />
              )}
            </div>

            {keyConfig.lastKeyCode > 0 && (
              <p className="font-mono text-[11px] text-zinc-400">
                Posledný kláves: {keyConfig.lastKeyName} ({keyConfig.lastKeyCode}/{keyConfig.lastScanCode})
              </p>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-tv-id="qs-capture-key-btn"
                onClick={handleStartCapture}
                className={`tv-focusable flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-full text-xs font-medium border transition-colors ${
                  capturing
                    ? 'bg-sky-400/20 border-sky-300/45 text-sky-100'
                    : 'bg-white/[0.07] hover:bg-white/[0.14] border-white/[0.12] text-white'
                }`}
              >
                <Radio className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{capturing ? 'Stlačte tlačidlo…' : 'Zachytiť tlačidlo'}</span>
              </button>

              {keyConfig.customKeyCode > 0 && (
                <button
                  type="button"
                  data-tv-id="qs-reset-key-btn"
                  onClick={handleResetCustomKey}
                  aria-label="Obnoviť predvolené tlačidlo"
                  className="tv-focusable w-9 h-9 rounded-full inline-flex items-center justify-center bg-white/[0.06] hover:bg-white/[0.14] border border-white/[0.10] text-zinc-300 hover:text-white shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
