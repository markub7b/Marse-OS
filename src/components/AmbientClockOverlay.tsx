import { useEffect, useState } from 'react';
import { BatteryCharging, Moon, X } from 'lucide-react';
import { BatteryStatus } from '../logic/androidBridge';
import { LiveWeatherSnapshot } from '../logic/weather';
import { DeviceMode } from '../types/launcher';
import { WeatherGlyph } from './WeatherGlyph';

interface AmbientClockOverlayProps {
  deviceMode: DeviceMode;
  timeString: string;
  dateString: string;
  liveWeather: LiveWeatherSnapshot;
  isNight: boolean;
  battery?: BatteryStatus | null;
  onClose: () => void;
}

const BURN_IN_OFFSETS: { x: number; y: number }[] = [
  { x: 0, y: 0 },
  { x: 6, y: -4 },
  { x: -5, y: 4 },
  { x: 4, y: 6 },
  { x: -6, y: -5 },
];

export function AmbientClockOverlay({
  deviceMode,
  timeString,
  dateString,
  liveWeather,
  isNight,
  battery,
  onClose,
}: AmbientClockOverlayProps) {
  const [shiftIndex, setShiftIndex] = useState(0);
  const [amberMode, setAmberMode] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => {
      setShiftIndex((prev) => (prev + 1) % BURN_IN_OFFSETS.length);
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Backspace' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const offset = BURN_IN_OFFSETS[shiftIndex];
  const primaryText = amberMode ? 'text-amber-200/90' : 'text-white/95';
  const secondaryText = amberMode ? 'text-amber-300/60' : 'text-zinc-400';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ambientné nočné hodiny"
      data-testid="ambient-clock-overlay"
      onClick={onClose}
      className="fixed inset-0 z-[90] bg-[#020203] flex flex-col items-center justify-center px-6 select-none cursor-pointer"
    >
      {/* Top quiet controls */}
      <div
        className="absolute top-6 right-6 flex items-center gap-2 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          data-tv-id="ambient-amber-toggle"
          onClick={() => setAmberMode((v) => !v)}
          aria-pressed={amberMode}
          aria-label="Prepnúť teplý nočný odtieň"
          className={`tv-focusable min-h-[40px] px-3.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium border transition-colors ${
            amberMode
              ? 'bg-amber-500/20 border-amber-300/40 text-amber-200'
              : 'bg-white/[0.06] border-white/[0.12] text-zinc-300 hover:bg-white/[0.12]'
          }`}
        >
          <Moon className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{amberMode ? 'Teplý režim' : 'Nočný režim'}</span>
        </button>

        <button
          type="button"
          data-tv-id="ambient-close-btn"
          onClick={onClose}
          aria-label="Zavrieť nočné hodiny"
          className="tv-focusable w-10 h-10 rounded-full bg-white/[0.06] border border-white/[0.12] inline-flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/[0.12]"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Pixel-shifted OLED StandBy content */}
      <div
        className="flex flex-col items-center text-center gap-5 transition-transform duration-1000 ease-out"
        style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      >
        <p className={`text-sm sm:text-base tracking-[0.02em] ${secondaryText}`}>
          {dateString}
          {battery && deviceMode === 'phone' && (
            <>
              <span aria-hidden="true" className="mx-2 opacity-50">·</span>
              <span className="inline-flex items-center gap-1 tabular-nums align-middle">
                {battery.isCharging && (
                  <BatteryCharging className="w-4 h-4 text-emerald-400" aria-hidden="true" />
                )}
                <span>{battery.level} %</span>
              </span>
            </>
          )}
        </p>

        <h1
          className={`font-display font-medium tabular-nums tracking-[-0.055em] leading-[0.86] ${primaryText} ${
            deviceMode === 'tv'
              ? 'text-[104px] sm:text-[148px] lg:text-[184px]'
              : 'text-[88px] sm:text-[116px]'
          }`}
        >
          {timeString}
        </h1>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 pt-2">
          <div className="flex items-center gap-2.5">
            <WeatherGlyph
              code={liveWeather.weatherCode}
              size="md"
              isNight={isNight}
            />
            <span className={`font-display text-2xl sm:text-3xl font-medium tabular-nums ${primaryText}`}>
              {liveWeather.tempC}°
            </span>
            <span className={`text-xs sm:text-sm ${secondaryText}`}>
              {liveWeather.name} · {liveWeather.condition}
            </span>
          </div>
        </div>

        {liveWeather.dailyForecast.length > 0 && (
          <div className={`flex items-center gap-5 pt-3 border-t border-white/[0.08] ${secondaryText}`}>
            {liveWeather.dailyForecast.slice(0, 3).map((day) => (
              <span key={day.date} className="inline-flex items-center gap-1.5 text-xs sm:text-sm">
                <span>{day.dayLabel}</span>
                <WeatherGlyph code={day.weatherCode} size="sm" />
                <span className={`tabular-nums font-medium ${primaryText}`}>{day.maxTempC}°</span>
                <span className="tabular-nums opacity-70">{day.minTempC}°</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <p className={`absolute bottom-7 text-xs tracking-[0.02em] ${secondaryText} opacity-65`}>
        {deviceMode === 'tv'
          ? 'Stlačte OK alebo Späť na návrat na plochu · ochrana OLED aktívna'
          : 'Klepnutím sa vrátite na plochu · ochrana OLED aktívna'}
      </p>
    </div>
  );
}
