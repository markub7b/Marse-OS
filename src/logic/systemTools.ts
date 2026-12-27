import { getNativeBridge } from './androidBridge';

export interface StockLauncherEntry {
  packageId: string;
  enabled: boolean;
}

export interface SystemHealthSnapshot {
  isNative: boolean;
  totalRamMb: number;
  usedRamMb: number;
  availRamMb: number;
  totalStorageBytes: number;
  usedStorageBytes: number;
  freeStorageBytes: number;
  downloadsFileCount: number;
  downloadsBytes: number;
  junkFileCount: number;
  junkBytes: number;
  oldApkCount: number;
  oldApkBytes: number;
  appCacheBytes: number;
  adbConnected: boolean;
  stockLaunchers: StockLauncherEntry[];
  anyStockLauncherEnabled: boolean;
}

export interface ManageablePackage {
  packageId: string;
  name: string;
  isSystem: boolean;
  isEnabled: boolean;
  isStockLauncher: boolean;
  isRecommendedBloat: boolean;
}

export interface StoppedAppEntry {
  packageId: string;
  name: string;
  ramMb: number;
}

export interface RunningProcessItem {
  packageId: string;
  name: string;
  ramMb: number;
  isSystem: boolean;
  isRecommendedStop: boolean;
}

export interface OptimizeResult {
  ok: boolean;
  adbUsed: boolean;
  isPreview?: boolean;
  ramTotalMb: number;
  ramBeforeAvailMb: number;
  ramAfterAvailMb: number;
  freedRamMb: number;
  storageTotalBytes: number;
  storageBeforeFreeBytes: number;
  storageAfterFreeBytes: number;
  freedBytes: number;
  freedCacheBytes: number;
  deletedDownloads: number;
  freedDownloadBytes: number;
  deletedApkCount: number;
  freedApkBytes: number;
  deletedJunkCount: number;
  freedJunkBytes: number;
  killedBgCount: number;
  stoppedApps: StoppedAppEntry[];
  remainingDownloadCount: number;
  remainingApkCount: number;
  remainingJunkCount: number;
  verificationLog: string[];
  summary: string;
  error?: string;
}

export interface AdbActionResult {
  ok: boolean;
  message: string;
  error?: string;
}

const TECHNICAL_PACKAGE_REGEX =
  /^(com|org|net|io|sk|cz|de|eu|tv|app|android|google|tcl|xiaomi|samsung|sony|lg|amazon)\.[a-z0-9_]+(\.[a-z0-9_]+)+$/i;

export function isTechnicalPackageId(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.includes(' ')) return false;
  return TECHNICAL_PACKAGE_REGEX.test(trimmed);
}

export function getDisplaySubtitle(subtitle?: string): string {
  if (!subtitle) return '';
  const trimmed = subtitle.trim();
  if (!trimmed || isTechnicalPackageId(trimmed)) return '';
  return trimmed;
}

export function formatBytesSk(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe >= 1024 * 1024 * 1024) {
    return `${(safe / (1024 * 1024 * 1024)).toFixed(1).replace('.', ',')} GB`;
  }
  if (safe >= 1024 * 1024) {
    return `${Math.round(safe / (1024 * 1024))} MB`;
  }
  if (safe >= 1024) {
    return `${Math.round(safe / 1024)} KB`;
  }
  return '0 MB';
}

export function createPreviewSystemHealth(): SystemHealthSnapshot {
  const gb = 1024 * 1024 * 1024;
  const mb = 1024 * 1024;
  return {
    isNative: false,
    totalRamMb: 2048,
    usedRamMb: 1380,
    availRamMb: 668,
    totalStorageBytes: 16 * gb,
    usedStorageBytes: 10.6 * gb,
    freeStorageBytes: 5.4 * gb,
    downloadsFileCount: 7,
    downloadsBytes: 412 * mb,
    junkFileCount: 41,
    junkBytes: 38 * mb,
    oldApkCount: 2,
    oldApkBytes: 54 * mb,
    appCacheBytes: 286 * mb,
    adbConnected: false,
    stockLaunchers: [{ packageId: 'com.google.android.apps.tv.launcherx', enabled: true }],
    anyStockLauncherEnabled: true,
  };
}

