import {
  BUILTIN_APPS,
  BUILTIN_PHONE_APPS,
  CUSTOM_APP_COLORS,
  DEFAULT_FAVORITE_APP_IDS,
  DEFAULT_PHONE_FAVORITE_IDS,
} from '../data/catalog';
import {
  AppCategory,
  AppItem,
  CustomAppDraft,
  LauncherSettings,
  LauncherState,
  NoteEntry,
  WidgetConfig,
  WidgetInstance,
  WidgetType,
} from '../types/launcher';
import { recordFrecencyLaunch, sanitizeLaunchHistory } from './frecency';

export const STORAGE_KEY = 'marse_os_launcher_state_v1';

export function createDefaultWidgets(): WidgetInstance[] {
  return [
    {
      id: 'w-sleep',
      type: 'sleepTimer',
      config: { presetMinutes: 30, endAction: 'sleep' },
    },
    {
      id: 'w-tv-controls',
      type: 'tvControls',
      config: { volume: 42, muted: false, subtitlesEnabled: false, voiceBoost: true },
    },
    {
      id: 'w-weather',
      type: 'weather',
      config: { cityId: 'auto' },
    },
  ];
}

export function createDefaultPhoneNotes(): NoteEntry[] {
  return [
    { id: 'pn-1', text: 'Vyzdvihnúť balík cestou domov', done: false },
    { id: 'pn-2', text: 'Zavolať mame o 18:00', done: false },
  ];
}

export function createDefaultSettings(): LauncherSettings {
  return {
    wallpaper: 'prism',
    tileSize: 'standard',
    fontScale: 'normal',
    seniorMode: false,
    highContrast: false,
    eveningMode: false,
    horizonScene: 'auto',
    clock24h: true,
    showSeconds: false,
    showClockHero: true,
    showWidgets: true,
    showRemoteHints: true,
    tvPerformanceMode: 'auto',
    updateRepo: '',
    deviceModePreference: 'auto',
    phoneLayout: 'list',
    phoneWeatherCityId: 'auto',
    iconShape: 'squircle',
    showIconLabels: true,
    preferTvBanners: true,
    privacyPin: '',
  };
}

export function createInitialState(): LauncherState {
  return {
    favoriteAppIds: [...DEFAULT_FAVORITE_APP_IDS],
    phoneFavoriteAppIds: [...DEFAULT_PHONE_FAVORITE_IDS],
    hiddenAppIds: [],
    phoneNotes: createDefaultPhoneNotes(),
    customApps: [],
    widgets: createDefaultWidgets(),
    recentAppIds: ['youtube', 'netflix', 'spotify'],
    launchHistory: {},
    focusMinutesToday: 0,
    focusDateKey: '',
    settings: createDefaultSettings(),
  };
}

export function getAllApps(state: LauncherState): AppItem[] {
  return [...BUILTIN_APPS, ...state.customApps];
}

export function getAllPhoneApps(state: LauncherState): AppItem[] {
  return [...BUILTIN_PHONE_APPS, ...state.customApps];
}

export function getFavoriteApps(state: LauncherState): AppItem[] {
  const catalogMap = new Map(getAllApps(state).map((app) => [app.id, app]));
  return state.favoriteAppIds
    .map((id) => catalogMap.get(id))
    .filter((item): item is AppItem => Boolean(item));
}

export function getPhoneFavoriteApps(state: LauncherState): AppItem[] {
  const catalogMap = new Map(getAllPhoneApps(state).map((app) => [app.id, app]));
  return state.phoneFavoriteAppIds
    .map((id) => catalogMap.get(id))
    .filter((item): item is AppItem => Boolean(item));
}

const TV_CATEGORY_PRIORITY: Record<AppCategory, number> = {
  video: 0,
  hudba: 1,
  hry: 2,
  nastroje: 3,
};

/**
 * Seeds native Android TV and Phone favorite lists once when real device apps load,
 * replacing web preview placeholder IDs with actual installed package IDs so that
 * pinning, reordering, and deleting favorites persist reliably on Android hardware.
 */
