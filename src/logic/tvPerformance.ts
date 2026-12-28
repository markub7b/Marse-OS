import { getNativeBridge } from './androidBridge';
import type { TvPerformanceMode } from '../types/launcher';

export interface LauncherMemory {
  totalRamMb: number;
  availRamMb: number;
  lowRamDevice: boolean;
}

export function parseLauncherMemory(raw: string): LauncherMemory | null {
  try {
    const value = JSON.parse(raw);
    const total = Number(value.totalRamMb);
    const available = Number(value.availRamMb);
    if (!Number.isFinite(total) || total < 128 || !Number.isFinite(available) || available < 0) return null;
    return {
      totalRamMb: Math.round(total),
      availRamMb: Math.min(Math.round(total), Math.round(available)),
      lowRamDevice: value.lowRamDevice === true,
    };
  } catch {
    return null;
  }
}

export function readLauncherMemory(): LauncherMemory | null {
  const bridge = getNativeBridge();
  if (!bridge?.getLauncherMemoryJson) return null;
  try {
    return parseLauncherMemory(bridge.getLauncherMemoryJson());
  } catch {
    return null;
  }
}

export function resolveTvSpeedMode(
  mode: TvPerformanceMode,
  memory: LauncherMemory | null,
  reducedMotion: boolean,
): boolean {
  if (mode === 'speed') return true;
  if (mode === 'quality') return false;
  return reducedMotion || Boolean(memory && (memory.lowRamDevice || memory.totalRamMb <= 2304));
}

export function cycleTvPerformanceMode(mode: TvPerformanceMode): TvPerformanceMode {
  return mode === 'auto' ? 'speed' : mode === 'speed' ? 'quality' : 'auto';
}

export const TV_PERFORMANCE_LABELS: Record<TvPerformanceMode, string> = {
  auto: 'Auto',
  speed: 'Rýchlosť',
  quality: 'Kvalita',
};
