export interface WeatherForecastSlot {
  time: string;
  tempC: number;
}

export interface WeatherDayForecast {
  date: string;
  dayLabel: string;
  weatherCode: number;
  condition: string;
  minTempC: number;
  maxTempC: number;
}

export interface LiveWeatherSnapshot {
  cityId: string;
  name: string;
  isAuto: boolean;
  isLive: boolean;
  tempC: number;
  feelsLikeC: number;
  weatherCode: number;
  condition: string;
  windKmh: number;
  forecast: WeatherForecastSlot[];
  dailyForecast: WeatherDayForecast[];
  updatedAt: number;
}

export interface WeatherCityPreset {
  id: string;
  name: string;
  lat: number;
  lon: number;
}

export const WEATHER_CITY_PRESETS: WeatherCityPreset[] = [
  { id: 'auto', name: 'Podľa polohy', lat: 49.0614, lon: 20.2979 },
  { id: 'poprad', name: 'Poprad', lat: 49.0614, lon: 20.2979 },
  { id: 'bratislava', name: 'Bratislava', lat: 48.1486, lon: 17.1077 },
  { id: 'kosice', name: 'Košice', lat: 48.7164, lon: 21.2611 },
  { id: 'zilina', name: 'Žilina', lat: 49.2231, lon: 18.7394 },
  { id: 'banska-bystrica', name: 'Banská Bystrica', lat: 48.7395, lon: 19.1535 },
  { id: 'presov', name: 'Prešov', lat: 48.9984, lon: 21.2339 },
  { id: 'nitra', name: 'Nitra', lat: 48.3064, lon: 18.0764 },
  { id: 'trencin', name: 'Trenčín', lat: 48.8945, lon: 18.0444 },
  { id: 'trnava', name: 'Trnava', lat: 48.3774, lon: 17.5872 },
  { id: 'praha', name: 'Praha', lat: 50.0755, lon: 14.4378 },
  { id: 'vieden', name: 'Viedeň', lat: 48.2082, lon: 16.3738 },
];

export const WEATHER_CACHE_KEY = 'marse-os.weather.cache.v3';
const CACHE_TTL_MS = 20 * 60 * 1000;

const SHORT_WEEKDAYS_SK = ['Ne', 'Po', 'Ut', 'St', 'Št', 'Pi', 'So'];

function formatShortDayLabel(dateIso: string, dayOffset: number): string {
  if (dayOffset === 0) return 'Dnes';
  if (dayOffset === 1) return 'Zajtra';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateIso);
  if (match) {
    const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    if (!Number.isNaN(dt.getTime())) {
      return SHORT_WEEKDAYS_SK[dt.getDay()];
    }
  }
  return `+${dayOffset}d`;
}

export function mapWmoCodeToSlovak(code: number): string {
  if (code === 0) return 'Jasno';
  if (code === 1) return 'Prevažne jasno';
  if (code === 2) return 'Polojasno';
  if (code === 3) return 'Oblačno';
  if (code === 45 || code === 48) return 'Hmla';
  if (code >= 51 && code <= 57) return 'Mrholenie';
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return 'Dážď';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'Sneženie';
  if (code >= 95) return 'Búrka';
  return 'Polojasno';
}

export function getNextWeatherCityId(currentCityId?: string): string {
  const normalized = currentCityId && WEATHER_CITY_PRESETS.some((c) => c.id === currentCityId)
    ? currentCityId
    : 'auto';
  const idx = WEATHER_CITY_PRESETS.findIndex((c) => c.id === normalized);
  return WEATHER_CITY_PRESETS[(idx + 1) % WEATHER_CITY_PRESETS.length].id;
}

export function createFallbackWeather(cityId = 'auto'): LiveWeatherSnapshot {
  const preset =
    WEATHER_CITY_PRESETS.find((c) => c.id === cityId) ?? WEATHER_CITY_PRESETS[0];
  const isAuto = preset.id === 'auto';
  return {
    cityId: preset.id,
    name: isAuto ? 'Zisťujem polohu…' : preset.name,
    isAuto,
    isLive: false,
    tempC: 2,
    feelsLikeC: 0,
    weatherCode: 2,
    condition: 'Polojasno',
    windKmh: 10,
    forecast: [
      { time: '+3h', tempC: 1 },
      { time: '+6h', tempC: 0 },
      { time: '+9h', tempC: -1 },
    ],
    dailyForecast: [
      { date: 'd+1', dayLabel: 'Zajtra', weatherCode: 2, condition: 'Polojasno', minTempC: -2, maxTempC: 3 },
      { date: 'd+2', dayLabel: 'Pozajtra', weatherCode: 3, condition: 'Oblačno', minTempC: -1, maxTempC: 4 },
      { date: 'd+3', dayLabel: '+3d', weatherCode: 1, condition: 'Prevažne jasno', minTempC: 0, maxTempC: 5 },
    ],
    updatedAt: 0,
  };
}