export function reconcileNativeFavorites(
  state: LauncherState,
  nativeApps: AppItem[]
): LauncherState {
  if (nativeApps.length === 0) return state;

  const validIds = new Set([
    ...nativeApps.map((app) => app.id),
    ...state.customApps.map((app) => app.id),
  ]);

  let nextFavoriteAppIds = state.favoriteAppIds;
  let nextTvSeeded = Boolean(state.nativeTvSeeded);
  if (!nextTvSeeded) {
    const existingValid = state.favoriteAppIds.filter((id) => validIds.has(id));
    if (existingValid.length > 0) {
      nextFavoriteAppIds = existingValid;
    } else {
      const prioritizedTv = [...nativeApps].sort((a, b) => {
        const diff = TV_CATEGORY_PRIORITY[a.category] - TV_CATEGORY_PRIORITY[b.category];
        return diff !== 0 ? diff : a.name.localeCompare(b.name, 'sk');
      });
      nextFavoriteAppIds = prioritizedTv.slice(0, 8).map((app) => app.id);
    }
    nextTvSeeded = true;
  }

  let nextPhoneFavoriteAppIds = state.phoneFavoriteAppIds;
  let nextPhoneSeeded = Boolean(state.nativePhoneSeeded);
  if (!nextPhoneSeeded) {
    const existingValid = state.phoneFavoriteAppIds.filter((id) => validIds.has(id));
    nextPhoneFavoriteAppIds =
      existingValid.length > 0
        ? existingValid
        : nativeApps.slice(0, 6).map((app) => app.id);
    nextPhoneSeeded = true;
  }

  if (
    nextTvSeeded === state.nativeTvSeeded &&
    nextPhoneSeeded === state.nativePhoneSeeded &&
    nextFavoriteAppIds === state.favoriteAppIds &&
    nextPhoneFavoriteAppIds === state.phoneFavoriteAppIds
  ) {
    return state;
  }

  return {
    ...state,
    favoriteAppIds: nextFavoriteAppIds,
    phoneFavoriteAppIds: nextPhoneFavoriteAppIds,
    nativeTvSeeded: nextTvSeeded,
    nativePhoneSeeded: nextPhoneSeeded,
  };
}

export function addFavoriteApp(state: LauncherState, appId: string): LauncherState {
  if (state.favoriteAppIds.includes(appId)) {
    return state;
  }
  const exists =
    appId.startsWith('android-') || getAllApps(state).some((app) => app.id === appId);
  if (!exists) {
    return state;
  }
  return {
    ...state,
    favoriteAppIds: [...state.favoriteAppIds, appId],
  };
}

export function removeFavoriteApp(state: LauncherState, appId: string): LauncherState {
  if (!state.favoriteAppIds.includes(appId)) {
    return state;
  }
  return {
    ...state,
    favoriteAppIds: state.favoriteAppIds.filter((id) => id !== appId),
  };
}

export function toggleFavoriteApp(state: LauncherState, appId: string): LauncherState {
  return state.favoriteAppIds.includes(appId)
    ? removeFavoriteApp(state, appId)
    : addFavoriteApp(state, appId);
}

export function prioritizeFavorite(state: LauncherState, id: string): LauncherState {
  if (state.favoriteAppIds.indexOf(id) <= 0 || state.hiddenAppIds?.includes(id)) return state;
  return {...state, favoriteAppIds: [id, ...state.favoriteAppIds.filter(item => item !== id)]};
}

export function moveFavoriteApp(
  state: LauncherState,
  appId: string,
  direction: 'left' | 'right'
): LauncherState {
  const index = state.favoriteAppIds.indexOf(appId);
  if (index === -1) return state;

  const targetIndex = direction === 'left' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= state.favoriteAppIds.length) {
    return state;
  }

  const next = [...state.favoriteAppIds];
  [next[index], next[targetIndex]] = [next[targetIndex], next[index]];

  return {
    ...state,
    favoriteAppIds: next,
  };
}

