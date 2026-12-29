import test from 'node:test';
import assert from 'node:assert/strict';
import {calendarMonth} from './calendar';
import {createInitialState, deserializeState, serializeState, prioritizeFavorite} from './launcherState';
import {parseOpenMeteoForecast} from './weather';

test('calendar starts on Monday and handles leap days and year changes', () => {
  const jan = new Date(2024,0,31);
  assert.equal(calendarMonth(jan,0).start,0);
  assert.equal(calendarMonth(jan,1).days,29);
  assert.match(calendarMonth(jan,-1).title,/2023/);
  assert.equal(calendarMonth(jan,8).start,6);
});
test('moving an app to shortcut 1 keeps the rest in order and excludes hidden apps', () => {
  const state = {...createInitialState(),favoriteAppIds:['x','y','z'],hiddenAppIds:['y']};
  assert.deepEqual(prioritizeFavorite(state,'z').favoriteAppIds,['z','x','y']);
  assert.equal(prioritizeFavorite(state,'y'),state);
  assert.equal(prioritizeFavorite(state,'missing'),state);
});
test('scene choice survives restart with safe fallback for old backups', () => {
  const state = createInitialState();
  state.settings.horizonScene = 'moon';
  assert.equal(deserializeState(serializeState(state)).settings.horizonScene,'moon');
  assert.equal(deserializeState(serializeState(state).replace('"moon"','"other"')).settings.horizonScene,'auto');
});
test('no invented prediction when only current conditions are available', () => {
  const data = parseOpenMeteoForecast({current:{temperature_2m:8, weather_code:1}}, 'Košice','kosice',false);
  assert.deepEqual(data?.dailyForecast,[]);
  assert.deepEqual(data?.forecast,[]);
});
