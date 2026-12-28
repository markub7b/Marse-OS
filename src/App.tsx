import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Eye, Power, RotateCcw, Zap } from 'lucide-react';
import { WALLPAPER_ASSETS } from './data/catalog';
import {
  getLastActiveAppPackage,
  getNativeBatteryStatus,
  getNativeBridge,
  getNativeDeviceType,
  launchNativeAppIfAvailable,
  parseNativeAppsJson,
} from './logic/androidBridge';
import { resolveDeviceMode } from './logic/deviceMode';
import { triggerNativeTvStandbyNow } from './logic/systemTools';
import { readLauncherMemory, resolveTvSpeedMode, cycleTvPerformanceMode } from './logic/tvPerformance';
import { TvHomeControlDeck, TvRecentRail } from './components/TvHomeControlDeck';
import {
  fetchLatestGithubRelease,
  isNewerVersion,
  ReleaseInfo,
} from './logic/updater';
import {
  createFallbackWeather,
  fetchLiveWeather,
  LiveWeatherSnapshot,
  readCachedWeather,
} from './logic/weather';
import { DpadDirection, findNextSpatialFocus, SpatialRect } from './logic/dpadNavigation';
import {
  addCustomApp,
  addFocusMinutes,
  addPhoneNote,
  addWidget,
  createInitialState,
  deleteCustomApp,
  deletePhoneNote,
  deserializeState,
  getAllApps,
  getAllPhoneApps,
  getFavoriteApps,
  getPhoneFavoriteApps,
  moveFavoriteApp,
  movePhoneFavoriteApp,
  moveWidget,
  reconcileNativeFavorites,
  recordAppLaunch,
  removeFavoriteApp,
  removePhoneFavoriteApp,
  removeWidget,
  serializeState,
  setSeniorMode,
  STORAGE_KEY,
  toggleFavoriteApp,
  toggleHiddenApp,
  togglePhoneFavoriteApp,
  togglePhoneNote,
  togglePrivacyPin,
  updateSettings,
  updateWidgetConfig,
} from './logic/launcherState';
import { AppItem, CustomAppDraft, LauncherState, NavTab, SleepEndAction } from './types/launcher';
import { AddPickerModal } from './components/AddPickerModal';
import { AllAppsView } from './components/AllAppsView';
import { AmbientClockOverlay } from './components/AmbientClockOverlay';
import { AppBrandIcon } from './components/AppBrandIcon';
import { AppearanceView } from './components/AppearanceView';
import { AppLaunchOverlay } from './components/AppLaunchOverlay';
import { CustomAppModal } from './components/CustomAppModal';
import { FavoriteAppsGrid } from './components/FavoriteAppsGrid';
import { MarseBootSplash } from './components/MarseBootSplash';
import { QuickOptimizeModal } from './components/QuickOptimizeModal';
import { TvQuickSettingsPanel } from './components/TvQuickSettingsPanel';
import { syncNativeVolumeIfAvailable } from './logic/androidBridge';
const SystemOptimizerView = lazy(() => import('./components/SystemOptimizerView').then((module) => ({ default: module.SystemOptimizerView })));
import { TopBar } from './components/TopBar';
import { TvFocusCursor } from './components/TvFocusCursor';
import { WeatherGlyph } from './components/WeatherGlyph';
import { WidgetDeck } from './components/WidgetDeck';
import { PhoneShell, PhoneView } from './components/phone/PhoneShell';