interface RawOpenMeteoPayload {
  current?: {
    temperature_2m?: number;
    apparent_temperature?: number;
    weather_code?: number;
    wind_speed_10m?: number;
    time?: string;
  };
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
  };
  daily?: {
    time?: string[];
    weather_code?: number[];
    temperature_2m_max?: number[];
    temperature_2m_min?: number[];
  };
}

export function parseOpenMeteoForecast(
  raw: unknown,
  cityName: string,
  cityId: string,
  isAuto: boolean,
  now = new Date()
): LiveWeatherSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const data = raw as RawOpenMeteoPayload;
  if (!data.current || typeof data.current.temperature_2m !== 'number') return null;

  const tempC = Math.round(data.current.temperature_2m);
  const feelsLikeC =
    typeof data.current.apparent_temperature === 'number'
      ? Math.round(data.current.apparent_temperature)
      : tempC;
  const windKmh =
    typeof data.current.wind_speed_10m === 'number'
      ? Math.max(0, Math.round(data.current.wind_speed_10m))
      : 0;
  const weatherCode = Number(data.current.weather_code ?? 2);
  const condition = mapWmoCodeToSlovak(weatherCode);

  const forecast: WeatherForecastSlot[] = [];
  const times = Array.isArray(data.hourly?.time) ? data.hourly.time : [];
  const temps = Array.isArray(data.hourly?.temperature_2m) ? data.hourly.temperature_2m : [];

  if (times.length > 0 && temps.length === times.length) {
    // Anchor on Open-Meteo's current local time string when available so timezone offsets stay exact
    let startIdx = -1;
    const currentTimeStr = typeof data.current.time === 'string' ? data.current.time.slice(0, 13) : '';
    if (currentTimeStr) {
      startIdx = times.findIndex((t) => typeof t === 'string' && t.slice(0, 13) >= currentTimeStr);
    }
    if (startIdx < 0) {
      const nowHour = now.getHours();
      startIdx = Math.min(times.length - 1, Math.max(0, nowHour));
    }

    for (const offsetHours of [3, 6, 9]) {
      const idx = startIdx + offsetHours;
      if (idx >= 0 && idx < times.length && typeof temps[idx] === 'number') {
        const rawTime = times[idx];
        const hhmm = typeof rawTime === 'string' && rawTime.length >= 16 ? rawTime.slice(11, 16) : `+${offsetHours}h`;
        forecast.push({
          time: hhmm,
          tempC: Math.round(temps[idx]),
        });
      }
    }
  }

  const dailyForecast: WeatherDayForecast[] = [];
  const dTimes = Array.isArray(data.daily?.time) ? data.daily.time : [];
  const dCodes = Array.isArray(data.daily?.weather_code) ? data.daily.weather_code : [];
  const dMax = Array.isArray(data.daily?.temperature_2m_max) ? data.daily.temperature_2m_max : [];
  const dMin = Array.isArray(data.daily?.temperature_2m_min) ? data.daily.temperature_2m_min : [];

  if (dTimes.length > 0 && dMax.length === dTimes.length && dMin.length === dTimes.length) {
    const startDay = dTimes.length >= 4 ? 1 : 0;
    const endDay = Math.min(dTimes.length, startDay + 3);
    for (let i = startDay; i < endDay; i++) {
      if (typeof dMax[i] !== 'number' || typeof dMin[i] !== 'number') continue;
      const code = Number(dCodes[i] ?? 2);
      const dateStr = typeof dTimes[i] === 'string' ? dTimes[i] : `d+${i}`;
      dailyForecast.push({
        date: dateStr,
        dayLabel: formatShortDayLabel(dateStr, i),
        weatherCode: code,
        condition: mapWmoCodeToSlovak(code),
        minTempC: Math.round(dMin[i]),
        maxTempC: Math.round(dMax[i]),
      });
    }
  }

  return {
    cityId,
    name: cityName.trim() || 'Aktuálna poloha',
    isAuto,
    isLive: true,
    tempC,
    feelsLikeC,
    weatherCode,
    condition,
    windKmh,
    forecast:
      forecast.length > 0
        ? forecast
        : [
            { time: '+3h', tempC },
            { time: '+6h', tempC: tempC - 1 },
            { time: '+9h', tempC: tempC - 2 },
          ],
    dailyForecast:
      dailyForecast.length > 0
        ? dailyForecast
        : [
            { date: 'd+1', dayLabel: 'Zajtra', weatherCode, condition, minTempC: tempC - 3, maxTempC: tempC + 2 },
            { date: 'd+2', dayLabel: '+2d', weatherCode, condition, minTempC: tempC - 2, maxTempC: tempC + 3 },
            { date: 'd+3', dayLabel: '+3d', weatherCode, condition, minTempC: tempC - 1, maxTempC: tempC + 4 },
          ],
    updatedAt: now.getTime(),
  };
}

