import test from 'node:test';
import assert from 'node:assert/strict';
import { parseModeFromSearch, resolveDeviceMode } from './deviceMode';

test('parseModeFromSearch reads explicit tv and phone modes only', () => {
  assert.equal(parseModeFromSearch('?mode=phone'), 'phone');
  assert.equal(parseModeFromSearch('?mode=TV'), 'tv');
  assert.equal(parseModeFromSearch('?mode=tablet'), null);
  assert.equal(parseModeFromSearch(''), null);
});

test('resolveDeviceMode prioritizes native Android hardware type in auto mode', () => {
  assert.equal(
    resolveDeviceMode({
      preference: 'auto',
      nativeDeviceType: 'phone',
      viewportWidth: 1080,
      viewportHeight: 2400,
      coarsePointer: true,
    }),
    'phone'
  );

  assert.equal(
    resolveDeviceMode({
      preference: 'auto',
      nativeDeviceType: 'tv',
      viewportWidth: 960,
      viewportHeight: 540,
      coarsePointer: false,
    }),
    'tv'
  );
});

test('resolveDeviceMode falls back to responsive viewport dimensions in web preview', () => {
  assert.equal(
    resolveDeviceMode({
      preference: 'auto',
      nativeDeviceType: null,
      viewportWidth: 390,
      viewportHeight: 844,
      coarsePointer: false,
    }),
    'phone'
  );

  assert.equal(
    resolveDeviceMode({
      preference: 'auto',
      nativeDeviceType: null,
      viewportWidth: 1440,
      viewportHeight: 900,
      coarsePointer: false,
    }),
    'tv'
  );
});

test('resolveDeviceMode respects manual preference and URL query overrides', () => {
  assert.equal(
    resolveDeviceMode({
      preference: 'phone',
      nativeDeviceType: 'tv',
      viewportWidth: 1440,
      viewportHeight: 900,
      coarsePointer: false,
    }),
    'phone'
  );

  assert.equal(
    resolveDeviceMode({
      preference: 'tv',
      nativeDeviceType: 'tv',
      viewportWidth: 1440,
      viewportHeight: 900,
      coarsePointer: false,
      urlSearch: '?mode=phone',
    }),
    'phone'
  );
});
