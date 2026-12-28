import { memo } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import { getIconShapeRadiusClass } from '../logic/backup';
import { AppItem, IconShape, TileSize } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';

interface FavoriteAppsGridProps {
  apps: AppItem[];
  tileSize: TileSize;
  iconShape?: IconShape;
  showIconLabels?: boolean;
  editMode: boolean;
  seniorMode: boolean;
  highContrast: boolean;
  speedMode?: boolean;
  onLaunchApp: (app: AppItem) => void;
  onOpenAddApp: () => void;
  onMoveApp: (appId: string, dir: 'left' | 'right') => void;
  onRemoveApp: (appId: string) => void;
}

export const FavoriteAppsGrid = memo(function FavoriteAppsGrid({
  apps,
  tileSize,
  iconShape = 'squircle',
  showIconLabels = true,
  editMode,
  seniorMode,
  highContrast,
  speedMode = false,
  onLaunchApp,
  onOpenAddApp,
  onMoveApp,
  onRemoveApp,
}: FavoriteAppsGridProps) {
  const effectiveTileSize = seniorMode ? 'large' : tileSize;
  const simpleRendering = highContrast || speedMode;
  const iconRadiusClass = getIconShapeRadiusClass(iconShape, 'md');

  const gridColsClass =
    effectiveTileSize === 'compact'
      ? 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3.5'
      : effectiveTileSize === 'large'
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5'
        : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-3.5 sm:gap-4';

  const cardHeightClass =
    effectiveTileSize === 'compact'
      ? 'min-h-[108px] p-3.5'
      : effectiveTileSize === 'large'
        ? 'min-h-[200px] p-6'
        : 'min-h-[136px] p-4';

  return (
    <section aria-labelledby="favorites-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-4 pb-1">
        <div className="flex items-baseline gap-2.5">
          <h2
            id="favorites-heading"
            className="font-display text-lg sm:text-[20px] font-medium tracking-[-0.02em] text-white"
          >
            Obľúbené aplikácie
          </h2>
          <span className="text-xs text-zinc-400 tabular-nums">{apps.length}</span>
        </div>

        <button
          type="button"
          data-tv-id="add-app-btn"
          onClick={onOpenAddApp}
          className={`tv-focusable inline-flex items-center gap-1.5 font-medium text-zinc-200 hover:text-white rounded-full whitespace-nowrap shrink-0 transition-colors ${
            highContrast
              ? 'border border-white/35 bg-white/[0.08]'
              : 'marse-floating-nav hover:bg-white/[0.12]'
          } ${seniorMode ? 'px-4 py-2 text-sm' : 'px-4 py-1.5 text-xs'}`}
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Pridať</span>
        </button>
      </div>

      {apps.length === 0 ? (
        <div className="marse-surface flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-7 rounded-[24px] border-dashed border-white/[0.20]">
          <div>
            <p className="text-sm font-medium text-zinc-100">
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
            className="tv-focusable px-5 py-2.5 text-xs font-semibold rounded-full bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
          >
            Pridať obľúbenú aplikáciu
          </button>
        </div>
      ) : (
        <div data-testid="favorites-grid" className={`grid ${gridColsClass}`}>
          {apps.map((app, index) => (
            <div
              key={app.id}
              className="marse-stagger-item relative group focus-within:z-30 hover:z-20"
              style={{ animationDelay: `${Math.min(index * 16, 110)}ms` }}
              data-testid={`fav-tile-${app.id}`}
            >
              {editMode ? (
                <div
                  className={`${cardHeightClass} marse-app-tile rounded-[24px] border border-white/25 flex flex-col justify-between overflow-hidden`}
                  style={{
                    backgroundImage: `radial-gradient(circle at 16% 18%, ${app.accentHex}34 0%, transparent 62%), linear-gradient(160deg, ${app.surfaceHex}E6 0%, rgba(10,13,20,0.94) 100%)`,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className={`w-12 h-12 ${iconRadiusClass} bg-white/[0.09] border border-white/[0.16] flex items-center justify-center overflow-hidden shrink-0`}>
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
                        className="tv-focusable min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-full bg-white/[0.10] text-zinc-100 hover:bg-white/[0.20] disabled:opacity-30"
                      >
                        <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tv-id={`fav-move-right-${app.id}`}
                        disabled={index === apps.length - 1}
                        onClick={() => onMoveApp(app.id, 'right')}
                        aria-label={`Posunúť aplikáciu ${app.name} doprava`}
                        className="tv-focusable min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-full bg-white/[0.10] text-zinc-100 hover:bg-white/[0.20] disabled:opacity-30"
                      >
                        <ChevronRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        data-tv-id={`fav-remove-${app.id}`}
                        onClick={() => onRemoveApp(app.id)}
                        aria-label={`Odopnúť aplikáciu ${app.name}`}
                        className="tv-focusable min-h-[34px] inline-flex items-center gap-1 px-2.5 rounded-full bg-red-500/20 text-red-200 hover:bg-red-500/35 border border-red-400/25 text-xs font-medium"
                      >
                        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span className="hidden sm:inline">Odopnúť</span>
                      </button>
                    </div>
                  </div>

                  <div className="mt-4 min-w-0">
                    <p className="font-display text-lg font-medium tracking-[-0.015em] text-white truncate">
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
                  className={`tv-focusable tv-tile marse-app-tile relative w-full text-left ${cardHeightClass} rounded-[26px] border flex flex-col justify-between overflow-hidden ${
                    highContrast
                      ? 'border-white/34 bg-[#08090D]'
                      : 'border-white/[0.16]'
                  }`}
                  style={{
                    backgroundImage: simpleRendering
                      ? undefined
                      : `radial-gradient(ellipse 110% 90% at 88% 108%, ${app.accentHex}2E 0%, transparent 58%), linear-gradient(152deg, ${app.surfaceHex}EC 0%, rgba(11,14,22,0.82) 55%, rgba(6,8,14,0.92) 100%)`,
                  }}
                >
                  {/* Specular top glass bevel */}
                  {!simpleRendering && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-5 top-0 h-px bg-gradient-to-r from-transparent via-white/48 to-transparent"
                    />
                  )}

                  {/* Rich Cinema Ambient Brand Studio Wash */}
                  {!simpleRendering && (
                    <>
                      <span
                        aria-hidden="true"
                        className="tv-tile-bloom pointer-events-none absolute inset-0"
                        style={{
                          background: `radial-gradient(ellipse 92% 84% at 14% 6%, ${app.accentHex}68 0%, ${app.accentHex}1F 40%, transparent 72%)`,
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-10 -bottom-10 w-36 h-36 rounded-full opacity-30"
                        style={{
                          background: `radial-gradient(circle, ${app.accentHex}66 0%, transparent 70%)`,
                        }}
                      />
                    </>
                  )}

                  <div
                    className={`relative z-10 flex gap-2 ${
                      !showIconLabels && !seniorMode
                        ? 'flex-1 items-center justify-center'
                        : 'items-start justify-between'
                    }`}
                  >
                    <div
                      className={`tv-tile-icon ${iconRadiusClass} bg-white/[0.12] border border-white/[0.24] flex items-center justify-center overflow-hidden shrink-0 ${
                        seniorMode
                          ? 'w-16 h-16'
                          : !showIconLabels
                            ? 'w-[72px] h-[72px]'
                            : effectiveTileSize === 'compact'
                              ? 'w-12 h-12'
                              : 'w-14 h-14'
                      }`}
                      style={{
                        backgroundImage: highContrast
                          ? undefined
                          : `linear-gradient(160deg, rgba(255,255,255,0.18) 0%, ${app.accentHex}24 100%)`,
                        boxShadow: highContrast
                          ? 'inset 0 1px 0 rgba(255,255,255,0.30)'
                          : `inset 0 1px 0 rgba(255,255,255,0.42), 0 0 0 1px ${app.accentHex}44, 0 12px 24px -14px rgba(0,0,0,0.85)`,
                      }}
                    >
                      <AppBrandIcon
                        icon={app.icon}
                        accentHex={app.accentHex}
                        iconDataUrl={app.iconDataUrl}
                        size={effectiveTileSize === 'large' || !showIconLabels ? 'lg' : 'md'}
                      />
                    </div>

                    {seniorMode ? (
                      <span className="text-xs font-medium text-zinc-100 whitespace-nowrap pt-1">
                        Otvoriť
                      </span>
                    ) : (
                      showIconLabels && (
                        <span className="text-[11px] font-medium text-zinc-300/75 whitespace-nowrap pt-1">
                          {CATEGORY_LABELS[app.category]}
                        </span>
                      )
                    )}
                  </div>

                  {(showIconLabels || seniorMode) && (
                    <div className="relative z-10 mt-6 min-w-0 flex items-baseline justify-between gap-2">
                      <p
                        className={`font-display font-medium tracking-[-0.025em] text-white truncate ${
                          seniorMode
                            ? 'text-[22px]'
                            : effectiveTileSize === 'compact'
                              ? 'text-[17px]'
                              : 'text-[22px]'
                        }`}
                      >
                        {app.name}
                      </p>
                      {!seniorMode && (
                        <span
                          aria-hidden="true"
                          className="tv-tile-whisper text-[12px] font-medium text-[#f5dfb8] whitespace-nowrap shrink-0"
                        >
                          Otvoriť →
                        </span>
                      )}
                    </div>
                  )}

                  {/* Luminous bottom edge brand accent light bar on focus */}
                  {!highContrast && (
                    <span
                      aria-hidden="true"
                      className="tv-tile-accent-bar pointer-events-none absolute inset-x-5 bottom-0 h-[2.5px] rounded-full"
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
              className={`tv-focusable tv-tile ${cardHeightClass} rounded-[24px] border border-dashed flex flex-col items-center justify-center gap-2 text-zinc-400 hover:text-white ${
                highContrast
                  ? 'border-white/35 bg-white/[0.04] hover:bg-white/[0.09]'
                  : 'border-white/[0.18] hover:border-white/38 bg-white/[0.03] hover:bg-white/[0.07]'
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