export function createPreviewRunningProcesses(): RunningProcessItem[] {
  return [
    { packageId: 'com.google.android.youtube.tv', name: 'YouTube', ramMb: 214, isSystem: false, isRecommendedStop: true },
    { packageId: 'com.spotify.tv.android', name: 'Spotify', ramMb: 128, isSystem: false, isRecommendedStop: true },
    { packageId: 'com.tcl.channel', name: 'TCL Channel', ramMb: 94, isSystem: true, isRecommendedStop: true },
    { packageId: 'com.netflix.ninja', name: 'Netflix', ramMb: 162, isSystem: false, isRecommendedStop: true },
    { packageId: 'com.google.android.tvrecommendations', name: 'Odporúčania Google TV', ramMb: 68, isSystem: true, isRecommendedStop: true },
  ];
}

export function createPreviewManageablePackages(): ManageablePackage[] {
  return [
    {
      packageId: 'com.google.android.apps.tv.launcherx',
      name: 'Google TV Home (Chránený systémový launcher)',
      isSystem: true,
      isEnabled: true,
      isStockLauncher: true,
      isRecommendedBloat: false,
    },
    {
      packageId: 'com.tcl.channel',
      name: 'TCL Channel',
      isSystem: true,
      isEnabled: true,
      isStockLauncher: false,
      isRecommendedBloat: true,
    },
    {
      packageId: 'com.tcl.tcast',
      name: 'TCL MagiConnect / T-Cast',
      isSystem: true,
      isEnabled: true,
      isStockLauncher: false,
      isRecommendedBloat: true,
    },
    {
      packageId: 'com.google.android.tvrecommendations',
      name: 'Odporúčania Google TV',
      isSystem: true,
      isEnabled: true,
      isStockLauncher: false,
      isRecommendedBloat: true,
    },
    {
      packageId: 'com.google.android.videos',
      name: 'Filmy a TV Google Play',
      isSystem: true,
      isEnabled: true,
      isStockLauncher: false,
      isRecommendedBloat: true,
    },
    {
      packageId: 'com.amazon.avod',
      name: 'Prime Video (predinštalované)',
      isSystem: true,
      isEnabled: true,
      isStockLauncher: false,
      isRecommendedBloat: true,
    },
    {
      packageId: 'com.telekom.magiogo',
      name: 'Magio TV',
      isSystem: false,
      isEnabled: true,
      isStockLauncher: false,
      isRecommendedBloat: false,
    },
    {
      packageId: 'net.cme.voyo.sk.tvapp',
      name: 'Voyo.sk',
      isSystem: false,
      isEnabled: true,
      isStockLauncher: false,
      isRecommendedBloat: false,
    },
  ];
}

