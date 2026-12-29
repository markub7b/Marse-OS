import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addCustomApp,
  addFavoriteApp,
  addPhoneNote,
  addWidget,
  createInitialState,
  deleteCustomApp,
  deletePhoneNote,
  deserializeState,
  filterCatalogApps,
  getAllApps,
  moveFavoriteApp,
  movePhoneFavoriteApp,
  moveWidget,
  reconcileNativeFavorites,
  recordAppLaunch,
  removeFavoriteApp,
  removePhoneFavoriteApp,
  removeWidget,
  serializeState,
  setSeniorMode,
  togglePhoneFavoriteApp,
  togglePhoneNote,
  updateSettings,
  updateWidgetConfig,
} from './launcherState';
import { parseNativeAppsJson } from './androidBridge';
import { findNextModalListIndex, findNextSpatialFocus, SpatialRect } from './dpadNavigation';

test('favorite apps can be added without duplicates, reordered, and removed', () => {
  const initial = createInitialState();
  assert.ok(initial.favoriteAppIds.includes('youtube'));
  assert.equal(initial.favoriteAppIds.includes('vlc'), false);

  const withVlc = addFavoriteApp(initial, 'vlc');
  assert.equal(withVlc.favoriteAppIds[withVlc.favoriteAppIds.length - 1], 'vlc');

  // Duplicate add is a no-op
  const duplicateAdd = addFavoriteApp(withVlc, 'vlc');
  assert.equal(duplicateAdd.favoriteAppIds.length, withVlc.favoriteAppIds.length);

  // Reorder left
  const movedLeft = moveFavoriteApp(withVlc, 'vlc', 'left');
  assert.equal(movedLeft.favoriteAppIds[movedLeft.favoriteAppIds.length - 2], 'vlc');

  // Moving first item left stays unchanged
  const firstId = movedLeft.favoriteAppIds[0];
  const boundaryLeft = moveFavoriteApp(movedLeft, firstId, 'left');
  assert.equal(boundaryLeft.favoriteAppIds[0], firstId);

  // Remove
  const removed = removeFavoriteApp(movedLeft, 'vlc');
  assert.equal(removed.favoriteAppIds.includes('vlc'), false);
});

test('custom app creation validates empty input and pins valid app to home', () => {
  const initial = createInitialState();

  const invalid = addCustomApp(initial, {
    name: ' ',
    packageId: '',
    category: 'video',
    accentHex: '#3B82F6',
    icon: 'tv',
  });
  assert.equal(invalid.ok, false);

  const created = addCustomApp(initial, {
    name: 'Moja IPTV',
    packageId: 'sk.moja.iptv',
    category: 'video',
    accentHex: '#3B82F6',
    icon: 'tv',
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.app.name, 'Moja IPTV');
    assert.equal(created.state.favoriteAppIds.includes(created.app.id), true);
    assert.equal(created.state.customApps.length, 1);

    const deleted = deleteCustomApp(created.state, created.app.id);
    assert.equal(deleted.customApps.length, 0);
    assert.equal(deleted.favoriteAppIds.includes(created.app.id), false);
  }
});

test('widgets including sleep timer actions, night mode, reminders, and TV controls work properly', () => {
  const initial = createInitialState();
  assert.equal(initial.widgets.length, 3);

  // Sleep timer supports extended presets & end actions
  const updatedSleep = updateWidgetConfig(initial, 'w-sleep', {
    presetMinutes: 90,
    endAction: 'screenOff',
  });
  const sleep = updatedSleep.widgets.find((w) => w.id === 'w-sleep');
  assert.equal(sleep?.config.presetMinutes, 90);
  assert.equal(sleep?.config.endAction, 'screenOff');

  // Add new comfort & senior widgets
  const withNight = addWidget(updatedSleep, 'nightMode');
  const withReminders = addWidget(withNight, 'reminders');
  assert.equal(withReminders.widgets.length, 5);

  const remindersWidget = withReminders.widgets.find((w) => w.type === 'reminders');
  assert.ok(remindersWidget);
  assert.ok((remindersWidget.config.reminders?.length ?? 0) >= 3);

  // Move left
  const moved = moveWidget(withReminders, remindersWidget.id, 'left');
  assert.equal(moved.widgets[3].id, remindersWidget.id);

  // Remove
  const removed = removeWidget(moved, remindersWidget.id);
  assert.equal(removed.widgets.length, 4);
});

