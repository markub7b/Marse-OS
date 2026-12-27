import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Plus, Search, Star, Trash2, X } from 'lucide-react';
import { getDisplaySubtitle } from '../../logic/systemTools';
import { AppItem } from '../../types/launcher';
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
  const [activeLetter, setActiveLetter] = useState<string | null>(null);
  const sectionRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...allApps].sort((a, b) => a.name.localeCompare(b.name, 'sk'));
    if (!q) return sorted;
    return sorted.filter(
      (app) =>
        app.name.toLowerCase().includes(q) ||
        app.subtitle.toLowerCase().includes(q) ||
        app.packageId.toLowerCase().includes(q)
    );
  }, [allApps, query]);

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
      className="marse-view-enter relative flex-1 flex flex-col max-w-2xl mx-auto w-full px-4 pt-safe-header pb-safe-page"
    >
      {/* Top Drawer Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <button
          type="button"
          onClick={onClose}
          aria-label="Späť na plochu telefónu"
          className="min-h-[42px] min-w-[42px] -ml-1 inline-flex items-center justify-center rounded-full bg-white/[0.06] border border-white/[0.10] text-zinc-200 hover:bg-white/[0.12] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
        </button>

        <div className="flex-1 min-w-0">
          <h1 className="font-display text-2xl font-medium tracking-[-0.02em] text-white truncate">
            Aplikácie
          </h1>
          <p className="text-xs text-zinc-400 tabular-nums">
            {filteredApps.length} aplikácií · hviezdičkou pripnete na plochu
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenCustomApp}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 rounded-full bg-white/[0.08] border border-white/[0.13] text-zinc-100 hover:bg-white/[0.15] text-xs font-medium whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Vlastná</span>
        </button>
      </div>

      {/* Instant Drawer Search */}
      <div className="relative mb-5">
        <Search
          className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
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
          className="marse-surface w-full min-h-[46px] pl-10 pr-10 py-2.5 rounded-full text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Vymazať vyhľadávanie"
            className="min-h-[40px] min-w-[40px] absolute right-1 top-1/2 -translate-y-1/2 inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Grouped A–Z App List + Right Edge Scrubber */}
      <div className="relative flex gap-2 flex-1">
        <div className="flex-1 min-w-0 space-y-5 pr-10">
          {grouped.length === 0 ? (
            <div className="marse-surface py-12 px-6 text-center rounded-2xl">
              <p className="text-sm font-medium text-zinc-200">
                Nenašli sa žiadne aplikácie pre „{query}“.
              </p>
              <button
                type="button"
                onClick={() => setQuery('')}
                className="mt-3 px-4 py-2 min-h-[44px] rounded-xl bg-white/[0.08] text-xs font-medium text-white hover:bg-white/[0.14]"
              >
                Zobraziť všetky aplikácie
              </button>
            </div>
          ) : (
            grouped.map(([letter, apps]) => (
              <div
                key={letter}
                ref={(el) => {
                  sectionRefs.current[letter] = el;
                }}
                className="scroll-mt-4"
              >
                <h2 className="font-display text-xs font-semibold text-zinc-400 px-2 pb-1.5 border-b border-white/[0.08]">
                  {letter}
                </h2>
                <div className="divide-y divide-white/[0.05]">
                  {apps.map((app) => {
                    const isPinned = favoriteSet.has(app.id);
                    const cleanSubtitle = getDisplaySubtitle(app.subtitle);
                    return (
                      <div
                        key={app.id}
                        className="flex items-center gap-2 py-1.5"
                      >
                        <button
                          type="button"
                          onClick={() => onLaunchApp(app)}
                          className={`flex-1 min-w-0 flex items-center gap-3.5 px-2 rounded-2xl hover:bg-white/[0.06] active:scale-[0.99] transition-all text-left ${
                            seniorMode ? 'min-h-[64px] py-2' : 'min-h-[54px] py-1.5'
                          }`}
                        >
                          <span
                            className={`rounded-2xl flex items-center justify-center shrink-0 border border-white/14 overflow-hidden ${
                              seniorMode ? 'w-12 h-12' : 'w-10 h-10'
                            }`}
                            style={{ backgroundColor: app.surfaceHex }}
                          >
                            <AppBrandIcon
                              icon={app.icon}
                              accentHex={app.accentHex}
                              iconDataUrl={app.iconDataUrl}
                              size={seniorMode ? 'md' : 'sm'}
                            />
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
                            className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-zinc-500 hover:text-red-300 hover:bg-red-500/10 shrink-0"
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
                          className={`min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl transition-colors shrink-0 ${
                            isPinned
                              ? 'text-amber-300 bg-amber-400/12'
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
            ))
          )}
        </div>

        {/* Interactive A–Z Quick-Jump Rail */}
        {letters.length > 1 && (
          <nav
            aria-label="Abecedný register aplikácií"
            className="marse-floating-nav fixed right-2 top-1/2 -translate-y-1/2 z-20 flex flex-col items-center py-2 px-1 rounded-full backdrop-blur-xl"
          >
            {letters.map((letter) => (
              <button
                key={letter}
                type="button"
                onClick={() => jumpToLetter(letter)}
                aria-label={`Prejsť na písmeno ${letter}`}
                className={`w-7 h-6 flex items-center justify-center rounded-full text-[11px] font-semibold transition-colors ${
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