export function parseSystemHealthJson(rawJson: string): SystemHealthSnapshot {
  if (!rawJson) return createPreviewSystemHealth();
  try {
    const parsed = JSON.parse(rawJson) as Partial<SystemHealthSnapshot>;
    const stockLaunchers = Array.isArray(parsed.stockLaunchers)
      ? parsed.stockLaunchers.filter(
          (item): item is StockLauncherEntry =>
            Boolean(item) && typeof item.packageId === 'string' && typeof item.enabled === 'boolean'
        )
      : [];
    return {
      isNative: true,
      totalRamMb: Math.max(1, Number(parsed.totalRamMb) || 2048),
      usedRamMb: Math.max(0, Number(parsed.usedRamMb) || 0),
      availRamMb: Math.max(0, Number(parsed.availRamMb) || 0),
      totalStorageBytes: Math.max(1, Number(parsed.totalStorageBytes) || 1),
      usedStorageBytes: Math.max(0, Number(parsed.usedStorageBytes) || 0),
      freeStorageBytes: Math.max(0, Number(parsed.freeStorageBytes) || 0),
      downloadsFileCount: Math.max(0, Number(parsed.downloadsFileCount) || 0),
      downloadsBytes: Math.max(0, Number(parsed.downloadsBytes) || 0),
      junkFileCount: Math.max(0, Number(parsed.junkFileCount) || 0),
      junkBytes: Math.max(0, Number(parsed.junkBytes) || 0),
      oldApkCount: Math.max(0, Number(parsed.oldApkCount) || 0),
      oldApkBytes: Math.max(0, Number(parsed.oldApkBytes) || 0),
      appCacheBytes: Math.max(0, Number(parsed.appCacheBytes) || 0),
      adbConnected: Boolean(parsed.adbConnected),
      stockLaunchers,
      anyStockLauncherEnabled:
        typeof parsed.anyStockLauncherEnabled === 'boolean'
          ? parsed.anyStockLauncherEnabled
          : stockLaunchers.some((s) => s.enabled),
    };
  } catch {
    return createPreviewSystemHealth();
  }
}

export function parseManageablePackagesJson(rawJson: string): ManageablePackage[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ManageablePackage =>
          Boolean(item) &&
          typeof item.packageId === 'string' &&
          item.packageId.trim().length > 0 &&
          typeof item.name === 'string' &&
          item.name.trim().length > 0
      )
      .map((item) => ({
        packageId: item.packageId.trim(),
        name: item.name.trim(),
        isSystem: Boolean(item.isSystem),
        isEnabled: typeof item.isEnabled === 'boolean' ? item.isEnabled : true,
        isStockLauncher: Boolean(item.isStockLauncher),
        isRecommendedBloat: Boolean(item.isRecommendedBloat),
      }));
  } catch {
    return [];
  }
}

export function readSystemHealth(): SystemHealthSnapshot {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getSystemHealthJson !== 'function') {
    return createPreviewSystemHealth();
  }
  try {
    return parseSystemHealthJson(bridge.getSystemHealthJson());
  } catch {
    return createPreviewSystemHealth();
  }
}

export function readManageablePackages(): ManageablePackage[] {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getManageablePackagesJson !== 'function') {
    return createPreviewManageablePackages();
  }
  try {
    return parseManageablePackagesJson(bridge.getManageablePackagesJson());
  } catch {
    return [];
  }
}

function awaitNativeEvent<T extends { requestId?: string }>(
  eventName: string,
  requestId: string,
  trigger: () => void,
  timeoutMs = 28000
): Promise<T | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value: T | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener(eventName, listener);
      resolve(value);
    };

    const listener = (event: Event) => {
      const detail = (event as CustomEvent<T>).detail;
      if (!detail || detail.requestId !== requestId) return;
      finish(detail);
    };

    const timer = window.setTimeout(() => finish(null), timeoutMs);
    window.addEventListener(eventName, listener);
    try {
      trigger();
    } catch {
      finish(null);
    }
  });
}