test('senior mode preset enables large text, large tiles, and high contrast without losing favorites', () => {
  const initial = createInitialState();
  const favCount = initial.favoriteAppIds.length;

  const seniorOn = setSeniorMode(initial, true);
  assert.equal(seniorOn.settings.seniorMode, true);
  assert.equal(seniorOn.settings.highContrast, true);
  assert.equal(seniorOn.settings.fontScale, 'xlarge');
  assert.equal(seniorOn.settings.tileSize, 'large');
  assert.equal(seniorOn.favoriteAppIds.length, favCount);

  const seniorOff = setSeniorMode(seniorOn, false);
  assert.equal(seniorOff.settings.seniorMode, false);
  assert.equal(seniorOff.settings.highContrast, false);
  assert.equal(seniorOff.settings.fontScale, 'normal');
  assert.equal(seniorOff.settings.tileSize, 'standard');
});

test('catalog filtering, recent launches, and state serialization roundtrip safely', () => {
  const initial = createInitialState();
  const apps = getAllApps(initial);

  const vlcSearch = filterCatalogApps(apps, 'vlc', 'all');
  assert.equal(vlcSearch.length, 1);
  assert.equal(vlcSearch[0].id, 'vlc');

  const gamesOnly = filterCatalogApps(apps, '', 'hry');
  assert.ok(gamesOnly.length >= 3);
  assert.ok(gamesOnly.every((a) => a.category === 'hry'));

  const launched = recordAppLaunch(
    updateSettings(initial, { wallpaper: 'oled', tileSize: 'large' }),
    'vlc'
  );
  assert.equal(launched.recentAppIds[0], 'vlc');

  const raw = serializeState(launched);
  const restored = deserializeState(raw);
  assert.equal(restored.settings.wallpaper, 'oled');
  assert.equal(restored.settings.tileSize, 'large');
  assert.equal(restored.settings.seniorMode, false);
  assert.equal(restored.recentAppIds[0], 'vlc');

  // Corrupted storage falls back cleanly
  const fallback = deserializeState('{broken json');
  assert.equal(fallback.favoriteAppIds.length, initial.favoriteAppIds.length);
});

test('spatial D-pad navigation moves predictably across a 2D TV grid', () => {
  const grid: SpatialRect[] = [
    { id: 'r0c0', left: 0, top: 0, width: 200, height: 120 },
    { id: 'r0c1', left: 220, top: 0, width: 200, height: 120 },
    { id: 'r0c2', left: 440, top: 0, width: 200, height: 120 },
    { id: 'r1c0', left: 0, top: 150, width: 200, height: 120 },
    { id: 'r1c1', left: 220, top: 150, width: 200, height: 120 },
    { id: 'r1c2', left: 440, top: 150, width: 200, height: 120 },
  ];

  assert.equal(findNextSpatialFocus('r0c0', grid, 'ArrowRight'), 'r0c1');
  assert.equal(findNextSpatialFocus('r0c1', grid, 'ArrowDown'), 'r1c1');
  assert.equal(findNextSpatialFocus('r1c1', grid, 'ArrowLeft'), 'r1c0');
  assert.equal(findNextSpatialFocus('r1c0', grid, 'ArrowUp'), 'r0c0');
  // Edge stays clamped
  assert.equal(findNextSpatialFocus('r0c0', grid, 'ArrowLeft'), 'r0c0');
});

