import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Eye, Power, Zap } from 'lucide-react';
import { CATEGORY_LABELS, WALLPAPER_ASSETS, WEATHER_CITIES } from './data/catalog';
import {
  getNativeBridge,
  getNativeDeviceType,
  launchNativeAppIfAvailable,
  parseNativeAppsJson,
} from './logic/androidBridge';
import { resolveDeviceMode } from './logic/deviceMode';
import { getDisplaySubtitle, triggerNativeTvStandbyNow } from './logic/systemTools';
import {
  fetchLatestGithubRelease,
  isNewerVersion,
  ReleaseInfo,
} from './logic/updater';
import { DpadDirection, findNextSpatialFocus, SpatialRect } from './logic/dpadNavigation';
import {
  addCustomApp,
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
  togglePhoneFavoriteApp,
  togglePhoneNote,
  updateSettings,
  updateWidgetConfig,
} from './logic/launcherState';
import { AppItem, CustomAppDraft, LauncherState, NavTab, SleepEndAction } from './types/launcher';
import { AddPickerModal } from './components/AddPickerModal';
import { AllAppsView } from './components/AllAppsView';
import { AppBrandIcon } from './components/AppBrandIcon';
import { AppearanceView } from './components/AppearanceView';
import { AppLaunchOverlay } from './components/AppLaunchOverlay';
import { CustomAppModal } from './components/CustomAppModal';
import { FavoriteAppsGrid } from './components/FavoriteAppsGrid';
import { SystemOptimizerView } from './components/SystemOptimizerView';
import { TopBar } from './components/TopBar';
import { TvFocusCursor } from './components/TvFocusCursor';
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