export function normalizeOptimizeResult(raw: Partial<OptimizeResult> | null | undefined): OptimizeResult {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      adbUsed: false,
      ramTotalMb: 2048,
      ramBeforeAvailMb: 0,
      ramAfterAvailMb: 0,
      freedRamMb: 0,
      storageTotalBytes: 1,
      storageBeforeFreeBytes: 0,
      storageAfterFreeBytes: 0,
      freedBytes: 0,
      freedCacheBytes: 0,
      deletedDownloads: 0,
      freedDownloadBytes: 0,
      deletedApkCount: 0,
      freedApkBytes: 0,
      deletedJunkCount: 0,
      freedJunkBytes: 0,
      killedBgCount: 0,
      stoppedApps: [],
      remainingDownloadCount: 0,
      remainingApkCount: 0,
      remainingJunkCount: 0,
      verificationLog: [],
      summary: 'Optimalizácia vypršala. Skúste to znova.',
    };
  }
  const stoppedApps: StoppedAppEntry[] = Array.isArray(raw.stoppedApps)
    ? raw.stoppedApps
        .filter(
          (item): item is StoppedAppEntry =>
            Boolean(item) &&
            typeof item.packageId === 'string' &&
            item.packageId.trim().length > 0 &&
            typeof item.name === 'string' &&
            item.name.trim().length > 0
        )
        .map((item) => ({
          packageId: item.packageId.trim(),
          name: item.name.trim(),
          ramMb: Math.max(0, Math.round(Number(item.ramMb) || 0)),
        }))
    : [];
  const verificationLog = Array.isArray(raw.verificationLog)
    ? raw.verificationLog.filter((line): line is string => typeof line === 'string' && line.trim().length > 0)
    : [];

  return {
    ok: Boolean(raw.ok),
    adbUsed: Boolean(raw.adbUsed),
    isPreview: Boolean(raw.isPreview),
    ramTotalMb: Math.max(1, Math.round(Number(raw.ramTotalMb) || 2048)),
    ramBeforeAvailMb: Math.max(0, Math.round(Number(raw.ramBeforeAvailMb) || 0)),
    ramAfterAvailMb: Math.max(0, Math.round(Number(raw.ramAfterAvailMb) || 0)),
    freedRamMb: Math.max(0, Math.round(Number(raw.freedRamMb) || 0)),
    storageTotalBytes: Math.max(1, Number(raw.storageTotalBytes) || 1),
    storageBeforeFreeBytes: Math.max(0, Number(raw.storageBeforeFreeBytes) || 0),
    storageAfterFreeBytes: Math.max(0, Number(raw.storageAfterFreeBytes) || 0),
    freedBytes: Math.max(0, Number(raw.freedBytes) || 0),
    freedCacheBytes: Math.max(0, Number(raw.freedCacheBytes) || 0),
    deletedDownloads: Math.max(0, Math.round(Number(raw.deletedDownloads) || 0)),
    freedDownloadBytes: Math.max(0, Number(raw.freedDownloadBytes) || 0),
    deletedApkCount: Math.max(0, Math.round(Number(raw.deletedApkCount) || 0)),
    freedApkBytes: Math.max(0, Number(raw.freedApkBytes) || 0),
    deletedJunkCount: Math.max(0, Math.round(Number(raw.deletedJunkCount) || 0)),
    freedJunkBytes: Math.max(0, Number(raw.freedJunkBytes) || 0),
    killedBgCount: Math.max(0, Math.round(Number(raw.killedBgCount) || stoppedApps.length)),
    stoppedApps,
    remainingDownloadCount: Math.max(0, Math.round(Number(raw.remainingDownloadCount) || 0)),
    remainingApkCount: Math.max(0, Math.round(Number(raw.remainingApkCount) || 0)),
    remainingJunkCount: Math.max(0, Math.round(Number(raw.remainingJunkCount) || 0)),
    verificationLog,
    summary: typeof raw.summary === 'string' && raw.summary.trim() ? raw.summary.trim() : 'Optimalizácia dokončená.',
    error: typeof raw.error === 'string' && raw.error.trim() ? raw.error.trim() : undefined,
  };
}