test('native Android TV apps parse safely and persist as pinned favorites', () => {
  const nativeApps = parseNativeAppsJson(
    JSON.stringify([
      {
        packageId: 'com.netflix.ninja',
        name: 'Netflix',
        category: 'video',
        iconDataUrl: 'data:image/png;base64,AAAA',
      },
      { packageId: '', name: 'Invalid' },
    ])
  );
  assert.equal(nativeApps.length, 1);
  assert.equal(nativeApps[0].id, 'android-com.netflix.ninja');
  assert.equal(nativeApps[0].iconDataUrl, 'data:image/png;base64,AAAA');

  const initial = createInitialState();
  const pinned = addFavoriteApp(initial, 'android-com.netflix.ninja');
  assert.ok(pinned.favoriteAppIds.includes('android-com.netflix.ninja'));

  const restored = deserializeState(serializeState(pinned));
  assert.ok(restored.favoriteAppIds.includes('android-com.netflix.ninja'));
});

test('phone favorites and quick notes validate, reorder, toggle, and persist independently from TV', () => {
  const initial = createInitialState();
  const tvCount = initial.favoriteAppIds.length;

  // Toggle a phone app onto favorites and move it up
  const pinnedPhone = togglePhoneFavoriteApp(initial, 'phone-calendar');
  assert.equal(pinnedPhone.phoneFavoriteAppIds.includes('phone-calendar'), true);
  assert.equal(pinnedPhone.favoriteAppIds.length, tvCount);

  const movedUp = movePhoneFavoriteApp(pinnedPhone, 'phone-calendar', 'up');
  assert.equal(
    movedUp.phoneFavoriteAppIds[movedUp.phoneFavoriteAppIds.length - 2],
    'phone-calendar'
  );

  // Quick notes validation & CRUD
  const emptyRes = addPhoneNote(movedUp, '   ');
  assert.equal(emptyRes.ok, false);

  const addedRes = addPhoneNote(movedUp, 'Kúpiť kávu');
  assert.equal(addedRes.ok, true);
  if (addedRes.ok) {
    const firstNote = addedRes.state.phoneNotes[0];
    assert.equal(firstNote.text, 'Kúpiť kávu');
    assert.equal(firstNote.done, false);

    const toggled = togglePhoneNote(addedRes.state, firstNote.id);
    assert.equal(toggled.phoneNotes[0].done, true);

    const restored = deserializeState(serializeState(toggled));
    assert.equal(restored.phoneNotes[0].text, 'Kúpiť kávu');
    assert.equal(restored.phoneNotes[0].done, true);

    const deleted = deletePhoneNote(restored, firstNote.id);
    assert.equal(deleted.phoneNotes.some((n) => n.id === firstNote.id), false);
  }
});

test('spatial D-pad reliably reaches widget edit/delete buttons and ignores hidden rects', () => {
  const layout: SpatialRect[] = [
    { id: 'hidden-node', left: 0, top: 0, width: 0, height: 0 },
    { id: 'add-widget-btn', left: 1080, top: 420, width: 140, height: 36 },
    { id: 'widget-move-right-w1', left: 260, top: 480, width: 36, height: 36 },
    { id: 'widget-remove-w1', left: 304, top: 480, width: 96, height: 36 },
    { id: 'widget-move-left-w2', left: 660, top: 480, width: 36, height: 36 },
    { id: 'widget-remove-w2', left: 748, top: 480, width: 96, height: 36 },
  ];

  // From move-right on widget 1, ArrowRight hits remove button on widget 1
  assert.equal(findNextSpatialFocus('widget-move-right-w1', layout, 'ArrowRight'), 'widget-remove-w1');
  // From remove on widget 1, ArrowRight jumps cleanly across to widget 2's edit bar
  assert.equal(findNextSpatialFocus('widget-remove-w1', layout, 'ArrowRight'), 'widget-move-left-w2');
  // From remove on widget 2, ArrowUp reaches add-widget-btn
  assert.equal(findNextSpatialFocus('widget-remove-w2', layout, 'ArrowUp'), 'add-widget-btn');
  // Initial focus skips zero-size hidden element
  assert.equal(findNextSpatialFocus(null, layout, 'ArrowDown'), 'add-widget-btn');
});

