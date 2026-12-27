import { memo } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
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
        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5';

  const cardHeightClass =
    effectiveTileSize === 'compact'
      ? 'min-h-[128px] p-4'
      : effectiveTileSize === 'large'
        ? 'min-h-[180px] p-6'
        : 'min-h-[156px] p-5';

  return (
    <section aria-labelledby="favorites-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2 id="favorites-heading" className="font-display text-lg font-medium text-zinc-100">
            Obľúbené aplikácie
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums">{apps.length}</span>
        </div>

        <button
          type="button"
          data-tv-id="add-app-btn"
          onClick={onOpenAddApp}
          className={`tv-focusable inline-flex items-center gap-1.5 font-medium text-zinc-100 hover:text-white bg-white/[0.08] hover:bg-white/[0.16] border rounded-xl whitespace-nowrap shrink-0 ${
            highContrast ? 'border-white/30' : 'border-white/12'
          } ${seniorMode ? 'px-4 py-2 text-sm' : 'px-3.5 py-1.5 text-xs'}`}
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Pridať aplikáciu</span>
        </button>
      </div>

      {apps.length === 0 ? (
        <div className="marse-glass flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-7 rounded-3xl border border-dashed border-white/18">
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
            className="tv-focusable px-4 py-2.5 text-xs font-semibold rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
          >
            Pridať obľúbenú aplikáciu
          </button>
        </div>
      ) : (
        <div data-testid="favorites-grid" className={`grid ${gridColsClass}`}>
          {apps.map((app, index) => (
            <div
              key={app.id}
              className="marse-stagger-item relative group"
              style={{ animationDelay: `${Math.min(index * 24, 170)}ms` }}
              data-testid={`fav-tile-${app.id}`}
            >
              {editMode ? (
                <div
                  className={`${cardHeightClass} marse-app-tile rounded-3xl border border-white/28 flex flex-col justify-between overflow-hidden`}
                  style={{
                    backgroundImage: `radial-gradient(circle at 18% 18%, ${app.accentHex}34 0%, transparent 62%), linear-gradient(158deg, ${app.surfaceHex}E8 0%, rgba(10,12,18,0.96) 100%)`,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-12 h-12 rounded-2xl bg-white/[0.08] border border-white/15 flex items-center justify-center overflow-hidden shrink-0 shadow-lg">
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
                        className="tv-focusable min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-xl bg-white/[0.12] text-zinc-100 hover:bg-white/[0.22] disabled:opacity-30"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tv-id={`fav-move-right-${app.id}`}
                        disabled={index === apps.length - 1}
                        onClick={() => onMoveApp(app.id, 'right')}
                        aria-label={`Posunúť aplikáciu ${app.name} doprava`}
                        className="tv-focusable min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-xl bg-white/[0.12] text-zinc-100 hover:bg-white/[0.22] disabled:opacity-30"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tv-id={`fav-remove-${app.id}`}
                        onClick={() => onRemoveApp(app.id)}
                        aria-label={`Odopnúť aplikáciu ${app.name}`}
                        className="tv-focusable min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-xl bg-red-500/20 text-red-200 hover:bg-red-500/35 border border-red-400/25 text-xs font-medium"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">Odopnúť</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 min-w-0">
                    <p className="font-display text-lg font-medium text-white truncate">
                      {app.name}
                    </p>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-tv-id={`fav-app-${app.id}`}
                  data-tv-accent={app.accentHex}
                  onClick={() => onLaunchApp(app)}
                  aria-label={`Spustiť aplikáciu ${app.name}`}
                  className={`tv-focusable tv-tile marse-app-tile relative w-full text-left ${cardHeightClass} rounded-3xl border flex flex-col justify-between overflow-hidden ${
                    highContrast
                      ? 'border-white/30 bg-[#0A0C12]'
                      : 'border-white/[0.12]'
                  }`}
                  style={{
                    backgroundImage: highContrast
                      ? undefined
                      : `linear-gradient(156deg, ${app.surfaceHex}EA 0%, rgba(9,11,18,0.96) 100%)`,
                  }}
                >
                  {/* Layered Brand Aura Bloom (brightens dramatically on focus) */}
                  {!highContrast && (
                    <span
                      aria-hidden="true"
                      className="tv-tile-bloom pointer-events-none absolute inset-0"
                      style={{
                        background: `radial-gradient(circle at 20% 18%, ${app.accentHex}4A 0%, ${app.accentHex}16 38%, transparent 70%)`,
                      }}
                    />
                  )}

                  {/* Diagonal Specular Glass Sheen Sweep on Focus */}
                  {!highContrast && (
                    <span
                      aria-hidden="true"
                      className="tv-tile-sheen pointer-events-none absolute inset-y-0 left-0 w-1/2"
                      style={{
                        background:
                          'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.22) 50%, transparent 100%)',
                      }}
                    />
                  )}

                  <div className="relative z-10 flex items-center justify-between gap-2">
                    <div
                      className={`tv-tile-icon rounded-2xl bg-white/[0.10] border border-white/18 flex items-center justify-center overflow-hidden shrink-0 ${
                        seniorMode
                          ? 'w-16 h-16'
                          : effectiveTileSize === 'compact'
                            ? 'w-12 h-12'
                            : 'w-14 h-14'
                      }`}
                      style={{
                        boxShadow: highContrast
                          ? '0 10px 24px -8px rgba(0,0,0,0.85)'
                          : `0 12px 28px -8px rgba(0,0,0,0.9), 0 0 22px -6px ${app.accentHex}55`,
                      }}
                    >
                      <AppBrandIcon
                        icon={app.icon}
                        accentHex={app.accentHex}
                        iconDataUrl={app.iconDataUrl}
                        size={effectiveTileSize === 'large' ? 'lg' : 'md'}
                      />
                    </div>

                    {seniorMode && (
                      <span className="text-xs font-semibold text-zinc-200 whitespace-nowrap">
                        Otvoriť
                      </span>
                    )}
                  </div>

                  <div className="relative z-10 mt-5 min-w-0 flex items-baseline justify-between gap-2">
                    <p
                      className={`font-display font-medium tracking-tight text-white truncate ${
                        seniorMode ? 'text-xl' : 'text-[18px]'
                      }`}
                    >
                      {app.name}
                    </p>
                    {!seniorMode && (
                      <span
                        aria-hidden="true"
                        className="tv-tile-whisper text-[11px] font-medium text-zinc-200 whitespace-nowrap shrink-0"
                      >
                        Otvoriť
                      </span>
                    )}
                  </div>

                  {/* Luminous brand shimmer rail along bottom edge on focus */}
                  {!highContrast && (
                    <span
                      aria-hidden="true"
                      className="tv-tile-accent-bar pointer-events-none absolute inset-x-5 bottom-0 h-[3px] rounded-full"
                      style={{
                        background: `linear-gradient(90deg, transparent 0%, ${app.accentHex} 50%, transparent 100%)`,
                      }}
                    />
                  )}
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
              className={`tv-focusable tv-tile ${cardHeightClass} rounded-3xl border border-dashed flex flex-col items-center justify-center gap-2 text-zinc-300 hover:text-white ${
                highContrast
                  ? 'border-white/35 bg-white/[0.04] hover:bg-white/[0.09]'
                  : 'border-white/18 hover:border-white/40 bg-[#0D1017]/88 hover:bg-white/[0.07]'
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