export async function runNativeQuickOptimize(
  includeDownloads: boolean,
  host: string,
  port: number
): Promise<OptimizeResult> {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.runQuickOptimize !== 'function') {
    const mb = 1024 * 1024;
    const gb = 1024 * mb;
    const dlBytes = includeDownloads ? 358 * mb : 0;
    const apkBytes = 54 * mb;
    const junkBytes = 38 * mb;
    const cacheBytes = 286 * mb;
    const totalFreed = dlBytes + apkBytes + junkBytes + cacheBytes;
    const previewStopped = createPreviewRunningProcesses();
    const previewFreedRam = previewStopped.reduce((sum, p) => sum + p.ramMb, 0);
    return {
      ok: true,
      adbUsed: true,
      isPreview: true,
      ramTotalMb: 2048,
      ramBeforeAvailMb: 668,
      ramAfterAvailMb: Math.min(1820, 668 + previewFreedRam),
      freedRamMb: Math.min(1152, previewFreedRam),
      storageTotalBytes: 16 * gb,
      storageBeforeFreeBytes: 5.4 * gb,
      storageAfterFreeBytes: 5.4 * gb + totalFreed,
      freedBytes: totalFreed,
      freedCacheBytes: cacheBytes,
      deletedDownloads: includeDownloads ? 5 : 0,
      freedDownloadBytes: dlBytes,
      deletedApkCount: 2,
      freedApkBytes: apkBytes,
      deletedJunkCount: 41,
      freedJunkBytes: junkBytes,
      killedBgCount: previewStopped.length,
      stoppedApps: previewStopped.map(({ packageId, name, ramMb }) => ({ packageId, name, ramMb })),
      remainingDownloadCount: 0,
      remainingApkCount: 0,
      remainingJunkCount: 0,
      verificationLog: [
        `Ukončených ${previewStopped.length} bežiacich aplikácií na pozadí (ukážka)`,
        'Systémová cache všetkých aplikácií orezaná (ukážka)',
        ...(includeDownloads ? ['Priečinok Download overený — zostáva 0 súborov (ukážka)'] : []),
        'Odstránené staré APK inštalátory (2 ks · 54 MB)',
        'Vyčistené miniatúry a odpad (41 ks · 38 MB)',
      ],
      summary: 'Ukážka výsledku hĺbkovej optimalizácie (na Android TV sa použijú skutočné ADB merania).',
    };
  }

  const reqId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const detail = await awaitNativeEvent<Partial<OptimizeResult> & { requestId?: string }>(
    'marse-optimize-result',
    reqId,
    () => bridge.runQuickOptimize?.(includeDownloads, host, port, reqId),
    35000
  );
  return normalizeOptimizeResult(detail);
}

export async function fetchRunningProcesses(
  host: string,
  port: number
): Promise<{ ok: boolean; adbUsed: boolean; processes: RunningProcessItem[] }> {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getRunningProcessesJson !== 'function') {
    return { ok: true, adbUsed: false, processes: createPreviewRunningProcesses() };
  }
  const reqId = `proc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const detail = await awaitNativeEvent<{
    requestId?: string;
    ok?: boolean;
    adbUsed?: boolean;
    processes?: RunningProcessItem[];
  }>(
    'marse-running-processes',
    reqId,
    () => bridge.getRunningProcessesJson?.(host, port, reqId),
    12000
  );
  if (!detail || !detail.ok) {
    return { ok: false, adbUsed: false, processes: [] };
  }
  const items = Array.isArray(detail.processes)
    ? detail.processes
        .filter((p) => Boolean(p) && typeof p.packageId === 'string' && typeof p.name === 'string')
        .map((p) => ({
          packageId: p.packageId.trim(),
          name: p.name.trim(),
          ramMb: Math.max(0, Math.round(Number(p.ramMb) || 0)),
          isSystem: Boolean(p.isSystem),
          isRecommendedStop: Boolean(p.isRecommendedStop),
        }))
    : [];
  return { ok: true, adbUsed: Boolean(detail.adbUsed), processes: items };
}

export async function stopRunningProcessViaAdb(
  packageId: string,
  name: string,
  host: string,
  port: number
): Promise<AdbActionResult> {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.stopProcessViaAdb !== 'function') {
    return { ok: true, message: `Ukončená aplikácia ${name} (ukážkový režim).` };
  }
  return runNativeAdbAction(
    (reqId) => bridge.stopProcessViaAdb?.(packageId, host, port, reqId),
    `Ukončená aplikácia ${name}.`
  );
}

export async function runNativeAdbAction(
  action: (requestId: string) => void,
  previewMessage: string
): Promise<AdbActionResult> {
  const bridge = getNativeBridge();
  if (!bridge) {
    return { ok: true, message: previewMessage };
  }
  const reqId = `adb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const detail = await awaitNativeEvent<AdbActionResult & { requestId?: string }>(
    'marse-adb-action',
    reqId,
    () => action(reqId)
  );
  if (!detail) {
    return {
      ok: false,
      message: 'Lokálne ADB neodpovedalo v časovom limite.',
      error: 'Lokálne ADB neodpovedalo v časovom limite.',
    };
  }
  return {
    ok: Boolean(detail.ok),
    message: detail.message || detail.error || '',
    error: detail.error,
  };
}