test('reconcileNativeFavorites seeds once and allows removing all native favorites permanently', () => {
  const nativeApps = parseNativeAppsJson(
    JSON.stringify([
      { packageId: 'sk.bank365', name: '365.bank', category: 'nastroje' },
      { packageId: 'com.action', name: 'Action', category: 'nastroje' },
      { packageId: 'com.telekom.magiogo', name: 'Magio TV', category: 'video' },
    ])
  );

  const initial = createInitialState();
  const seeded = reconcileNativeFavorites(initial, nativeApps);
  assert.equal(seeded.nativeTvSeeded, true);
  assert.equal(seeded.nativePhoneSeeded, true);
  // TV prioritizes streaming/video apps first
  assert.equal(seeded.favoriteAppIds[0], 'android-com.telekom.magiogo');
  assert.deepEqual(seeded.phoneFavoriteAppIds, [
    'android-sk.bank365',
    'android-com.action',
    'android-com.telekom.magiogo',
  ]);

  // Removing a phone favorite actually removes it and survives re-reconciliation + persistence
  const afterRemoveOne = removePhoneFavoriteApp(seeded, 'android-sk.bank365');
  assert.equal(afterRemoveOne.phoneFavoriteAppIds.includes('android-sk.bank365'), false);

  const afterRemoveAll = removePhoneFavoriteApp(
    removePhoneFavoriteApp(afterRemoveOne, 'android-com.action'),
    'android-com.telekom.magiogo'
  );
  assert.deepEqual(afterRemoveAll.phoneFavoriteAppIds, []);

  // Reloading from storage and reconciling again must NOT resurrect deleted native favorites
  const reloaded = reconcileNativeFavorites(
    deserializeState(serializeState(afterRemoveAll)),
    nativeApps
  );
  assert.deepEqual(reloaded.phoneFavoriteAppIds, []);
  assert.equal(reloaded.nativePhoneSeeded, true);
});

test('spatial D-pad ArrowDown reaches horizontally offset button in the immediate next row without skipping it', () => {
  // Simulates shorter row 2 (only left tiles) below row 1 right tile, with widgets below in row 3
  const layout: SpatialRect[] = [
    { id: 'row1-right', left: 960, top: 240, width: 300, height: 140 },
    { id: 'row2-col1', left: 56, top: 396, width: 300, height: 140 },
    { id: 'row2-col2', left: 372, top: 396, width: 300, height: 140 },
    { id: 'row3-widget-right', left: 900, top: 640, width: 360, height: 200 },
  ];

  assert.equal(findNextSpatialFocus('row1-right', layout, 'ArrowDown'), 'row2-col2');

  // Simulates TopBar Domov (center) above Netflix (center) vs Zrýchliť TV (far right)
  const heroLayout: SpatialRect[] = [
    { id: 'nav-home', left: 520, top: 20, width: 70, height: 36 },
    { id: 'home-optimize', left: 960, top: 120, width: 120, height: 40 },
    { id: 'tile-netflix', left: 380, top: 240, width: 300, height: 140 },
  ];
  assert.equal(findNextSpatialFocus('nav-home', heroLayout, 'ArrowDown'), 'tile-netflix');

  // Simulates alternating left/right rows in Settings / Optimizer
  const settingsLayout: SpatialRect[] = [
    { id: 'row1-left-btn', left: 80, top: 160, width: 180, height: 44 },
    { id: 'row2-right-toggle', left: 1020, top: 224, width: 120, height: 44 },
    { id: 'row5-left-btn', left: 80, top: 520, width: 180, height: 44 },
  ];
  assert.equal(findNextSpatialFocus('row1-left-btn', settingsLayout, 'ArrowDown'), 'row2-right-toggle');
});

