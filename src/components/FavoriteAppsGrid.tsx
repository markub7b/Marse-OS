import { memo, useState } from 'react';
import { ArrowUpToLine, ChevronLeft, ChevronRight, Plus, Trash2, Play } from 'lucide-react';
import { getIconShapeRadiusClass } from '../logic/backup';
import { AppItem, IconShape, TileSize } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';

interface FavoriteAppsGridProps {
  apps: AppItem[];
  tileSize: TileSize;
  iconShape?: IconShape;
  showIconLabels?: boolean;
  preferTvBanners?: boolean;
  editMode: boolean;
  seniorMode: boolean;
  onHelp: () => void;
  highContrast: boolean;
  speedMode?: boolean;
  onLaunchApp: (app: AppItem) => void;
  onOpenAddApp: () => void;
  onMoveApp: (appId: string, dir: 'left' | 'right') => void;
  onPrioritizeApp?: (app: AppItem) => void;
  onRemoveApp: (appId: string) => void;
}

export const FavoriteAppsGrid = memo(function FavoriteAppsGrid({
  apps,
  tileSize,
  iconShape = 'squircle',
  showIconLabels = true,
  preferTvBanners = true,
  editMode,
  seniorMode, onHelp,
  highContrast,
  speedMode = false,
  onLaunchApp,
  onOpenAddApp,
  onMoveApp,
  onPrioritizeApp,
  onRemoveApp,
}: FavoriteAppsGridProps) {
  const [brokenBanners, setBrokenBanners] = useState<Record<string, true>>({});
  const effectiveTileSize = seniorMode ? 'large' : tileSize;
  const simpleRendering = highContrast || speedMode;
  const iconRadiusClass = getIconShapeRadiusClass(iconShape, 'md');

  const gridColsClass =
    effectiveTileSize === 'compact'
      ? 'grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-4'
      : effectiveTileSize === 'large'
        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5'
        : 'grid-cols-3 sm:grid-cols-4 lg:grid-cols-5 gap-4';

  const cardHeightClass =
    effectiveTileSize === 'compact'
      ? 'min-h-[104px] p-3.5'
      : effectiveTileSize === 'large'
        ? 'min-h-[164px] p-4'
        : 'min-h-[126px] p-4';

  return (
    <section aria-labelledby="favorites-heading" className="space-y-4">
      <div className="flex items-center justify-between gap-4 pb-1">
        <div className="flex items-baseline gap-2.5">
          <h2
            id="favorites-heading"
            className="font-display text-lg sm:text-[20px] font-medium tracking-[-0.02em] text-white"
          >
            Moje aplikácie
          </h2>
          {!editMode && <button className="tv-focusable remote-help" data-tv-id="remote-help" onClick={onHelp}>
            <kbd>0</kbd> Ako ovládať TV
          </button>}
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
                    <div className="flex flex-wrap items-center justify-end gap-1">
                      {onPrioritizeApp && index > 0 && (
                        <button
                          type="button"
                          data-tv-id={`fav-first-${app.id}`}
                          onClick={() => onPrioritizeApp(app)}
                          aria-label={`Presunúť aplikáciu ${app.name} na prvé miesto`}
                          title="Na prvé miesto (skratka 1)"
                          className="tv-focusable min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-full bg-cyan-400/20 text-cyan-100 hover:bg-cyan-400/35 border border-cyan-300/30"
                        >
                          <ArrowUpToLine className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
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
                (() => {
                  const useBanner = Boolean(
                    preferTvBanners && app.bannerDataUrl && !brokenBanners[app.id]
                  );
                  return (
                    <button
                      type="button"
                      data-tv-id={`fav-app-${app.id}`}
                      data-tv-focus-label={app.name}
                      data-remote-number={index < 9 ? index + 1 : undefined}
                      data-tv-accent={app.accentHex}
                      onClick={() => onLaunchApp(app)}
                      aria-label={`Spustiť aplikáciu ${app.name}`}
                      style={
                        !useBanner && !highContrast
                          ? {
                              backgroundImage: `radial-gradient(circle at 18% 12%, ${app.accentHex}2B 0%, transparent 62%), linear-gradient(160deg, rgba(28, 34, 48, 0.78) 0%, rgba(10, 13, 21, 0.90) 100%)`,
                            }
                          : undefined
                      }
                      className={`tv-focusable marse-nova-app marse-app-tile relative w-full ${
                        useBanner ? 'marse-nova-banner aspect-[16/9] p-0' : `${cardHeightClass} flex flex-col items-center justify-center gap-2.5`
                      } rounded-[20px] border overflow-hidden ${seniorMode ? 'nova-app-large' : ''}`}
                    >
                      {useBanner ? (
                        <>
                          <img
                            src={app.bannerDataUrl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            onError={() =>
                              setBrokenBanners((prev) =>
                                prev[app.id] ? prev : { ...prev, [app.id]: true }
                              )
                            }
                            className="w-full h-full object-cover"
                          />
                          {(showIconLabels || seniorMode) && (
                            <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/82 via-black/35 to-transparent px-3 pt-5 pb-2 text-left">
                              <span className="nova-app-name block text-left truncate">{app.name}</span>
                            </span>
                          )}
                          {index < 9 && <kbd className="remote-number" aria-hidden="true">{index + 1}</kbd>}
                          <span className="nova-app-ok" aria-hidden="true"><Play className="w-3 h-3" fill="currentColor" /></span>
                        </>
                      ) : (
                        <>
                          {index < 9 && <kbd className="remote-number" aria-hidden="true">{index + 1}</kbd>}
                          {!simpleRendering && <span aria-hidden="true" className="nova-app-edge" style={{ backgroundColor: app.accentHex }} />}
                          <span className="nova-app-ok" aria-hidden="true"><Play className="w-3 h-3" fill="currentColor" /></span>
                          <span
                            className={`nova-app-icon ${iconRadiusClass}`}
                            style={{
                              background: `radial-gradient(circle at 25% 20%, ${app.accentHex}38 0%, transparent 72%), rgba(12, 16, 26, 0.85)`,
                            }}
                          >
                            <AppBrandIcon icon={app.icon} accentHex={app.accentHex} iconDataUrl={app.iconDataUrl} size={seniorMode || !showIconLabels ? 'lg' : 'md'} />
                          </span>
                          {(showIconLabels || seniorMode) && (
                            <span className="nova-app-name">{app.name}</span>
                          )}
                        </>
                      )}
                    </button>
                  );
                })()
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
