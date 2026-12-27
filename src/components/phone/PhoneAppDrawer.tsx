import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Briefcase, Grid2x2, List, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { getDisplaySubtitle } from '../../logic/systemTools';
import { AppCategory, AppItem } from '../../types/launcher';
import { AppBrandIcon } from '../AppBrandIcon';

interface PhoneAppDrawerProps {
  allApps: AppItem[];
  favoriteAppIds: string[];
  seniorMode: boolean;
  onLaunchApp: (app: AppItem) => void;
  onToggleFavorite: (appId: string) => void;
  onDeleteCustomApp: (appId: string) => void;
  onOpenCustomApp: () => void;
  onClose: () => void;
}

const CATEGORY_TABS: { id: AppCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'Všetky' },
  { id: 'video', label: 'Video' },
  { id: 'hudba', label: 'Hudba' },
  { id: 'hry', label: 'Hry' },
  { id: 'nastroje', label: 'Nástroje' },
];

function getLetterBucket(name: string): string {
  const first = name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .charAt(0)
    .toUpperCase();
  return /[A-Z]/.test(first) ? first : '#';
}

export function PhoneAppDrawer({
  allApps,
  favoriteAppIds,
  seniorMode,
  onLaunchApp,
  onToggleFavorite,
  onDeleteCustomApp,
  onOpenCustomApp,
  onClose,
}: PhoneAppDrawerProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<AppCategory | 'all' | 'work'>('all');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('grid');
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const workAppsCount = useMemo(
    () => allApps.filter((app) => app.isWorkProfile).length,
    [allApps]
  );

  const visibleTabs = useMemo(() => {
    const tabs: { id: AppCategory | 'all' | 'work'; label: string }[] = [...CATEGORY_TABS];
    if (workAppsCount > 0) {
      tabs.push({ id: 'work', label: `Pracovné (${workAppsCount})` });
    }
    return tabs;
  }, [workAppsCount]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...allApps].sort((a, b) => a.name.localeCompare(b.name, 'sk'));
    return sorted.filter((app) => {
      if (category === 'work') {
        if (!app.isWorkProfile) return false;
      } else if (category !== 'all' && app.category !== category) {
        return false;
      }
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.subtitle.toLowerCase().includes(q) ||
        app.packageId.toLowerCase().includes(q)
      );
    });
  }, [allApps, category, query]);

  const grouped = useMemo(() => {
    const map = new Map<string, AppItem[]>();
    for (const app of filteredApps) {
      const bucket = getLetterBucket(app.name);
      const list = map.get(bucket) ?? [];
      list.push(app);
      map.set(bucket, list);
    }
    return Array.from(map.entries()).sort(([a], [b]) => {
      if (a === '#') return 1;
      if (b === '#') return -1;
      return a.localeCompare(b);
    });
  }, [filteredApps]);

  const letters = useMemo(() => grouped.map(([letter]) => letter), [grouped]);
  const favoriteSet = useMemo(() => new Set(favoriteAppIds), [favoriteAppIds]);

  const jumpToLetter = (letter: string) => {
    setActiveLetter(letter);
    const el = sectionRefs.current[letter];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section
      aria-label="Všetky aplikácie v telefóne"
      className="marse-view-enter relative flex-1 flex flex-col max-w-xl mx-auto w-full px-4 pt-safe-header pb-safe-page"
    >
      {/* Top Drawer Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Späť na plochu telefónu"
          className="marse-surface min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-full text-zinc-100 active:scale-95 transition-transform shrink-0"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex-1 min-w-0">
          <h1 className="font-display text-2xl font-medium tracking-[-0.025em] text-white truncate">
            Aplikácie
          </h1>
          <p className="text-[11.5px] text-zinc-400 tabular-nums">
            {filteredApps.length} aplikácií · {favoriteAppIds.length} pripnutých
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))}
            aria-label={viewMode === 'grid' ? 'Prepnúť na zoznam' : 'Prepnúť na mriežku'}
            className="marse-surface min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-zinc-200 active:scale-95 transition-transform"
          >
            {viewMode === 'grid' ? (
              <List className="w-4 h-4" aria-hidden="true" />
            ) : (
              <Grid2x2 className="w-4 h-4" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCustomApp}
            className="marse-surface min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-full text-zinc-100 active:scale-95 transition-transform text-xs font-medium whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Vlastná</span>
          </button>
        </div>
      </div>

      {/* Liquid Glass Search Bar */}
      <div className="relative mb-3">
        <Search
          className="w-4 h-4 text-zinc-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && filteredApps.length > 0) {
              e.preventDefault();
              onLaunchApp(filteredApps[0]);
            }
          }}
          aria-label="Vyhľadať aplikáciu v telefóne"
          placeholder="Hľadať aplikáciu..."
          className="marse-surface w-full min-h-[48px] pl-11 pr-10 py-2.5 rounded-full text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Vymazať vyhľadávanie"
            className="min-h-[40px] min-w-[40px] absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-full text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Clean Single-Row Category Filter Strip */}
      <div
        role="tablist"
        aria-label="Filter kategórií aplikácií"
        className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-3 no-scrollbar"
      >
        {visibleTabs.map((tab) => {
          const active = category === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setCategory(tab.id)}
              className={`min-h-[34px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all active:scale-95 ${
                active
                  ? 'bg-white text-zinc-950 font-semibold'
                  : 'bg-white/[0.06] border border-white/[0.09] text-zinc-300 hover:bg-white/[0.11]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Content Area: Grid or Grouped A–Z List */}
      <div className="relative flex gap-2 flex-1">
        <div className={`flex-1 min-w-0 ${viewMode === 'list' && letters.length > 1 ? 'pr-9' : ''}`}>
          {filteredApps.length === 0 ? (
            <div className="marse-surface py-12 px-6 text-center rounded-[26px]">
              <p className="text-sm font-medium text-zinc-100">
                Nenašli sa žiadne aplikácie{query ? ` pre „${query}“` : ''}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setCategory('all');
                }}
                className="mt-4 px-4 py-2 min-h-[42px] rounded-full bg-white text-zinc-950 text-xs font-semibold active:scale-95 transition-transform"
              >
                Zobraziť všetky aplikácie
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            <div
              className={`grid gap-x-2 gap-y-5 pt-1 ${
                seniorMode ? 'grid-cols-3' : 'grid-cols-4'
              }`}
            >
              {filteredApps.map((app) => {
                const isPinned = favoriteSet.has(app.id);
                return (
                  <div key={app.id} className="relative flex flex-col items-center">
                    <button
                      type="button"
                      onClick={() => onLaunchApp(app)}
                      aria-label={`Spustiť ${app.name}${app.isWorkProfile ? ' (pracovný profil)' : ''}`}
                      className="w-full flex flex-col items-center gap-1.5 active:scale-[0.92] transition-transform"
                    >
                      <span className="relative">
                        <span
                          className={`relative rounded-[18px] flex items-center justify-center border border-white/[0.18] overflow-hidden ${
                            seniorMode ? 'w-[62px] h-[62px]' : 'w-[56px] h-[56px]'
                          } ${app.isPaused ? 'opacity-55 grayscale' : ''}`}
                          style={{
                            background: `linear-gradient(160deg, ${app.surfaceHex}F0 0%, #0b0e15 100%)`,
                          }}
                        >
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent"
                          />
                          <AppBrandIcon
                            icon={app.icon}
                            accentHex={app.accentHex}
                            iconDataUrl={app.iconDataUrl}
                            size={seniorMode ? 'md' : 'md'}
                          />
                        </span>
                        {app.isWorkProfile && (
                          <span
                            aria-hidden="true"
                            title={app.isPaused ? 'Pracovný profil (pozastavený)' : 'Pracovný profil'}
                            className={`absolute -bottom-1 -right-1 w-5 h-5 rounded-full inline-flex items-center justify-center border border-[#0b0e15] ${
                              app.isPaused
                                ? 'bg-zinc-600 text-zinc-200'
                                : 'bg-sky-500 text-white'
                            }`}
                          >
                            <Briefcase className="w-2.5 h-2.5" />
                          </span>
                        )}
                      </span>
                      <span
                        className={`w-full text-center font-medium leading-tight truncate px-0.5 ${
                          app.isPaused ? 'text-zinc-400' : 'text-zinc-100'
                        } ${seniorMode ? 'text-xs' : 'text-[11px]'}`}
                      >
                        {app.name}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={isPinned}
                      aria-label={
                        isPinned
                          ? `Odopnúť ${app.name} z plochy`
                          : `Pripnúť ${app.name} na plochu`
                      }
                      onClick={() => onToggleFavorite(app.id)}
                      className={`absolute -top-1 right-1 w-6 h-6 rounded-full inline-flex items-center justify-center border transition-all active:scale-90 ${
                        isPinned
                          ? 'bg-amber-300 border-amber-200 text-zinc-950'
                          : 'bg-[#0b0e15]/85 border-white/18 text-zinc-400'
                      }`}
                    >
                      <Star
                        className="w-3 h-3"
                        fill={isPinned ? 'currentColor' : 'none'}
                        aria-hidden="true"
                      />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-5">
              {grouped.map(([letter, apps]) => (
                <div
                  key={letter}
                  ref={(el) => {
                    sectionRefs.current[letter] = el;
                  }}
                  className="scroll-mt-4"
                >
                  <h2 className="font-display text-xs font-semibold text-zinc-400 px-2 pb-1.5">
                    {letter}
                  </h2>
                  <div className="marse-surface rounded-[22px] divide-y divide-white/[0.06] overflow-hidden">
                    {apps.map((app) => {
                      const isPinned = favoriteSet.has(app.id);
                      const cleanSubtitle = getDisplaySubtitle(app.subtitle);
                      return (
                        <div key={app.id} className="flex items-center gap-1.5 px-2 py-1">
                          <button
                            type="button"
                            onClick={() => onLaunchApp(app)}
                            className={`flex-1 min-w-0 flex items-center gap-3 px-1.5 rounded-2xl hover:bg-white/[0.05] active:scale-[0.985] transition-all text-left ${
                              seniorMode ? 'min-h-[62px] py-2' : 'min-h-[54px] py-1.5'
                            }`}
                          >
                            <span className="relative shrink-0">
                              <span
                                className={`rounded-[14px] flex items-center justify-center border border-white/16 overflow-hidden ${
                                  seniorMode ? 'w-11 h-11' : 'w-10 h-10'
                                } ${app.isPaused ? 'opacity-55 grayscale' : ''}`}
                                style={{ backgroundColor: app.surfaceHex }}
                              >
                                <AppBrandIcon
                                  icon={app.icon}
                                  accentHex={app.accentHex}
                                  iconDataUrl={app.iconDataUrl}
                                  size={seniorMode ? 'md' : 'sm'}
                                />
                              </span>
                              {app.isWorkProfile && (
                                <span
                                  aria-hidden="true"
                                  className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center border border-[#0b0e15] ${
                                    app.isPaused
                                      ? 'bg-zinc-600 text-zinc-200'
                                      : 'bg-sky-500 text-white'
                                  }`}
                                >
                                  <Briefcase className="w-2.5 h-2.5" />
                                </span>
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block font-medium text-zinc-100 truncate ${
                                  seniorMode ? 'text-base' : 'text-sm'
                                }`}
                              >
                                {app.name}
                              </span>
                              {cleanSubtitle && (
                                <span className="block text-xs text-zinc-400 truncate">
                                  {cleanSubtitle}
                                </span>
                              )}
                            </span>
                          </button>

                          {app.isCustom && (
                            <button
                              type="button"
                              onClick={() => onDeleteCustomApp(app.id)}
                              aria-label={`Odstrániť vlastnú aplikáciu ${app.name}`}
                              className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-full text-zinc-500 hover:text-red-300 hover:bg-red-500/10 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden="true" />
                            </button>
                          )}

                          <button
                            type="button"
                            aria-pressed={isPinned}
                            aria-label={
                              isPinned
                                ? `Odopnúť ${app.name} z plochy`
                                : `Pripnúť ${app.name} na plochu`
                            }
                            onClick={() => onToggleFavorite(app.id)}
                            className={`min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-full transition-colors shrink-0 ${
                              isPinned
                                ? 'text-amber-300 bg-amber-400/14'
                                : 'text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.06]'
                            }`}
                          >
                            <Star
                              className="w-4 h-4"
                              fill={isPinned ? 'currentColor' : 'none'}
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Sleek A–Z Quick-Jump Rail (list mode only) */}
        {viewMode === 'list' && letters.length > 1 && (
          <nav
            aria-label="Abecedný register aplikácií"
            className="marse-floating-nav fixed right-2 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center py-2 px-0.5 rounded-full"
          >
            {letters.map((letter) => (
              <button
                key={letter}
                type="button"
                onClick={() => jumpToLetter(letter)}
                aria-label={`Prejsť na písmeno ${letter}`}
                className={`w-6 h-5 flex items-center justify-center rounded-full text-[10px] font-semibold transition-colors ${
                  activeLetter === letter
                    ? 'bg-white text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {letter}
              </button>
            ))}
          </nav>
        )}
      </div>
    </section>
  );
}
