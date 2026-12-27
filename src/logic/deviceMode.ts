import { DeviceMode, DeviceModePreference } from '../types/launcher';

export interface DeviceDetectionInput {
  preference: DeviceModePreference;
  nativeDeviceType?: string | null;
  viewportWidth: number;
  viewportHeight: number;
  coarsePointer: boolean;
  urlSearch?: string;
}

export function parseModeFromSearch(urlSearch?: string): DeviceMode | null {
  if (!urlSearch) return null;
  try {
    const params = new URLSearchParams(urlSearch);
    const mode = params.get('mode')?.trim().toLowerCase();
    if (mode === 'tv' || mode === 'phone') {
      return mode;
    }
    return null;
  } catch {
    return null;
  }
}

export function resolveDeviceMode(input: DeviceDetectionInput): DeviceMode {
  const fromQuery = parseModeFromSearch(input.urlSearch);
  if (fromQuery) {
    return fromQuery;
  }

  if (input.preference === 'tv' || input.preference === 'phone') {
    return input.preference;
  }

  const nativeNormalized = input.nativeDeviceType?.trim().toLowerCase();
  if (nativeNormalized === 'tv' || nativeNormalized === 'phone') {
    return nativeNormalized;
  }

  // Browser / responsive heuristic when not inside the native Android APK
  if (input.viewportWidth <= 767) {
    return 'phone';
  }
  if (input.coarsePointer && input.viewportWidth <= 1024 && input.viewportHeight > input.viewportWidth) {
    return 'phone';
  }

  return 'tv';
}