export function addPhoneFavoriteApp(state: LauncherState, appId: string): LauncherState {
  if (state.phoneFavoriteAppIds.includes(appId)) {
    return state;
  }
  const exists =
    appId.startsWith('android-') || getAllPhoneApps(state).some((app) => app.id === appId);
  if (!exists) {
    return state;
  }
  return {
    ...state,
    phoneFavoriteAppIds: [...state.phoneFavoriteAppIds, appId],
  };
}

export function removePhoneFavoriteApp(state: LauncherState, appId: string): LauncherState {
  if (!state.phoneFavoriteAppIds.includes(appId)) {
    return state;
  }
  return {
    ...state,
    phoneFavoriteAppIds: state.phoneFavoriteAppIds.filter((id) => id !== appId),
  };
}

export function togglePhoneFavoriteApp(state: LauncherState, appId: string): LauncherState {
  return state.phoneFavoriteAppIds.includes(appId)
    ? removePhoneFavoriteApp(state, appId)
    : addPhoneFavoriteApp(state, appId);
}

export function movePhoneFavoriteApp(
  state: LauncherState,
  appId: string,
  direction: 'up' | 'down'
): LauncherState {
  const index = state.phoneFavoriteAppIds.indexOf(appId);
  if (index === -1) return state;

  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= state.phoneFavoriteAppIds.length) {
    return state;
  }

  const next = [...state.phoneFavoriteAppIds];
  [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
  return {
    ...state,
    phoneFavoriteAppIds: next,
  };
}

