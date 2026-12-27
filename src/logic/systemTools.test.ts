import test from 'node:test';
import assert from 'node:assert/strict';
import {
  forceDefaultLauncherViaAdb,
  formatBytesSk,
  getDisplaySubtitle,
  isTechnicalPackageId,
  parseAdbConnectionStateJson,
  parseDefaultLauncherAdbResult,
  parseManageablePackagesJson,
  parseNativeSleepTimerStateJson,
  parseSystemHealthJson,
  restoreStockLauncherViaAdb,
  triggerNativeTvStandbyNow,
} from './systemTools';

test('isTechnicalPackageId detects Android package IDs and preserves human descriptions', () => {
  assert.equal(isTechnicalPackageId('com.telekom.magiogo'), true);
  assert.equal(isTechnicalPackageId('org.smarttube.stable'), true);
  assert.equal(isTechnicalPackageId('net.cme.voyo.sk.tvapp'), true);
  assert.equal(isTechnicalPackageId('Videá a odbery'), false);
  assert.equal(isTechnicalPackageId('Magio TV'), false);
  assert.equal(isTechnicalPackageId(''), false);
});

test('getDisplaySubtitle strips raw package IDs while keeping human-friendly subtitles', () => {
  assert.equal(getDisplaySubtitle('com.telekom.magiogo'), '');
  assert.equal(getDisplaySubtitle('org.smarttube.stable'), '');
  assert.equal(getDisplaySubtitle('net.cme.voyo.sk.tvapp'), '');
  assert.equal(getDisplaySubtitle('Hudba na cesty'), 'Hudba na cesty');
});

test('formatBytesSk formats megabytes and gigabytes cleanly in Slovak locale style', () => {
  assert.equal(formatBytesSk(0), '0 MB');
  assert.equal(formatBytesSk(256 * 1024 * 1024), '256 MB');
  assert.equal(formatBytesSk(2.5 * 1024 * 1024 * 1024), '2,5 GB');
});

test('parseSystemHealthJson parses native RAM, storage, downloads, and stock launchers', () => {
  const health = parseSystemHealthJson(
    JSON.stringify({
      totalRamMb: 3072,
      usedRamMb: 1536,
      availRamMb: 1536,
      totalStorageBytes: 16 * 1024 * 1024 * 1024,
      usedStorageBytes: 8 * 1024 * 1024 * 1024,
      freeStorageBytes: 8 * 1024 * 1024 * 1024,
      downloadsFileCount: 5,
      downloadsBytes: 120 * 1024 * 1024,
      appCacheBytes: 64 * 1024 * 1024,
      stockLaunchers: [{ packageId: 'com.google.android.apps.tv.launcherx', enabled: false }],
      anyStockLauncherEnabled: false,
    })
  );

  assert.equal(health.isNative, true);
  assert.equal(health.totalRamMb, 3072);
  assert.equal(health.downloadsFileCount, 5);
  assert.equal(health.anyStockLauncherEnabled, false);
});

test('parseManageablePackagesJson filters invalid items and preserves bloatware metadata', () => {
  const pkgs = parseManageablePackagesJson(
    JSON.stringify([
      {
        packageId: 'com.tcl.channel',
        name: 'TCL Channel',
        isSystem: true,
        isEnabled: true,
        isStockLauncher: false,
        isRecommendedBloat: true,
      },
      { packageId: '', name: 'Broken' },
    ])
  );

  assert.equal(pkgs.length, 1);
  assert.equal(pkgs[0].name, 'TCL Channel');
  assert.equal(pkgs[0].isRecommendedBloat, true);
});

test('parseNativeSleepTimerStateJson parses active background TV timer and handles malformed JSON', () => {
  const active = parseNativeSleepTimerStateJson(
    JSON.stringify({ running: true, remainingSec: 845, action: 'fadeSleep' })
  );
  assert.equal(active.running, true);
  assert.equal(active.remainingSec, 845);
  assert.equal(active.action, 'fadeSleep');

  const expired = parseNativeSleepTimerStateJson(
    JSON.stringify({ running: true, remainingSec: 0, action: 'sleep' })
  );
  assert.equal(expired.running, false);
  assert.equal(expired.remainingSec, 0);

  const malformed = parseNativeSleepTimerStateJson('{bad');
  assert.equal(malformed.running, false);
  assert.equal(malformed.action, 'sleep');
});

test('triggerNativeTvStandbyNow returns clean preview fallback outside Android TV bridge', async () => {
  const res = await triggerNativeTvStandbyNow('sleep');
  assert.equal(res.ok, true);
  assert.equal(res.isPreview, true);
  assert.equal(res.usedHardwareStandby, false);
  assert.ok(res.message.includes('pohotovostného režimu'));
});

test('parseDefaultLauncherAdbResult handles native role success, strict Google TV lock, and timeout errors', () => {
  const roleOnly = parseDefaultLauncherAdbResult({
    ok: true,
    isDefaultHome: true,
    stockDisabled: false,
    needsStockDisable: false,
    currentHomePackage: 'os.marse.launcher',
    message: 'Hotovo cez ADB',
  });
  assert.equal(roleOnly.ok, true);
  assert.equal(roleOnly.isDefaultHome, true);
  assert.equal(roleOnly.stockDisabled, false);
  assert.equal(roleOnly.needsStockDisable, false);

  const locked = parseDefaultLauncherAdbResult({
    ok: true,
    isDefaultHome: false,
    stockDisabled: false,
    needsStockDisable: true,
    currentHomePackage: 'com.google.android.apps.tv.launcherx',
    message: 'Google TV blokuje zmenu',
  });
  assert.equal(locked.ok, true);
  assert.equal(locked.needsStockDisable, true);
  assert.equal(locked.isDefaultHome, false);

  const timeout = parseDefaultLauncherAdbResult(null);
  assert.equal(timeout.ok, false);
  assert.ok(timeout.error && timeout.error.includes('ADB'));
});

test('forceDefaultLauncherViaAdb supports safe mode, explicit Launcher Switch, and full restore', async () => {
  const safe = await forceDefaultLauncherViaAdb(false);
  assert.equal(safe.ok, true);
  assert.equal(safe.isPreview, true);
  assert.equal(safe.stockDisabled, false);
  assert.equal(safe.needsStockDisable, true);

  const switched = await forceDefaultLauncherViaAdb(true);
  assert.equal(switched.ok, true);
  assert.equal(switched.isDefaultHome, true);
  assert.equal(switched.stockDisabled, true);
  assert.equal(switched.currentHomePackage, 'os.marse.launcher');

  const restored = await restoreStockLauncherViaAdb();
  assert.equal(restored.ok, true);
  assert.equal(restored.stockDisabled, false);
  assert.equal(restored.isDefaultHome, false);
});

test('parseAdbConnectionStateJson parses live native ADB state and safely falls back on bad input', () => {
  const connected = parseAdbConnectionStateJson(
    JSON.stringify({ connected: true, host: '127.0.0.1', port: 5555 })
  );
  assert.equal(connected.connected, true);
  assert.equal(connected.host, '127.0.0.1');
  assert.equal(connected.port, 5555);

  const fallback = parseAdbConnectionStateJson('{invalid');
  assert.equal(fallback.connected, false);
  assert.equal(fallback.host, '127.0.0.1');
  assert.equal(fallback.port, 5555);
});
