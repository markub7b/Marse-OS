import { AppCategory, AppItem } from '../types/launcher';

export interface BatteryStatus {
  level: number;
  isCharging: boolean;
}

export interface NativeAndroidBridge {
  isNativeLauncher(): boolean;
  confirmUiHealthy?(): void;
  ackQuickSettingsHandled?(): void;
  getDeviceType?(): string;
  shouldPlayTvSplash?(): boolean;
  isWakeVideoEnabled?(): boolean;
  setWakeVideoEnabled?(enabled: boolean): void;
  previewWakeVideo?(): void;
  getInstalledAppsJson(): string;
  launchApp(packageId: string): boolean;
  openSystemSettings(): boolean;
  getVolumePercent(): number;
  setVolumePercent(percent: number): void;
  toggleMute(): boolean;
  getAppVersionName?(): string;
  getAppVersionCode?(): number;
  getUpdateRepo?(): string;
  checkLatestRelease?(repoSlug: string, requestId: string): void;
  downloadAndInstallUpdate?(apkUrl: string): boolean;
  getBatteryStatusJson?(): string;
  toggleFlashlight?(): boolean;
  openDialer?(): boolean;
  openMessages?(): boolean;
  openCamera?(): boolean;
  openBrowser?(): boolean;
  openAppInfo?(packageId: string): boolean;
  getDefaultLauncherStatusJson?(): string;
  requestSetDefaultLauncher?(): string;
  openAccessibilitySettings?(): boolean;
  openOverlaySettings?(): boolean;
  openBatteryOptimizationSettings?(): boolean;
  setHomeOverrideEnabled?(enabled: boolean): boolean;
  setBootAutoStartEnabled?(enabled: boolean): boolean;
  setWakeAutoStartEnabled?(enabled: boolean): boolean;
  testAutoStartNow?(delayMs: number): boolean;
  openDeveloperSettings?(): boolean;
  openStorageSettings?(): boolean;
  openSettingsSection?(section: string): boolean;
  getSettingsKeyConfigJson?(): string;
  startSettingsKeyCapture?(): boolean;
  cancelSettingsKeyCapture?(): boolean;
  clearCustomSettingsKey?(): boolean;
  getSystemHealthJson?(): string;
  getLauncherMemoryJson?(): string;
  getManageablePackagesJson?(): string;
  getRunningProcessesJson?(host: string, port: number, requestId: string): void;
  stopProcessViaAdb?(packageId: string, host: string, port: number, requestId: string): void;
  runQuickOptimize?(includeDownloads: boolean, host: string, port: number, requestId: string): void;
  cleanDownloadsOnly?(host: string, port: number, requestId: string): void;
  connectLocalAdb?(host: string, port: number, requestId: string): void;
  ensureLocalAdbConnected?(host: string, port: number, requestId: string): void;
  getAdbConnectionStateJson?(): string;
  getLastActiveAppPackage?(): string;
  forceDefaultLauncherViaAdb?(disableStockLauncher: boolean, host: string, port: number, requestId: string): void;
  restoreStockLauncherViaAdb?(host: string, port: number, requestId: string): void;
  setStockLauncherDisabled?(disable: boolean, host: string, port: number, requestId: string): void;
  setTvAnimationsFast?(fast: boolean, host: string, port: number, requestId: string): void;
  setPackageEnabledViaAdb?(packageId: string, enabled: boolean, host: string, port: number, requestId: string): void;
  scheduleTvSleepTimer?(delaySeconds: number, action: string, host: string, port: number): boolean;
  cancelTvSleepTimer?(): boolean;
  getTvSleepTimerStateJson?(): string;
  sleepTvNow?(action: string, host: string, port: number, requestId: string): void;
  performHapticTick?(): void;
  getTvInputsJson?(): string;
  switchTvInput?(inputId: string): boolean;
  openUrl?(url: string): boolean;
}

export interface TvInputSource {
  id: string;
  label: string;
  type: 'hdmi' | 'av' | 'tuner' | 'other';
  connected: boolean;
}

export interface DefaultLauncherStatus {
  isNative: boolean;
  isDefaultHome: boolean;
  isAccessibilityEnabled: boolean;
  isAccessibilityServiceBound: boolean;
  homeOverrideEnabled: boolean;
  bootAutoStartEnabled: boolean;
  wakeAutoStartEnabled: boolean;
  isOverlayAllowed: boolean;
  hasWriteSecureSettings: boolean;
  isBatteryExempt: boolean;
  isTv: boolean;
  currentHomePackage: string;
  hasStockLaunchers: boolean;
  anyStockLauncherEnabled: boolean;
  hasSetupWraith: boolean;
  setupWraithEnabled: boolean;
  lastAutoLaunchAtMs: number;
  lastAutoLaunchSource: string;
  lastAutoLaunchResult: string;
  lastAutoLaunchDetail: string;
}

