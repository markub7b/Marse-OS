import { KeyboardEvent as ReactKeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { CATEGORY_LABELS, WIDGET_CATALOG } from '../data/catalog';
import { DpadDirection, findNextModalListIndex } from '../logic/dpadNavigation';
import { filterCatalogApps } from '../logic/launcherState';
import { getDisplaySubtitle } from '../logic/systemTools';
import { AppCategory, AppItem, WidgetInstance, WidgetType } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';
import { TvTextInput } from './TvTextInput';

interface AddPickerModalProps {
  mode: 'apps' | 'widgets';
  allApps: AppItem[];
  favoriteAppIds: string[];
  widgets: WidgetInstance[];
  onClose: () => void;
  onToggleFavoriteApp: (appId: string) => void;
  onAddWidget: (type: WidgetType) => void;
  onRemoveWidget: (widgetId: string) => void;
  onOpenCustomApp: () => void;
}

const MODAL_CATEGORY_TABS: (AppCategory | 'all')[] = ['all', 'video', 'hudba', 'hry', 'nastroje'];

export function AddPickerModal({
  mode,
  allApps,
  favoriteAppIds,
  widgets,
  onClose,
  onToggleFavoriteApp,
  onAddWidget,
  onRemoveWidget,
  onOpenCustomApp,
}: AddPickerModalProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<AppCategory | 'all'>('all');
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const previouslyFocusedRef = useRef<HTMLElement | null>(null);

  const filteredApps = useMemo(
    () => filterCatalogApps(allApps, query, category),
    [allApps, query, category]
  );

  // Lock background page scroll while modal is open & restore focus cleanly on unmount
  useEffect(() => {
    previouslyFocusedRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rafId = window.requestAnimationFrame(() => {
      const firstItem = itemRefs.current[0];
      const fallback = document.querySelector<HTMLElement>('[data-tv-id="picker-done-btn"]');
      const target = firstItem ?? fallback;
      if (target) {
        target.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      const restore = previouslyFocusedRef.current;
      if (restore && restore.isConnected) {
        window.requestAnimationFrame(() => {
          restore.focus({ preventScroll: true });
          window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
        });
      }
    };
  }, [mode]);

  const scrollItemIntoModalView = useCallback((el: HTMLElement) => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const padding = 20;

    if (eRect.top < cRect.top + padding || eRect.bottom > cRect.bottom - padding) {
      const relativeTop = eRect.top - cRect.top + container.scrollTop;
      const targetTop = Math.max(
        0,
        relativeTop - container.clientHeight / 2 + eRect.height / 2
      );
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, []);

  const focusListIndex = useCallback(
    (index: number) => {
      const target = itemRefs.current[index];
      if (!target) return;
      target.focus({ preventScroll: true });
      scrollItemIntoModalView(target);
      window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      // Re-sync cursor after smooth container scroll completes
      window.setTimeout(() => {
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      }, 220);
    },
    [scrollItemIntoModalView]
  );

  const getGridColumnCount = useCallback(() => {
    if (mode === 'widgets') return 1;
    const first = itemRefs.current[0];
    const second = itemRefs.current[1];
    if (!first || !second) return 1;
    const r1 = first.getBoundingClientRect();
    const r2 = second.getBoundingClientRect();
    return Math.abs(r1.top - r2.top) < 12 ? 2 : 1;
  }, [mode]);

  const handleListItemKeyDown = useCallback(
    (index: number, total: number, e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (
        e.key !== 'ArrowUp' &&
        e.key !== 'ArrowDown' &&
        e.key !== 'ArrowLeft' &&
        e.key !== 'ArrowRight'
      ) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();

      const columns = getGridColumnCount();
      const result = findNextModalListIndex(index, total, columns, e.key as DpadDirection);

      if (result.kind === 'index') {
        focusListIndex(result.index);
        return;
      }
      if (result.kind === 'exit-top') {
        const headerTarget =
          document.querySelector<HTMLElement>('[data-tv-id="picker-cat-all"]') ??
          document.querySelector<HTMLElement>('[data-tv-id="picker-search-input"]') ??
          document.querySelector<HTMLElement>('[data-tv-id="picker-close-btn"]');
        if (headerTarget) {
          headerTarget.focus({ preventScroll: true });
          window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
        }
        return;
      }
      if (result.kind === 'exit-bottom') {
        const doneBtn = document.querySelector<HTMLElement>('[data-tv-id="picker-done-btn"]');
        if (doneBtn) {
          doneBtn.focus({ preventScroll: true });
          window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
        }
      }
    },
    [focusListIndex, getGridColumnCount]
  );

  const handleDoneKeyDown = useCallback(
    (e: ReactKeyboardEvent<HTMLButtonElement>) => {
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        const total = mode === 'apps' ? filteredApps.length : WIDGET_CATALOG.length;
        if (total > 0) {
          focusListIndex(total - 1);
        }
      }
    },
    [filteredApps.length, focusListIndex, mode]
  );

  const handleHeaderDownKey = useCallback(
    (e: ReactKeyboardEvent<HTMLElement>) => {
      if (e.key === 'ArrowDown') {
        const total = mode === 'apps' ? filteredApps.length : WIDGET_CATALOG.length;
        if (total > 0) {
          e.preventDefault();
          e.stopPropagation();
          focusListIndex(0);
        }
      }
    },
    [filteredApps.length, focusListIndex, mode]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="picker-modal-title"
      data-testid="add-picker-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/68 backdrop-blur-[18px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="marse-modal-enter marse-vision-modal relative w-full max-w-3xl max-h-[86vh] flex flex-col rounded-[26px] overflow-hidden">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent" />
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-white/[0.08] shrink-0">
          <div>
            <h2 id="picker-modal-title" className="font-display text-xl sm:text-2xl font-medium text-white">
              {mode === 'apps' ? 'Pridať obľúbené aplikácie' : 'Spravovať widgety na ploche'}
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400 mt-1">
              {mode === 'apps'
                ? `${allApps.length} aplikácií · ${favoriteAppIds.length} pripnutých na domovskej obrazovke`
                : 'Pridajte alebo odoberte widgety jedným stlačením ovládača.'}
            </p>
          </div>
          <button
            type="button"
            data-tv-id="picker-close-btn"
            onClick={onClose}
            onKeyDown={mode === 'widgets' ? handleHeaderDownKey : undefined}
            aria-label="Zavrieť okno"
            className="tv-focusable p-2.5 rounded-full bg-white/[0.08] text-zinc-300 hover:text-white hover:bg-white/[0.15] border border-white/12 shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {mode === 'apps' ? (
          <>
            {/* Search & Category Filter Toolbar */}
            <div className="px-6 py-3.5 border-b border-white/[0.07] space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10"
                    aria-hidden="true"
                  />
                  <TvTextInput
                    tvId="picker-search-input"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Filtrovať aplikácie..."
                    aria-label="Filtrovať aplikácie"
                    className="tv-focusable w-full pl-10 pr-24 py-2.5 text-sm bg-white/[0.05] border border-white/10 rounded-xl text-white placeholder:text-zinc-500"
                  />
                </div>
                <button
                  type="button"
                  data-tv-id="picker-custom-app-btn"
                  onClick={onOpenCustomApp}
                  className="tv-focusable inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-medium rounded-full bg-white/[0.08] text-zinc-100 hover:bg-white/[0.16] border border-white/12 whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Vlastná</span>
                </button>
              </div>

              <div
                role="tablist"
                aria-label="Kategórie v zozname"
                className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
              >
                {MODAL_CATEGORY_TABS.map((tab) => {
                  const active = category === tab;
                  return (
                    <button
                      key={tab}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-tv-id={`picker-cat-${tab}`}
                      onClick={() => {
                        setCategory(tab);
                        scrollContainerRef.current?.scrollTo({ top: 0 });
                      }}
                      onKeyDown={handleHeaderDownKey}
                      className={`tv-focusable px-4 py-1.5 text-xs font-medium rounded-full whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-white text-zinc-950 font-semibold'
                          : 'bg-white/[0.06] text-zinc-300 hover:bg-white/[0.12] border border-white/[0.09]'
                      }`}
                    >
                      {CATEGORY_LABELS[tab]}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable 2-column TV App List */}
            <div
              ref={scrollContainerRef}
              data-tv-scroll-container="true"
              data-testid="picker-scroll-list"
              className="flex-1 min-h-0 p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 content-start"
            >
              {filteredApps.length === 0 ? (
                <p className="col-span-full text-sm text-zinc-400 py-10 text-center">
                  Nenašli sa žiadne aplikácie pre „{query}“.
                </p>
              ) : (
                filteredApps.map((app, index) => {
                  const pinned = favoriteAppIds.includes(app.id);
                  const cleanSubtitle = getDisplaySubtitle(app.subtitle);
                  return (
                    <button
                      key={app.id}
                      ref={(el) => {
                        itemRefs.current[index] = el;
                      }}
                      type="button"
                      data-tv-id={`picker-app-${app.id}`}
                      data-tv-accent={app.accentHex}
                      onClick={() => onToggleFavoriteApp(app.id)}
                      onKeyDown={(e) => handleListItemKeyDown(index, filteredApps.length, e)}
                      aria-label={
                        pinned
                          ? `Odopnúť ${app.name} z domovskej obrazovky`
                          : `Pripnúť ${app.name} na domovskú obrazovku`
                      }
                      className={`tv-focusable flex items-center justify-between gap-3 p-3.5 rounded-2xl border text-left ${
                        pinned
                          ? 'bg-white/[0.10] border-white/30'
                          : 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="w-11 h-11 rounded-xl border border-white/14 flex items-center justify-center shrink-0 overflow-hidden"
                          style={{ backgroundColor: app.surfaceHex }}
                        >
                          <AppBrandIcon
                            icon={app.icon}
                            accentHex={app.accentHex}
                            iconDataUrl={app.iconDataUrl}
                            size="sm"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{app.name}</p>
                          <p className="text-xs text-zinc-400 truncate">
                            {cleanSubtitle
                              ? `${CATEGORY_LABELS[app.category]} · ${cleanSubtitle}`
                              : CATEGORY_LABELS[app.category]}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                          pinned ? 'text-emerald-300' : 'text-zinc-400'
                        }`}
                      >
                        {pinned ? (
                          <>
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pripnuté</span>
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Pridať</span>
                          </>
                        )}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div
            ref={scrollContainerRef}
            data-tv-scroll-container="true"
            data-testid="picker-scroll-list"
            className="flex-1 min-h-0 p-6 overflow-y-auto space-y-3"
          >
            {WIDGET_CATALOG.map((item, index) => {
              const activeWidget = widgets.find((w) => w.type === item.type);
              const isAdded = Boolean(activeWidget);
              return (
                <div
                  key={item.type}
                  className={`flex items-center justify-between gap-4 p-4 rounded-2xl border ${
                    isAdded
                      ? 'bg-white/[0.08] border-white/25'
                      : 'bg-white/[0.03] border-white/[0.08]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{item.name}</p>
                    <p className="text-xs text-zinc-400 mt-1">{item.description}</p>
                  </div>
                  <button
                    key={item.type}
                    ref={(el) => {
                      itemRefs.current[index] = el;
                    }}
                    type="button"
                    data-tv-id={`picker-widget-${item.type}`}
                    onClick={() => {
                      if (activeWidget) {
                        onRemoveWidget(activeWidget.id);
                      } else {
                        onAddWidget(item.type);
                      }
                    }}
                    onKeyDown={(e) => handleListItemKeyDown(index, WIDGET_CATALOG.length, e)}
                    aria-label={
                      isAdded ? `Odobrať widget ${item.name}` : `Pridať widget ${item.name}`
                    }
                    className={`tv-focusable px-4 py-2 text-xs font-medium rounded-xl whitespace-nowrap shrink-0 ${
                      isAdded
                        ? 'bg-red-500/20 text-red-200 border border-red-400/25 hover:bg-red-500/35'
                        : 'bg-white text-zinc-950 hover:bg-zinc-200'
                    }`}
                  >
                    {isAdded ? 'Odstrániť z plochy' : 'Pridať na plochu'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-4 border-t border-white/[0.08] flex items-center justify-between gap-4 shrink-0">
          <p className="text-xs text-zinc-400">
            Šípky · Listovanie zoznamom · Enter · Pripnúť / Odopnúť · Esc · Zavrieť
          </p>
          <button
            type="button"
            data-tv-id="picker-done-btn"
            onClick={onClose}
            onKeyDown={handleDoneKeyDown}
            className="tv-focusable px-6 py-2.5 text-sm font-semibold rounded-full bg-white text-zinc-950 hover:bg-zinc-200 shrink-0"
          >
            Hotovo
          </button>
        </div>
      </div>
    </div>
  );
}