export const ADB_HOST_STORAGE_KEY = 'marse-os.adb.endpoint.v1';

export function readSavedAdbEndpoint(): { host: string; port: number } {
  if (typeof window === 'undefined') {
    return { host: '127.0.0.1', port: 5555 };
  }
  try {
    const raw = window.localStorage.getItem(ADB_HOST_STORAGE_KEY);
    if (!raw) return { host: '127.0.0.1', port: 5555 };
    const parsed = JSON.parse(raw) as { host?: string; port?: number };
    return {
      host:
        typeof parsed.host === 'string' && parsed.host.trim()
          ? parsed.host.trim()
          : '127.0.0.1',
      port:
        typeof parsed.port === 'number' && Number.isFinite(parsed.port)
          ? Math.max(1, Math.min(65535, Math.round(parsed.port)))
          : 5555,
    };
  } catch {
    return { host: '127.0.0.1', port: 5555 };
  }
}

export interface NativeSleepTimerState {
  running: boolean;
  remainingSec: number;
  action: 'sleep' | 'screenOff' | 'fadeSleep';
}

export interface NativeSleepTriggerResult {
  ok: boolean;
  usedHardwareStandby: boolean;
  isPreview: boolean;
  message: string;
}

export function parseNativeSleepTimerStateJson(rawJson: string): NativeSleepTimerState {
  const fallback: NativeSleepTimerState = {
    running: false,
    remainingSec: 0,
    action: 'sleep',
  };
  if (!rawJson) return fallback;
  try {
    const parsed = JSON.parse(rawJson) as Partial<NativeSleepTimerState>;
    const action =
      parsed.action === 'fadeSleep' || parsed.action === 'screenOff' ? parsed.action : 'sleep';
    const remainingSec = Math.max(0, Math.round(Number(parsed.remainingSec) || 0));
    const running = Boolean(parsed.running) && remainingSec > 0;
    return { running, remainingSec, action };
  } catch {
    return fallback;
  }
}

export function readNativeSleepTimerState(): NativeSleepTimerState | null {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.getTvSleepTimerStateJson !== 'function') {
    return null;
  }
  try {
    return parseNativeSleepTimerStateJson(bridge.getTvSleepTimerStateJson());
  } catch {
    return null;
  }
}

export function scheduleNativeTvSleepTimer(
  delaySeconds: number,
  action: 'sleep' | 'screenOff' | 'fadeSleep'
): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.scheduleTvSleepTimer !== 'function') {
    return false;
  }
  const { host, port } = readSavedAdbEndpoint();
  try {
    return Boolean(bridge.scheduleTvSleepTimer(Math.max(1, Math.round(delaySeconds)), action, host, port));
  } catch {
    return false;
  }
}

export function cancelNativeTvSleepTimer(): boolean {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.cancelTvSleepTimer !== 'function') {
    return false;
  }
  try {
    return Boolean(bridge.cancelTvSleepTimer());
  } catch {
    return false;
  }
}