function formatSlovakDate(date: Date): string {
  const formatted = new Intl.DateTimeFormat('sk-SK', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(date);
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function formatClock(date: Date, clock24h: boolean, showSeconds: boolean): string {
  return new Intl.DateTimeFormat('sk-SK', {
    hour: '2-digit',
    minute: '2-digit',
    ...(showSeconds ? { second: '2-digit' } : {}),
    hour12: !clock24h,
  }).format(date);
}

function getGreeting(hour: number): string {
  if (hour >= 5 && hour < 11) return 'Dobré ráno';
  if (hour >= 11 && hour < 18) return 'Dobrý deň';
  return 'Dobrý večer';
}

function readViewportMetrics() {
  if (typeof window === 'undefined') {
    return { width: 1440, height: 900, coarsePointer: false };
  }
  const coarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  return {
    width: window.innerWidth,
    height: window.innerHeight,
    coarsePointer,
  };
}

function readInstalledNativeApps(): AppItem[] {
  const bridge = getNativeBridge();
  if (!bridge) return [];
  try {
    return parseNativeAppsJson(bridge.getInstalledAppsJson());
  } catch {
    return [];
  }
}

const WEATHER_AUTO_MIGRATED_KEY = 'marse_os_weather_auto_migrated_v1';

function migrateLegacyWeatherDefault(state: LauncherState): LauncherState {
  try {
    if (typeof window === 'undefined' || window.localStorage.getItem(WEATHER_AUTO_MIGRATED_KEY)) {
      return state;
    }
    window.localStorage.setItem(WEATHER_AUTO_MIGRATED_KEY, '1');
    const upgradedWidgets = state.widgets.map((w) =>
      w.type === 'weather' && w.config.cityId === 'bratislava'
        ? { ...w, config: { ...w.config, cityId: 'auto' } }
        : w
    );
    const upgradedPhoneCity =
      state.settings.phoneWeatherCityId === 'bratislava'
        ? 'auto'
        : state.settings.phoneWeatherCityId;
    return {
      ...state,
      widgets: upgradedWidgets,
      settings: {
        ...state.settings,
        phoneWeatherCityId: upgradedPhoneCity,
      },
    };
  } catch {
    return state;
  }
}

export default function App() {
  const [nativeApps, setNativeApps] = useState<AppItem[]>(() => readInstalledNativeApps());

  const [state, setState] = useState<LauncherState>(() => {
    try {
      const restored = deserializeState(window.localStorage.getItem(STORAGE_KEY));
      return migrateLegacyWeatherDefault(reconcileNativeFavorites(restored, nativeApps));
    } catch {
      return reconcileNativeFavorites(createInitialState(), nativeApps);
    }
  });

  const [viewport, setViewport] = useState(readViewportMetrics);
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [phoneView, setPhoneView] = useState<PhoneView>('home');
  const [editMode, setEditMode] = useState(false);
  const [pickerMode, setPickerMode] = useState<'apps' | 'widgets' | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [quickOptimizeOpen, setQuickOptimizeOpen] = useState(false);
  const [quickSettingsOpen, setQuickSettingsOpen] = useState(false);
  const [ambientClockOpen, setAmbientClockOpen] = useState(false);
  const [quickVolume, setQuickVolume] = useState<number>(() => {
    const bridge = getNativeBridge();
    if (bridge && typeof bridge.getVolumePercent === 'function') {
      try {
        return Math.max(0, Math.min(100, Math.round(bridge.getVolumePercent())));
      } catch {
        return 50;
      }
    }
    return 50;
  });
  const [quickMuted, setQuickMuted] = useState(false);
  const [launchedApp, setLaunchedApp] = useState<AppItem | null>(null);
  const [screenOffReason, setScreenOffReason] = useState<string | null>(null);
  const [availableRelease, setAvailableRelease] = useState<ReleaseInfo | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [lastNativeAppPkg, setLastNativeAppPkg] = useState<string | null>(() =>
    getLastActiveAppPackage()
  );
  const [launcherMemory, setLauncherMemory] = useState(readLauncherMemory);
  const homeRamPercent = launcherMemory
    ? Math.max(0, Math.min(100, Math.round((1 - launcherMemory.availRamMb / launcherMemory.totalRamMb) * 100)))
    : 0;
  const homeRamFreeMb = launcherMemory?.availRamMb ?? 0;
  const [now, setNow] = useState(() => new Date());
  const [splashRunId, setSplashRunId] = useState(1);
  const [splashVisible, setSplashVisible] = useState<boolean>(() => {
    const initialViewport = readViewportMetrics();
    const initialMode = resolveDeviceMode({
      preference: state.settings.deviceModePreference,
      nativeDeviceType: getNativeDeviceType(),
      viewportWidth: initialViewport.width,
      viewportHeight: initialViewport.height,
      coarsePointer: initialViewport.coarsePointer,
      urlSearch: typeof window !== 'undefined' ? window.location.search : '',
    });
    if (initialMode !== 'tv') return false;
    const bridge = getNativeBridge();
    if (bridge && typeof bridge.shouldPlayTvSplash === 'function') {
      try {
        return Boolean(bridge.shouldPlayTvSplash());
      } catch {
        return false;
      }
    }
    return true;
  });
  const hiddenAtRef = useRef<number | null>(null);
  const lastFocusedTvRef = useRef<{ id: string; rect: SpatialRect } | null>(null);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  const triggerWakeSplash = useCallback(() => {
    setSplashRunId((id) => id + 1);
    setSplashVisible(true);
  }, []);

  const handleSplashDone = useCallback(() => {
    setSplashVisible(false);
  }, []);

  const handleQuickOptimizeComplete = useCallback(
    (res: { ramTotalMb: number; ramAfterAvailMb: number; freedRamMb: number }) => {
      if (res.ramTotalMb > 0) {
        setLauncherMemory((prev) => ({
          totalRamMb: Math.round(res.ramTotalMb),
          availRamMb: Math.max(0, Math.min(res.ramTotalMb, Math.round(res.ramAfterAvailMb))),
          lowRamDevice: prev?.lowRamDevice ?? false,
        }));
      }
      showToast(
        res.freedRamMb > 0 ? `Optimalizované (+${res.freedRamMb} MB RAM)` : 'Televízor je optimalizovaný'
      );
    },
    [showToast]
  );

  // Wake splash listener moved below deviceMode resolution so phone never triggers it

  useEffect(() => {
    if (!toastMessage) return;
    const id = window.setTimeout(() => setToastMessage(null), 2200);
    return () => window.clearTimeout(id);
  }, [toastMessage]);

  const nativeDeviceType = useMemo(() => getNativeDeviceType(), []);

  useEffect(() => {
    const onResize = () => setViewport(readViewportMetrics());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const deviceMode = useMemo(
    () =>
      resolveDeviceMode({
        preference: state.settings.deviceModePreference,
        nativeDeviceType,
        viewportWidth: viewport.width,
        viewportHeight: viewport.height,
        coarsePointer: viewport.coarsePointer,
        urlSearch: typeof window !== 'undefined' ? window.location.search : '',
      }),
    [
      nativeDeviceType,
      state.settings.deviceModePreference,
      viewport.coarsePointer,
      viewport.height,
      viewport.width,
    ]
  );

  const tvSpeedMode = deviceMode === 'tv' && resolveTvSpeedMode(
    state.settings.tvPerformanceMode,
    launcherMemory,
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const effectiveShowSeconds = state.settings.showSeconds && !tvSpeedMode;

  // Replay Marse OS intro animation ONLY on TV after true power-off/standby (never on phone or Home from YouTube)
  useEffect(() => {
    if (deviceMode !== 'tv' || tvSpeedMode) {
      setSplashVisible(false);
      return;
    }
    const onNativeWake = () => {
      triggerWakeSplash();
    };
    const onVisibilityForWake = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now();
      } else if (document.visibilityState === 'visible') {
        const hiddenMs = hiddenAtRef.current ? Date.now() - hiddenAtRef.current : 0;
        hiddenAtRef.current = null;
        if (!getNativeBridge() && hiddenMs >= 15000) {
          triggerWakeSplash();
        }
      }
    };
    window.addEventListener('marse-wake-splash', onNativeWake);
    document.addEventListener('visibilitychange', onVisibilityForWake);
    return () => {
      window.removeEventListener('marse-wake-splash', onNativeWake);
      document.removeEventListener('visibilitychange', onVisibilityForWake);
    };
  }, [deviceMode, triggerWakeSplash, tvSpeedMode]);

  // Open Apple tvOS-style Quick Settings side panel when the TV remote Gear/Settings button is pressed
  useEffect(() => {
    const onOpenQuickSettings = () => {
      const bridge = getNativeBridge();
      if (bridge && typeof bridge.getVolumePercent === 'function') {
        try {
          const vol = Math.max(0, Math.min(100, Math.round(bridge.getVolumePercent())));
          setQuickVolume(vol);
          setQuickMuted(vol === 0);
        } catch {
          // Ignore bridge read failures
        }
      }
      setQuickSettingsOpen(true);
    };
    window.addEventListener('marse-open-quick-settings', onOpenQuickSettings);
    const onOpenQuickOptimize = () => {
      setQuickSettingsOpen(false);
      setQuickOptimizeOpen(true);
    };
    window.addEventListener('marse-open-quick-optimize', onOpenQuickOptimize);
    return () => {
      window.removeEventListener('marse-open-quick-settings', onOpenQuickSettings);
      window.removeEventListener('marse-open-quick-optimize', onOpenQuickOptimize);
    };
  }, []);

  // Quietly check for newer GitHub Release once on startup when a repo is configured
  useEffect(() => {
    const bridge = getNativeBridge();
    const repo = state.settings.updateRepo || bridge?.getUpdateRepo?.() || '';
    const currentVersion = bridge?.getAppVersionName?.() || '1.0.0';
    if (!repo) return;

    let cancelled = false;
    fetchLatestGithubRelease(repo).then((res) => {
      if (cancelled || !res.ok) return;
      if (isNewerVersion(res.release.version, currentVersion)) {
        setAvailableRelease(res.release);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [state.settings.updateRepo]);

  // Persist launcher layout and preferences immediately to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, serializeState(state));
    } catch {
      // Ignore storage quota errors in restricted environments
    }
  }, [state]);

  // Apply root font scaling cleanly on <html> so rem units scale uniformly across Marse OS
  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('marse-text-large', 'marse-text-xlarge', 'marse-high-contrast');
    if (state.settings.fontScale === 'large') {
      root.classList.add('marse-text-large');
    } else if (state.settings.fontScale === 'xlarge') {
      root.classList.add('marse-text-xlarge');
    }
    if (state.settings.highContrast) {
      root.classList.add('marse-high-contrast');
    }
  }, [state.settings.fontScale, state.settings.highContrast]);

  // Live clock tick
  useEffect(() => {
    const needsFineTick =
      effectiveShowSeconds ||
      (!tvSpeedMode && deviceMode === 'tv' && state.widgets.some((w) => w.type === 'worldClock'));
    const intervalMs = needsFineTick ? 1000 : 15000;
    const refresh = () => {
      if (document.visibilityState === 'visible') setNow(new Date());
    };
    const id = window.setInterval(refresh, intervalMs);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [deviceMode, effectiveShowSeconds, state.widgets, tvSpeedMode]);

  // Live automatic geolocation + Open-Meteo weather (refreshes on city switch and every 25 min)
  const tvWeatherCityId = useMemo(() => {
    const w = state.widgets.find((item) => item.type === 'weather');
    return w?.config.cityId || 'auto';
  }, [state.widgets]);

  const activeWeatherCityId =
    deviceMode === 'phone' ? state.settings.phoneWeatherCityId || 'auto' : tvWeatherCityId;

  const [liveWeather, setLiveWeather] = useState<LiveWeatherSnapshot>(
    () => readCachedWeather(activeWeatherCityId) ?? createFallbackWeather(activeWeatherCityId)
  );

  useEffect(() => {
    let cancelled = false;
    const cached = readCachedWeather(activeWeatherCityId);
    if (cached) {
      setLiveWeather(cached);
    } else {
      setLiveWeather(createFallbackWeather(activeWeatherCityId));
    }

    const refresh = () => {
      void fetchLiveWeather(activeWeatherCityId).then((snapshot) => {
        if (!cancelled) {
          setLiveWeather(snapshot);
        }
      });
    };

    refresh();
    const timer = window.setInterval(refresh, 25 * 60 * 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [activeWeatherCityId]);

  // Keep track of the currently running / last-used native Android app & RAM health when returning Home
  useEffect(() => {
    let lastSyncAt = 0;
    let healthTimer: number | null = null;
    const syncLastApp = () => {
      const nowMs = Date.now();
      if (nowMs - lastSyncAt < 500) return;
      lastSyncAt = nowMs;

      const pkg = getLastActiveAppPackage();
      if (pkg) {
        setLastNativeAppPkg((prev) => (prev === pkg ? prev : pkg));
      }
      if (healthTimer !== null) {
        window.clearTimeout(healthTimer);
      }
      healthTimer = window.setTimeout(() => {
        healthTimer = null;
        const next = readLauncherMemory();
        if (next) setLauncherMemory((prev) =>
          prev?.totalRamMb === next.totalRamMb && prev.availRamMb === next.availRamMb && prev.lowRamDevice === next.lowRamDevice
            ? prev : next);

      }, 220);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        syncLastApp();
      }
    };
    window.addEventListener('focus', syncLastApp);
    window.addEventListener('marse-launcher-status-changed', syncLastApp);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (healthTimer !== null) {
        window.clearTimeout(healthTimer);
      }
      window.removeEventListener('focus', syncLastApp);
      window.removeEventListener('marse-launcher-status-changed', syncLastApp);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  // Refresh installed apps automatically on phone when Android updates the cache (e.g. Work Profile toggled)
  useEffect(() => {
    if (deviceMode !== 'phone') return;
    const onAppsUpdated = () => {
      setNativeApps(readInstalledNativeApps());
    };
    window.addEventListener('marse-apps-updated', onAppsUpdated);
    return () => {
      window.removeEventListener('marse-apps-updated', onAppsUpdated);
    };
  }, [deviceMode]);

  // Remember the last focused TV element & rect so D-pad never jumps back to the top if focus blurs
  useEffect(() => {
    if (deviceMode !== 'tv') return;
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      const tvEl = target?.closest<HTMLElement>('[data-tv-id]');
      if (!tvEl || !tvEl.dataset.tvId) return;
      const r = tvEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        lastFocusedTvRef.current = {
          id: tvEl.dataset.tvId,
          rect: {
            id: tvEl.dataset.tvId,
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height,
          },
        };
      }
    };
    document.addEventListener('focusin', onFocusIn, true);
    return () => document.removeEventListener('focusin', onFocusIn, true);
  }, [deviceMode]);

  const focusFirstHomeFavorite = useCallback(() => {
    window.requestAnimationFrame(() => {
      const target =
        document.querySelector<HTMLElement>('[data-tv-id^="fav-app-"]') ??
        document.querySelector<HTMLElement>('[data-tv-id="hero-resume-app-btn"]') ??
        document.querySelector<HTMLElement>('[data-tv-id="home-optimize-btn"]');
      if (target) {
        target.focus({ preventScroll: false });
      }
    });
  }, []);

  const handleTabChange = useCallback(
    (tab: NavTab) => {
      lastFocusedTvRef.current = null;
      if (tab === 'home' && activeTab === 'home') {
        window.scrollTo({ top: 0, behavior: 'auto' });
        focusFirstHomeFavorite();
        return;
      }
      setActiveTab(tab);
      if (tab !== 'home') {
        setEditMode(false);
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [activeTab, focusFirstHomeFavorite]
  );

  // Spatial Android TV D-Pad (Arrow keys), Android Back (Escape), & wake from screen-off
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (screenOffReason) {
        e.preventDefault();
        setScreenOffReason(null);
        return;
      }

      const target = e.target as HTMLElement | null;
      const isActivelyEditingText = Boolean(
        target &&
          (target.tagName === 'TEXTAREA' ||
            target.isContentEditable ||
            (target.tagName === 'INPUT' && !(target as HTMLInputElement).readOnly))
      );

      if (e.key === 'Escape') {
        if (isActivelyEditingText) {
          return;
        }
        if (launchedApp) {
          e.preventDefault();
          setLaunchedApp(null);
          return;
        }
        if (quickSettingsOpen) {
          e.preventDefault();
          setQuickSettingsOpen(false);
          return;
        }
        if (quickOptimizeOpen) {
          e.preventDefault();
          setQuickOptimizeOpen(false);
          return;
        }
        if (customModalOpen) {
          e.preventDefault();
          setCustomModalOpen(false);
          return;
        }
        if (pickerMode) {
          e.preventDefault();
          setPickerMode(null);
          return;
        }
        if (deviceMode === 'phone') {
          if (phoneView !== 'home') {
            e.preventDefault();
            setPhoneView('home');
          }
          return;
        }
        if (editMode) {
          e.preventDefault();
          setEditMode(false);
          return;
        }
        if (activeTab !== 'home') {
          e.preventDefault();
          setActiveTab('home');
          window.scrollTo({ top: 0, behavior: 'auto' });
          window.setTimeout(focusFirstHomeFavorite, 40);
        }
        return;
      }

      if (e.key === 'Backspace' && launchedApp && !isActivelyEditingText) {
        e.preventDefault();
        setLaunchedApp(null);
        return;
      }

      if (deviceMode !== 'tv' || launchedApp) {
        return;
      }

      if (isActivelyEditingText && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') {
        return;
      }

      if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        const activeModal =
          pickerMode || customModalOpen || quickOptimizeOpen || quickSettingsOpen
            ? document.querySelector<HTMLElement>('[role="dialog"]')
            : null;
        const scopeRoot: ParentNode = activeModal ?? document;

        const nodes = Array.from(
          scopeRoot.querySelectorAll<HTMLElement>('[data-tv-id]:not([disabled])')
        ).filter((el) => !el.closest('[data-edit-inactive="true"]'));

        if (nodes.length === 0) return;

        const candidates: SpatialRect[] = nodes.map((el) => {
          const r = el.getBoundingClientRect();
          return {
            id: el.dataset.tvId ?? '',
            left: r.left,
            top: r.top,
            width: r.width,
            height: r.height,
          };
        });

        const activeEl = document.activeElement as HTMLElement | null;
        const activeInsideScope = Boolean(
          activeEl && (!activeModal || activeModal.contains(activeEl))
        );
        const currentId = activeInsideScope ? (activeEl?.dataset?.tvId ?? null) : null;
        const remembered = !activeModal ? lastFocusedTvRef.current : null;
        const effectiveCurrentId =
          currentId ??
          (remembered && candidates.some((c) => c.id === remembered.id) ? remembered.id : null);
        const fallbackOrigin =
          !effectiveCurrentId && remembered ? remembered.rect : null;
        const nextId = findNextSpatialFocus(
          effectiveCurrentId,
          candidates,
          e.key as DpadDirection,
          fallbackOrigin
        );

        if (nextId) {
          const nextEl = nodes.find((el) => el.dataset.tvId === nextId);
          if (nextEl) {
            e.preventDefault();
            nextEl.focus({ preventScroll: true });
            const scrollBehavior: ScrollBehavior = tvSpeedMode || e.repeat ? 'auto' : 'smooth';

            if (activeModal) {
              const scrollContainer = nextEl.closest<HTMLElement>(
                '[data-tv-scroll-container="true"]'
              );
              if (scrollContainer) {
                const cRect = scrollContainer.getBoundingClientRect();
                const eRect = nextEl.getBoundingClientRect();
                if (eRect.top < cRect.top + 16 || eRect.bottom > cRect.bottom - 16) {
                  const relativeTop = eRect.top - cRect.top + scrollContainer.scrollTop;
                  const targetTop = Math.max(
                    0,
                    relativeTop - scrollContainer.clientHeight / 2 + eRect.height / 2
                  );
                  scrollContainer.scrollTo({ top: targetTop, behavior: scrollBehavior });
                }
              }
            } else {
              const rect = nextEl.getBoundingClientRect();
              const safeTop = 92;
              const safeBottom = window.innerHeight - 72;
              if (rect.top < safeTop || rect.bottom > safeBottom) {
                const targetY = Math.max(
                  0,
                  window.scrollY + rect.top - window.innerHeight * 0.36
                );
                window.scrollTo({ top: targetY, behavior: scrollBehavior });
              }
            }
            window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, customModalOpen, deviceMode, editMode, launchedApp, phoneView, pickerMode, quickOptimizeOpen, quickSettingsOpen, screenOffReason, tvSpeedMode]);

  // Ensure TV always has an active focused item on initial mount for instant D-pad control
  useEffect(() => {
    if (deviceMode !== 'tv') return;
    const id = window.requestAnimationFrame(() => {
      const active = document.activeElement as HTMLElement | null;
      if (active && active !== document.body && active.hasAttribute('data-tv-id')) {
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
        return;
      }
      const initialTarget =
        document.querySelector<HTMLElement>('[data-tv-id^="fav-app-"]') ??
        document.querySelector<HTMLElement>('[data-tv-id="opt-quick-clean-btn"]') ??
        document.querySelector<HTMLElement>('[data-tv-id="nav-home"]');
      if (initialTarget) {
        initialTarget.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [activeTab, deviceMode]);

  // TV catalog (or native Android TV apps)
  const tvAllApps = useMemo(() => {
    if (nativeApps.length > 0) {
      return [...nativeApps, ...state.customApps];
    }
    return getAllApps(state);
  }, [nativeApps, state]);

  const hiddenAppIdSet = useMemo(() => new Set(state.hiddenAppIds ?? []), [state.hiddenAppIds]);

  const tvFavoriteApps = useMemo(() => {
    if (nativeApps.length > 0) {
      const map = new Map(tvAllApps.map((a) => [a.id, a]));
      return state.favoriteAppIds
        .filter((id) => !hiddenAppIdSet.has(id))
        .map((id) => map.get(id))
        .filter((item): item is AppItem => Boolean(item));
    }
    return getFavoriteApps(state).filter((item) => !hiddenAppIdSet.has(item.id));
  }, [hiddenAppIdSet, nativeApps, state, tvAllApps]);

  // Phone catalog (or native Android Phone apps)
  const phoneAllApps = useMemo(() => {
    if (nativeApps.length > 0) {
      return [...nativeApps, ...state.customApps];
    }
    return getAllPhoneApps(state);
  }, [nativeApps, state]);

  const phoneFavoriteApps = useMemo(() => {
    if (nativeApps.length > 0) {
      const map = new Map(phoneAllApps.map((a) => [a.id, a]));
      return state.phoneFavoriteAppIds
        .filter((id) => !hiddenAppIdSet.has(id))
        .map((id) => map.get(id))
        .filter((item): item is AppItem => Boolean(item));
    }
    return getPhoneFavoriteApps(state).filter((item) => !hiddenAppIdSet.has(item.id));
  }, [hiddenAppIdSet, nativeApps, phoneAllApps, state]);

  const phoneRecentApps = useMemo(() => {
    const map = new Map(phoneAllApps.map((a) => [a.id, a]));
    return state.recentAppIds
      .filter((id) => !hiddenAppIdSet.has(id))
      .map((id) => map.get(id))
      .filter((item): item is AppItem => Boolean(item));
  }, [hiddenAppIdSet, phoneAllApps, state.recentAppIds]);

  const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const focusMinutesToday = state.focusDateKey === todayKey ? state.focusMinutesToday ?? 0 : 0;

  const handleToggleHiddenApp = useCallback(
    (appId: string) => {
      setState((prev) => {
        const wasHidden = (prev.hiddenAppIds ?? []).includes(appId);
        showToast(wasHidden ? 'Aplikácia bola zobrazená' : 'Aplikácia bola skrytá');
        return toggleHiddenApp(prev, appId);
      });
    },
    [showToast]
  );

  const handleSavePrivacyPin = useCallback(
    (pin: string) => {
      setState((prev) => {
        const res = togglePrivacyPin(prev, pin);
        if (!res.ok) {
          showToast(res.error);
          return prev;
        }
        showToast(pin ? '4-miestny PIN zámok bol uložený' : 'PIN zámok bol zrušený');
        return res.state;
      });
    },
    [showToast]
  );

  const handleImportState = useCallback(
    (nextState: LauncherState) => {
      setState(reconcileNativeFavorites(nextState, nativeApps));
      showToast('Záloha Marse OS bola obnovená');
    },
    [nativeApps, showToast]
  );

  // Read active night comfort overlays from the Night Mode widget (TV mode only)
  const nightWidget = deviceMode === 'tv' ? state.widgets.find((w) => w.type === 'nightMode') : undefined;
  const warmFilterActive = Boolean(nightWidget?.config.warmFilter);
  const dimmedScreenActive = Boolean(nightWidget?.config.dimmedScreen);

  const activeWallpaperUrl =
    state.settings.wallpaper === 'oled'
      ? undefined
      : WALLPAPER_ASSETS[state.settings.wallpaper];

  const handleLaunchApp = useCallback((app: AppItem) => {
    setState((prev) => recordAppLaunch(prev, app.id));
    setLastNativeAppPkg(app.packageId);
    if (launchNativeAppIfAvailable(app.packageId)) {
      return;
    }
    setLaunchedApp(app);
  }, []);

  const handleCreateCustomApp = useCallback(
    (draft: CustomAppDraft): { ok: true } | { ok: false; error: string } => {
      const result = addCustomApp(state, draft, true);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      setState(result.state);
      return { ok: true };
    },
    [state]
  );

  const handleAddPhoneNote = useCallback(
    (text: string): { ok: true } | { ok: false; error: string } => {
      const result = addPhoneNote(state, text);
      if (!result.ok) {
        return { ok: false, error: result.error };
      }
      setState(result.state);
      return { ok: true };
    },
    [state]
  );

  const handleResetAll = useCallback(() => {
    setState(reconcileNativeFavorites(createInitialState(), nativeApps));
    setEditMode(false);
    showToast('Predvolené rozloženie obnovené');
  }, [nativeApps, showToast]);

  // Listen for background native Sleep Timer completion (e.g. if ADB/Accessibility fallback needs overlay)
  useEffect(() => {
    const onNativeSleepResult = (event: Event) => {
      const detail = (
        event as CustomEvent<{
          requestId?: string;
          action?: SleepEndAction;
          ok?: boolean;
          usedHardwareStandby?: boolean;
          message?: string;
        }>
      ).detail;
      if (!detail || detail.requestId !== 'scheduled-timer') return;
      if (detail.action === 'screenOff' || !detail.usedHardwareStandby) {
        setScreenOffReason(
          detail.action === 'screenOff'
            ? 'Len zhasnúť obrazovku'
            : 'Časovač vypnutia dokončený'
        );
      }
      if (detail.message) {
        showToast(detail.message);
      }
    };
    window.addEventListener('marse-sleep-result', onNativeSleepResult);
    return () => window.removeEventListener('marse-sleep-result', onNativeSleepResult);
  }, [showToast]);

  const handleTriggerScreenOff = useCallback(
    (reason: string, action?: SleepEndAction) => {
      if (action === 'sleep' || action === 'fadeSleep') {
        void triggerNativeTvStandbyNow(action).then((res) => {
          if (res.usedHardwareStandby) {
            if (res.message) showToast(res.message);
            return;
          }
          // Web preview or ADB/Accessibility unavailable: show OLED blackout screen + helpful guidance
          setScreenOffReason(reason);
          if (res.message) showToast(res.message);
        });
        return;
      }
      setScreenOffReason(reason);
    },
    [showToast]
  );

  const restoreTvFocus = useCallback((fallbackSelectors: string[]) => {
    window.requestAnimationFrame(() => {
      for (const selector of fallbackSelectors) {
        const el = document.querySelector<HTMLElement>(selector);
        if (el && !el.hasAttribute('disabled')) {
          el.focus({ preventScroll: false });
          return;
        }
      }
    });
  }, []);

  const handleOpenAddApp = useCallback(() => setPickerMode('apps'), []);
  const handleOpenAddWidget = useCallback(() => setPickerMode('widgets'), []);

  const handleMoveTvApp = useCallback((id: string, dir: 'left' | 'right') => {
    setState((prev) => moveFavoriteApp(prev, id, dir));
  }, []);

  const handleRemoveTvApp = useCallback(
    (id: string) => {
      setState((prev) => removeFavoriteApp(prev, id));
      showToast('Aplikácia odopnutá z plochy');
      restoreTvFocus([
        '[data-tv-id^="fav-remove-"]',
        '[data-tv-id="add-app-btn"]',
        '[data-tv-id="nav-primary-action"]',
      ]);
    },
    [restoreTvFocus, showToast]
  );

  const handleMoveTvWidget = useCallback((id: string, dir: 'left' | 'right') => {
    setState((prev) => moveWidget(prev, id, dir));
  }, []);

  const handleRemoveTvWidget = useCallback(
    (id: string) => {
      setState((prev) => removeWidget(prev, id));
      showToast('Widget odstránený z plochy');
      restoreTvFocus([
        '[data-tv-id^="widget-remove-"]',
        '[data-tv-id="add-widget-btn"]',
        '[data-tv-id="empty-add-widget-btn"]',
        '[data-tv-id="nav-primary-action"]',
      ]);
    },
    [restoreTvFocus, showToast]
  );

  const handleUpdateWidgetConfig = useCallback(
    (id: string, patch: Parameters<typeof updateWidgetConfig>[2]) => {
      setState((prev) => updateWidgetConfig(prev, id, patch));
    },
    []
  );

  const timeString = useMemo(() => formatClock(now, state.settings.clock24h, effectiveShowSeconds), [now, state.settings.clock24h, effectiveShowSeconds]);
  const dateString = formatSlovakDate(now);
  const greeting = getGreeting(now.getHours());
  const isNight = now.getHours() >= 19 || now.getHours() < 6;

  const resumeApp = useMemo(() => {
    if (lastNativeAppPkg) {
      const nativeMatch = tvAllApps.find((a) => a.packageId === lastNativeAppPkg && !hiddenAppIdSet.has(a.id));
      if (nativeMatch) return nativeMatch;
    }
    for (const recentId of state.recentAppIds) {
      const recentMatch = tvAllApps.find((a) => a.id === recentId && !hiddenAppIdSet.has(a.id));
      if (recentMatch) return recentMatch;
    }
    return null;
  }, [lastNativeAppPkg, state.recentAppIds, tvAllApps, hiddenAppIdSet]);

  const dashboardRecentApps = useMemo(() => {
    const lookup = new Map(tvAllApps.map((app) => [app.id, app]));
    return [...new Set(state.recentAppIds)]
      .filter((id) => !hiddenAppIdSet.has(id))
      .map((id) => lookup.get(id))
      .filter((app): app is AppItem => Boolean(app))
      .slice(0, 5);
  }, [state.recentAppIds, tvAllApps, hiddenAppIdSet]);

  const handleOpenLauncherSwitcher = useCallback(() => {
    setQuickSettingsOpen(false);
    handleTabChange('appearance');
    restoreTvFocus(['[data-tv-id="launcher-switch-adb-btn"]', '[data-tv-id="force-default-adb-safe-btn"]']);
  }, [handleTabChange, restoreTvFocus]);

  const handleCyclePerformance = useCallback(() => {
    setState((prev) => updateSettings(prev, {
      tvPerformanceMode: cycleTvPerformanceMode(prev.settings.tvPerformanceMode),
    }));
  }, []);

  const initialAmbientHex = tvFavoriteApps[0]?.accentHex ?? null;

  return (
    <div
      data-device-mode={deviceMode}
      data-wallpaper={state.settings.wallpaper}
      data-tv-performance={tvSpeedMode ? 'speed' : 'quality'}
      data-senior-mode={state.settings.seniorMode ? 'true' : 'false'}
      className="relative min-h-screen flex flex-col bg-[#050609] text-zinc-100 overflow-x-hidden"
    >
      {/* Ambient Apple Aerial / Liquid Glass Wallpaper Layer with Measured Obsidian Scrim */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none"
        style={{ contain: 'strict', transform: 'translate3d(0, 0, 0)' }}
      >
        {activeWallpaperUrl && !state.settings.highContrast && !tvSpeedMode ? (
          <>
            <img
              src={activeWallpaperUrl}
              alt=""
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-95"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#05060b]/52 via-[#05060b]/12 to-[#040509]/88" />
            <div className="absolute inset-0 bg-gradient-to-r from-[#05060b]/64 via-[#05060b]/10 to-transparent" />
          </>
        ) : (
          <div className={tvSpeedMode && !state.settings.highContrast ? 'marse-speed-wallpaper w-full h-full' : 'w-full h-full bg-[#050609]'} />
        )}

        {/* Living Ambilight Cinema Aura (updated directly by TvFocusCursor without App re-renders) */}
        {deviceMode === 'tv' && !state.settings.highContrast && !tvSpeedMode && (
          <div
            data-testid="tv-ambilight-layer"
            className="marse-ambilight absolute inset-0"
            style={{
              opacity: initialAmbientHex ? 1 : 0,
              background: initialAmbientHex
                ? `radial-gradient(ellipse 78% 54% at 48% -8%, ${initialAmbientHex}34 0%, ${initialAmbientHex}0E 40%, transparent 72%)`
                : 'none',
            }}
          />
        )}
      </div>

      {/* Live Evening Comfort Overlays (TV Night Mode) */}
      {warmFilterActive && (
        <div
          aria-hidden="true"
          data-testid="warm-filter-overlay"
          className="fixed inset-0 z-40 pointer-events-none bg-amber-500/[0.11]"
        />
      )}
      {dimmedScreenActive && (
        <div
          aria-hidden="true"
          data-testid="dimmed-screen-overlay"
          className="fixed inset-0 z-40 pointer-events-none bg-black/35"
        />
      )}

      {deviceMode === 'phone' ? (
        <PhoneShell
          allApps={phoneAllApps}
          favoriteApps={phoneFavoriteApps}
          favoriteAppIds={state.phoneFavoriteAppIds}
          recentApps={phoneRecentApps}
          launchHistory={state.launchHistory}
          notes={state.phoneNotes}
          settings={state.settings}
          fullState={state}
          focusMinutesToday={focusMinutesToday}
          nativeDeviceType={nativeDeviceType}
          availableRelease={availableRelease}
          onReleaseDetected={setAvailableRelease}
          now={now}
          liveWeather={liveWeather}
          timeString={timeString}
          dateString={dateString}
          greeting={greeting}
          activeView={phoneView}
          onChangeView={setPhoneView}
          onLaunchApp={handleLaunchApp}
          onToggleFavorite={(id) => {
            const alreadyPinned = state.phoneFavoriteAppIds.includes(id);
            setState((prev) => togglePhoneFavoriteApp(prev, id));
            showToast(alreadyPinned ? 'Aplikácia odopnutá z plochy' : 'Aplikácia pripnutá na plochu');
          }}
          onToggleHiddenApp={handleToggleHiddenApp}
          onSavePrivacyPin={handleSavePrivacyPin}
          onImportState={handleImportState}
          onCompleteFocusMinutes={(mins) => {
            setState((prev) => addFocusMinutes(prev, mins));
            showToast(`Sústredenie dokončené (+${mins} min)`);
          }}
          onOpenAmbientClock={() => setAmbientClockOpen(true)}
          onMoveFavorite={(id, dir) => setState((prev) => movePhoneFavoriteApp(prev, id, dir))}
          onRemoveFavorite={(id) => {
            setState((prev) => removePhoneFavoriteApp(prev, id));
            showToast('Aplikácia odopnutá z plochy');
          }}
          onDeleteCustomApp={(id) => setState((prev) => deleteCustomApp(prev, id))}
          onOpenCustomApp={() => setCustomModalOpen(true)}
          onAddNote={handleAddPhoneNote}
          onToggleNote={(id) => setState((prev) => togglePhoneNote(prev, id))}
          onDeleteNote={(id) => setState((prev) => deletePhoneNote(prev, id))}
          onUpdateSettings={(patch) => setState((prev) => updateSettings(prev, patch))}
          onToggleSeniorMode={(enabled) => setState((prev) => setSeniorMode(prev, enabled))}
          onOpenQuickOptimize={() => setQuickOptimizeOpen(true)}
          onResetAll={handleResetAll}
        />
      ) : (
        <>
          <TvFocusCursor highContrast={state.settings.highContrast || tvSpeedMode} />
          <TopBar
            activeTab={activeTab}
            onTabChange={handleTabChange}
            editMode={editMode}
            onToggleEditMode={() => {
              if (activeTab !== 'home') {
                setActiveTab('home');
                setEditMode(true);
              } else {
                setEditMode((v) => !v);
              }
            }}
            onOpenCustomAppModal={() => setCustomModalOpen(true)}
            onOpenQuickSettings={() => {
              const bridge = getNativeBridge();
              if (bridge && typeof bridge.getVolumePercent === 'function') {
                try {
                  const vol = Math.max(0, Math.min(100, Math.round(bridge.getVolumePercent())));
                  setQuickVolume(vol);
                  setQuickMuted(vol === 0);
                } catch {
                  // Ignore bridge read failures
                }
              }
              setQuickSettingsOpen(true);
            }}
          />

          <main
            key={activeTab}
            className="marse-tv-main marse-view-enter relative z-10 flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-10 lg:px-16 py-4 space-y-4"
          >
            {activeTab === 'home' && (
              <>
                {/* Apple tvOS × visionOS Cinema Hero Horizon: Monumental Clock + Sculpted Return & Speed Deck */}
                {state.settings.showClockHero && (
                  <section
                    aria-label="Aktuálny čas, počasie a rýchly panel"
                    className="marse-tv-hero grid grid-cols-1 sm:grid-cols-12 gap-4 items-center p-4 sm:p-5 rounded-[26px]"
                  >
                    <div className={resumeApp && !editMode ? 'sm:col-span-7 space-y-3' : 'sm:col-span-12 marse-hero-wide space-y-3'}>
                      <div className="space-y-3">
                        <p
                          data-testid="tv-hero-weather"
                          className="text-xs sm:text-[14px] text-zinc-200/90 tracking-[0.005em]"
                        >
                          <span>{greeting}</span>
                          <span aria-hidden="true" className="mx-2 text-zinc-500">·</span>
                          <span>{dateString}</span>
                          <span aria-hidden="true" className="mx-2 text-zinc-500">·</span>
                          <span className="text-white font-medium">{liveWeather.name}</span>
                        </p>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                          <h1 className="marse-clock-luminous font-display text-[48px] sm:text-[58px] lg:text-[74px] font-medium tracking-[-0.055em] text-white tabular-nums leading-[0.86]">
                            {timeString}
                          </h1>

                          {/* Animated current weather beside the clock */}
                          <div className="flex items-center gap-3 pl-1 sm:pl-5 sm:border-l sm:border-white/[0.12]">
                            <WeatherGlyph
                              code={liveWeather.weatherCode}
                              size="lg"
                              isNight={isNight}
                              className="w-12 h-12 sm:w-14 sm:h-14"
                            />
                            <div>
                              <p className="font-display text-3xl sm:text-[38px] font-medium leading-none tracking-[-0.03em] text-white tabular-nums">
                                {liveWeather.tempC}°
                              </p>
                              <p className="text-xs sm:text-[13px] text-zinc-300/90 mt-1">
                                {liveWeather.condition}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Minimalist zero-pill 3-day forecast horizon strip */}
                        {!tvSpeedMode && liveWeather.dailyForecast.length > 0 && (
                          <div
                            aria-label="Predpoveď počasia na 3 dni"
                            className="flex flex-wrap items-center gap-x-5 gap-y-1.5 pt-2.5 border-t border-white/[0.11] max-w-fit"
                          >
                            {liveWeather.dailyForecast.slice(0, 3).map((day) => (
                              <span
                                key={day.date}
                                className="inline-flex items-center gap-1.5 text-xs sm:text-[13px]"
                              >
                                <span className="text-zinc-300/80 font-medium">{day.dayLabel}</span>
                                <WeatherGlyph code={day.weatherCode} size="sm" />
                                <span className="tabular-nums text-white font-medium">
                                  {day.maxTempC}°
                                </span>
                                <span className="tabular-nums text-zinc-400">
                                  {day.minTempC}°
                                </span>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {editMode ? (
                          <p className="text-xs sm:text-sm text-zinc-200">
                            Režim úprav: šípkami zvoľte posun alebo Odopnúť / Odstrániť · Esc ukončí úpravy.
                          </p>
                        ) : (
                          <>
                            {availableRelease && (
                              <button
                                type="button"
                                data-tv-id="home-update-btn"
                                data-tv-accent="#FFFFFF"
                                onClick={() => handleTabChange('appearance')}
                                className="tv-focusable inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-[13px] font-semibold rounded-full bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap"
                              >
                                <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                <span>Aktualizácia v{availableRelease.version}</span>
                              </button>
                            )}
                            {!resumeApp && (
                              <button
                                type="button"
                                data-tv-id="home-optimize-btn"
                                data-tv-accent="#34D399"
                                onClick={() => setQuickOptimizeOpen(true)}
                                className="tv-focusable marse-floating-nav inline-flex items-center gap-2 px-5 py-2.5 text-xs sm:text-[13px] font-medium rounded-full text-white hover:bg-white/[0.14] whitespace-nowrap"
                              >
                                <Zap className="w-3.5 h-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
                                <span>Zrýchliť TV</span>
                                <span className="text-zinc-400 font-mono tabular-nums">
                                  · {launcherMemory ? `${homeRamPercent} % RAM` : 'RAM –'}
                                </span>
                              </button>
                            )}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={state.settings.seniorMode}
                              data-tv-id="senior-mode-home-toggle"
                              onClick={() =>
                                setState((prev) => setSeniorMode(prev, !prev.settings.seniorMode))
                              }
                              className={`tv-focusable inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs sm:text-[13px] font-medium rounded-full whitespace-nowrap ${
                                state.settings.seniorMode
                                  ? 'bg-white text-zinc-950 font-semibold'
                                  : 'marse-floating-nav text-zinc-200 hover:text-white'
                              }`}
                            >
                              <Eye className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                              <span>
                                {state.settings.seniorMode
                                  ? 'Prehľadný režim: Zapnutý'
                                  : 'Prehľadný režim'}
                              </span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Sculpted Cinema Liquid Glass Return & RAM Arc Gauge Cards */}
                    {!editMode && resumeApp && (
                      <div className="sm:col-span-5 flex flex-col gap-2">
                        <button
                          type="button"
                          data-tv-id="hero-resume-app-btn"
                          data-tv-accent={resumeApp.accentHex}
                          data-testid="tv-hero-resume-app"
                          onClick={() => handleLaunchApp(resumeApp)}
                          aria-label={`Vrátiť sa do aplikácie ${resumeApp.name}`}
                          className="tv-focusable marse-resume-card marse-surface relative w-full p-3.5 rounded-[19px] flex items-center gap-3 text-left overflow-hidden"
                          style={{
                            backgroundImage: state.settings.highContrast
                              ? undefined
                              : `radial-gradient(ellipse 88% 110% at 8% 20%, ${resumeApp.accentHex}3E 0%, transparent 64%)`,
                          }}
                        >
                          <div
                            className="marse-card-icon w-14 h-14 rounded-[18px] border border-white/[0.24] bg-white/[0.10] flex items-center justify-center shrink-0 overflow-hidden"
                            style={{
                              boxShadow: state.settings.highContrast
                                ? undefined
                                : `inset 0 1px 0 rgba(255,255,255,0.36), 0 0 0 1px ${resumeApp.accentHex}38`,
                            }}
                          >
                            <AppBrandIcon
                              icon={resumeApp.icon}
                              accentHex={resumeApp.accentHex}
                              iconDataUrl={resumeApp.iconDataUrl}
                              size="md"
                            />
                          </div>
                          <div className="min-w-0 flex-1 pr-1">
                            <p className="marse-card-sub text-xs text-zinc-300/85">
                              {lastNativeAppPkg === resumeApp.packageId
                                ? 'Aktuálne spustené'
                                : 'Naposledy spustené'}
                            </p>
                            <p className="marse-card-title font-display text-xl sm:text-[23px] font-medium tracking-[-0.025em] text-white leading-tight truncate mt-0.5">
                              {resumeApp.name}
                            </p>
                          </div>
                          <span className="marse-card-action shrink-0 w-11 h-11 rounded-full bg-white/[0.10] border border-white/[0.20] flex items-center justify-center text-white">
                            <RotateCcw className="w-4 h-4" aria-hidden="true" />
                          </span>
                        </button>

                        <button
                          type="button"
                          data-tv-id="home-optimize-btn"
                          data-tv-accent="#34D399"
                          onClick={() => setQuickOptimizeOpen(true)}
                          className="tv-focusable marse-speed-card marse-surface relative w-full px-3.5 py-2.5 rounded-[20px] flex items-center justify-between gap-3 text-left overflow-hidden"
                          style={{
                            backgroundImage: state.settings.highContrast
                              ? undefined
                              : `radial-gradient(ellipse 70% 120% at 96% 50%, ${
                                  homeRamPercent >= 82
                                    ? '#fb7185'
                                    : homeRamPercent >= 65
                                      ? '#fcd34d'
                                      : '#34d399'
                                }22 0%, transparent 65%)`,
                          }}
                        >
                          <span className="inline-flex items-center gap-3.5 min-w-0">
                            <span className="marse-speed-badge w-10 h-10 rounded-[14px] bg-emerald-400/15 border border-emerald-300/30 flex items-center justify-center text-emerald-300 shrink-0">
                              <Zap className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <span className="min-w-0">
                              <span className="marse-card-title block font-display text-[16px] font-medium text-white truncate">
                                Zrýchliť TV
                              </span>
                              <span className="marse-card-sub block text-xs text-zinc-300/80 tabular-nums truncate">
                                {!launcherMemory ? 'RAM –' : homeRamFreeMb >= 1024
                                  ? `Voľných ${(homeRamFreeMb / 1024).toFixed(1).replace('.', ',')} GB RAM`
                                  : `Voľných ${homeRamFreeMb} MB RAM`}
                              </span>
                            </span>
                          </span>

                          {/* Architectural circular RAM arc gauge */}
                          <span className="inline-flex items-center gap-2.5 shrink-0 whitespace-nowrap">
                            <span className="relative w-11 h-11 inline-flex items-center justify-center">
                              <svg viewBox="0 0 40 40" className="w-11 h-11 -rotate-90" aria-hidden="true">
                                <circle
                                  cx="20"
                                  cy="20"
                                  r="16"
                                  fill="none"
                                  stroke="rgba(255,255,255,0.14)"
                                  strokeWidth="3"
                                />
                                <circle
                                  cx="20"
                                  cy="20"
                                  r="16"
                                  fill="none"
                                  stroke={
                                    homeRamPercent >= 82
                                      ? '#fb7185'
                                      : homeRamPercent >= 65
                                        ? '#fcd34d'
                                        : '#34d399'
                                  }
                                  strokeWidth="3"
                                  strokeLinecap="round"
                                  strokeDasharray={100.53}
                                  strokeDashoffset={100.53 * (1 - Math.max(0.04, Math.min(1, homeRamPercent / 100)))}
                                />
                              </svg>
                              <span className="marse-card-title absolute text-[11px] font-mono font-semibold text-white tabular-nums">
                                {launcherMemory ? `${homeRamPercent}%` : '–'}
                              </span>
                            </span>
                          </span>
                        </button>
                      </div>
                    )}
                  </section>
                )}

                {!editMode && (
                  <TvHomeControlDeck
                    performanceMode={state.settings.tvPerformanceMode}
                    speedMode={tvSpeedMode}
                    onCyclePerformance={handleCyclePerformance}
                    onOpenLauncherSwitcher={handleOpenLauncherSwitcher}
                    onOpenApps={() => handleTabChange('apps')}
                    onQuickSettings={() => window.dispatchEvent(new CustomEvent('marse-open-quick-settings'))}
                  />
                )}

                {/* Favorite Apps Front-and-Center (Widescreen Cinema Posters) */}
                <FavoriteAppsGrid
                  apps={tvFavoriteApps}
                  tileSize={state.settings.tileSize}
                  iconShape={state.settings.iconShape}
                  showIconLabels={state.settings.showIconLabels}
                  editMode={editMode}
                  seniorMode={state.settings.seniorMode}
                  highContrast={state.settings.highContrast}
                  speedMode={tvSpeedMode}
                  onLaunchApp={handleLaunchApp}
                  onOpenAddApp={handleOpenAddApp}
                  onMoveApp={handleMoveTvApp}
                  onRemoveApp={handleRemoveTvApp}
                />

                {!editMode && <TvRecentRail apps={dashboardRecentApps} onLaunchApp={handleLaunchApp} />}

                {/* Interactive Home Widgets & TV Controls */}
                {state.settings.showWidgets && (
                  <WidgetDeck
                    widgets={state.widgets}
                    editMode={editMode}
                    seniorMode={state.settings.seniorMode}
                    highContrast={state.settings.highContrast}
                    now={now}
                    liveWeather={liveWeather}
                    onOpenAddWidget={handleOpenAddWidget}
                    onMoveWidget={handleMoveTvWidget}
                    onRemoveWidget={handleRemoveTvWidget}
                    onUpdateWidgetConfig={handleUpdateWidgetConfig}
                    onTriggerScreenOff={handleTriggerScreenOff}
                  />
                )}
              </>
            )}

            {activeTab === 'apps' && (
              <AllAppsView
                allApps={tvAllApps}
                favoriteAppIds={state.favoriteAppIds}
                hiddenAppIds={state.hiddenAppIds ?? []}
                launchHistory={state.launchHistory}
                privacyPin={state.settings.privacyPin ?? ''}
                iconShape={state.settings.iconShape}
                onLaunchApp={handleLaunchApp}
                onToggleFavorite={(id) => {
                  const alreadyPinned = state.favoriteAppIds.includes(id);
                  setState((prev) => toggleFavoriteApp(prev, id));
                  showToast(alreadyPinned ? 'Aplikácia odopnutá z plochy' : 'Aplikácia pripnutá na plochu');
                }}
                onToggleHiddenApp={handleToggleHiddenApp}
                onDeleteCustomApp={(id) => setState((prev) => deleteCustomApp(prev, id))}
                onOpenCustomApp={() => setCustomModalOpen(true)}
              />
            )}

            {activeTab === 'optimize' && (
              <Suspense fallback={<div className="marse-surface rounded-2xl p-6 text-zinc-300">Načítavam údržbu…</div>}>
                <SystemOptimizerView onShowToast={showToast} />
              </Suspense>
            )}

            {activeTab === 'appearance' && (
              <AppearanceView
                deviceMode="tv"
                nativeDeviceType={nativeDeviceType}
                settings={state.settings}
                fullState={state}
                allApps={tvAllApps}
                availableRelease={availableRelease}
                onReleaseDetected={setAvailableRelease}
                onUpdateSettings={(patch) => setState((prev) => updateSettings(prev, patch))}
                onToggleSeniorMode={(enabled) =>
                  setState((prev) => setSeniorMode(prev, enabled))
                }
                onToggleHiddenApp={handleToggleHiddenApp}
                onSavePrivacyPin={handleSavePrivacyPin}
                onImportState={handleImportState}
                onOpenAmbientClock={() => setAmbientClockOpen(true)}
                onResetAll={handleResetAll}
              />
            )}
          </main>

          {/* Subtle TV Remote Navigation Hint Footer */}
          {state.settings.showRemoteHints && (
            <footer className="relative z-10 px-4 sm:px-10 lg:px-16 py-5 border-t border-white/[0.06]">
              <div className="max-w-[1400px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-500">
                <div className="flex flex-wrap items-center gap-3">
                  <span>Šípky · Navigácia</span>
                  <span aria-hidden="true">·</span>
                  <span>Enter · Otvoriť</span>
                  <span aria-hidden="true">·</span>
                  <span>Esc · Späť</span>
                </div>
                <span className="font-display text-zinc-400">Marse OS</span>
              </div>
            </footer>
          )}

          {/* Add Favorite Apps / Manage Widgets Modal (TV Mode) */}
          {pickerMode && (
            <AddPickerModal
              mode={pickerMode}
              allApps={tvAllApps}
              favoriteAppIds={state.favoriteAppIds}
              widgets={state.widgets}
              onClose={() => setPickerMode(null)}
              onToggleFavoriteApp={(id) => {
                const alreadyPinned = state.favoriteAppIds.includes(id);
                setState((prev) => toggleFavoriteApp(prev, id));
                showToast(alreadyPinned ? 'Aplikácia odopnutá z plochy' : 'Aplikácia pripnutá na plochu');
              }}
              onAddWidget={(type) => {
                setState((prev) => addWidget(prev, type));
                showToast('Widget pridaný na plochu');
              }}
              onRemoveWidget={(id) => {
                setState((prev) => removeWidget(prev, id));
                showToast('Widget odstránený z plochy');
              }}
              onOpenCustomApp={() => {
                setPickerMode(null);
                setCustomModalOpen(true);
              }}
            />
          )}
        </>
      )}

      {/* In-Place Home Quick Optimize Liquid Glass Modal (TV & Phone) */}
      {quickOptimizeOpen && (
        <QuickOptimizeModal
          onClose={() => setQuickOptimizeOpen(false)}
          onComplete={handleQuickOptimizeComplete}
        />
      )}

      {/* Apple tvOS-style Quick Settings Side Drawer (replaces Google TV side settings) */}
      {quickSettingsOpen && (
        <TvQuickSettingsPanel
          onClose={() => setQuickSettingsOpen(false)}
          onQuickOptimize={() => setQuickOptimizeOpen(true)}
          onOpenAppearance={() => {
            if (deviceMode === 'phone') {
              setPhoneView('settings');
            } else {
              handleTabChange('appearance');
            }
          }}
          onOpenAmbientClock={() => setAmbientClockOpen(true)}
          volumePercent={quickVolume}
          muted={quickMuted}
          onChangeVolume={(next) => {
            setQuickVolume(next);
            setQuickMuted(next === 0);
            syncNativeVolumeIfAvailable(next, next === 0);
          }}
          onToggleMute={() => {
            const bridge = getNativeBridge();
            if (bridge && typeof bridge.toggleMute === 'function') {
              const mutedNow = Boolean(bridge.toggleMute());
              setQuickMuted(mutedNow);
              if (!mutedNow && typeof bridge.getVolumePercent === 'function') {
                setQuickVolume(Math.max(0, Math.min(100, Math.round(bridge.getVolumePercent()))));
              }
            } else {
              const nextMuted = !quickMuted;
              setQuickMuted(nextMuted);
              syncNativeVolumeIfAvailable(quickVolume, nextMuted);
            }
          }}
          onFeedback={showToast}
        />
      )}

      {/* Custom App Shortcut Modal (Shared across TV & Phone) */}
      {customModalOpen && (
        <CustomAppModal
          onClose={() => setCustomModalOpen(false)}
          onSubmit={handleCreateCustomApp}
        />
      )}

      {/* App Launch Stage */}
      {launchedApp && (
        <AppLaunchOverlay app={launchedApp} onExit={() => setLaunchedApp(null)} />
      )}

      {/* OLED Screen Blackout / Sleep Mode Overlay (TV Mode) */}
      {screenOffReason && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Zhasnutá obrazovka"
          onClick={() => setScreenOffReason(null)}
          className="fixed inset-0 z-[80] bg-black flex flex-col items-center justify-center p-6 text-center cursor-pointer"
        >
          <Power className="w-10 h-10 text-zinc-600 mb-4" aria-hidden="true" />
          <p className="font-display text-2xl font-medium text-zinc-300">{screenOffReason}</p>
          <p className="text-sm text-zinc-500 mt-2">
            Kliknite kdekoľvek alebo stlačte ľubovoľné tlačidlo pre prebudenie Marse OS
          </p>
          <button
            type="button"
            autoFocus
            onClick={() => setScreenOffReason(null)}
            className="tv-focusable mt-6 px-5 py-2.5 text-sm font-medium rounded-xl bg-white/[0.1] text-zinc-200 hover:bg-white/[0.18]"
          >
            Prebudiť obrazovku
          </button>
        </div>
      )}
      {/* Subtle Non-Intrusive Action Confirmation Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          data-testid="marse-toast"
          className="marse-toast-enter marse-floating-nav fixed bottom-6 left-1/2 z-[75] px-5 py-2.5 rounded-full text-xs sm:text-sm font-medium text-white pointer-events-none whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}

      {/* OLED Burn-In-Safe StandBy / Ambient Night Clock (TV & Phone) */}
      {ambientClockOpen && (
        <AmbientClockOverlay
          deviceMode={deviceMode}
          timeString={timeString}
          dateString={dateString}
          liveWeather={liveWeather}
          isNight={isNight}
          battery={deviceMode === 'phone' ? getNativeBatteryStatus() : null}
          onClose={() => setAmbientClockOpen(false)}
        />
      )}

      {/* Cinematic Startup & Standby-Wake Intro (TV only) */}
      {deviceMode === 'tv' && splashVisible && !tvSpeedMode && (
        <MarseBootSplash key={splashRunId} onDone={handleSplashDone} />
      )}
    </div>
  );
}
