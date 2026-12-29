import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ackNativeQuickSettingsHandled,
  confirmNativeUiHealthy,
  parseDefaultLauncherStatusJson,
  parseNativeAppsJson,
  parseTvInputsJson,
} from './androidBridge';

test('parseDefaultLauncherStatusJson parses native default home status', () => {
  const status = parseDefaultLauncherStatusJson(
    JSON.stringify({
      isDefaultHome: true,
      isAccessibilityEnabled: false,
      homeOverrideEnabled: true,
      isTv: false,
      currentHomePackage: 'os.marse.launcher',
    })
  );

  assert.equal(status.isNative, true);
  assert.equal(status.isDefaultHome, true);
  assert.equal(status.isAccessibilityEnabled, false);
  assert.equal(status.homeOverrideEnabled, true);
  assert.equal(status.isTv, false);
  assert.equal(status.currentHomePackage, 'os.marse.launcher');
});

test('parseDefaultLauncherStatusJson parses Google TV / TCL accessibility override status', () => {
  const status = parseDefaultLauncherStatusJson(
    JSON.stringify({
      isDefaultHome: false,
      isAccessibilityEnabled: true,
      homeOverrideEnabled: true,
      isTv: true,
      currentHomePackage: 'com.google.android.apps.tv.launcherx',
    })
  );

  assert.equal(status.isNative, true);
  assert.equal(status.isDefaultHome, false);
  assert.equal(status.isAccessibilityEnabled, true);
  assert.equal(status.isTv, true);
  assert.equal(status.currentHomePackage, 'com.google.android.apps.tv.launcherx');
});

test('parseDefaultLauncherStatusJson falls back safely on empty or malformed JSON', () => {
  const empty = parseDefaultLauncherStatusJson('');
  assert.equal(empty.isNative, false);
  assert.equal(empty.isDefaultHome, false);

  const malformed = parseDefaultLauncherStatusJson('{broken');
  assert.equal(malformed.isNative, false);
  assert.equal(malformed.currentHomePackage, '');
});

test('parseNativeAppsJson filters invalid entries and preserves valid icons', () => {
  const apps = parseNativeAppsJson(
    JSON.stringify([
      {
        packageId: 'com.google.android.youtube.tv',
        name: 'YouTube',
        category: 'video',
        iconDataUrl: 'data:image/png;base64,abc123',
      },
      { packageId: '', name: 'Invalid' },
    ])
  );

  assert.equal(apps.length, 1);
  assert.equal(apps[0].name, 'YouTube');
  assert.equal(apps[0].category, 'video');
  assert.equal(apps[0].iconDataUrl, 'data:image/png;base64,abc123');
});

test('parseNativeAppsJson preserves Work Profile metadata and keeps IDs distinct from personal apps', () => {
  const apps = parseNativeAppsJson(
    JSON.stringify([
      {
        packageId: 'com.Slack',
        name: 'Slack',
        category: 'nastroje',
      },
      {
        packageId: 'work:10:com.Slack',
        name: 'Slack',
        category: 'nastroje',
        isWorkProfile: true,
        isPaused: false,
        subtitle: 'Pracovný profil',
      },
      {
        packageId: 'work:10:com.microsoft.teams',
        name: 'Teams',
        category: 'nastroje',
        isWorkProfile: true,
        isPaused: true,
      },
    ])
  );

  assert.equal(apps.length, 3);
  assert.equal(apps[0].id, 'android-com.Slack');
  assert.equal(apps[0].isWorkProfile, undefined);
  assert.equal(apps[0].subtitle, '');

  assert.equal(apps[1].id, 'android-work:10:com.Slack');
  assert.equal(apps[1].isWorkProfile, true);
  assert.equal(apps[1].isPaused, undefined);
  assert.equal(apps[1].subtitle, 'Pracovný profil');

  assert.equal(apps[2].id, 'android-work:10:com.microsoft.teams');
  assert.equal(apps[2].isWorkProfile, true);
  assert.equal(apps[2].isPaused, true);
  assert.equal(apps[2].subtitle, 'Pracovný profil · pozastavený');
});

test('parseNativeAppsJson accepts local app-icon WebP URLs and rejects arbitrary http URLs', () => {
  const apps = parseNativeAppsJson(
    JSON.stringify([
      {
        packageId: 'com.spotify.music',
        name: 'Spotify',
        category: 'hudba',
        iconDataUrl: 'https://appassets.androidplatform.net/app-icon/com.spotify.music.webp',
        bannerDataUrl: 'https://appassets.androidplatform.net/app-banner/com.spotify.music.webp',
      },
      {
        packageId: 'com.example.untrusted',
        name: 'Untrusted',
        category: 'nastroje',
        iconDataUrl: 'http://evil.example/icon.png',
        bannerDataUrl: 'http://evil.example/banner.png',
      },
    ])
  );

  assert.equal(apps.length, 2);
  assert.equal(
    apps[0].iconDataUrl,
    'https://appassets.androidplatform.net/app-icon/com.spotify.music.webp'
  );
  assert.equal(
    apps[0].bannerDataUrl,
    'https://appassets.androidplatform.net/app-banner/com.spotify.music.webp'
  );
  assert.equal(apps[1].iconDataUrl, undefined);
  assert.equal(apps[1].bannerDataUrl, undefined);
});

test('parseTvInputsJson parses real HDMI/AV sources and drops invalid entries', () => {
  const inputs = parseTvInputsJson(
    JSON.stringify([
      { id: 'com.sony/.Hdmi1', label: 'PlayStation 5', type: 'hdmi', connected: true },
      { id: 'com.sony/.Av', label: 'AV', type: 'av', connected: false },
      { id: '', label: 'Broken' },
    ])
  );

  assert.equal(inputs.length, 2);
  assert.equal(inputs[0].label, 'PlayStation 5');
  assert.equal(inputs[0].type, 'hdmi');
  assert.equal(inputs[0].connected, true);
  assert.equal(inputs[1].type, 'av');
  assert.equal(inputs[1].connected, false);
});

test('confirmNativeUiHealthy and ackNativeQuickSettingsHandled fail safely outside Android bridge', () => {
  assert.equal(confirmNativeUiHealthy(), false);
  assert.equal(ackNativeQuickSettingsHandled(), false);
});
