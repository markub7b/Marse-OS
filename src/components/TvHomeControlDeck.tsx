import { memo } from 'react';
import { ArrowUpRight, Gauge, LayoutGrid, Repeat2, SlidersHorizontal, History } from 'lucide-react';
import type { AppItem, TvPerformanceMode } from '../types/launcher';
import { TV_PERFORMANCE_LABELS } from '../logic/tvPerformance';
import { AppBrandIcon } from './AppBrandIcon';

interface TvHomeControlDeckProps {
  performanceMode: TvPerformanceMode;
  speedMode: boolean;
  onCyclePerformance: () => void;
  onOpenLauncherSwitcher: () => void;
  onOpenApps: () => void;
  onQuickSettings: () => void;
}

export const TvHomeControlDeck = memo(function TvHomeControlDeck({
  performanceMode,
  speedMode,
  onCyclePerformance,
  onOpenLauncherSwitcher,
  onOpenApps,
  onQuickSettings,
}: TvHomeControlDeckProps) {
  const actions = [
    {
      id: 'dashboard-apps',
      label: 'Všetky aplikácie',
      hint: 'Knižnica a vyhľadávanie',
      icon: LayoutGrid,
      action: onOpenApps,
    },
    {
      id: 'dashboard-settings',
      label: 'Rýchle nastavenia',
      hint: 'Zvuk, obraz, sieť',
      icon: SlidersHorizontal,
      action: onQuickSettings,
    },
    {
      id: 'dashboard-performance',
      label: 'Výkon: ' + TV_PERFORMANCE_LABELS[performanceMode],
      hint: speedMode ? 'Plynulý režim pre TV' : 'Plná grafická kvalita',
      icon: Gauge,
      action: onCyclePerformance,
    },
    {
      id: 'dashboard-switcher',
      label: 'Predvolený launcher',
      hint: 'Prístupnosť a obnova TV',
      icon: Repeat2,
      action: onOpenLauncherSwitcher,
    },
  ];
  return (
    <section aria-label="Rýchly prístup" className="marse-control-deck nova-command-deck space-y-2.5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xs font-semibold tracking-[0.16em] uppercase text-zinc-400">
          Rýchly prístup
        </h2>
        <span className="marse-mode-chip">
          {speedMode ? 'LITE · PLYNULOSŤ' : 'CINEMA · KVALITA'}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {actions.map(({ id, label, hint, icon: Icon, action }) => (
          <button
            type="button"
            key={id}
            data-tv-id={id}
            onClick={action}
            className="tv-focusable marse-control-card flex items-center gap-3 min-w-0 text-left px-3.5 py-3 rounded-2xl"
          >
            <span className="marse-control-icon shrink-0">
              <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block font-medium text-sm text-white truncate">{label}</span>
              <span className="block text-[11.5px] text-zinc-400 truncate mt-0.5">{hint}</span>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
});

export const TvRecentRail = memo(function TvRecentRail({
  apps,
  onLaunchApp,
}: {
  apps: AppItem[];
  onLaunchApp: (app: AppItem) => void;
}) {
  if (!apps.length) return null;
  return (
    <section
      className="marse-recent-rail flex flex-wrap items-center gap-2.5"
      aria-label="Naposledy spustené aplikácie"
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 pr-2">
        <History className="w-3.5 h-3.5" aria-hidden="true" />
        Naposledy
      </span>
      {apps.map((app) => (
        <button
          type="button"
          data-tv-id={'dashboard-recent-' + app.id}
          key={app.id}
          onClick={() => onLaunchApp(app)}
          className="tv-focusable marse-recent-chip flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-zinc-100"
          aria-label={'Spustiť ' + app.name}
        >
          <AppBrandIcon
            icon={app.icon}
            accentHex={app.accentHex}
            iconDataUrl={app.iconDataUrl}
            size="sm"
          />
          <span className="max-w-36 truncate font-medium">{app.name}</span>
        </button>
      ))}
    </section>
  );
});
