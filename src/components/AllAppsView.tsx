import { useMemo, useState } from 'react';
import { ArrowDownAZ, Clock, Eye, EyeOff, Pin, PinOff, Play, Search, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import { getIconShapeRadiusClass } from '../logic/backup';
import { rankAppsByFrecency } from '../logic/frecency';
import { filterCatalogApps } from '../logic/launcherState';
import { getDisplaySubtitle } from '../logic/systemTools';
import { AppCategory, AppItem, IconShape } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';
import { PinLockModal } from './PinLockModal';
import { TvTextInput } from './TvTextInput';

interface AllAppsViewProps {
  onPrioritize: (app: AppItem) => void;
  allApps: AppItem[];
  favoriteAppIds: string[];
  hiddenAppIds?: string[];
  launchHistory?: Record<string, number[]>;
  privacyPin?: string;
  iconShape?: IconShape;
  onLaunchApp: (app: AppItem) => void;
  onToggleFavorite: (appId: string) => void;
  onToggleHiddenApp?: (appId: string) => void;
  onDeleteCustomApp: (appId: string) => void;
  onOpenCustomApp: () => void;
}

const FILTER_TABS: (AppCategory | 'all')[] = ['all', 'video', 'hudba', 'hry', 'nastroje'];

export function AllAppsView({
  allApps, onPrioritize,
  favoriteAppIds,
  hiddenAppIds = [],
  launchHistory,
  privacyPin = '',
  iconShape = 'squircle',
  onLaunchApp,
  onToggleFavorite,
  onToggleHiddenApp,
  onDeleteCustomApp,
  onOpenCustomApp,
}: AllAppsViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<AppCategory | 'all' | 'hidden' | 'pinned'>('all');
  const [sortMode, setSortMode] = useState<'alpha' | 'smart'>('alpha');
  const [pinPromptOpen, setPinPromptOpen] = useState(false);

  const hiddenSet = useMemo(() => new Set(hiddenAppIds), [hiddenAppIds]);
  const hiddenAppsCount = useMemo(
    () => allApps.filter((app) => hiddenSet.has(app.id)).length,
    [allApps, hiddenSet]
  );

  const homeApps = useMemo(() => {
    const byId = new Map(allApps.map(app => [app.id, app]));
    return favoriteAppIds.filter(id => !hiddenSet.has(id)).map(id => byId.get(id))
      .filter((app): app is AppItem => Boolean(app));
  }, [allApps, favoriteAppIds, hiddenSet]);

  const filtered = useMemo(() => {
    if (category === 'pinned') {
      return filterCatalogApps(homeApps, query, 'all');
    }
    const base =
      category === 'hidden'
        ? filterCatalogApps(allApps.filter((app) => hiddenSet.has(app.id)), query, 'all')
        : filterCatalogApps(allApps.filter((app) => !hiddenSet.has(app.id)), query, category);
    if (sortMode === 'smart') {
      return rankAppsByFrecency(base, launchHistory);
    }
    return [...base].sort((a, b) => a.name.localeCompare(b.name, 'sk'));
  }, [allApps, homeApps, hiddenSet, launchHistory, query, category, sortMode]);

  const iconRadiusClass = getIconShapeRadiusClass(iconShape, 'sm');

  return (
    <section aria-labelledby="all-apps-heading" className="nova-library space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <h1
            id="all-apps-heading"
            className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white"
          >
            Všetky aplikácie
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5 tabular-nums">
            {allApps.length} nainštalovaných · {homeApps.length} pripnutých na ploche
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
            className="tv-focusable w-full pl-10 pr-20 py-2.5 text-sm bg-white/[0.04] border border-white/[0.10] rounded-lg text-white placeholder:text-zinc-500"
          />
        </div>
      </div>

      {/* Interactive category filter controls */}
      <div
        role="tablist"
        aria-label="Kategórie aplikácií"
        className="flex items-center gap-1.5 overflow-x-auto pb-1"
      >
        <button role="tab" data-tv-id="filter-pinned" aria-selected={category === 'pinned'}
          className="tv-focusable library-pinned" onClick={() => setCategory('pinned')}>
          <Pin size={16}/> Na ploche
        </button>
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
              className={`tv-focusable px-4 py-2 text-xs font-medium rounded-full whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-white text-zinc-950 font-semibold'
                  : 'bg-white/[0.05] text-zinc-300 hover:text-white hover:bg-white/[0.11] border border-white/[0.08]'
              }`}
            >
              {CATEGORY_LABELS[tab]}
            </button>
          );
        })}

        {hiddenAppsCount > 0 && (
          <button
            type="button"
            role="tab"
            aria-selected={category === 'hidden'}
            data-tv-id="filter-hidden"
            onClick={() => {
              if (category !== 'hidden' && privacyPin.length === 4) {
                setPinPromptOpen(true);
                return;
              }
              setCategory('hidden');
            }}
            className={`tv-focusable inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full whitespace-nowrap shrink-0 transition-colors ${
              category === 'hidden'
                ? 'bg-white text-zinc-950 font-semibold'
                : 'bg-white/[0.05] text-zinc-300 hover:text-white hover:bg-white/[0.11] border border-white/[0.08]'
            }`}
          >
            <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Skryté ({hiddenAppsCount})</span>
          </button>
        )}

        <button
          type="button"
          data-tv-id="apps-sort-toggle"
          disabled={category === 'pinned'}
          style={category === 'pinned' ? {display:'none'} : undefined}
          onClick={() => setSortMode((prev) => (prev === 'alpha' ? 'smart' : 'alpha'))}
          aria-pressed={sortMode === 'smart'}
          className={`tv-focusable ml-auto inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-full whitespace-nowrap shrink-0 transition-colors border ${
            sortMode === 'smart'
              ? 'bg-white/[0.16] text-white border-white/30'
              : 'bg-white/[0.04] text-zinc-300 border-white/[0.08] hover:text-white hover:bg-white/[0.10]'
          }`}
        >
          {sortMode === 'smart' ? (
            <>
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Podľa zvyku</span>
            </>
          ) : (
            <>
              <ArrowDownAZ className="w-3.5 h-3.5" aria-hidden="true" />
              <span>A–Z</span>
            </>
          )}
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="marse-surface p-10 rounded-2xl text-center space-y-3">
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
              className="tv-focusable px-4 py-2 text-xs font-semibold rounded-lg bg-white text-zinc-950 hover:bg-zinc-200"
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
            const position = category === 'pinned' ? homeApps.indexOf(app) + 1 : 0;
            const cleanSubtitle = getDisplaySubtitle(app.subtitle);
            return (
              <article
                key={app.id}
                data-testid={`catalog-app-${app.id}`}
                className="marse-surface nova-library-card relative overflow-hidden rounded-2xl p-4 flex flex-col justify-between gap-3"
              >
                <span aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-12 h-12 ${iconRadiusClass} border border-white/[0.14] flex items-center justify-center shrink-0 overflow-hidden`}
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
                      <h2 className="font-display text-[17px] font-medium tracking-[-0.015em] text-white truncate">
                        {position > 0 && position <= 9 && <span className="library-number">{position}</span>}{app.name}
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
                    className="tv-focusable flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3.5 text-xs font-semibold rounded-full bg-white/[0.10] text-white hover:bg-white/[0.18] whitespace-nowrap"
                  >
                    <Play className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Spustiť</span>
                  </button>
                  <button
                    type="button"
                    data-tv-id={`pin-${app.id}`}
                    onClick={() => {
                      onToggleFavorite(app.id);
                      if (category === 'pinned') document.querySelector<HTMLElement>('[data-tv-id="filter-pinned"]')?.focus();
                    }}
                    aria-label={
                      pinned
                        ? `Odopnúť ${app.name} z plochy`
                        : `Pripnúť ${app.name} na plochu`
                    }
                    className={`tv-focusable inline-flex items-center justify-center gap-1.5 py-2 px-3.5 text-xs font-medium rounded-full whitespace-nowrap shrink-0 border ${
                      pinned
                        ? 'bg-white text-zinc-950 border-white font-semibold hover:bg-zinc-200'
                        : 'bg-white/[0.04] text-zinc-300 border-white/[0.12] hover:text-white hover:bg-white/[0.09]'
                    }`}
                  >
                    {pinned ? (
                      <>
                        <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Odopnúť</span>
                      </>
                    ) : (
                      <>
                        <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Pripnúť</span>
                      </>
                    )}
                  </button>
                  {position > 1 && <button className="tv-focusable first-slot"
                    data-tv-id={'first-' + app.id} aria-label={'Presunúť na prvé miesto: ' + app.name}
                    onClick={() => onPrioritize(app)}>Na prvé miesto</button>}
                  {category !== 'pinned' && onToggleHiddenApp && (
                    <button
                      type="button"
                      data-tv-id={`hide-app-${app.id}`}
                      onClick={() => onToggleHiddenApp(app.id)}
                      aria-label={
                        hiddenSet.has(app.id)
                          ? `Zobraziť aplikáciu ${app.name}`
                          : `Skryť aplikáciu ${app.name}`
                      }
                      title={hiddenSet.has(app.id) ? 'Zobraziť' : 'Skryť'}
                      className="tv-focusable p-2 rounded-full bg-white/[0.05] text-zinc-400 hover:text-white hover:bg-white/[0.12] shrink-0"
                    >
                      {hiddenSet.has(app.id) ? (
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                  {app.isCustom && (
                    <button
                      type="button"
                      data-tv-id={`delete-custom-${app.id}`}
                      onClick={() => onDeleteCustomApp(app.id)}
                      aria-label={`Vymazať vlastnú aplikáciu ${app.name}`}
                      className="tv-focusable p-2 rounded-full bg-red-500/15 text-red-300 hover:bg-red-500/30 shrink-0"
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

      {pinPromptOpen && (
        <PinLockModal
          title="Odomknúť skryté aplikácie"
          subtitle="Zadajte váš 4-miestny PIN kód."
          expectedPin={privacyPin}
          onSuccess={() => {
            setPinPromptOpen(false);
            setCategory('hidden');
          }}
          onCancel={() => setPinPromptOpen(false)}
        />
      )}
    </section>
  );
}
