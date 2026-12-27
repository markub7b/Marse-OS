import { useMemo, useState } from 'react';
import { Pin, PinOff, Play, Search, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import { filterCatalogApps } from '../logic/launcherState';
import { getDisplaySubtitle } from '../logic/systemTools';
import { AppCategory, AppItem } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';
import { TvTextInput } from './TvTextInput';

interface AllAppsViewProps {
  allApps: AppItem[];
  favoriteAppIds: string[];
  onLaunchApp: (app: AppItem) => void;
  onToggleFavorite: (appId: string) => void;
  onDeleteCustomApp: (appId: string) => void;
  onOpenCustomApp: () => void;
}

const FILTER_TABS: (AppCategory | 'all')[] = ['all', 'video', 'hudba', 'hry', 'nastroje'];

export function AllAppsView({
  allApps,
  favoriteAppIds,
  onLaunchApp,
  onToggleFavorite,
  onDeleteCustomApp,
  onOpenCustomApp,
}: AllAppsViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<AppCategory | 'all'>('all');

  const filtered = useMemo(
    () => filterCatalogApps(allApps, query, category),
    [allApps, query, category]
  );

  return (
    <section aria-labelledby="all-apps-heading" className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1
            id="all-apps-heading"
            className="font-display text-3xl font-medium tracking-tight text-white"
          >
            Všetky aplikácie
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            {allApps.length} nainštalovaných aplikácií · {favoriteAppIds.length} pripnutých na ploche
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search
            className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none z-10"
            aria-hidden="true"
          />
          <TvTextInput
            tvId="all-apps-search-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Hľadať aplikáciu..."
            aria-label="Hľadať aplikáciu"
            className="tv-focusable w-full pl-10 pr-20 py-2.5 text-sm bg-zinc-950/75 border border-white/12 rounded-xl text-white placeholder:text-zinc-500"
          />
        </div>
      </div>

      {/* Interactive category filter controls */}
      <div
        role="tablist"
        aria-label="Kategórie aplikácií"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        {FILTER_TABS.map((tab) => {
          const active = category === tab;
          return (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={active}
              data-tv-id={`filter-${tab}`}
              onClick={() => setCategory(tab)}
              className={`tv-focusable px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white text-zinc-950'
                  : 'bg-white/[0.05] text-zinc-300 hover:bg-white/[0.11] border border-white/[0.08]'
              }`}
            >
              {CATEGORY_LABELS[tab]}
            </button>
          );
        })}
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 rounded-2xl bg-zinc-950/65 border border-white/10 text-center space-y-3">
          <p className="text-base font-medium text-zinc-200">
            Žiadna aplikácia nezodpovedá vášmu filtru
          </p>
          <p className="text-xs text-zinc-400">
            Skúste upraviť hľadaný výraz alebo pridajte vlastný odkaz na aplikáciu.
          </p>
          <div className="pt-2 flex items-center justify-center gap-2.5">
            <button
              type="button"
              data-tv-id="apps-clear-filter"
              onClick={() => {
                setQuery('');
                setCategory('all');
              }}
              className="tv-focusable px-4 py-2 text-xs font-medium rounded-lg bg-white/[0.08] text-zinc-100 hover:bg-white/[0.16]"
            >
              Zrušiť filter
            </button>
            <button
              type="button"
              data-tv-id="apps-empty-custom"
              onClick={onOpenCustomApp}
              className="tv-focusable px-4 py-2 text-xs font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200"
            >
              Pridať vlastnú aplikáciu
            </button>
          </div>
        </div>
      ) : (
        <div
          data-testid="all-apps-grid"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {filtered.map((app) => {
            const pinned = favoriteAppIds.includes(app.id);
            const cleanSubtitle = getDisplaySubtitle(app.subtitle);
            return (
              <article
                key={app.id}
                data-testid={`catalog-app-${app.id}`}
                className="marse-glass rounded-3xl p-4 border border-white/[0.10] flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className="w-13 h-13 rounded-2xl border border-white/14 flex items-center justify-center shrink-0 overflow-hidden shadow-md"
                      style={{ backgroundColor: app.surfaceHex }}
                    >
                      <AppBrandIcon
                        icon={app.icon}
                        accentHex={app.accentHex}
                        iconDataUrl={app.iconDataUrl}
                        size="md"
                      />
                    </div>
                    <div className="min-w-0">
                      <h2 className="font-display text-base font-medium text-white truncate">
                        {app.name}
                      </h2>
                      <p className="text-xs text-zinc-400 truncate mt-0.5">
                        {cleanSubtitle
                          ? `${CATEGORY_LABELS[app.category]} · ${cleanSubtitle}`
                          : CATEGORY_LABELS[app.category]}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-3 border-t border-white/[0.07]">
                  <button
                    type="button"
                    data-tv-id={`launch-${app.id}`}
                    onClick={() => onLaunchApp(app)}
                    aria-label={`Spustiť ${app.name}`}
                    className="tv-focusable flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg bg-white/[0.09] text-white hover:bg-white/[0.17] whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Spustiť</span>
                  </button>
                  <button
                    type="button"
                    data-tv-id={`pin-${app.id}`}
                    onClick={() => onToggleFavorite(app.id)}
                    aria-label={
                      pinned
                        ? `Odopnúť ${app.name} z plochy`
                        : `Pripnúť ${app.name} na plochu`
                    }
                    className={`tv-focusable inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 border ${
                      pinned
                        ? 'bg-white/[0.14] text-white border-white/25 hover:bg-white/[0.22]'
                        : 'bg-transparent text-zinc-400 border-white/[0.09] hover:text-zinc-100 hover:bg-white/[0.08]'
                    }`}
                  >
                    {pinned ? (
                      <>
                        <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pripnuté</span>
                      </>
                    ) : (
                      <>
                        <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pripnúť</span>
                      </>
                    )}
                  </button>
                  {app.isCustom && (
                    <button
                      type="button"
                      data-tv-id={`delete-custom-${app.id}`}
                      onClick={() => onDeleteCustomApp(app.id)}
                      aria-label={`Vymazať vlastnú aplikáciu ${app.name}`}
                      className="tv-focusable p-2 rounded-lg bg-red-500/15 text-red-300 hover:bg-red-500/30 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
