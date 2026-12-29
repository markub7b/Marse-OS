import { ArrowUpRight, Eye, Gauge, Moon, Download, CalendarDays } from 'lucide-react';
import type { AppItem } from '../types/launcher';
import type { LiveWeatherSnapshot } from '../logic/weather';
import { AppBrandIcon } from './AppBrandIcon';
import { WeatherGlyph } from './WeatherGlyph';

interface Props {
  onCalendar: () => void;
  timeString: string;
  dateString: string;
  greeting: string;
  weather: LiveWeatherSnapshot;
  isNight: boolean;
  resumeApp: AppItem | null;
  memoryPercent: number | null;
  memoryFreeMb: number | null;
  seniorMode: boolean;
  editMode: boolean;
  updateVersion?: string;
  onLaunchApp: (app: AppItem) => void;
  onOptimize: () => void;
  onToggleSenior: () => void;
  onUpdate: () => void;
  onAmbientClock: () => void;
}

export function TvNovaStage({
  onCalendar,
  timeString,
  dateString,
  greeting,
  weather,
  isNight,
  resumeApp,
  memoryPercent,
  memoryFreeMb,
  seniorMode,
  editMode,
  updateVersion,
  onLaunchApp,
  onOptimize,
  onToggleSenior,
  onUpdate,
  onAmbientClock,
}: Props) {
  const hasLiveWeather = Boolean(
    weather.isLive && weather.updatedAt && Date.now() - weather.updatedAt < 3600000
  );

  return (
    <section
      className="marse-cinema-hero marse-nova-stage"
      aria-label="Domovská obrazovka, čas a stav TV"
    >
      {/* Left: Frameless Editorial Cinema Clock */}
      <div className="nova-stage-heading">
        <p className="nova-eyebrow">
          <span className="nova-live-dot" aria-hidden="true" />
          <span>{greeting}</span>
          <span aria-hidden="true" className="opacity-45">·</span>
          <span className="text-zinc-300 font-normal">{dateString}</span>
        </p>
        <div className="nova-time-row">
          <h1 className="nova-clock marse-clock-luminous">{timeString}</h1>
        </div>
      </div>

      {/* Center: Floating Translucent Weather & Calendar Pill */}
      <button
        type="button"
        className="tv-focusable nova-stage-weather"
        data-tv-id="day-calendar"
        data-tv-focus-label="Kalendár a počasie"
        onClick={onCalendar}
        aria-label="Kalendár a počasie"
      >
        {hasLiveWeather ? (
          <>
            <WeatherGlyph
              code={weather.weatherCode}
              size="md"
              isNight={isNight}
              className="nova-weather-glyph shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-baseline gap-2">
                <strong>{weather.tempC}°</strong>
                <span className="truncate">{weather.name}</span>
              </div>
              <small className="truncate">
                {weather.condition || 'Kalendár'} · Kalendár
              </small>
            </div>
          </>
        ) : (
          <>
            <CalendarDays className="w-7 h-7 text-zinc-200 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <strong className="text-lg">Kalendár</strong>
              <small>Dnešný prehľad a počasie</small>
            </div>
          </>
        )}
      </button>

      {/* Right: Resume Cinema Card + Compact System Pills */}
      <div className="nova-stage-tools">
        {!editMode && resumeApp ? (
          <button
            type="button"
            className="tv-focusable nova-resume"
            data-tv-id="hero-resume-app-btn"
            data-tv-accent={resumeApp.accentHex}
            data-testid="tv-hero-resume-app"
            aria-label={'Pokračovať v ' + resumeApp.name}
            onClick={() => onLaunchApp(resumeApp)}
          >
            <span
              className="nova-resume-icon"
              style={{
                background: `radial-gradient(circle at 25% 20%, ${resumeApp.accentHex}44 0%, transparent 70%), rgba(255,255,255,0.06)`,
              }}
            >
              <AppBrandIcon
                icon={resumeApp.icon}
                accentHex={resumeApp.accentHex}
                iconDataUrl={resumeApp.iconDataUrl}
                size="md"
              />
            </span>
            <span className="nova-resume-label">
              <small>POKRAČOVAŤ</small>
              <strong>{resumeApp.name}</strong>
            </span>
            <ArrowUpRight className="nova-resume-arrow" aria-hidden="true" />
          </button>
        ) : (
          !editMode && (
            <button
              type="button"
              className="tv-focusable nova-resume"
              data-tv-id="nova-ambient"
              onClick={onAmbientClock}
              aria-label="Ambientné hodiny"
            >
              <span className="nova-resume-icon">
                <Moon className="w-5 h-5" />
              </span>
              <span className="nova-resume-label">
                <small>ODDYCH</small>
                <strong>Nočné hodiny</strong>
              </span>
              <ArrowUpRight className="nova-resume-arrow" aria-hidden="true" />
            </button>
          )
        )}

        <div className="nova-stage-actions">
          <button
            type="button"
            data-tv-id="home-optimize-btn"
            data-tv-focus-label="Zrýchliť TV"
            onClick={onOptimize}
            className="tv-focusable nova-small-action"
          >
            <Gauge className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{memoryPercent === null ? 'Výkon TV' : `${memoryPercent} % RAM`}</span>
            {memoryFreeMb !== null && <span className="sr-only">{memoryFreeMb} MB voľných</span>}
          </button>
          <button
            type="button"
            role="switch"
            aria-checked={seniorMode}
            data-tv-id="senior-mode-home-toggle"
            aria-label={seniorMode ? 'Vrátiť bežný režim' : 'Veľké písmo a jednoduchá plocha'}
            onClick={onToggleSenior}
            className="tv-focusable nova-small-action"
          >
            <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{seniorMode ? 'Bežný režim' : 'Veľké písmo'}</span>
          </button>
          {updateVersion && (
            <button
              type="button"
              data-tv-id="home-update-btn"
              onClick={onUpdate}
              className="tv-focusable nova-small-action nova-update"
              aria-label={'Aktualizácia v' + updateVersion}
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>v{updateVersion}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
