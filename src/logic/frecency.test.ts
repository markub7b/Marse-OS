import test from 'node:test';
import assert from 'node:assert/strict';
import { AppItem } from '../types/launcher';
import {
  getDayBucket,
  getSuggestedApps,
  rankAppsByFrecency,
  recordFrecencyLaunch,
  sanitizeLaunchHistory,
  scoreAppFrecency,
} from './frecency';

function makeApp(id: string, name: string): AppItem {
  return {
    id,
    name,
    category: 'nastroje',
    packageId: `com.test.${id}`,
    accentHex: '#ffffff',
    surfaceHex: '#111111',
    icon: 'settings',
    subtitle: '',
  };
}

test('getDayBucket classifies hours into 4 daily routine buckets', () => {
  assert.equal(getDayBucket(7), 'morning');
  assert.equal(getDayBucket(13), 'midday');
  assert.equal(getDayBucket(19), 'evening');
  assert.equal(getDayBucket(23), 'night');
  assert.equal(getDayBucket(2), 'night');
});

test('scoreAppFrecency decays older events and boosts matching time-of-day habits', () => {
  const nowEvening = new Date(2026, 5, 10, 20, 0, 0).getTime();
  const oneHourAgo = nowEvening - 3_600_000;
  const twoWeeksAgo = nowEvening - 14 * 24 * 3_600_000;
  const yesterdayEvening = nowEvening - 24 * 3_600_000;
  const yesterdayMorning = new Date(2026, 5, 9, 8, 0, 0).getTime();

  const history = {
    recent: [oneHourAgo],
    old: [twoWeeksAgo],
    eveningHabit: [yesterdayEvening, yesterdayEvening - 60_000],
    morningHabit: [yesterdayMorning, yesterdayMorning - 60_000],
  };

  assert.ok(scoreAppFrecency(history, 'recent', nowEvening) > scoreAppFrecency(history, 'old', nowEvening));
  assert.ok(
    scoreAppFrecency(history, 'eveningHabit', nowEvening) >
      scoreAppFrecency(history, 'morningHabit', nowEvening)
  );
});

test('recordFrecencyLaunch caps events per app and sanitizeLaunchHistory drops invalid values', () => {
  let history = {};
  for (let i = 0; i < 40; i += 1) {
    history = recordFrecencyLaunch(history, 'alpha', 1_700_000_000_000 + i * 1000);
  }
  const sanitized = sanitizeLaunchHistory({
    ...history,
    bad: ['nope', -5, NaN],
    empty: [],
  });

  assert.equal(sanitized.alpha.length, 24);
  assert.equal(sanitized.bad, undefined);
  assert.equal(sanitized.empty, undefined);
});

test('rankAppsByFrecency and getSuggestedApps rank smartly with safe fallback', () => {
  const apps = [makeApp('a', 'Alpha'), makeApp('b', 'Beta'), makeApp('c', 'Gamma')];
  const now = new Date(2026, 5, 10, 9, 0, 0).getTime();

  const fallback = getSuggestedApps(apps, {}, ['c', 'a'], 2, now);
  assert.equal(fallback.isSmartRanked, false);
  assert.deepEqual(
    fallback.apps.map((x) => x.id),
    ['c', 'a']
  );

  const history = {
    b: [now - 1000, now - 2000],
    a: [now - 10 * 24 * 3_600_000],
  };
  const ranked = rankAppsByFrecency(apps, history, now);
  assert.deepEqual(
    ranked.map((x) => x.id),
    ['b', 'a', 'c']
  );

  const smart = getSuggestedApps(apps, history, ['c'], 2, now);
  assert.equal(smart.isSmartRanked, true);
  assert.equal(smart.bucketLabel, 'Na ráno');
  assert.equal(smart.apps[0].id, 'b');
});