test('findNextModalListIndex scrolls deterministically across 2-column app grids and 1-column widget lists', () => {
  // 2-column grid of 11 items (odd last row)
  assert.deepEqual(findNextModalListIndex(0, 11, 2, 'ArrowRight'), { kind: 'index', index: 1 });
  assert.deepEqual(findNextModalListIndex(1, 11, 2, 'ArrowRight'), { kind: 'stay' });
  assert.deepEqual(findNextModalListIndex(0, 11, 2, 'ArrowLeft'), { kind: 'stay' });
  assert.deepEqual(findNextModalListIndex(1, 11, 2, 'ArrowLeft'), { kind: 'index', index: 0 });
  assert.deepEqual(findNextModalListIndex(0, 11, 2, 'ArrowDown'), { kind: 'index', index: 2 });
  assert.deepEqual(findNextModalListIndex(1, 11, 2, 'ArrowDown'), { kind: 'index', index: 3 });
  // From row 4 col 1 (index 9), ArrowDown snaps to the sole item on last row (index 10)
  assert.deepEqual(findNextModalListIndex(9, 11, 2, 'ArrowDown'), { kind: 'index', index: 10 });
  // From last row (index 10), ArrowDown exits to footer Hotovo button
  assert.deepEqual(findNextModalListIndex(10, 11, 2, 'ArrowDown'), { kind: 'exit-bottom' });
  // From row 0, ArrowUp exits cleanly to modal search/filter header
  assert.deepEqual(findNextModalListIndex(0, 11, 2, 'ArrowUp'), { kind: 'exit-top' });
  assert.deepEqual(findNextModalListIndex(1, 11, 2, 'ArrowUp'), { kind: 'exit-top' });

  // 1-column widget list of 9 items
  assert.deepEqual(findNextModalListIndex(0, 9, 1, 'ArrowDown'), { kind: 'index', index: 1 });
  assert.deepEqual(findNextModalListIndex(8, 9, 1, 'ArrowDown'), { kind: 'exit-bottom' });
  assert.deepEqual(findNextModalListIndex(0, 9, 1, 'ArrowUp'), { kind: 'exit-top' });
});

test('spatial D-pad ArrowUp from bottom UpdatePanel button moves 1 row up and fallbackOrigin prevents jump to top', () => {
  const settingsPage: SpatialRect[] = [
    { id: 'nav-brand', left: 56, top: 18, width: 120, height: 36 },
    { id: 'toggle-hints', left: 900, top: 720, width: 52, height: 28 },
    { id: 'check-updates-btn', left: 80, top: 820, width: 220, height: 44 },
    { id: 'update-repo-input', left: 80, top: 890, width: 320, height: 42 },
  ];

  // Pressing ArrowUp from check-updates-btn moves to the immediately adjacent toggle row, NEVER nav-brand
  assert.equal(findNextSpatialFocus('check-updates-btn', settingsPage, 'ArrowUp'), 'toggle-hints');

  // Even if focus was lost (currentId=null), fallbackOrigin anchored at check-updates-btn still moves 1 row up
  const lastRect: SpatialRect = { id: 'check-updates-btn', left: 80, top: 820, width: 220, height: 44 };
  assert.equal(findNextSpatialFocus(null, settingsPage, 'ArrowUp', lastRect), 'toggle-hints');
});




test('simple home restores personal settings after a restart', () => {
  const personal = {fontScale:'large', tileSize:'compact', highContrast:true,
    showClockHero:false, showWidgets:false, showRemoteHints:false} as const;
  const original = updateSettings(createInitialState(), personal);
  const simple = setSeniorMode(setSeniorMode(original, true), true);
  const restored = setSeniorMode(deserializeState(serializeState(simple)), false);
  for (const [key, value] of Object.entries(personal)) {
    assert.equal(restored.settings[key as keyof typeof personal], value);
  }
  assert.equal(restored.settings.beforeSenior, undefined);
});
