import { Check, Eye, RotateCcw } from 'lucide-react';
import { WALLPAPER_OPTIONS } from '../data/catalog';
import { ReleaseInfo } from '../logic/updater';
import { FontScale, LauncherSettings, TileSize, WallpaperId } from '../types/launcher';
import { UpdatePanel } from './UpdatePanel';

interface AppearanceViewProps {
  settings: LauncherSettings;
  availableRelease: ReleaseInfo | null;
  onReleaseDetected: (release: ReleaseInfo | null) => void;
  onUpdateSettings: (patch: Partial<LauncherSettings>) => void;
  onToggleSeniorMode: (enabled: boolean) => void;
  onResetAll: () => void;
}

const TILE_SIZES: { id: TileSize; label: string; hint: string }[] = [
  { id: 'compact', label: 'Kompaktné', hint: '5 stĺpcov' },
  { id: 'standard', label: 'Štandardné', hint: '4 stĺpce' },
  { id: 'large', label: 'Veľké', hint: '3 stĺpce' },
];

const FONT_SCALES: { id: FontScale; label: string; hint: string }[] = [
  { id: 'normal', label: 'Normálne', hint: '100 %' },
  { id: 'large', label: 'Väčšie', hint: '110 %' },
  { id: 'xlarge', label: 'Extra veľké', hint: '120 %' },
];

