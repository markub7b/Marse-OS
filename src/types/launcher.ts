export type AppCategory = 'video' | 'hudba' | 'hry' | 'nastroje';

export type AppIconKey =
  | 'youtube'
  | 'netflix'
  | 'spotify'
  | 'kodi'
  | 'plex'
  | 'disney'
  | 'stremio'
  | 'hbomax'
  | 'prime'
  | 'appletv'
  | 'voyo'
  | 'smarttube'
  | 'vlc'
  | 'twitch'
  | 'moonlight'
  | 'steam'
  | 'jellyfin'
  | 'settings'
  | 'globe'
  | 'tv'
  | 'music'
  | 'gamepad'
  | 'phone'
  | 'message'
  | 'camera'
  | 'map'
  | 'calendar'
  | 'photos'
  | 'clock'
  | 'mail';

export type DeviceMode = 'tv' | 'phone';
export type DeviceModePreference = 'auto' | 'tv' | 'phone';
export type PhoneLayoutMode = 'list' | 'grid';
export type IconShape = 'squircle' | 'circle' | 'rounded';

export interface AppItem {
  id: string;
  name: string;
  category: AppCategory;
  packageId: string;
  accentHex: string;
  surfaceHex: string;
  icon: AppIconKey;
  iconDataUrl?: string;
  bannerDataUrl?: string;
  subtitle: string;
  isCustom?: boolean;
  isWorkProfile?: boolean;
  isPaused?: boolean;
}

export type WidgetType =
  | 'weather'
  | 'media'
  | 'sleepTimer'
  | 'tvControls'
  | 'nightMode'
  | 'reminders'
  | 'notes'
  | 'inputs'
  | 'worldClock';

export type SleepEndAction = 'sleep' | 'screenOff' | 'fadeSleep';

export interface NoteEntry {
  id: string;
  text: string;
  done: boolean;
}

export interface ReminderEntry {
  id: string;
  time: string;
  label: string;
  done: boolean;
}

export interface WidgetConfig {
  // Weather widget
  cityId?: string;
  // Media widget
  trackIndex?: number;
  isPlaying?: boolean;
  // Sleep timer widget
  presetMinutes?: number;
  endAction?: SleepEndAction;
  // TV Controls widget
  volume?: number;
  muted?: boolean;
  subtitlesEnabled?: boolean;
  voiceBoost?: boolean;
  // Night Mode / Comfort widget
  warmFilter?: boolean;
  dimmedScreen?: boolean;
  // Reminders widget
  reminders?: ReminderEntry[];
  // Notes widget
  items?: NoteEntry[];
  // Inputs widget
  activeInputId?: string;
  // World clock widget
  cities?: string[];
}

export interface WidgetInstance {
  id: string;
  type: WidgetType;
  config: WidgetConfig;
}

export type WallpaperId =
  | 'prism'
  | 'alpine'
  | 'liquid'
  | 'fjord'
  | 'horizon'
  | 'architecture'
  | 'ocean'
  | 'oled';

export type TileSize = 'compact' | 'standard' | 'large';

export type TvPerformanceMode = 'auto' | 'speed' | 'quality';
export type FontScale = 'normal' | 'large' | 'xlarge';

export type NavTab = 'home' | 'apps' | 'optimize' | 'appearance';

export interface LauncherSettings {
  wallpaper: WallpaperId;
  tileSize: TileSize;
  fontScale: FontScale;
  seniorMode: boolean;
  beforeSenior?: Pick<LauncherSettings, 'fontScale' | 'highContrast' | 'tileSize' | 'showClockHero' | 'showWidgets' | 'showRemoteHints'>;
  highContrast: boolean;
  eveningMode: boolean;
  horizonScene: 'auto' | 'sunrise' | 'forest' | 'moon';
  clock24h: boolean;
  showSeconds: boolean;
  showClockHero: boolean;
  showWidgets: boolean;
  showRemoteHints: boolean;
  tvPerformanceMode: TvPerformanceMode;
  updateRepo: string;
  deviceModePreference: DeviceModePreference;
  phoneLayout: PhoneLayoutMode;
  phoneWeatherCityId: string;
  iconShape?: IconShape;
  showIconLabels?: boolean;
  preferTvBanners?: boolean;
  privacyPin?: string;
}

export interface LauncherState {
  favoriteAppIds: string[];
  phoneFavoriteAppIds: string[];
  hiddenAppIds?: string[];
  phoneNotes: NoteEntry[];
  customApps: AppItem[];
  widgets: WidgetInstance[];
  recentAppIds: string[];
  launchHistory?: Record<string, number[]>;
  focusMinutesToday?: number;
  focusDateKey?: string;
  settings: LauncherSettings;
  nativeTvSeeded?: boolean;
  nativePhoneSeeded?: boolean;
}

export interface CustomAppDraft {
  name: string;
  packageId: string;
  category: AppCategory;
  accentHex: string;
  icon: AppIconKey;
}
