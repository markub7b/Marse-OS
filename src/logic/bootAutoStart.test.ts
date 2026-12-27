import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatAutoLaunchSourceLabel,
  getDefaultLauncherStatus,
  openBatteryOptimizationSettings,
  parseDefaultLauncherStatusJson,
  setWakeAutoStartEnabled,
  testAutoStartNow,
} from './androidBridge.ts';

test('parseDefaultLauncherStatusJson populates wake, bind, and diagnostic fields safely', () => {
  const parsed = parseDefaultLauncherStatusJson(
    JSON.stringify({
      isDefaultHome: false,
      isAccessibilityEnabled: true,
      isAccessibilityServiceBound: true,
      homeOverrideEnabled: true,
      bootAutoStartEnabled: true,
      wakeAutoStartEnabled: false,
      isOverlayAllowed: true,
      hasWriteSecureSettings: true,
      isBatteryExempt: true,
      isTv: true,
      currentHomePackage: 'com.google.android.apps.tv.launcherx',
      hasStockLaunchers: true,
      anyStockLauncherEnabled: true,
      hasSetupWraith: true,
      setupWraithEnabled: false,
      lastAutoLaunchAtMs: 1735300000000.4,
      lastAutoLaunchSource: 'BOOT_COMPLETED',
      lastAutoLaunchResult: 'OK',
      lastAutoLaunchDetail: 'Marse OS sa úspešne otvoril',
    })
  );

  assert.equal(parsed.isNative, true);
  assert.equal(parsed.isAccessibilityServiceBound, true);
  assert.equal(parsed.wakeAutoStartEnabled, false);
  assert.equal(parsed.isOverlayAllowed, true);
  assert.equal(parsed.isBatteryExempt, true);
  assert.equal(parsed.hasSetupWraith, true);
  assert.equal(parsed.setupWraithEnabled, false);
  assert.equal(parsed.lastAutoLaunchAtMs, 1735300000000);
  assert.equal(parsed.lastAutoLaunchSource, 'BOOT_COMPLETED');
  assert.equal(parsed.lastAutoLaunchResult, 'OK');
  assert.equal(parsed.lastAutoLaunchDetail, 'Marse OS sa úspešne otvoril');
});

test('parseDefaultLauncherStatusJson defaults safely on empty or malformed JSON', () => {
  const empty = parseDefaultLauncherStatusJson('');
  assert.equal(empty.isNative, false);
  assert.equal(empty.bootAutoStartEnabled, true);
  assert.equal(empty.wakeAutoStartEnabled, true);
  assert.equal(empty.isAccessibilityServiceBound, false);
  assert.equal(empty.lastAutoLaunchAtMs, 0);
  assert.equal(empty.lastAutoLaunchSource, '');

  const invalid = parseDefaultLauncherStatusJson('{broken');
  assert.equal(invalid.isNative, false);
  assert.equal(invalid.wakeAutoStartEnabled, true);
});

test('formatAutoLaunchSourceLabel maps native sources to Slovak labels', () => {
  assert.equal(formatAutoLaunchSourceLabel('LOCKED_BOOT'), 'Skorý štart TV');
  assert.equal(formatAutoLaunchSourceLabel('BOOT_COMPLETED'), 'Reštart zariadenia');
  assert.equal(formatAutoLaunchSourceLabel('SCREEN_ON'), 'Prebudenie zo spánku');
  assert.equal(formatAutoLaunchSourceLabel('USER_PRESENT'), 'Odomknutie telefónu');
  assert.equal(formatAutoLaunchSourceLabel('TEST'), 'Test štartu');
  assert.equal(formatAutoLaunchSourceLabel(''), 'Zatiaľ neprebehol');
});

test('new bridge wrappers fail gracefully outside native Android', () => {
  const status = getDefaultLauncherStatus();
  assert.equal(status.isNative, false);
  assert.equal(status.wakeAutoStartEnabled, true);
  assert.equal(openBatteryOptimizationSettings(), false);
  assert.equal(setWakeAutoStartEnabled(false), false);
  assert.equal(testAutoStartNow(1200), false);
});