export function AppearanceView({
  settings,
  availableRelease,
  onReleaseDetected,
  onUpdateSettings,
  onToggleSeniorMode,
  onResetAll,
}: AppearanceViewProps) {
  const selectWallpaper = (wallpaper: WallpaperId) => {
    onUpdateSettings({ wallpaper });
  };

  return (
    <section aria-labelledby="appearance-heading" className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1
            id="appearance-heading"
            className="font-display text-3xl font-medium tracking-tight text-white"
          >
            Vzhľad a prístupnosť
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Nastavte čitateľnosť pre starších používateľov, pozadie, veľkosť dlaždíc a hodiny.
          </p>
        </div>

        <button
          type="button"
          data-tv-id="reset-launcher-btn"
          onClick={onResetAll}
          className="tv-focusable inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-white/[0.06] text-zinc-300 hover:text-white hover:bg-white/[0.12] border border-white/10 whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Obnoviť predvolené</span>
        </button>
      </div>

      {/* Dedicated Senior-Friendly Accessibility Mode Panel */}
      <div
        className={`p-6 rounded-2xl border flex flex-col md:flex-row md:items-center justify-between gap-6 ${
          settings.seniorMode
            ? 'bg-white/[0.09] border-white/35'
            : 'bg-zinc-950/75 border-white/12'
        }`}
      >
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <Eye className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium text-white">
              Prehľadný režim (Pre seniorov)
            </h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            Zväčší písmo a dlaždice aplikácií, zapne vysoký kontrast, pridá výrazné žlté orámovanie
            zvoleného prvku na ovládači a zobrazí jasné textové popisy na tlačidlách.
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.seniorMode}
          data-tv-id="senior-mode-settings-toggle"
          onClick={() => onToggleSeniorMode(!settings.seniorMode)}
          className={`tv-focusable px-5 py-3 text-sm font-semibold rounded-xl whitespace-nowrap shrink-0 ${
            settings.seniorMode
              ? 'bg-white text-zinc-950 hover:bg-zinc-200'
              : 'bg-white/[0.12] text-white border border-white/20 hover:bg-white/[0.2]'
          }`}
        >
          {settings.seniorMode ? 'Prehľadný režim: Zapnutý' : 'Zapnúť prehľadný režim'}
        </button>
      </div>

      {/* Wallpaper picker */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-medium text-zinc-100">Pozadie plochy</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {WALLPAPER_OPTIONS.map((wp) => {
            const active = settings.wallpaper === wp.id;
            return (
              <button
                key={wp.id}
                type="button"
                data-tv-id={`wallpaper-${wp.id}`}
                onClick={() => selectWallpaper(wp.id)}
                aria-pressed={active}
                className={`tv-focusable text-left rounded-2xl overflow-hidden border bg-zinc-950/80 ${
                  active ? 'border-white' : 'border-white/10 hover:border-white/30'
                }`}
              >
                <div className="relative h-28 w-full bg-[#050608] overflow-hidden">
                  {wp.imageUrl ? (
                    <img
                      src={wp.imageUrl}
                      alt={`Náhľad pozadia ${wp.name}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-[#050608] flex items-center justify-center">
                      <span className="text-xs font-mono text-zinc-500">#050608</span>
                    </div>
                  )}
                  {active && (
                    <span className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-white text-zinc-950 flex items-center justify-center">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="p-3.5">
                  <p className="text-sm font-medium text-white">{wp.name}</p>
                  <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">{wp.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid, Typography & Visibility preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-zinc-950/70 border border-white/[0.09] space-y-6">
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-lg font-medium text-zinc-100">
                Veľkosť písma
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Zväčšite texty v celom prostredí Marse OS pre pohodlné čítanie z gauča.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {FONT_SCALES.map((option) => {
                const active = settings.fontScale === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-tv-id={`font-scale-${option.id}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ fontScale: option.id })}
                    className={`tv-focusable p-3.5 rounded-xl border text-left ${
                      active
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-white/[0.04] text-zinc-200 border-white/10 hover:bg-white/[0.09]'
                    }`}
                  >
                    <p className="text-sm font-semibold">{option.label}</p>
                    <p
                      className={`text-xs mt-0.5 tabular-nums ${
                        active ? 'text-zinc-600' : 'text-zinc-400'
                      }`}
                    >
                      {option.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-3 pt-4 border-t border-white/[0.08]">
            <div>
              <h2 className="font-display text-lg font-medium text-zinc-100">
                Veľkosť dlaždíc aplikácií
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Prispôsobte hustotu obľúbených aplikácií podľa uhlopriečky televízora.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {TILE_SIZES.map((option) => {
                const active = settings.tileSize === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-tv-id={`tile-size-${option.id}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ tileSize: option.id })}
                    className={`tv-focusable p-3.5 rounded-xl border text-left ${
                      active
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-white/[0.04] text-zinc-200 border-white/10 hover:bg-white/[0.09]'
                    }`}
                  >
                    <p className="text-sm font-semibold">{option.label}</p>
                    <p
                      className={`text-xs mt-0.5 ${
                        active ? 'text-zinc-600' : 'text-zinc-400'
                      }`}
                    >
                      {option.hint}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-zinc-950/70 border border-white/[0.09] space-y-3">
          <h2 className="font-display text-lg font-medium text-zinc-100">
            Zobrazenie a kontrast
          </h2>

          {[
            {
              key: 'highContrast' as const,
              label: 'Vysoký kontrast a zvýraznenie',
              desc: 'Výraznejšie okraje kariet a žltý rámček pri výbere ovládačom',
            },
            {
              key: 'showClockHero' as const,
              label: 'Veľké hodiny a dátum',
              desc: 'Zobraziť čas v hornej časti domovskej obrazovky',
            },
            {
              key: 'showWidgets' as const,
              label: 'Panel widgetov a ovládania',
              desc: 'Časovač vypnutia, zvuk, počasie a pripomienky',
            },
            {
              key: 'clock24h' as const,
              label: '24-hodinový formát',
              desc: 'Vypnutím prepnete na 12-hodinový formát',
            },
            {
              key: 'showSeconds' as const,
              label: 'Zobraziť sekundy',
              desc: 'Zobraziť sekundy pri hodinách na ploche',
            },
            {
              key: 'showRemoteHints' as const,
              label: 'Nápoveda ovládania',
              desc: 'Jemný spodný riadok s klávesovými skratkami',
            },
          ].map((toggle) => {
            const checked = settings[toggle.key];
            return (
              <div
                key={toggle.key}
                className="flex items-center justify-between gap-4 py-2 border-b border-white/[0.06] last:border-b-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-zinc-100">{toggle.label}</p>
                  <p className="text-xs text-zinc-400">{toggle.desc}</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  aria-label={toggle.label}
                  onClick={() => onUpdateSettings({ [toggle.key]: !checked })}
                  className={`tv-focusable relative w-11 h-6 rounded-full transition-colors shrink-0 ${
                    checked ? 'bg-white' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`block w-4 h-4 rounded-full transition-transform ${
                      checked
                        ? 'translate-x-6 bg-zinc-950'
                        : 'translate-x-1 bg-zinc-300'
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Built-in Marse OS Auto-Updater */}
      <UpdatePanel
        savedRepo={settings.updateRepo}
        onSaveRepo={(repo) => onUpdateSettings({ updateRepo: repo })}
        availableRelease={availableRelease}
        onReleaseDetected={onReleaseDetected}
      />
    </section>
  );
}