export type DefaultLauncherRequestResult =
  | 'role_dialog'
  | 'home_settings'
  | 'default_apps'
  | 'already_default'
  | 'unavailable'
  | 'web_preview';

declare global {
  interface Window {
    MarseAndroidBridge?: NativeAndroidBridge;
  }
}

interface RawNativeApp {
  packageId: string;
  name: string;
  category?: string;
  iconDataUrl?: string;
  bannerDataUrl?: string;
  subtitle?: string;
  isWorkProfile?: boolean;
  isPaused?: boolean;
}

const VALID_CATEGORIES = new Set<AppCategory>(['video', 'hudba', 'hry', 'nastroje']);

export function getNativeBridge(): NativeAndroidBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = window.MarseAndroidBridge;
  if (!bridge || typeof bridge.isNativeLauncher !== 'function') {
    return null;
  }
  return bridge;
}

export function confirmNativeUiHealthy(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.confirmUiHealthy !== 'function') return false;
  try {
    bridge.confirmUiHealthy();
    return true;
  } catch {
    return false;
  }
}

export function ackNativeQuickSettingsHandled(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.ackQuickSettingsHandled !== 'function') return false;
  try {
    bridge.ackQuickSettingsHandled();
    return true;
  } catch {
    return false;
  }
}

export function getNativeDeviceType(): 'tv' | 'phone' | null {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getDeviceType !== 'function') return null;
  try {
    const raw = bridge.getDeviceType()?.trim().toLowerCase();
    return raw === 'tv' || raw === 'phone' ? raw : null;
  } catch {
    return null;
  }
}

export function getNativeBatteryStatus(): BatteryStatus | null {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getBatteryStatusJson !== 'function') return null;
  try {
    const parsed = JSON.parse(bridge.getBatteryStatusJson()) as Partial<BatteryStatus>;
    if (typeof parsed.level === 'number' && Number.isFinite(parsed.level)) {
      return {
        level: Math.max(0, Math.min(100, Math.round(parsed.level))),
        isCharging: Boolean(parsed.isCharging),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseNativeAppsJson(rawJson: string): AppItem[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is RawNativeApp =>
          Boolean(item) &&
          typeof item.packageId === 'string' &&
          item.packageId.trim().length > 0 &&
          typeof item.name === 'string' &&
          item.name.trim().length > 0
      )
      .map((item) => {
        const cat = VALID_CATEGORIES.has(item.category as AppCategory)
          ? (item.category as AppCategory)
          : 'nastroje';
        const packageId = item.packageId.trim();
        const isWorkProfile = Boolean(item.isWorkProfile) || packageId.startsWith('work:');
        const isPaused = Boolean(item.isPaused);
        const rawSubtitle = typeof item.subtitle === 'string' ? item.subtitle.trim() : '';
        const subtitle =
          rawSubtitle ||
          (isWorkProfile
            ? isPaused
              ? 'Pracovný profil · pozastavený'
              : 'Pracovný profil'
            : '');
        return {
          id: `android-${packageId}`,
          name: item.name.trim(),
          category: cat,
          packageId,
          accentHex: '#E4E4E7',
          surfaceHex: '#15181E',
          icon: cat === 'hry' ? 'gamepad' : cat === 'hudba' ? 'music' : cat === 'video' ? 'tv' : 'settings',
          iconDataUrl:
            typeof item.iconDataUrl === 'string' &&
            (item.iconDataUrl.startsWith('data:image/') ||
              item.iconDataUrl.startsWith('https://appassets.androidplatform.net/app-icon/'))
              ? item.iconDataUrl
              : undefined,
          bannerDataUrl:
            typeof item.bannerDataUrl === 'string' &&
            (item.bannerDataUrl.startsWith('data:image/') ||
              item.bannerDataUrl.startsWith('https://appassets.androidplatform.net/app-banner/'))
              ? item.bannerDataUrl
              : undefined,
          subtitle,
          ...(isWorkProfile ? { isWorkProfile: true } : {}),
          ...(isPaused ? { isPaused: true } : {}),
        };
      });
  } catch {
    return [];
  }
}

export function launchNativeAppIfAvailable(packageId: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  if (packageId === 'com.android.tv.settings' || packageId === 'com.android.settings') {
    return bridge.openSystemSettings();
  }
  if (packageId === 'com.android.dialer' && typeof bridge.openDialer === 'function') {
    return bridge.openDialer();
  }
  if (packageId === 'com.google.android.apps.messaging' && typeof bridge.openMessages === 'function') {
    return bridge.openMessages();
  }
  if (packageId === 'com.android.camera2' && typeof bridge.openCamera === 'function') {
    return bridge.openCamera();
  }
  return bridge.launchApp(packageId);
}

export function syncNativeVolumeIfAvailable(volumePercent: number, muted: boolean): void {
  const bridge = getNativeBridge();
  if (!bridge) return;
  try {
    if (muted) {
      bridge.setVolumePercent(0);
    } else {
      bridge.setVolumePercent(Math.max(0, Math.min(100, Math.round(volumePercent))));
    }
  } catch {
    // Ignore bridge errors on restricted devices
  }
}

export function triggerHapticTick(): void {
  const bridge = getNativeBridge();
  if (bridge && typeof bridge.performHapticTick === 'function') {
    try {
      bridge.performHapticTick();
      return;
    } catch {
      // Fall through to browser vibrate
    }
  }
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(10);
    } catch {
      // Ignore unsupported vibrate
    }
  }
}