export function addPhoneNote(
  state: LauncherState,
  text: string
): { ok: true; state: LauncherState } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, error: 'Zadajte text poznámky.' };
  }
  const entry: NoteEntry = {
    id: `pn-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    text: trimmed.slice(0, 120),
    done: false,
  };
  return {
    ok: true,
    state: {
      ...state,
      phoneNotes: [entry, ...state.phoneNotes],
    },
  };
}

export function togglePhoneNote(state: LauncherState, noteId: string): LauncherState {
  return {
    ...state,
    phoneNotes: state.phoneNotes.map((n) =>
      n.id === noteId ? { ...n, done: !n.done } : n
    ),
  };
}

export function deletePhoneNote(state: LauncherState, noteId: string): LauncherState {
  return {
    ...state,
    phoneNotes: state.phoneNotes.filter((n) => n.id !== noteId),
  };
}

export function toggleHiddenApp(state: LauncherState, appId: string): LauncherState {
  const current = state.hiddenAppIds ?? [];
  if (current.includes(appId)) {
    return {
      ...state,
      hiddenAppIds: current.filter((id) => id !== appId),
    };
  }
  return {
    ...state,
    hiddenAppIds: [...current, appId],
    favoriteAppIds: state.favoriteAppIds.filter((id) => id !== appId),
    phoneFavoriteAppIds: state.phoneFavoriteAppIds.filter((id) => id !== appId),
    recentAppIds: state.recentAppIds.filter((id) => id !== appId),
  };
}

export function togglePrivacyPin(
  state: LauncherState,
  pin: string
): { ok: true; state: LauncherState } | { ok: false; error: string } {
  const trimmed = pin.trim();
  if (trimmed === '') {
    return {
      ok: true,
      state: {
        ...state,
        settings: {
          ...state.settings,
          privacyPin: '',
        },
      },
    };
  }
  if (!/^\d{4}$/.test(trimmed)) {
    return {
      ok: false,
      error: 'PIN musí obsahovať presne 4 číslice.',
    };
  }
  return {
    ok: true,
    state: {
      ...state,
      settings: {
        ...state.settings,
        privacyPin: trimmed,
      },
    },
  };
}

export function addFocusMinutes(
  state: LauncherState,
  minutes: number,
  dateKey?: string
): LauncherState {
  const safeMinutes = Math.max(0, Math.round(minutes));
  if (safeMinutes === 0) return state;
  const now = new Date();
  const todayKey =
    dateKey ||
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const base = state.focusDateKey === todayKey ? state.focusMinutesToday ?? 0 : 0;
  return {
    ...state,
    focusDateKey: todayKey,
    focusMinutesToday: Math.min(1440, base + safeMinutes),
  };
}

export function addCustomApp(
  state: LauncherState,
  draft: CustomAppDraft,
  pinToHome = true
): { ok: true; state: LauncherState; app: AppItem } | { ok: false; error: string } {
  const trimmedName = draft.name.trim();
  if (trimmedName.length < 2) {
    return { ok: false, error: 'Zadajte názov aplikácie (aspoň 2 znaky).' };
  }
  if (trimmedName.length > 32) {
    return { ok: false, error: 'Názov aplikácie môže mať najviac 32 znakov.' };
  }

  const trimmedPkg = draft.packageId.trim();
  const safePkg =
    trimmedPkg.length > 0
      ? trimmedPkg
      : `os.marse.custom.${trimmedName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'app'}`;

  const colorMatch =
    CUSTOM_APP_COLORS.find((c) => c.accentHex === draft.accentHex) ?? CUSTOM_APP_COLORS[0];

  const newId = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const newApp: AppItem = {
    id: newId,
    name: trimmedName,
    category: draft.category,
    packageId: safePkg,
    accentHex: colorMatch.accentHex,
    surfaceHex: colorMatch.surfaceHex,
    icon: draft.icon,
    subtitle: 'Vlastný odkaz',
    isCustom: true,
  };

  const nextState: LauncherState = {
    ...state,
    customApps: [...state.customApps, newApp],
    favoriteAppIds: pinToHome ? [...state.favoriteAppIds, newId] : state.favoriteAppIds,
    phoneFavoriteAppIds: pinToHome ? [...state.phoneFavoriteAppIds, newId] : state.phoneFavoriteAppIds,
  };

  return { ok: true, state: nextState, app: newApp };
}

export function deleteCustomApp(state: LauncherState, appId: string): LauncherState {
  const exists = state.customApps.some((a) => a.id === appId);
  if (!exists) return state;
  return {
    ...state,
    customApps: state.customApps.filter((a) => a.id !== appId),
    favoriteAppIds: state.favoriteAppIds.filter((id) => id !== appId),
    phoneFavoriteAppIds: state.phoneFavoriteAppIds.filter((id) => id !== appId),
    recentAppIds: state.recentAppIds.filter((id) => id !== appId),
  };
}

export function createDefaultWidgetConfig(type: WidgetType): WidgetConfig {
  switch (type) {
    case 'weather':
      return { cityId: 'auto' };
    case 'media':
      return { trackIndex: 0, isPlaying: false };
    case 'sleepTimer':
      return { presetMinutes: 30, endAction: 'sleep' };
    case 'tvControls':
      return { volume: 42, muted: false, subtitlesEnabled: false, voiceBoost: true };
    case 'nightMode':
      return { warmFilter: false, dimmedScreen: false };
    case 'reminders':
      return {
        reminders: [
          { id: 'r1', time: '08:00', label: 'Ranné lieky', done: true },
          { id: 'r2', time: '19:00', label: 'Večerné správy', done: false },
          { id: 'r3', time: '20:30', label: 'Večerné lieky', done: false },
        ],
      };
    case 'notes':
      return {
        items: [
          { id: 'n1', text: 'Dune: Časť druhá (4K HDR)', done: false },
          { id: 'n2', text: 'Nová epizóda Severance', done: false },
          { id: 'n3', text: 'Skontrolovať nastavenie zvuku', done: true },
        ],
      };
    case 'inputs':
      return { activeInputId: 'hdmi1' };
    case 'worldClock':
      return { cities: ['Bratislava', 'Londýn', 'Tokio'] };
  }
}

export function addWidget(state: LauncherState, type: WidgetType): LauncherState {
  if (state.widgets.some((w) => w.type === type)) {
    return state;
  }
  const widget: WidgetInstance = {
    id: `w-${type}-${Date.now().toString(36)}`,
    type,
    config: createDefaultWidgetConfig(type),
  };
  return {
    ...state,
    widgets: [...state.widgets, widget],
  };
}

export function removeWidget(state: LauncherState, widgetId: string): LauncherState {
  if (!state.widgets.some((w) => w.id === widgetId)) return state;
  return {
    ...state,
    widgets: state.widgets.filter((w) => w.id !== widgetId),
  };
}

export function moveWidget(
  state: LauncherState,
  widgetId: string,
  direction: 'left' | 'right'
): LauncherState {
  const index = state.widgets.findIndex((w) => w.id === widgetId);
  if (index === -1) return state;

  const targetIndex = direction === 'left' ? index - 1 : index + 1;
  if (targetIndex < 0 || targetIndex >= state.widgets.length) {
    return state;
  }

  const next = [...state.widgets];
  [next[index], next[targetIndex]] = [next[targetIndex], next[index]];
  return {
    ...state,
    widgets: next,
  };
}

export function updateWidgetConfig(
  state: LauncherState,
  widgetId: string,
  patch: Partial<WidgetConfig>
): LauncherState {
  return {
    ...state,
    widgets: state.widgets.map((w) =>
      w.id === widgetId ? { ...w, config: { ...w.config, ...patch } } : w
    ),
  };
}

export function updateSettings(
  state: LauncherState,
  patch: Partial<LauncherSettings>
): LauncherState {
  return {
    ...state,
    settings: {
      ...state.settings,
      ...patch,
    },
  };
}

export function setSeniorMode(state: LauncherState, enabled: boolean): LauncherState {
  if (state.settings.seniorMode === enabled) return state;
  if (enabled) {
    const {fontScale, highContrast, tileSize, showClockHero, showWidgets, showRemoteHints} = state.settings;
    return {
      ...state,
      settings: {
        ...state.settings,
        beforeSenior: {fontScale, highContrast, tileSize, showClockHero, showWidgets, showRemoteHints},
        seniorMode: true,
        highContrast: true,
        fontScale: 'xlarge',
        tileSize: 'large',
        showClockHero: true,
        showWidgets: true,
        showRemoteHints: true,
      },
    };
  }
  return {
    ...state,
    settings: {
      ...state.settings,
      seniorMode: false,
      highContrast: false,
      fontScale: 'normal',
      tileSize: 'standard',
      ...state.settings.beforeSenior,
      beforeSenior: undefined,
    },
  };
}

export function recordAppLaunch(
  state: LauncherState,
  appId: string,
  nowMs = Date.now()
): LauncherState {
  const deduped = state.recentAppIds.filter((id) => id !== appId);
  return {
    ...state,
    recentAppIds: [appId, ...deduped].slice(0, 6),
    launchHistory: recordFrecencyLaunch(state.launchHistory, appId, nowMs),
  };
}

export function filterCatalogApps(
  apps: AppItem[],
  query: string,
  category: AppCategory | 'all'
): AppItem[] {
  const normalized = query.trim().toLowerCase();
  return apps.filter((app) => {
    const matchesCategory = category === 'all' || app.category === category;
    if (!matchesCategory) return false;
    if (!normalized) return true;
    return (
      app.name.toLowerCase().includes(normalized) ||
      app.subtitle.toLowerCase().includes(normalized) ||
      app.packageId.toLowerCase().includes(normalized)
    );
  });
}

export function serializeState(state: LauncherState): string {
  return JSON.stringify(state);
}

export function deserializeState(raw: string | null): LauncherState {
  if (!raw) return createInitialState();
  try {
    const parsed = JSON.parse(raw) as Partial<LauncherState>;
    const defaults = createInitialState();

    const customApps = Array.isArray(parsed.customApps) ? parsed.customApps : [];
    const validTvIds = new Set([...BUILTIN_APPS.map((a) => a.id), ...customApps.map((a) => a.id)]);
    const validPhoneIds = new Set([
      ...BUILTIN_PHONE_APPS.map((a) => a.id),
      ...customApps.map((a) => a.id),
    ]);

    const favoriteAppIds = Array.isArray(parsed.favoriteAppIds)
      ? parsed.favoriteAppIds.filter(
          (id): id is string =>
            typeof id === 'string' && (validTvIds.has(id) || id.startsWith('android-'))
        )
      : defaults.favoriteAppIds;

    const phoneFavoriteAppIds = Array.isArray(parsed.phoneFavoriteAppIds)
      ? parsed.phoneFavoriteAppIds.filter(
          (id): id is string =>
            typeof id === 'string' && (validPhoneIds.has(id) || id.startsWith('android-'))
        )
      : defaults.phoneFavoriteAppIds;

    const phoneNotes = Array.isArray(parsed.phoneNotes)
      ? parsed.phoneNotes.filter(
          (n): n is NoteEntry =>
            Boolean(n) &&
            typeof n.id === 'string' &&
            typeof n.text === 'string' &&
            typeof n.done === 'boolean'
        )
      : defaults.phoneNotes;

    const widgets = Array.isArray(parsed.widgets) ? parsed.widgets : defaults.widgets;

    const recentAppIds = Array.isArray(parsed.recentAppIds)
      ? parsed.recentAppIds.filter(
          (id): id is string =>
            typeof id === 'string' &&
            (validTvIds.has(id) || validPhoneIds.has(id) || id.startsWith('android-'))
        )
      : defaults.recentAppIds;

    const hiddenAppIds = Array.isArray(parsed.hiddenAppIds)
      ? parsed.hiddenAppIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      : [];

    const rawSettings: Partial<LauncherSettings> =
      parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {};
    const validIconShape =
      rawSettings.iconShape === 'circle' ||
      rawSettings.iconShape === 'rounded' ||
      rawSettings.iconShape === 'squircle'
        ? rawSettings.iconShape
        : 'squircle';
    const validPin =
      typeof rawSettings.privacyPin === 'string' && /^\d{4}$/.test(rawSettings.privacyPin.trim())
        ? rawSettings.privacyPin.trim()
        : '';

    const saved = rawSettings.beforeSenior;
    const beforeSenior = rawSettings.seniorMode === true && saved &&
      ['normal','large','xlarge'].includes(saved.fontScale) &&
      ['compact','standard','large'].includes(saved.tileSize) &&
      [saved.highContrast, saved.showClockHero, saved.showWidgets, saved.showRemoteHints].every(v => typeof v === 'boolean')
      ? {fontScale: saved.fontScale, tileSize: saved.tileSize, highContrast: saved.highContrast,
         showClockHero: saved.showClockHero, showWidgets: saved.showWidgets, showRemoteHints: saved.showRemoteHints}
      : undefined;
    const settings: LauncherSettings = {
      ...defaults.settings,
      ...rawSettings,
      beforeSenior,
      iconShape: validIconShape,
      eveningMode: rawSettings.eveningMode === true,
      horizonScene: rawSettings.horizonScene === 'moon' || rawSettings.horizonScene === 'forest' ||
        rawSettings.horizonScene === 'sunrise' ? rawSettings.horizonScene : 'auto',
      tvPerformanceMode: rawSettings.tvPerformanceMode === 'speed' || rawSettings.tvPerformanceMode === 'quality' ? rawSettings.tvPerformanceMode : 'auto',
      showIconLabels:
        typeof rawSettings.showIconLabels === 'boolean' ? rawSettings.showIconLabels : true,
      preferTvBanners:
        typeof rawSettings.preferTvBanners === 'boolean' ? rawSettings.preferTvBanners : true,
      privacyPin: validPin,
    };

    const focusMinutesToday =
      typeof parsed.focusMinutesToday === 'number' && Number.isFinite(parsed.focusMinutesToday)
        ? Math.max(0, Math.min(1440, Math.round(parsed.focusMinutesToday)))
        : 0;
    const focusDateKey = typeof parsed.focusDateKey === 'string' ? parsed.focusDateKey : '';

    return {
      favoriteAppIds,
      phoneFavoriteAppIds,
      hiddenAppIds,
      phoneNotes,
      customApps,
      widgets,
      recentAppIds,
      launchHistory: sanitizeLaunchHistory(parsed.launchHistory),
      focusMinutesToday,
      focusDateKey,
      settings,
      nativeTvSeeded: Boolean(parsed.nativeTvSeeded),
      nativePhoneSeeded: Boolean(parsed.nativePhoneSeeded),
    };
  } catch {
    return createInitialState();
  }
}
