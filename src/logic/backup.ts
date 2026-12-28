import { deserializeState, serializeState } from './launcherState';
import { LauncherState } from '../types/launcher';

export const BACKUP_FORMAT = 'marse-os-backup';
export const BACKUP_SCHEMA_VERSION = 1;

export interface LauncherBackupEnvelope {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  data: LauncherState;
}

export interface BackupImportSummary {
  favoriteCount: number;
  phoneFavoriteCount: number;
  hiddenCount: number;
  customAppCount: number;
  widgetCount: number;
  hasPin: boolean;
}

export type BackupParseResult =
  | { ok: true; state: LauncherState; summary: BackupImportSummary }
  | { ok: false; error: string };

export function isValidPinCode(pin: string): boolean {
  return /^\d{4}$/.test(pin.trim());
}

export function getIconShapeRadiusClass(shape?: 'squircle' | 'circle' | 'rounded', size: 'sm' | 'md' | 'lg' = 'md'): string {
  if (shape === 'circle') return 'rounded-full';
  if (shape === 'rounded') {
    return size === 'sm' ? 'rounded-[10px]' : size === 'lg' ? 'rounded-[14px]' : 'rounded-[12px]';
  }
  return size === 'sm' ? 'rounded-[14px]' : size === 'lg' ? 'rounded-[20px]' : 'rounded-[18px]';
}

export function createBackupJson(state: LauncherState): string {
  const envelope: LauncherBackupEnvelope = {
    format: BACKUP_FORMAT,
    version: BACKUP_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    data: JSON.parse(serializeState(state)) as LauncherState,
  };
  return JSON.stringify(envelope, null, 2);
}

export function getBackupFilename(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `marse-os-zaloha-${y}-${m}-${d}.json`;
}

export function parseBackupJson(rawJson: string): BackupParseResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: 'Záloha je prázdna. Vložte JSON alebo vyberte súbor.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'Neplatný JSON formát. Skontrolujte obsah zálohy.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Súbor neobsahuje platné dáta Marse OS.' };
  }

  const record = parsed as Record<string, unknown>;
  let payload: unknown;

  if (record.format === BACKUP_FORMAT) {
    if (!record.data || typeof record.data !== 'object' || Array.isArray(record.data)) {
      return { ok: false, error: 'Záloha je poškodená (chýbajú dáta nastavení).' };
    }
    payload = record.data;
  } else if (
    Array.isArray(record.favoriteAppIds) ||
    Array.isArray(record.phoneFavoriteAppIds) ||
    (record.settings && typeof record.settings === 'object')
  ) {
    // Allow importing a raw LauncherState JSON directly too
    payload = record;
  } else {
    return {
      ok: false,
      error: 'Tento súbor nie je záloha z Marse OS.',
    };
  }

  const restored = deserializeState(JSON.stringify(payload));
  const summary: BackupImportSummary = {
    favoriteCount: restored.favoriteAppIds.length,
    phoneFavoriteCount: restored.phoneFavoriteAppIds.length,
    hiddenCount: restored.hiddenAppIds?.length ?? 0,
    customAppCount: restored.customApps.length,
    widgetCount: restored.widgets.length,
    hasPin: Boolean(restored.settings.privacyPin && isValidPinCode(restored.settings.privacyPin)),
  };

  return { ok: true, state: restored, summary };
}