export default function App() {
  const nativeApps = useMemo(() => readInstalledNativeApps(), []);

  const [state, setState] = useState<LauncherState>(() => {
    try {
      const restored = deserializeState(window.localStorage.getItem(STORAGE_KEY));
      return reconcileNativeFavorites(restored, nativeApps);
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
  const [launchedApp, setLaunchedApp] = useState<AppItem | null>(null);
  const [screenOffReason, setScreenOffReason] = useState<string | null>(null);
  const [availableRelease, setAvailableRelease] = useState<ReleaseInfo | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeAmbientHex, setActiveAmbientHex] = useState<string | null>(null);
  const [focusedTvId, setFocusedTvId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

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
      state.settings.showSeconds ||
      (deviceMode === 'tv' && state.widgets.some((w) => w.type === 'worldClock'));
    const intervalMs = needsFineTick ? 1000 : 15000;
    const id = window.setInterval(() => setNow(new Date()), intervalMs);
    return () => window.clearInterval(id);
  }, [deviceMode, state.settings.showSeconds, state.widgets]);

  const handleTabChange = useCallback((tab: NavTab) => {
    setActiveTab(tab);
    if (tab !== 'home') {
      setEditMode(false);
    }
  }, []);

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
          pickerMode || customModalOpen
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
        const nextId = findNextSpatialFocus(currentId, candidates, e.key as DpadDirection);

        if (nextId) {
          const nextEl = nodes.find((el) => el.dataset.tvId === nextId);
          if (nextEl) {
            e.preventDefault();
            nextEl.focus({ preventScroll: true });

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
                  scrollContainer.scrollTo({ top: targetTop, behavior: 'smooth' });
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
                window.scrollTo({ top: targetY, behavior: 'smooth' });
              }
            }
            window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
          }
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeTab, customModalOpen, deviceMode, editMode, launchedApp, phoneView, pickerMode, screenOffReason]);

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

  const tvFavoriteApps = useMemo(() => {
    if (nativeApps.length > 0) {
      const map = new Map(tvAllApps.map((a) => [a.id, a]));
      return state.favoriteAppIds
        .map((id) => map.get(id))
        .filter((item): item is AppItem => Boolean(item));
    }
    return getFavoriteApps(state);
  }, [nativeApps, state, tvAllApps]);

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
        .map((id) => map.get(id))
        .filter((item): item is AppItem => Boolean(item));
    }
    return getPhoneFavoriteApps(state);
  }, [nativeApps, phoneAllApps, state]);

  const phoneRecentApps = useMemo(() => {
    const map = new Map(phoneAllApps.map((a) => [a.id, a]));
    return state.recentAppIds
      .map((id) => map.get(id))
      .filter((item): item is AppItem => Boolean(item));
  }, [phoneAllApps, state.recentAppIds]);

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

  const timeString = formatClock(now, state.settings.clock24h, state.settings.showSeconds);
  const dateString = formatSlovakDate(now);
  const greeting = getGreeting(now.getHours());

  const spotlightApp = useMemo(() => {
    if (focusedTvId?.startsWith('fav-app-')) {
      const id = focusedTvId.slice('fav-app-'.length);
      const match = tvFavoriteApps.find((a) => a.id === id);
      if (match) return match;
    }
    return tvFavoriteApps[0] ?? null;
  }, [focusedTvId, tvFavoriteApps]);

  const effectiveAmbientHex = activeAmbientHex ?? spotlightApp?.accentHex ?? null;

  return (
    <div
      data-device-mode={deviceMode}
      data-wallpaper={state.settings.wallpaper}
      data-senior-mode={state.settings.seniorMode ? 'true' : 'false'}
      className="relative min-h-screen flex flex-col bg-[#040508] text-zinc-100 overflow-x-hidden"
    >
      {/* Ambient Wallpaper Layer with Calibrated Cinema Vignette */}
      <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none">
        {activeWallpaperUrl && !state.settings.highContrast ? (
          <>
            <img
              src={activeWallpaperUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-60 transition-opacity duration-300"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#040509]/74 via-[#05070E]/56 to-[#040508]/96" />
          </>
        ) : (
          <div className="w-full h-full bg-[#040508]" />
        )}

        {/* Living Dual-Layer Ambilight Cinema Aura (GPU-only radiance synced to focused app) */}
        {deviceMode === 'tv' && !state.settings.highContrast && (
          <div
            data-testid="tv-ambilight-layer"
            className="marse-ambilight absolute inset-0"
            style={{
              opacity: effectiveAmbientHex ? 1 : 0,
              background: effectiveAmbientHex
                ? `radial-gradient(ellipse 80% 56% at 50% -4%, ${effectiveAmbientHex}44 0%, ${effectiveAmbientHex}16 38%, transparent 72%), radial-gradient(circle at 82% 20%, ${effectiveAmbientHex}2B 0%, transparent 52%)`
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
          notes={state.phoneNotes}
          settings={state.settings}
          nativeDeviceType={nativeDeviceType}
          availableRelease={availableRelease}
          onReleaseDetected={setAvailableRelease}
          now={now}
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
          onResetAll={handleResetAll}
        />
      ) : (
        <>
          <TvFocusCursor
            highContrast={state.settings.highContrast}
            onAccentChange={setActiveAmbientHex}
            onFocusedIdChange={setFocusedTvId}
          />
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
          />

          <main
            key={activeTab}
            className="marse-view-enter relative z-10 flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-10 lg:px-14 py-6 sm:py-7 space-y-7"
          >
            {activeTab === 'home' && (
              <>
                {/* Living-room Cinema Hero Stage: Monumental Clock + Focused App Spotlight */}
                {state.settings.showClockHero && (
                  <section
                    aria-label="Aktuálny čas a prehľad vybranej aplikácie"
                    className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end"
                  >
                    <div className="lg:col-span-7 space-y-4">
                      <div>
                        <p className="text-xs sm:text-sm font-medium text-zinc-300">
                          {greeting} · {dateString} ·{' '}
                          <span className="text-zinc-200 tabular-nums">
                            {WEATHER_CITIES[0].tempC}° {WEATHER_CITIES[0].name}
                          </span>
                          <span className="text-zinc-400"> · {WEATHER_CITIES[0].condition}</span>
                        </p>
                        <h1 className="font-display text-5xl sm:text-[72px] font-light tracking-[-0.045em] text-white tabular-nums mt-1.5 leading-none">
                          {timeString}
                        </h1>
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
                                className="tv-focusable inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap"
                              >
                                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                                <span>Aktualizácia v{availableRelease.version}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              data-tv-id="home-optimize-btn"
                              data-tv-accent="#34D399"
                              onClick={() => handleTabChange('optimize')}
                              className="tv-focusable inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border border-white/14 bg-white/[0.06] text-zinc-100 hover:bg-white/[0.12] whitespace-nowrap"
                            >
                              <Zap className="w-4 h-4 shrink-0 text-emerald-300" aria-hidden="true" />
                              <span>Zrýchliť TV</span>
                            </button>
                            <button
                              type="button"
                              role="switch"
                              aria-checked={state.settings.seniorMode}
                              data-tv-id="senior-mode-home-toggle"
                              onClick={() =>
                                setState((prev) => setSeniorMode(prev, !prev.settings.seniorMode))
                              }
                              className={`tv-focusable inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium rounded-xl border whitespace-nowrap ${
                                state.settings.seniorMode
                                  ? 'bg-white text-zinc-950 border-white'
                                  : 'bg-white/[0.06] text-zinc-200 border-white/14 hover:bg-white/[0.12]'
                              }`}
                            >
                              <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span>
                                {state.settings.seniorMode
                                  ? 'Prehľadný režim: Zapnutý'
                                  : 'Prehľadný režim (Pre seniorov)'}
                              </span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Dynamic Focused-App Cinema Spotlight (morphs live as you browse tiles) */}
                    {!editMode && spotlightApp && (
                      <div
                        key={spotlightApp.id}
                        data-testid="tv-hero-spotlight"
                        className="marse-spotlight-enter lg:col-span-5 relative overflow-hidden rounded-3xl border border-white/[0.12] p-5 flex items-center gap-4"
                        style={{
                          background: state.settings.highContrast
                            ? '#0B0E15'
                            : `radial-gradient(circle at 14% 25%, ${spotlightApp.accentHex}34 0%, transparent 62%), linear-gradient(150deg, rgba(22, 27, 40, 0.88) 0%, rgba(10, 12, 19, 0.94) 100%)`,
                          boxShadow: state.settings.highContrast
                            ? undefined
                            : `inset 0 1px 0 rgba(255,255,255,0.12), 0 18px 40px -22px ${spotlightApp.accentHex}50`,
                        }}
                      >
                        <div
                          className="w-16 h-16 rounded-2xl border border-white/18 bg-white/[0.09] flex items-center justify-center shrink-0 overflow-hidden"
                          style={{
                            boxShadow: state.settings.highContrast
                              ? undefined
                              : `0 12px 26px -8px rgba(0,0,0,0.85), 0 0 26px -6px ${spotlightApp.accentHex}66`,
                          }}
                        >
                          <AppBrandIcon
                            icon={spotlightApp.icon}
                            accentHex={spotlightApp.accentHex}
                            iconDataUrl={spotlightApp.iconDataUrl}
                            size="lg"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-zinc-400">
                            {CATEGORY_LABELS[spotlightApp.category]} · Pripravené na spustenie
                          </p>
                          <p className="font-display text-2xl font-medium tracking-tight text-white truncate mt-0.5">
                            {spotlightApp.name}
                          </p>
                          <p className="text-xs sm:text-sm text-zinc-300 truncate mt-1">
                            {getDisplaySubtitle(spotlightApp.subtitle) || 'Stlačte Enter pre otvorenie'}
                          </p>
                        </div>
                      </div>
                    )}
                  </section>
                )}

                {/* Favorite Apps Front-and-Center (Projectivy / FLauncher speed) */}
                <FavoriteAppsGrid
                  apps={tvFavoriteApps}
                  tileSize={state.settings.tileSize}
                  editMode={editMode}
                  seniorMode={state.settings.seniorMode}
                  highContrast={state.settings.highContrast}
                  onLaunchApp={handleLaunchApp}
                  onOpenAddApp={handleOpenAddApp}
                  onMoveApp={handleMoveTvApp}
                  onRemoveApp={handleRemoveTvApp}
                />

                {/* Interactive Home Widgets & TV Controls */}
                {state.settings.showWidgets && (
                  <WidgetDeck
                    widgets={state.widgets}
                    editMode={editMode}
                    seniorMode={state.settings.seniorMode}
                    highContrast={state.settings.highContrast}
                    now={now}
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
                onLaunchApp={handleLaunchApp}
                onToggleFavorite={(id) => {
                  const alreadyPinned = state.favoriteAppIds.includes(id);
                  setState((prev) => toggleFavoriteApp(prev, id));
                  showToast(alreadyPinned ? 'Aplikácia odopnutá z plochy' : 'Aplikácia pripnutá na plochu');
                }}
                onDeleteCustomApp={(id) => setState((prev) => deleteCustomApp(prev, id))}
                onOpenCustomApp={() => setCustomModalOpen(true)}
              />
            )}

            {activeTab === 'optimize' && (
              <SystemOptimizerView onShowToast={showToast} />
            )}

            {activeTab === 'appearance' && (
              <AppearanceView
                deviceMode="tv"
                nativeDeviceType={nativeDeviceType}
                settings={state.settings}
                availableRelease={availableRelease}
                onReleaseDetected={setAvailableRelease}
                onUpdateSettings={(patch) => setState((prev) => updateSettings(prev, patch))}
                onToggleSeniorMode={(enabled) =>
                  setState((prev) => setSeniorMode(prev, enabled))
                }
                onResetAll={handleResetAll}
              />
            )}
          </main>

          {/* Subtle TV Remote Navigation Hint Footer */}
          {state.settings.showRemoteHints && (
            <footer className="relative z-10 px-4 sm:px-10 lg:px-14 py-5 border-t border-white/[0.06]">
              <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-zinc-400">
                <div className="flex flex-wrap items-center gap-4">
                  <span>Šípky · Navigácia</span>
                  <span aria-hidden="true">·</span>
                  <span>Enter · Otvoriť</span>
                  <span aria-hidden="true">·</span>
                  <span>Esc · Späť</span>
                </div>
                <span>Marse OS</span>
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
          className="marse-toast-enter fixed bottom-6 left-1/2 z-[75] px-4 py-2.5 rounded-xl bg-[#161A24] border border-white/18 text-xs sm:text-sm font-medium text-white shadow-2xl pointer-events-none whitespace-nowrap"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
