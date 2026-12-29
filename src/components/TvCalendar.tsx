import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { calendarMonth } from '../logic/calendar';
import type { LiveWeatherSnapshot } from '../logic/weather';
import { WeatherGlyph } from './WeatherGlyph';

interface Props {
  today: Date;
  weather: LiveWeatherSnapshot;
  onClose: () => void;
}

export function TvCalendar({today, weather, onClose}: Props) {
  const [offset,setOffset] = useState(0);
  const month = calendarMonth(today, offset);
  useEffect(() => {
    const previous = document.activeElement;
    document.querySelector<HTMLElement>('[data-tv-id="calendar-today"]')?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({preventScroll:true});
    };
  }, []);
  return (
    <div className="remote-guide" role="dialog" aria-modal="true" aria-label="Kalendár a počasie">
      <section className="calendar-panel" data-tv-scroll-container="true">
        <div>
          <div className="calendar-actions">
            <button data-tv-id="month-prev" aria-label="Predošlý mesiac" onClick={() => setOffset(v=>v-1)}><ChevronLeft/></button>
            <h2 aria-live="polite">{month.title}</h2>
            <button data-tv-id="month-next" aria-label="Ďalší mesiac" onClick={() => setOffset(v=>v+1)}><ChevronRight/></button>
          </div>
          <div className="calendar-days">
            {['Po','Ut','St','Št','Pi','So','Ne'].map(d => <b key={d}>{d}</b>)}
            {Array.from({length:month.days}, (_,i) => (
              <span key={i} style={i===0 ? {gridColumnStart:month.start+1} : undefined}
                aria-current={!offset && today.getDate()===i+1 ? 'date' : undefined}>{i+1}</span>
            ))}
          </div>
        </div>
        <div className="day-summary">
          <h2>{today.toLocaleDateString('sk-SK',{weekday:'long', day:'numeric', month:'long'})}</h2>
          {weather.isLive && weather.updatedAt ? <>
            <p><WeatherGlyph code={weather.weatherCode} size="md"/>{weather.name} · {weather.tempC}°</p>
            <div>{weather.condition} · Pocitovo {weather.feelsLikeC}°</div>
            <small>Aktualizované {new Date(weather.updatedAt).toLocaleString('sk-SK',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}</small>
            {weather.dailyForecast.filter(day => !day.date.startsWith('d+')).slice(0,3).map(day =>
              <div key={day.date} className="forecast-line"><span>{day.dayLabel}</span><WeatherGlyph code={day.weatherCode} size="sm"/>{day.minTempC}° / {day.maxTempC}°</div>)}
          </> : <p>Počasie zatiaľ nie je dostupné.</p>}
          <div className="calendar-actions">
            <button data-tv-id="calendar-today" onClick={() => setOffset(0)}>Dnes</button>
            <button data-tv-id="calendar-close" onClick={onClose}>Zavrieť</button>
          </div>
        </div>
      </section>
    </div>
  );
}