export function parseTvInputsJson(rawJson: string): TvInputSource[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    const result: TvInputSource[] = [];
    for (const item of parsed) {
      if (!item || typeof item.id !== 'string' || !item.id.trim()) continue;
      const label = typeof item.label === 'string' && item.label.trim() ? item.label.trim() : item.id.trim();
      const rawType = typeof item.type === 'string' ? item.type.toLowerCase() : 'other';
      const type: TvInputSource['type'] =
        rawType === 'hdmi' || rawType === 'av' || rawType === 'tuner' ? rawType : 'other';
      result.push({
        id: item.id.trim(),
        label,
        type,
        connected: Boolean(item.connected),
      });
    }
    return result;
  } catch {
    return [];
  }
}

export function getNativeTvInputs(): TvInputSource[] {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getTvInputsJson !== 'function') return [];
  try {
    return parseTvInputsJson(bridge.getTvInputsJson());
  } catch {
    return [];
  }
}

export function switchNativeTvInput(inputId: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.switchTvInput !== 'function') return false;
  try {
    return Boolean(bridge.switchTvInput(inputId));
  } catch {
    return false;
  }
}

export function openExternalUrl(url: string): boolean {
  if (!url.startsWith('https://')) return false;
  const bridge = getNativeBridge();
  if (bridge && typeof bridge.openUrl === 'function') {
    try {
      return Boolean(bridge.openUrl(url));
    } catch {
      return false;
    }
  }
  return false;
}

export function parseDefaultLauncherStatusJson(rawJson: string): DefaultLauncherStatus {
  const fallback: DefaultLauncherStatus = {
    isNative: false,
    isDefaultHome: false,
    isAccessibilityEnabled: false,
    isAccessibilityServiceBound: false,
    homeOverrideEnabled: true,
    bootAutoStartEnabled: true,
    wakeAutoStartEnabled: true,
    isOverlayAllowed: false,
    hasWriteSecureSettings: false,
    isBatteryExempt: false,
    isTv: false,
    currentHomePackage: '',
    hasStockLaunchers: false,
    anyStockLauncherEnabled: true,
    hasSetupWraith: false,
    setupWraithEnabled: false,
    lastAutoLaunchAtMs: 0,
    lastAutoLaunchSource: '',
    lastAutoLaunchResult: '',
    lastAutoLaunchDetail: '',
  };
  if (!rawJson) return fallback;
  try {
    const parsed = JSON.parse(rawJson) as Partial<DefaultLauncherStatus>;
    return {
      isNative: true,
      isDefaultHome: Boolean(parsed.isDefaultHome),
      isAccessibilityEnabled: Boolean(parsed.isAccessibilityEnabled),
      isAccessibilityServiceBound: Boolean(parsed.isAccessibilityServiceBound),
      homeOverrideEnabled:
        typeof parsed.homeOverrideEnabled === 'boolean' ? parsed.homeOverrideEnabled : true,
      bootAutoStartEnabled:
        typeof parsed.bootAutoStartEnabled === 'boolean' ? parsed.bootAutoStartEnabled : true,
      wakeAutoStartEnabled:
        typeof parsed.wakeAutoStartEnabled === 'boolean' ? parsed.wakeAutoStartEnabled : true,
      isOverlayAllowed: Boolean(parsed.isOverlayAllowed),
      hasWriteSecureSettings: Boolean(parsed.hasWriteSecureSettings),
      isBatteryExempt: Boolean(parsed.isBatteryExempt),
      isTv: Boolean(parsed.isTv),
      currentHomePackage:
        typeof parsed.currentHomePackage === 'string' ? parsed.currentHomePackage.trim() : '',
      hasStockLaunchers: Boolean(parsed.hasStockLaunchers),
      anyStockLauncherEnabled:
        typeof parsed.anyStockLauncherEnabled === 'boolean' ? parsed.anyStockLauncherEnabled : true,
      hasSetupWraith: Boolean(parsed.hasSetupWraith),
      setupWraithEnabled: Boolean(parsed.setupWraithEnabled),
      lastAutoLaunchAtMs:
        typeof parsed.lastAutoLaunchAtMs === 'number' && Number.isFinite(parsed.lastAutoLaunchAtMs)
          ? Math.max(0, Math.round(parsed.lastAutoLaunchAtMs))
          : 0,
      lastAutoLaunchSource:
        typeof parsed.lastAutoLaunchSource === 'string' ? parsed.lastAutoLaunchSource.trim() : '',
      lastAutoLaunchResult:
        typeof parsed.lastAutoLaunchResult === 'string' ? parsed.lastAutoLaunchResult.trim() : '',
      lastAutoLaunchDetail:
        typeof parsed.lastAutoLaunchDetail === 'string' ? parsed.lastAutoLaunchDetail.trim() : '',
    };
  } catch {
    return fallback;
  }
}

