import { AppItem } from '../types/launcher';

/** Maps appId -> array of launch epoch timestamps in ms (capped to keep localStorage tiny). */
export type LaunchHistoryMap = Record<string, number[]>;

export type DayBucket = 'morning' | 'midday' | 'evening' | 'night';

const MAX_EVENTS_PER_APP = 24;
const MAX_APPS_TRACKED = 64;
const HALF_LIFE_HOURS = 72;
const DECAY_LAMBDA = Math.LN2 / HALF_LIFE_HOURS;
const MS_PER_HOUR = 3_600_000;

export function getDayBucket(hour: number): DayBucket {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 17) return 'midday';
  if (h >= 17 && h < 22) return 'evening';
  return 'night';
}

export function getDayBucketLabel(bucket: DayBucket): string {
  switch (bucket) {
    case 'morning':
      return 'Na ráno';
    case 'midday':
      return 'Na deň';
    case 'evening':
      return 'Na večer';
    case 'night':
      return 'Na noc';
  }
}

export function sanitizeLaunchHistory(raw: unknown): LaunchHistoryMap {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: LaunchHistoryMap = {};
  const entries = Object.entries(raw as Record<string, unknown>);
  for (const [appId, value] of entries.slice(0, MAX_APPS_TRACKED)) {
    if (!appId.trim() || !Array.isArray(value)) continue;
    const timestamps = value
      .filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0)
      .slice(-MAX_EVENTS_PER_APP);
    if (timestamps.length > 0) {
      result[appId] = timestamps;
    }
  }
  return result;
}

export function recordFrecencyLaunch(
  history: LaunchHistoryMap | undefined,
  appId: string,
  nowMs = Date.now()
): LaunchHistoryMap {
  const next: LaunchHistoryMap = { ...(history ?? {}) };
  const existing = Array.isArray(next[appId]) ? next[appId] : [];
  next[appId] = [...existing, nowMs].slice(-MAX_EVENTS_PER_APP);

  const keys = Object.keys(next);
  if (keys.length > MAX_APPS_TRACKED) {
    keys
      .sort((a, b) => {
        const lastA = next[a]?.[next[a].length - 1] ?? 0;
        const lastB = next[b]?.[next[b].length - 1] ?? 0;
        return lastA - lastB;
      })
      .slice(0, keys.length - MAX_APPS_TRACKED)
      .forEach((oldestKey) => {
        delete next[oldestKey];
      });
  }
  return next;
}

/**
 * Exponential-decay frecency + time-of-day routine boost.
 * Combines Mozilla-style frecency (decaying launch events) with Pixel/Smart Launcher
 * contextual time-bucket affinity so apps used at this hour bubble naturally to the top.
 */
export function scoreAppFrecency(
  history: LaunchHistoryMap | undefined,
  appId: string,
  nowMs = Date.now()
): number {
  const events = history?.[appId];
  if (!events || events.length === 0) return 0;

  const currentBucket = getDayBucket(new Date(nowMs).getHours());
  let score = 0;

  for (const ts of events) {
    const ageHours = Math.max(0, (nowMs - ts) / MS_PER_HOUR);
    const decay = Math.exp(-DECAY_LAMBDA * ageHours);
    const eventBucket = getDayBucket(new Date(ts).getHours());
    const contextMultiplier = eventBucket === currentBucket ? 1.55 : 1.0;
    score += decay * contextMultiplier;
  }

  return score;
}

export function rankAppsByFrecency(
  apps: AppItem[],
  history: LaunchHistoryMap | undefined,
  nowMs = Date.now()
): AppItem[] {
  if (!history || Object.keys(history).length === 0) {
    return [...apps].sort((a, b) => a.name.localeCompare(b.name, 'sk'));
  }

  const scoreMap = new Map<string, number>();
  for (const app of apps) {
    scoreMap.set(app.id, scoreAppFrecency(history, app.id, nowMs));
  }

  return [...apps].sort((a, b) => {
    const sa = scoreMap.get(a.id) ?? 0;
    const sb = scoreMap.get(b.id) ?? 0;
    if (Math.abs(sb - sa) > 0.001) return sb - sa;
    return a.name.localeCompare(b.name, 'sk');
  });
}

export function getSuggestedApps(
  apps: AppItem[],
  history: LaunchHistoryMap | undefined,
  recentAppIds: string[],
  limit = 4,
  nowMs = Date.now()
): { apps: AppItem[]; isSmartRanked: boolean; bucketLabel: string } {
  const bucketLabel = getDayBucketLabel(getDayBucket(new Date(nowMs).getHours()));
  const byId = new Map(apps.map((app) => [app.id, app]));
  const hasHistory = Boolean(history && Object.keys(history).length > 0);

  if (hasHistory) {
    const scored = apps
      .map((app) => ({ app, score: scoreAppFrecency(history, app.id, nowMs) }))
      .filter((entry) => entry.score > 0.02)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((entry) => entry.app);

    if (scored.length > 0) {
      return { apps: scored, isSmartRanked: true, bucketLabel };
    }
  }

  const fallback = recentAppIds
    .map((id) => byId.get(id))
    .filter((item): item is AppItem => Boolean(item))
    .slice(0, limit);

  return { apps: fallback, isSmartRanked: false, bucketLabel };
}
