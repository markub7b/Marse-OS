import { memo } from 'react';
import { ArrowUpRight, Gauge, LayoutGrid, Repeat2, SlidersHorizontal, History, Tv2 } from 'lucide-react';
import type { AppItem, TvPerformanceMode } from '../types/launcher';
import type { TvInputSource } from '../logic/androidBridge';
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
  performanceMode, speedMode, onCyclePerformance, onOpenLauncherSwitcher,
  onOpenApps, onQuickSettings,
}: TvHomeControlDeckProps) {
  const actions = [
    { id: 'dashboard-apps', label: 'Hľadať aplikáciu', hint: 'Rýchla cesta ku všetkým', icon: LayoutGrid, action: onOpenApps },
    { id: 'dashboard-settings', label: 'Rýchle nastavenia', hint: 'Zvuk, sieť a vstupy', icon: SlidersHorizontal, action: onQuickSettings },
    { id: 'dashboard-performance', label: 'Výkon: ' + TV_PERFORMANCE_LABELS[performanceMode], hint: speedMode ? 'Odľahčený režim aktívny' : 'Plná grafická kvalita', icon: Gauge, action: onCyclePerformance },
    { id: 'dashboard-switcher', label: 'Launcher Switch', hint: 'Predvolená plocha a obnova', icon: Repeat2, action: onOpenLauncherSwitcher },
  ];
  return (
    <section aria-label="Rýchly prístup" className="marse-control-deck nova-command-deck space-y-2">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-sm font-semibold tracking-widest uppercase text-zinc-300">Rýchly prístup</h2>
        <span className="marse-mode-chip">{speedMode ? 'LITE • PLYNULOSŤ' : 'STUDIO • KVALITA'}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {actions.map(({id, label, hint, icon: Icon, action}) => (
          <button type="button" key={id} data-tv-id={id} onClick={action}
            className="tv-focusable marse-control-card flex items-center gap-3 min-w-0 text-left p-2.5 rounded-2xl">
            <span className="marse-control-icon shrink-0"><Icon className="w-5 h-5" aria-hidden="true" /></span>
            <span className="flex-1 min-w-0">
              <span className="block font-semibold text-sm text-white truncate">{label}</span>
              <span className="block text-[11px] text-zinc-400 truncate mt-0.5">{hint}</span>
            </span>
            <ArrowUpRight className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
          </button>
        ))}
      </div>
    </section>
  );
});

export const TvRecentRail = memo(function TvRecentRail({apps, onLaunchApp}: {apps: AppItem[]; onLaunchApp: (app: AppItem) => void}) {
  if (!apps.length) return null;
  return (
        <section className="marse-recent-rail flex flex-wrap items-center gap-2.5" aria-label="Naposledy spustené aplikácie">
          <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 pr-2"><History className="w-3.5 h-3.5" />Naposledy</span>
          {apps.map((app) => (
            <button type="button" data-tv-id={'dashboard-recent-' + app.id} key={app.id}
              onClick={() => onLaunchApp(app)} className="tv-focusable marse-recent-chip flex items-center gap-2 rounded-full px-3 py-1.5 text-xs text-zinc-100"
              aria-label={'Spustiť ' + app.name}>
              <AppBrandIcon icon={app.icon} accentHex={app.accentHex} iconDataUrl={app.iconDataUrl} size="sm" />
              <span className="max-w-36 truncate">{app.name}</span>
            </button>
          ))}
        </section>
  );
});

export const TvInputsRail = memo(function TvInputsRail({
  inputs,
  onSwitchInput,
}: {
  inputs: TvInputSource[];
  onSwitchInput: (input: TvInputSource) => void;
}) {
  if (!inputs.length) return null;
  const ordered = [...inputs].sort((a, b) => Number(b.connected) - Number(a.connected));
  return (
    <section
      className="marse-inputs-rail flex flex-wrap items-center gap-2.5"
      aria-label="HDMI vstupy a externé zdroje"
    >
      <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 pr-2">
        <Tv2 className="w-3.5 h-3.5" aria-hidden="true" />
        Vstupy
      </span>
      {ordered.slice(0, 6).map((input) => (
        <button
          type="button"
          key={input.id}
          data-tv-id={'dashboard-input-' + input.id}
          data-tv-focus-label={`Prepnúť vstup: ${input.label}`}
          onClick={() => onSwitchInput(input)}
          aria-label={`Prepnúť na vstup ${input.label}${input.connected ? ' (pripojené)' : ''}`}
          className="tv-focusable marse-input-chip marse-recent-chip flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs text-zinc-100"
        >
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${
              input.connected ? 'bg-emerald-400' : 'bg-zinc-500'
            }`}
          />
          <span className="max-w-40 truncate font-medium">{input.label}</span>
          {input.connected && (
            <span className="text-[10px] uppercase tracking-wider text-emerald-300 font-semibold">
              Aktívne
            </span>
          )}
        </button>
      ))}
    </section>
  );
});