export function getDefaultLauncherStatus(): DefaultLauncherStatus {
  const bridge = getNativeBridge();
  const base: DefaultLauncherStatus = {
    isNative: Boolean(bridge),
    isDefaultHome: false,
    isAccessibilityEnabled: false,
    isAccessibilityServiceBound: false,
    homeOverrideEnabled: true,
    bootAutoStartEnabled: true,
    wakeAutoStartEnabled: true,
    isOverlayAllowed: false,
    hasWriteSecureSettings: false,
    isBatteryExempt: false,
    isTv: getNativeDeviceType() === 'tv',
    currentHomePackage: '',
    hasStockLaunchers: true,
    anyStockLauncherEnabled: true,
    hasSetupWraith: false,
    setupWraithEnabled: false,
    lastAutoLaunchAtMs: 0,
    lastAutoLaunchSource: '',
    lastAutoLaunchResult: '',
    lastAutoLaunchDetail: '',
  };
  if (!bridge || typeof bridge.getDefaultLauncherStatusJson !== 'function') {
    return base;
  }
  try {
    return parseDefaultLauncherStatusJson(bridge.getDefaultLauncherStatusJson());
  } catch {
    return base;
  }
}

export function requestSetDefaultLauncher(): DefaultLauncherRequestResult {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.requestSetDefaultLauncher !== 'function') {
    return 'web_preview';
  }
  try {
    const res = bridge.requestSetDefaultLauncher();
    if (
      res === 'role_dialog' ||
      res === 'home_settings' ||
      res === 'default_apps' ||
      res === 'already_default' ||
      res === 'unavailable'
    ) {
      return res;
    }
    return 'unavailable';
  } catch {
    return 'unavailable';
  }
}

export function openAccessibilitySettings(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openAccessibilitySettings !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.openAccessibilitySettings());
  } catch {
    return false;
  }
}

export function openOverlaySettings(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openOverlaySettings !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.openOverlaySettings());
  } catch {
    return false;
  }
}

export function openBatteryOptimizationSettings(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.openBatteryOptimizationSettings !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.openBatteryOptimizationSettings());
  } catch {
    return false;
  }
}

export function setHomeOverrideEnabled(enabled: boolean): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.setHomeOverrideEnabled !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.setHomeOverrideEnabled(enabled));
  } catch {
    return false;
  }
}

export function setBootAutoStartEnabled(enabled: boolean): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.setBootAutoStartEnabled !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.setBootAutoStartEnabled(enabled));
  } catch {
    return false;
  }
}

export function setWakeAutoStartEnabled(enabled: boolean): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.setWakeAutoStartEnabled !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.setWakeAutoStartEnabled(enabled));
  } catch {
    return false;
  }
}

export function testAutoStartNow(delayMs = 1200): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.testAutoStartNow !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.testAutoStartNow(Math.max(400, Math.min(4000, Math.round(delayMs)))));
  } catch {
    return false;
  }
}

export function formatAutoLaunchSourceLabel(source: string): string {
  switch (source) {
    case 'LOCKED_BOOT':
      return 'Skorý štart TV';
    case 'BOOT_COMPLETED':
    case 'BOOT_SERVICE':
    case 'BOOT_PENDING':
    case 'EARLY_BOOT':
      return 'Reštart zariadenia';
    case 'BOOT_FOLLOWUP':
      return 'Kontrola po štarte';
    case 'QUICKBOOT':
    case 'BOOT_WAKE':
    case 'SCREEN_ON':
      return 'Prebudenie zo spánku';
    case 'USER_UNLOCKED':
    case 'USER_PRESENT':
    case 'PHONE_WAKE':
      return 'Odomknutie telefónu';
    case 'PACKAGE_REPLACED':
      return 'Aktualizácia APK';
    case 'TEST':
      return 'Test štartu';
    default:
      return source ? 'Automatický štart' : 'Zatiaľ neprebehol';
  }
}

export function getLastActiveAppPackage(): string {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getLastActiveAppPackage !== 'function') {
    return '';
  }
  try {
    return bridge.getLastActiveAppPackage()?.trim() || '';
  } catch {
    return '';
  }
}