export async function triggerNativeTvStandbyNow(
  action: 'sleep' | 'screenOff' | 'fadeSleep'
): Promise<NativeSleepTriggerResult> {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.sleepTvNow !== 'function') {
    return {
      ok: true,
      usedHardwareStandby: false,
      isPreview: true,
      message:
        action === 'screenOff'
          ? 'Obrazovka bola zhasnutá.'
          : 'V náhľade prehliadača sa obrazovka stlmila. Na televízore Marse OS uspí TV do rýchleho pohotovostného režimu.',
    };
  }

  const { host, port } = readSavedAdbEndpoint();
  const reqId = `sleep-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const detail = await awaitNativeEvent<{
    requestId?: string;
    ok?: boolean;
    usedHardwareStandby?: boolean;
    message?: string;
  }>(
    'marse-sleep-result',
    reqId,
    () => bridge.sleepTvNow?.(action, host, port, reqId),
    12000
  );

  if (!detail) {
    return {
      ok: false,
      usedHardwareStandby: false,
      isPreview: false,
      message:
        'Nepodarilo sa uspať televízor v časovom limite. Skontrolujte lokálne ADB v sekcii Údržba.',
    };
  }

  return {
    ok: Boolean(detail.ok),
    usedHardwareStandby: Boolean(detail.usedHardwareStandby),
    isPreview: false,
    message: detail.message || '',
  };
}

export interface AdbDefaultLauncherResult {
  ok: boolean;
  isDefaultHome: boolean;
  stockDisabled: boolean;
  needsStockDisable: boolean;
  currentHomePackage: string;
  isPreview: boolean;
  message: string;
  error?: string;
}

export function parseDefaultLauncherAdbResult(
  raw: Partial<AdbDefaultLauncherResult> | null | undefined
): AdbDefaultLauncherResult {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      isDefaultHome: false,
      stockDisabled: false,
      needsStockDisable: false,
      currentHomePackage: '',
      isPreview: false,
      message: 'Lokálne ADB neodpovedalo v časovom limite.',
      error: 'Lokálne ADB neodpovedalo v časovom limite.',
    };
  }

  const ok = Boolean(raw.ok);
  const message =
    typeof raw.message === 'string' && raw.message.trim()
      ? raw.message.trim()
      : typeof raw.error === 'string' && raw.error.trim()
        ? raw.error.trim()
        : ok
          ? 'Nastavenie predvoleného launchera cez ADB bolo úspešné.'
          : 'Nastavenie predvoleného launchera cez ADB zlyhalo.';

  return {
    ok,
    isDefaultHome: Boolean(raw.isDefaultHome),
    stockDisabled: Boolean(raw.stockDisabled),
    needsStockDisable: Boolean(raw.needsStockDisable),
    currentHomePackage:
      typeof raw.currentHomePackage === 'string' ? raw.currentHomePackage.trim() : '',
    isPreview: Boolean(raw.isPreview),
    message,
    error: ok ? undefined : typeof raw.error === 'string' && raw.error.trim() ? raw.error.trim() : message,
  };
}

export async function forceDefaultLauncherViaAdb(
  disableStockLauncher = false
): Promise<AdbDefaultLauncherResult> {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.forceDefaultLauncherViaAdb !== 'function') {
    return disableStockLauncher
      ? {
          ok: true,
          isDefaultHome: true,
          stockDisabled: true,
          needsStockDisable: false,
          currentHomePackage: 'os.marse.launcher',
          isPreview: true,
          message:
            'Ukážkový režim (Launcher Switch): na TV najprv nastaví Marse OS ako HOME, potom vypne Google TV (launcherx) aj setupwraith naraz a overí resolve-activity. Ak by systém neukazoval na Marse OS, automaticky všetko okamžite zapne späť.',
        }
      : {
          ok: true,
          isDefaultHome: false,
          stockDisabled: false,
          needsStockDisable: true,
          currentHomePackage: 'com.google.android.apps.tv.launcherx',
          isPreview: true,
          message:
            'Ukážkový režim: Google TV zostáva zapnutý a aktivuje sa Prístupnosť, okno nad aplikáciami a výnimka z batérie. Ak po reštarte stále skočí Google TV, použi prepnutie cez Launcher Switch.',
        };
  }

  const { host, port } = readSavedAdbEndpoint();
  const reqId = `home-adb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const detail = await awaitNativeEvent<Partial<AdbDefaultLauncherResult> & { requestId?: string }>(
    'marse-default-launcher-adb',
    reqId,
    () => bridge.forceDefaultLauncherViaAdb?.(Boolean(disableStockLauncher), host, port, reqId),
    30000
  );
  return parseDefaultLauncherAdbResult(detail);
}

