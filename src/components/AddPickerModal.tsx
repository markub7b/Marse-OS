import { useMemo, useState } from 'react';
import { Check, Plus, Search, X } from 'lucide-react';
import { CATEGORY_LABELS, WIDGET_CATALOG } from '../data/catalog';
import { filterCatalogApps } from '../logic/launcherState';
import { AppItem, WidgetInstance, WidgetType } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';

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

  const filteredApps = useMemo(
    () => filterCatalogApps(allApps, query, 'all'),
    [allApps, query]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="picker-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl max-h-[82vh] flex flex-col rounded-2xl bg-[#111318] border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-white/[0.08]">
          <div>
            <h2 id="picker-modal-title" className="font-display text-xl font-medium text-white">
              {mode === 'apps' ? 'Pridať obľúbené aplikácie' : 'Spravovať widgety na ploche'}
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              {mode === 'apps'
                ? 'Vyberte aplikácie, ktoré chcete mať pripnuté priamo na domovskej obrazovke.'
                : 'Pridajte alebo odoberte widgety z hornej časti domovskej obrazovky.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Zavrieť okno"
            className="tv-focusable p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {mode === 'apps' ? (
          <>
            <div className="px-6 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search
                  className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filtrovať aplikácie..."
                  aria-label="Filtrovať aplikácie"
                  className="w-full pl-9 pr-3 py-2 text-sm bg-white/[0.05] border border-white/10 rounded-lg text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
                />
              </div>
              <button
                type="button"
                onClick={onOpenCustomApp}
                className="tv-focusable inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-white/[0.08] text-zinc-100 hover:bg-white/[0.15] border border-white/10 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Vlastná</span>
              </button>
            </div>

            <div className="p-6 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredApps.length === 0 ? (
                <p className="col-span-full text-sm text-zinc-400 py-8 text-center">
                  Nenašli sa žiadne aplikácie pre „{query}“.
                </p>
              ) : (
                filteredApps.map((app) => {
                  const pinned = favoriteAppIds.includes(app.id);
                  return (
                    <button
                      key={app.id}
                      type="button"
                      onClick={() => onToggleFavoriteApp(app.id)}
                      aria-label={
                        pinned
                          ? `Odopnúť ${app.name} z domovskej obrazovky`
                          : `Pripnúť ${app.name} na domovskú obrazovku`
                      }
                      className={`tv-focusable flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left ${
                        pinned
                          ? 'bg-white/[0.09] border-white/30'
                          : 'bg-white/[0.03] border-white/[0.08] hover:bg-white/[0.06]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-lg bg-white/[0.06] flex items-center justify-center shrink-0">
                          <AppBrandIcon icon={app.icon} accentHex={app.accentHex} size="sm" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{app.name}</p>
                          <p className="text-xs text-zinc-400 truncate">
                            {CATEGORY_LABELS[app.category]} · {app.subtitle}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                          pinned ? 'text-white' : 'text-zinc-400'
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
          <div className="p-6 overflow-y-auto space-y-3">
            {WIDGET_CATALOG.map((item) => {
              const activeWidget = widgets.find((w) => w.type === item.type);
              const isAdded = Boolean(activeWidget);
              return (
                <div
                  key={item.type}
                  className={`flex items-center justify-between gap-4 p-4 rounded-xl border ${
                    isAdded
                      ? 'bg-white/[0.07] border-white/25'
                      : 'bg-white/[0.03] border-white/[0.08]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white">{item.name}</p>
                    <p className="text-xs text-zinc-400 mt-1">{item.description}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeWidget) {
                        onRemoveWidget(activeWidget.id);
                      } else {
                        onAddWidget(item.type);
                      }
                    }}
                    aria-label={
                      isAdded ? `Odobrať widget ${item.name}` : `Pridať widget ${item.name}`
                    }
                    className={`tv-focusable px-3.5 py-2 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 ${
                      isAdded
                        ? 'bg-white/[0.1] text-zinc-100 hover:bg-red-500/25 hover:text-red-200'
                        : 'bg-white text-zinc-950 hover:bg-zinc-200'
                    }`}
                  >
                    {isAdded ? 'Odobrať' : 'Pridať na plochu'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        <div className="px-6 py-4 border-t border-white/[0.08] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="tv-focusable px-4 py-2 text-sm font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200"
          >
            Hotovo
          </button>
        </div>
      </div>
    </div>
  );
}