export function readCachedWeather(cityId = 'auto'): LiveWeatherSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, LiveWeatherSnapshot>;
    const entry = map[cityId];
    if (!entry || typeof entry.tempC !== 'number' || typeof entry.name !== 'string') {
      return null;
    }
    return {
      ...entry,
      weatherCode: typeof entry.weatherCode === 'number' ? entry.weatherCode : 2,
      dailyForecast: Array.isArray(entry.dailyForecast) ? entry.dailyForecast : [],
    };
  } catch {
    return null;
  }
}

function writeCachedWeather(cityId: string, snapshot: LiveWeatherSnapshot): void {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(WEATHER_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, LiveWeatherSnapshot>) : {};
    map[cityId] = snapshot;
    window.localStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

interface DetectedLocation {
  city: string;
  lat: number;
  lon: number;
}

async function fetchJsonWithTimeout(url: string, timeoutMs: number, signal?: AbortSignal): Promise<unknown> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort, { once: true });
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    globalThis.clearTimeout(timer);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

export async function detectLocationByIp(signal?: AbortSignal): Promise<DetectedLocation | null> {
  // Primary: ipwho.is (fast, HTTPS, CORS-enabled, accurate for Slovak ISPs like Poprad)
  const ipWho = (await fetchJsonWithTimeout(
    'https://ipwho.is/?fields=success,city,latitude,longitude',
    4500,
    signal
  )) as { success?: boolean; city?: string; latitude?: number; longitude?: number } | null;

  if (
    ipWho &&
    ipWho.success !== false &&
    typeof ipWho.latitude === 'number' &&
    typeof ipWho.longitude === 'number' &&
    typeof ipWho.city === 'string' &&
    ipWho.city.trim().length > 0
  ) {
    return {
      city: ipWho.city.trim(),
      lat: ipWho.latitude,
      lon: ipWho.longitude,
    };
  }

  // Fallback: geojs.io (free, HTTPS, CORS-enabled)
  const geoJs = (await fetchJsonWithTimeout(
    'https://get.geojs.io/v1/ip/geo.json',
    4500,
    signal
  )) as { city?: string; latitude?: string | number; longitude?: string | number } | null;

  if (geoJs) {
    const lat = Number(geoJs.latitude);
    const lon = Number(geoJs.longitude);
    const city = typeof geoJs.city === 'string' ? geoJs.city.trim() : '';
    if (Number.isFinite(lat) && Number.isFinite(lon) && city.length > 0) {
      return { city, lat, lon };
    }
  }

  return null;
}

export async function fetchLiveWeather(
  requestedCityId = 'auto',
  signal?: AbortSignal,
  forceRefresh = false
): Promise<LiveWeatherSnapshot> {
  const cityId =
    requestedCityId && WEATHER_CITY_PRESETS.some((c) => c.id === requestedCityId)
      ? requestedCityId
      : 'auto';

  const cached = readCachedWeather(cityId);
  if (
    !forceRefresh &&
    cached &&
    cached.isLive &&
    Date.now() - cached.updatedAt < CACHE_TTL_MS
  ) {
    return cached;
  }

  const isAuto = cityId === 'auto';
  let targetCity = '';
  let lat = 48.1486;
  let lon = 17.1077;

  if (isAuto) {
    const detected = await detectLocationByIp(signal);
    if (detected) {
      targetCity = detected.city;
      lat = detected.lat;
      lon = detected.lon;
    } else if (cached) {
      return cached;
    } else {
      targetCity = 'Slovensko';
    }
  } else {
    const preset =
      WEATHER_CITY_PRESETS.find((c) => c.id === cityId) ?? WEATHER_CITY_PRESETS[1];
    targetCity = preset.name;
    lat = preset.lat;
    lon = preset.lon;
  }

  const meteoUrl =
    `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(lat.toFixed(4))}` +
    `&longitude=${encodeURIComponent(lon.toFixed(4))}` +
    `&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m` +
    `&hourly=temperature_2m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min` +
    `&forecast_days=4&timezone=auto`;

  const payload = await fetchJsonWithTimeout(meteoUrl, 5500, signal);
  const parsed = parseOpenMeteoForecast(payload, targetCity, cityId, isAuto);

  if (parsed) {
    writeCachedWeather(cityId, parsed);
    return parsed;
  }

  if (cached) return cached;
  return {
    ...createFallbackWeather(cityId),
    name: targetCity || (isAuto ? 'Aktuálna poloha' : 'Bratislava'),
  };
}
