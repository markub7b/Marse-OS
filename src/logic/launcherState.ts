import {
  BUILTIN_APPS,
  CUSTOM_APP_COLORS,
  DEFAULT_FAVORITE_APP_IDS,
} from '../data/catalog';
import {
  AppCategory,
  AppItem,
  CustomAppDraft,
  LauncherSettings,
  LauncherState,
  WidgetConfig,
  WidgetInstance,
  WidgetType,
} from '../types/launcher';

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
      config: { cityId: 'bratislava' },
    },
  ];
}

export function createDefaultSettings(): LauncherSettings {
  return {
    wallpaper: 'horizon',
    tileSize: 'standard',
    fontScale: 'normal',
    seniorMode: false,
    highContrast: false,
    clock24h: true,
    showSeconds: false,
    showClockHero: true,
    showWidgets: true,
    showRemoteHints: true,
    updateRepo: '',
  };
}

export function createInitialState(): LauncherState {
  return {
    favoriteAppIds: [...DEFAULT_FAVORITE_APP_IDS],
    customApps: [],
    widgets: createDefaultWidgets(),
    recentAppIds: ['youtube', 'netflix', 'spotify'],
    settings: createDefaultSettings(),
  };
}

export function getAllApps(state: LauncherState): AppItem[] {
  return [...BUILTIN_APPS, ...state.customApps];
}

export function getFavoriteApps(state: LauncherState): AppItem[] {
  const catalogMap = new Map(getAllApps(state).map((app) => [app.id, app]));
  return state.favoriteAppIds
    .map((id) => catalogMap.get(id))
    .filter((item): item is AppItem => Boolean(item));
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
    recentAppIds: state.recentAppIds.filter((id) => id !== appId),
  };
}

export function createDefaultWidgetConfig(type: WidgetType): WidgetConfig {
  switch (type) {
    case 'weather':
      return { cityId: 'bratislava' };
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
  if (enabled) {
    return {
      ...state,
      settings: {
        ...state.settings,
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
    },
  };
}

export function recordAppLaunch(state: LauncherState, appId: string): LauncherState {
  const deduped = state.recentAppIds.filter((id) => id !== appId);
  return {
    ...state,
    recentAppIds: [appId, ...deduped].slice(0, 6),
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
    const validIds = new Set([...BUILTIN_APPS.map((a) => a.id), ...customApps.map((a) => a.id)]);

    const favoriteAppIds = Array.isArray(parsed.favoriteAppIds)
      ? parsed.favoriteAppIds.filter(
          (id): id is string =>
            typeof id === 'string' && (validIds.has(id) || id.startsWith('android-'))
        )
      : defaults.favoriteAppIds;

    const widgets = Array.isArray(parsed.widgets) ? parsed.widgets : defaults.widgets;

    const recentAppIds = Array.isArray(parsed.recentAppIds)
      ? parsed.recentAppIds.filter(
          (id): id is string =>
            typeof id === 'string' && (validIds.has(id) || id.startsWith('android-'))
        )
      : defaults.recentAppIds;

    const settings: LauncherSettings = {
      ...defaults.settings,
      ...(parsed.settings ?? {}),
    };

    return {
      favoriteAppIds,
      customApps,
      widgets,
      recentAppIds,
      settings,
    };
  } catch {
    return createInitialState();
  }
}
