import { memo } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import { AppItem, TileSize } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';

interface FavoriteAppsGridProps {
  apps: AppItem[];
  tileSize: TileSize;
  editMode: boolean;
  seniorMode: boolean;
  highContrast: boolean;
  onLaunchApp: (app: AppItem) => void;
  onOpenAddApp: () => void;
  onMoveApp: (appId: string, dir: 'left' | 'right') => void;
  onRemoveApp: (appId: string) => void;
}

export const FavoriteAppsGrid = memo(function FavoriteAppsGrid({
  apps,
  tileSize,
  editMode,
  seniorMode,
  highContrast,
  onLaunchApp,
  onOpenAddApp,
  onMoveApp,
  onRemoveApp,
}: FavoriteAppsGridProps) {
  const effectiveTileSize = seniorMode ? 'large' : tileSize;

  const gridColsClass =
    effectiveTileSize === 'compact'
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4'
      : effectiveTileSize === 'large'
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5'
        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4';

  const cardHeightClass =
    effectiveTileSize === 'compact'
      ? 'min-h-[116px] p-4'
      : effectiveTileSize === 'large'
        ? 'min-h-[164px] p-6'
        : 'min-h-[132px] p-5';

  return (
    <section aria-labelledby="favorites-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <h2 id="favorites-heading" className="font-display text-lg font-medium text-zinc-100">
            Obľúbené aplikácie
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums">{apps.length}</span>
        </div>

        <button
          type="button"
          data-tv-id="add-app-btn"
          onClick={onOpenAddApp}
          className={`tv-focusable inline-flex items-center gap-1.5 font-medium text-zinc-100 hover:text-white bg-white/[0.08] hover:bg-white/[0.15] border rounded-lg whitespace-nowrap shrink-0 ${
            highContrast ? 'border-white/30' : 'border-white/12'
          } ${seniorMode ? 'px-4 py-2 text-sm' : 'px-3 py-1.5 text-xs'}`}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Pridať aplikáciu</span>
        </button>
      </div>

      {apps.length === 0 ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-7 rounded-2xl bg-zinc-950/60 border border-dashed border-white/15">
          <div>
            <p className="text-sm font-medium text-zinc-200">
              Na domovskej obrazovke nemáte žiadne obľúbené aplikácie
            </p>
            <p className="text-xs text-zinc-400 mt-1">
              Pripnite si aplikácie, ktoré spúšťate najčastejšie, pre okamžitý prístup ovládačom.
            </p>
          </div>
          <button
            type="button"
            data-tv-id="empty-add-app-btn"
            onClick={onOpenAddApp}
            className="tv-focusable px-4 py-2 text-xs font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
          >
            Pridať obľúbenú aplikáciu
          </button>
        </div>
      ) : (
        <div data-testid="favorites-grid" className={`grid ${gridColsClass}`}>
          {apps.map((app, index) => (
            <div key={app.id} className="relative group" data-testid={`fav-tile-${app.id}`}>
              {editMode ? (
                <div
                  className={`${cardHeightClass} rounded-2xl border border-white/30 flex flex-col justify-between bg-[#12151C]/95`}
                  style={{
                    backgroundImage: `linear-gradient(155deg, ${app.surfaceHex}DD 0%, rgba(12,14,18,0.94) 100%)`,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-11 h-11 rounded-xl bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0">
                      <AppBrandIcon
                        icon={app.icon}
                        accentHex={app.accentHex}
                        iconDataUrl={app.iconDataUrl}
                        size="md"
                      />
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-tv-id={`fav-move-left-${app.id}`}
                        disabled={index === 0}
                        onClick={() => onMoveApp(app.id, 'left')}
                        aria-label={`Posunúť aplikáciu ${app.name} doľava`}
                        className="tv-focusable min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg bg-white/[0.12] text-zinc-100 hover:bg-white/[0.22] disabled:opacity-30"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tv-id={`fav-move-right-${app.id}`}
                        disabled={index === apps.length - 1}
                        onClick={() => onMoveApp(app.id, 'right')}
                        aria-label={`Posunúť aplikáciu ${app.name} doprava`}
                        className="tv-focusable min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg bg-white/[0.12] text-zinc-100 hover:bg-white/[0.22] disabled:opacity-30"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tv-id={`fav-remove-${app.id}`}
                        onClick={() => onRemoveApp(app.id)}
                        aria-label={`Odopnúť aplikáciu ${app.name}`}
                        className="tv-focusable min-h-[34px] inline-flex items-center gap-1 px-2 rounded-lg bg-red-500/20 text-red-200 hover:bg-red-500/35 border border-red-400/25 text-xs font-medium"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">Odopnúť</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 min-w-0">
                    <p className="font-display text-base font-medium text-white truncate">
                      {app.name}
                    </p>
                    <p className="text-xs text-zinc-400 truncate mt-0.5">
                      {CATEGORY_LABELS[app.category]}
                    </p>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-tv-id={`fav-app-${app.id}`}
                  onClick={() => onLaunchApp(app)}
                  aria-label={`Spustiť aplikáciu ${app.name}`}
                  className={`tv-focusable tv-tile w-full text-left ${cardHeightClass} rounded-2xl border flex flex-col justify-between ${
                    highContrast
                      ? 'border-white/25 hover:border-white bg-[#0C0E13]/96'
                      : 'border-white/[0.09] hover:border-white/25 bg-[#101218]/90'
                  }`}
                  style={{
                    backgroundImage: highContrast
                      ? undefined
                      : `linear-gradient(155deg, ${app.surfaceHex}CC 0%, rgba(12,14,18,0.88) 100%)`,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div
                      className={`rounded-xl bg-white/[0.07] border border-white/10 flex items-center justify-center shrink-0 ${
                        seniorMode ? 'w-14 h-14' : 'w-11 h-11'
                      }`}
                    >
                      <AppBrandIcon
                        icon={app.icon}
                        accentHex={app.accentHex}
                        iconDataUrl={app.iconDataUrl}
                        size={effectiveTileSize === 'large' ? 'lg' : 'md'}
                      />
                    </div>
                    <span
                      className={`whitespace-nowrap ${
                        seniorMode
                          ? 'text-xs font-semibold text-zinc-200'
                          : 'text-[11px] text-zinc-400'
                      }`}
                    >
                      {seniorMode ? 'Otvoriť' : CATEGORY_LABELS[app.category]}
                    </span>
                  </div>

                  <div className="mt-4 min-w-0">
                    <p
                      className={`font-display font-medium text-white truncate ${
                        seniorMode ? 'text-xl' : 'text-base'
                      }`}
                    >
                      {app.name}
                    </p>
                    <p
                      className={`truncate mt-0.5 ${
                        seniorMode ? 'text-sm text-zinc-300' : 'text-xs text-zinc-400'
                      }`}
                    >
                      {app.subtitle}
                    </p>
                  </div>
                </button>
              )}
            </div>
          ))}

          {/* Direct quick-add tile shown in edit mode or when few apps are pinned */}
          {(editMode || apps.length < 4) && (
            <button
              type="button"
              data-tv-id="fav-tile-add"
              onClick={onOpenAddApp}
              aria-label="Pridať obľúbenú aplikáciu na plochu"
              className={`tv-focusable tv-tile ${cardHeightClass} rounded-2xl border border-dashed flex flex-col items-center justify-center gap-2 text-zinc-300 hover:text-white ${
                highContrast
                  ? 'border-white/35 bg-white/[0.04] hover:bg-white/[0.09]'
                  : 'border-white/15 hover:border-white/35 bg-white/[0.02] hover:bg-white/[0.05]'
              }`}
            >
              <Plus className={seniorMode ? 'w-6 h-6' : 'w-5 h-5'} aria-hidden="true" />
              <span className={seniorMode ? 'text-sm font-medium' : 'text-xs font-medium'}>
                Pridať aplikáciu
              </span>
            </button>
          )}
        </div>
      )}
    </section>
  );
});
