import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKUP_FORMAT,
  createBackupJson,
  getBackupFilename,
  getIconShapeRadiusClass,
  isValidPinCode,
  parseBackupJson,
} from './backup';
import {
  addFocusMinutes,
  createInitialState,
  toggleHiddenApp,
  togglePrivacyPin,
} from './launcherState';

test('createBackupJson and parseBackupJson roundtrip favorites, hidden apps, PIN, and settings', () => {
  let state = createInitialState();
  state = toggleHiddenApp(state, 'netflix');
  state = toggleHiddenApp(state, 'android-work:10:com.slack');
  state = {
    ...state,
    settings: {
      ...state.settings,
      iconShape: 'circle',
      showIconLabels: false,
      privacyPin: '2580',
    },
  };

  const json = createBackupJson(state);
  const envelope = JSON.parse(json);
  assert.equal(envelope.format, BACKUP_FORMAT);

  const result = parseBackupJson(json);
  assert.equal(result.ok, true);
  if (!result.ok) return;

  assert.deepEqual(result.state.hiddenAppIds, ['netflix', 'android-work:10:com.slack']);
  assert.equal(result.state.settings.iconShape, 'circle');
  assert.equal(result.state.settings.showIconLabels, false);
  assert.equal(result.state.settings.privacyPin, '2580');
  assert.equal(result.summary.hiddenCount, 2);
  assert.equal(result.summary.hasPin, true);
});

test('parseBackupJson accepts raw LauncherState JSON and rejects invalid payloads', () => {
  const initial = createInitialState();
  const rawResult = parseBackupJson(JSON.stringify(initial));
  assert.equal(rawResult.ok, true);

  assert.equal(parseBackupJson('').ok, false);
  assert.equal(parseBackupJson('{bad').ok, false);
  assert.equal(parseBackupJson(JSON.stringify({ hello: 'world' })).ok, false);
  assert.equal(parseBackupJson(JSON.stringify({ format: BACKUP_FORMAT, data: null })).ok, false);
});

test('isValidPinCode and togglePrivacyPin enforce strict 4-digit numeric PINs', () => {
  assert.equal(isValidPinCode('1234'), true);
  assert.equal(isValidPinCode('12a4'), false);
  assert.equal(isValidPinCode('123'), false);
  assert.equal(isValidPinCode('12345'), false);

  const state = createInitialState();
  const setRes = togglePrivacyPin(state, '4826');
  assert.equal(setRes.ok, true);
  if (setRes.ok) {
    assert.equal(setRes.state.settings.privacyPin, '4826');
    const clearRes = togglePrivacyPin(setRes.state, '');
    assert.equal(clearRes.ok, true);
    if (clearRes.ok) {
      assert.equal(clearRes.state.settings.privacyPin, '');
    }
  }
  assert.equal(togglePrivacyPin(state, '99').ok, false);
});

test('toggleHiddenApp hides and unhides apps and removes hidden app from favorites', () => {
  let state = createInitialState();
  const firstFav = state.favoriteAppIds[0];
  state = toggleHiddenApp(state, firstFav);
  assert.equal(state.hiddenAppIds?.includes(firstFav), true);
  assert.equal(state.favoriteAppIds.includes(firstFav), false);

  state = toggleHiddenApp(state, firstFav);
  assert.equal(state.hiddenAppIds?.includes(firstFav), false);
});

test('addFocusMinutes accumulates minutes on the same day and resets on a new day', () => {
  let state = createInitialState();
  state = addFocusMinutes(state, 25, '2026-12-28');
  state = addFocusMinutes(state, 15, '2026-12-28');
  assert.equal(state.focusMinutesToday, 40);
  assert.equal(state.focusDateKey, '2026-12-28');

  state = addFocusMinutes(state, 10, '2026-12-29');
  assert.equal(state.focusMinutesToday, 10);
  assert.equal(state.focusDateKey, '2026-12-29');
});

test('getBackupFilename and getIconShapeRadiusClass return clean expected strings', () => {
  assert.equal(getBackupFilename(new Date(2026, 11, 28)), 'marse-os-zaloha-2026-12-28.json');
  assert.equal(getIconShapeRadiusClass('circle'), 'rounded-full');
  assert.equal(getIconShapeRadiusClass('rounded', 'md'), 'rounded-[12px]');
  assert.equal(getIconShapeRadiusClass('squircle', 'md'), 'rounded-[18px]');
});
