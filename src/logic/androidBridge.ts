import { AppCategory, AppItem } from '../types/launcher';

export interface NativeAndroidBridge {
  isNativeLauncher(): boolean;
  getInstalledAppsJson(): string;
  launchApp(packageId: string): boolean;
  openSystemSettings(): boolean;
  getVolumePercent(): number;
  setVolumePercent(percent: number): void;
  toggleMute(): boolean;
  getAppVersionName?(): string;
  getAppVersionCode?(): number;
  getUpdateRepo?(): string;
  downloadAndInstallUpdate?(apkUrl: string): boolean;
}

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
        return {
          id: `android-${item.packageId}`,
          name: item.name.trim(),
          category: cat,
          packageId: item.packageId.trim(),
          accentHex: '#E4E4E7',
          surfaceHex: '#15181E',
          icon: cat === 'hry' ? 'gamepad' : cat === 'hudba' ? 'music' : cat === 'video' ? 'tv' : 'settings',
          iconDataUrl:
            typeof item.iconDataUrl === 'string' && item.iconDataUrl.startsWith('data:image/')
              ? item.iconDataUrl
              : undefined,
          subtitle: item.packageId.trim(),
        };
      });
  } catch {
    return [];
  }
}

export function launchNativeAppIfAvailable(packageId: string): boolean {
  const bridge = getNativeBridge();
  if (!bridge) return false;
  if (packageId === 'com.android.tv.settings') {
    return bridge.openSystemSettings();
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
