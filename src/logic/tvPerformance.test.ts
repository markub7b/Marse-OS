import test from 'node:test';
import assert from 'node:assert/strict';
import { parseLauncherMemory, resolveTvSpeedMode, cycleTvPerformanceMode } from './tvPerformance';
import { createInitialState, deserializeState, serializeState, updateSettings } from './launcherState';

const weak = { totalRamMb: 2048, availRamMb: 500, lowRamDevice: false };
const strong = { totalRamMb: 4096, availRamMb: 1800, lowRamDevice: false };
test('auto selects lite on weak TVs, user overrides persist', () => {
  assert.equal(resolveTvSpeedMode('auto', weak, false), true);
  assert.equal(resolveTvSpeedMode('auto', strong, false), false);
  assert.equal(resolveTvSpeedMode('auto', strong, true), true);
  assert.equal(resolveTvSpeedMode('quality', weak, false), false);
  assert.equal(resolveTvSpeedMode('speed', strong, false), true);
  assert.equal(resolveTvSpeedMode('auto', {...strong, lowRamDevice: true}, false), true);
  assert.equal(cycleTvPerformanceMode('auto'), 'speed');
  assert.equal(cycleTvPerformanceMode('speed'), 'quality');
  assert.equal(cycleTvPerformanceMode('quality'), 'auto');
});
test('lightweight memory telemetry validates malformed data', () => {
  assert.equal(parseLauncherMemory('{}'), null);
  assert.equal(parseLauncherMemory('garbage'), null);
  assert.deepEqual(parseLauncherMemory(JSON.stringify(weak)), weak);
  assert.deepEqual(parseLauncherMemory(JSON.stringify({...weak, availRamMb: 9999})), {...weak, availRamMb: 2048});
});
test('legacy settings migrate and invalid performance preference is discarded', () => {
  const state = createInitialState();
  assert.equal(state.settings.tvPerformanceMode, 'auto');
  assert.equal(deserializeState(serializeState(updateSettings(state, {tvPerformanceMode:'speed'}))).settings.tvPerformanceMode, 'speed');
  assert.equal(deserializeState(JSON.stringify({...state, settings: {...state.settings, tvPerformanceMode: 'invalid'}})).settings.tvPerformanceMode, 'auto');
});

test('evening tint persists and rejects malformed preferences', () => {
  const state = createInitialState();
  assert.equal(state.settings.eveningMode, false);
  assert.equal(deserializeState(serializeState(updateSettings(state, { eveningMode: true }))).settings.eveningMode, true);
  assert.equal(deserializeState(JSON.stringify({...state, settings: { eveningMode: 'false' }})).settings.eveningMode, false);
});