export async function restoreStockLauncherViaAdb(): Promise<AdbDefaultLauncherResult> {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.restoreStockLauncherViaAdb !== 'function') {
    return {
      ok: true,
      isDefaultHome: false,
      stockDisabled: false,
      needsStockDisable: false,
      currentHomePackage: 'com.google.android.apps.tv.launcherx',
      isPreview: true,
      message:
        'Ukážkový režim: pôvodný Google TV launcher zostáva zapnutý a automatické presmerovanie Marse OS bolo pozastavené.',
    };
  }

  const { host, port } = readSavedAdbEndpoint();
  const reqId = `restore-home-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const detail = await awaitNativeEvent<Partial<AdbDefaultLauncherResult> & { requestId?: string }>(
    'marse-default-launcher-adb',
    reqId,
    () => bridge.restoreStockLauncherViaAdb?.(host, port, reqId),
    22000
  );
  return parseDefaultLauncherAdbResult(detail);
}

export interface AdbConnectionState {
  connected: boolean;
  host: string;
  port: number;
}

export function parseAdbConnectionStateJson(rawJson: string): AdbConnectionState {
  const fallback: AdbConnectionState = { connected: false, host: '127.0.0.1', port: 5555 };
  if (!rawJson) return fallback;
  try {
    const parsed = JSON.parse(rawJson) as Partial<AdbConnectionState>;
    return {
      connected: Boolean(parsed.connected),
      host:
        typeof parsed.host === 'string' && parsed.host.trim()
          ? parsed.host.trim()
          : '127.0.0.1',
      port:
        typeof parsed.port === 'number' && Number.isFinite(parsed.port)
          ? Math.max(1, Math.min(65535, Math.round(parsed.port)))
          : 5555,
    };
  } catch {
    return fallback;
  }
}

export function readNativeAdbConnectionState(): AdbConnectionState {
  const bridge = getNativeBridge();
  const saved = readSavedAdbEndpoint();
  if (!bridge || typeof bridge.getAdbConnectionStateJson !== 'function') {
    return { connected: false, host: saved.host, port: saved.port };
  }
  try {
    return parseAdbConnectionStateJson(bridge.getAdbConnectionStateJson());
  } catch {
    return { connected: false, host: saved.host, port: saved.port };
  }
}

export async function ensureNativeAdbConnected(
  host: string,
  port: number
): Promise<AdbActionResult> {
  const bridge = getNativeBridge();
  if (!bridge || typeof bridge.ensureLocalAdbConnected !== 'function') {
    return {
      ok: true,
      message: `Lokálne ADB pripravené pre ${host}:${port} (automatické pripojenie aktívne v Android TV aplikácii).`,
    };
  }
  const reqId = `adb-auto-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const detail = await awaitNativeEvent<AdbActionResult & { requestId?: string }>(
    'marse-adb-action',
    reqId,
    () => bridge.ensureLocalAdbConnected?.(host, port, reqId),
    10000
  );
  if (!detail) {
    return {
      ok: false,
      message: 'Lokálne ADB neodpovedalo pri automatickom pripojení.',
      error: 'Lokálne ADB neodpovedalo pri automatickom pripojení.',
    };
  }
  return {
    ok: Boolean(detail.ok),
    message: detail.message || detail.error || '',
    error: detail.error,
  };
}



