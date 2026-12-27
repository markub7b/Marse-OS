import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getNextWeatherCityId,
  mapWmoCodeToSlovak,
  parseOpenMeteoForecast,
  WEATHER_CITY_PRESETS,
} from './weather';

test('mapWmoCodeToSlovak translates WMO weather codes into natural Slovak conditions', () => {
  assert.equal(mapWmoCodeToSlovak(0), 'Jasno');
  assert.equal(mapWmoCodeToSlovak(2), 'Polojasno');
  assert.equal(mapWmoCodeToSlovak(3), 'Oblačno');
  assert.equal(mapWmoCodeToSlovak(45), 'Hmla');
  assert.equal(mapWmoCodeToSlovak(61), 'Dážď');
  assert.equal(mapWmoCodeToSlovak(73), 'Sneženie');
  assert.equal(mapWmoCodeToSlovak(95), 'Búrka');
});

test('parseOpenMeteoForecast parses live Poprad temperature and next 3-hour slots accurately', () => {
  const sample = {
    current: {
      time: '2026-12-27T14:00',
      temperature_2m: -1.6,
      apparent_temperature: -4.2,
      weather_code: 71,
      wind_speed_10m: 14.4,
    },
    hourly: {
      time: [
        '2026-12-27T14:00',
        '2026-12-27T15:00',
        '2026-12-27T16:00',
        '2026-12-27T17:00',
        '2026-12-27T18:00',
        '2026-12-27T19:00',
        '2026-12-27T20:00',
        '2026-12-27T21:00',
        '2026-12-27T22:00',
        '2026-12-27T23:00',
      ],
      temperature_2m: [-2, -2, -3, -3.4, -4, -4, -5.1, -5, -6, -6.2],
    },
    daily: {
      time: ['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'],
      weather_code: [71, 2, 0, 61],
      temperature_2m_max: [-1, 2, 4, 3],
      temperature_2m_min: [-6, -3, -2, -1],
    },
  };

  const parsed = parseOpenMeteoForecast(sample, 'Poprad', 'auto', true);
  assert.ok(parsed);
  assert.equal(parsed.name, 'Poprad');
  assert.equal(parsed.isAuto, true);
  assert.equal(parsed.isLive, true);
  assert.equal(parsed.tempC, -2);
  assert.equal(parsed.feelsLikeC, -4);
  assert.equal(parsed.weatherCode, 71);
  assert.equal(parsed.condition, 'Sneženie');
  assert.equal(parsed.windKmh, 14);
  assert.deepEqual(parsed.forecast, [
    { time: '17:00', tempC: -3 },
    { time: '20:00', tempC: -5 },
    { time: '23:00', tempC: -6 },
  ]);
  assert.equal(parsed.dailyForecast.length, 3);
  assert.equal(parsed.dailyForecast[0].dayLabel, 'Zajtra');
  assert.equal(parsed.dailyForecast[0].maxTempC, 2);
  assert.equal(parsed.dailyForecast[0].minTempC, -3);
  assert.equal(parsed.dailyForecast[1].condition, 'Jasno');
  assert.equal(parsed.dailyForecast[2].condition, 'Dážď');
});

test('parseOpenMeteoForecast rejects malformed payloads safely', () => {
  assert.equal(parseOpenMeteoForecast(null, 'Poprad', 'poprad', false), null);
  assert.equal(parseOpenMeteoForecast({}, 'Poprad', 'poprad', false), null);
});

test('city catalog includes auto and Poprad and cycles deterministically', () => {
  assert.equal(WEATHER_CITY_PRESETS[0].id, 'auto');
  assert.ok(WEATHER_CITY_PRESETS.some((c) => c.id === 'poprad' && c.name === 'Poprad'));
  assert.equal(getNextWeatherCityId('auto'), 'poprad');
  assert.equal(getNextWeatherCityId('poprad'), 'bratislava');
});
