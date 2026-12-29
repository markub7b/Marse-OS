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
  onCalendar,timeString,dateString,greeting,weather,isNight,resumeApp,memoryPercent,memoryFreeMb,
  seniorMode,editMode,updateVersion,onLaunchApp,onOptimize,onToggleSenior,onUpdate,onAmbientClock,
}: Props) {
  return (
    <section className="marse-nova-stage" aria-label="Domovská obrazovka, čas a stav TV">
      <div className="nova-stage-heading">
        <p className="nova-eyebrow">{greeting}</p>
        <div className="nova-time-row">
          <h1 className="nova-clock">{timeString}</h1>
          <div className="nova-date" data-testid="tv-hero-weather">

            <span>{dateString}</span>
          </div>
        </div>
      </div>
      <button className="tv-focusable nova-stage-weather" data-tv-id="day-calendar" onClick={onCalendar}
        aria-label="Kalendár a počasie">
        {weather.isLive && weather.updatedAt && Date.now() - weather.updatedAt < 3600000 ? <>
          <WeatherGlyph code={weather.weatherCode} size="md" isNight={isNight} className="nova-weather-glyph" />
          <div><strong>{weather.tempC}°</strong><span>{weather.name}</span><small>Kalendár</small></div>
        </> : <><CalendarDays size={30}/><div><b>Kalendár</b><span>Počasie</span></div></>}
      </button>
      <div className="nova-stage-tools">
        {!editMode && resumeApp ? (
          <button type="button" className="tv-focusable nova-resume" data-tv-id="hero-resume-app-btn"
            data-tv-accent={resumeApp.accentHex} data-testid="tv-hero-resume-app"
            aria-label={'Pokračovať v ' + resumeApp.name} onClick={() => onLaunchApp(resumeApp)}>
            <span className="nova-resume-icon"><AppBrandIcon icon={resumeApp.icon} accentHex={resumeApp.accentHex} iconDataUrl={resumeApp.iconDataUrl} size="md" /></span>
            <span className="nova-resume-label"><small>POKRAČOVAŤ</small><strong>{resumeApp.name}</strong></span>
            <ArrowUpRight className="nova-resume-arrow" aria-hidden="true" />
          </button>
        ) : !editMode && (
          <button type="button" className="tv-focusable nova-resume" data-tv-id="nova-ambient" onClick={onAmbientClock} aria-label="Ambientné hodiny">
            <span className="nova-resume-icon"><Moon className="w-6 h-6" /></span>
            <span className="nova-resume-label"><small>ODDYCH</small><strong>Ambientné hodiny</strong></span>
            <ArrowUpRight className="nova-resume-arrow" aria-hidden="true" />
          </button>
        )}
        <div className="nova-stage-actions">
          <button type="button" data-tv-id="home-optimize-btn" data-tv-focus-label="Zrýchliť TV" onClick={onOptimize} className="tv-focusable nova-small-action">
            <Gauge className="w-4 h-4 shrink-0" aria-hidden="true" /><span>{memoryPercent === null ? 'Výkon TV' : memoryPercent + ' % RAM'}</span>
            {memoryFreeMb !== null && <span className="sr-only">{memoryFreeMb} MB voľných</span>}
          </button>
          <button type="button" role="switch" aria-checked={seniorMode} data-tv-id="senior-mode-home-toggle" aria-label={seniorMode ? "Vrátiť bežný režim" : "Veľké písmo a jednoduchá plocha"} onClick={onToggleSenior} className="tv-focusable nova-small-action">
            <Eye className="w-4 h-4 shrink-0" aria-hidden="true" /><span>{seniorMode ? 'Bežný režim' : 'Veľké písmo'}</span>
          </button>
          {updateVersion && (
            <button type="button" data-tv-id="home-update-btn" onClick={onUpdate} className="tv-focusable nova-small-action nova-update" aria-label={'Aktualizácia v' + updateVersion}>
              <Download className="w-4 h-4" aria-hidden="true" />Aktualizovať
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
