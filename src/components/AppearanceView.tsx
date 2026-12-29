import { Check, Eye, Moon, RotateCcw, Smartphone, Tv } from 'lucide-react';
import { WALLPAPER_OPTIONS } from '../data/catalog';
import { ReleaseInfo } from '../logic/updater';
import {
  AppItem,
  DeviceMode,
  DeviceModePreference,
  FontScale,
  IconShape,
  LauncherSettings,
  LauncherState,
  PhoneLayoutMode,
  TileSize,
  WallpaperId,
} from '../types/launcher';
import { BackupRestoreCard } from './BackupRestoreCard';
import { DefaultLauncherPanel } from './DefaultLauncherPanel';
import { HiddenAppsPanel } from './HiddenAppsPanel';
import { RemoteKeySettingsCard } from './RemoteKeySettingsCard';
import { UpdatePanel } from './UpdatePanel';

interface AppearanceViewProps {
  deviceMode: DeviceMode;
  nativeDeviceType: 'tv' | 'phone' | null;
  settings: LauncherSettings;
  fullState?: LauncherState;
  allApps?: AppItem[];
  availableRelease: ReleaseInfo | null;
  onReleaseDetected: (release: ReleaseInfo | null) => void;
  onUpdateSettings: (patch: Partial<LauncherSettings>) => void;
  onToggleSeniorMode: (enabled: boolean) => void;
  onToggleHiddenApp?: (appId: string) => void;
  onSavePrivacyPin?: (pin: string) => void;
  onImportState?: (nextState: LauncherState) => void;
  onOpenAmbientClock?: () => void;
  onResetAll: () => void;
}

const TILE_SIZES: { id: TileSize; label: string; hint: string }[] = [
  { id: 'compact', label: 'Kompaktné', hint: '5 stĺpcov' },
  { id: 'standard', label: 'Štandardné', hint: '4 stĺpce' },
  { id: 'large', label: 'Veľké', hint: '3 stĺpce' },
];

const PHONE_LAYOUTS: { id: PhoneLayoutMode; label: string; hint: string }[] = [
  { id: 'list', label: 'Zoznam', hint: 'Jednoručný prehľad' },
  { id: 'grid', label: 'Mriežka', hint: '4 ikony v rade' },
];

const FONT_SCALES: { id: FontScale; label: string; hint: string }[] = [
  { id: 'normal', label: 'Normálne', hint: '100 %' },
  { id: 'large', label: 'Väčšie', hint: '110 %' },
  { id: 'xlarge', label: 'Extra veľké', hint: '120 %' },
];

const DEVICE_MODE_OPTIONS: { id: DeviceModePreference; label: string; hint: string }[] = [
  { id: 'auto', label: 'Automaticky', hint: 'Podľa zariadenia' },
  { id: 'tv', label: 'Televízor', hint: 'Ovládač a widgety' },
  { id: 'phone', label: 'Telefón', hint: 'Jednoručné ovládanie' },
];

const ICON_SHAPES: { id: IconShape; label: string; hint: string }[] = [
  { id: 'squircle', label: 'Zaoblený', hint: 'Štýl iOS / tvOS' },
  { id: 'circle', label: 'Kruh', hint: 'Čistý kruhový tvar' },
  { id: 'rounded', label: 'Hranatý', hint: 'Kompaktné rohy' },
];

export function AppearanceView({
  deviceMode,
  nativeDeviceType,
  settings,
  fullState,
  allApps = [],
  availableRelease,
  onReleaseDetected,
  onUpdateSettings,
  onToggleSeniorMode,
  onToggleHiddenApp,
  onSavePrivacyPin,
  onImportState,
  onOpenAmbientClock,
  onResetAll,
}: AppearanceViewProps) {
  const selectWallpaper = (wallpaper: WallpaperId) => {
    onUpdateSettings({ wallpaper });
  };

  const detectedLabel =
    nativeDeviceType === 'tv'
      ? 'Android TV'
      : nativeDeviceType === 'phone'
        ? 'Android telefón'
        : deviceMode === 'phone'
          ? 'Telefón (podľa obrazovky)'
          : 'Televízor (podľa obrazovky)';

  const visibilityToggles = [
    {
      key: 'highContrast' as const,
      label: 'Vysoký kontrast a zvýraznenie',
      desc:
        deviceMode === 'phone'
          ? 'Výraznejšie okraje kariet a silnejší kontrast textu na slnku'
          : 'Výraznejšie okraje kariet a biely dvojitý rámček pri výbere ovládačom',
    },
    {
      key: 'showClockHero' as const,
      label: 'Veľké hodiny a dátum',
      desc: 'Zobraziť čas v hornej časti domovskej obrazovky',
    },
    {
      key: 'showIconLabels' as const,
      label: 'Názvy pod ikonami',
      desc: 'Vypnutím získate ultračistý režim len s ikonami (ako Niagara / Apple)',
    },
    ...(deviceMode === 'tv'
      ? [
          {
            key: 'preferTvBanners' as const,
            label: 'Natívne TV bannery (16:9)',
            desc: 'Použiť širokouhlé logá Android TV aplikácií na domovskej obrazovke',
          },
          {
            key: 'showWidgets' as const,
            label: 'Panel widgetov a ovládania',
            desc: 'Časovač vypnutia, zvuk, počasie a pripomienky',
          },
        ]
      : []),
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
    ...(deviceMode === 'tv'
      ? [
          {
            key: 'showRemoteHints' as const,
            label: 'Nápoveda ovládania',
            desc: 'Jemný spodný riadok s klávesovými skratkami',
          },
        ]
      : []),
  ];

  return (
    <section aria-labelledby="appearance-heading" className="space-y-8 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
        <div>
          <h1
            id="appearance-heading"
            className="font-display text-3xl sm:text-4xl font-medium tracking-[-0.03em] text-white"
          >
            Vzhľad a prístupnosť
          </h1>
          <p className="text-sm text-zinc-400 mt-1.5">
            {deviceMode === 'phone'
              ? 'Prispôsobte rozloženie telefónu, čitateľnosť, pozadie a aktualizácie Marse OS.'
              : 'Nastavte čitateľnosť pre starších používateľov, pozadie, veľkosť dlaždíc a hodiny.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          {onOpenAmbientClock && (
            <button
              type="button"
              data-tv-id="open-ambient-clock-btn"
              onClick={onOpenAmbientClock}
              className="tv-focusable inline-flex items-center gap-2 px-4 py-2 min-h-[42px] text-xs font-medium rounded-full bg-white/[0.08] text-white hover:bg-white/[0.15] border border-white/[0.14] whitespace-nowrap shrink-0"
            >
              <Moon className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Nočné hodiny</span>
            </button>
          )}
          <button
            type="button"
            data-tv-id="reset-launcher-btn"
            onClick={onResetAll}
            className="tv-focusable inline-flex items-center gap-2 px-4 py-2 min-h-[42px] text-xs font-medium rounded-full bg-white/[0.06] text-zinc-200 hover:text-white hover:bg-white/[0.12] border border-white/[0.12] whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Obnoviť predvolené</span>
          </button>
        </div>
      </div>

      {deviceMode === 'tv' && (
        <nav className="settings-shortcuts" aria-label="Prejsť na nastavenie">
          {[
            ['Jednoduchá plocha', 'senior-mode-settings-toggle'],
            ['Písmo', 'font-scale-' + settings.fontScale],
            ['Dlaždice', 'tile-size-' + settings.tileSize],
            ['Aktualizácie', 'check-updates-btn'],
          ].map(([label, id]) => (
            <button key={id} data-tv-id={'jump-' + id} className="tv-focusable horizon-more"
              onClick={() => {
                const control = document.querySelector<HTMLElement>('[data-tv-id="' + id + '"]');
                control?.focus({preventScroll:true});
                control?.scrollIntoView({block:'center'});
              }}>{label}</button>
          ))}
        </nav>
      )}
      {/* Automatic TV vs Phone Device Detection Panel */}
      <div className="marse-surface relative overflow-hidden p-6 rounded-[24px] space-y-4">
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            {deviceMode === 'phone' ? (
              <Smartphone className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            ) : (
              <Tv className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            )}
            <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-white">
              Režim zariadenia
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Zistené: <span className="text-zinc-200 font-medium">{detectedLabel}</span>
          </p>
        </div>

        <p className="text-sm text-zinc-300 leading-relaxed">
          Marse OS automaticky rozpozná, či beží na televízore alebo telefóne, a podľa toho prepne
          rozloženie aj funkcie. V prípade potreby môžete režim prepnúť aj ručne.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {DEVICE_MODE_OPTIONS.map((option) => {
            const active = settings.deviceModePreference === option.id;
            return (
              <button
                key={option.id}
                type="button"
                data-tv-id={`device-mode-${option.id}`}
                aria-pressed={active}
                onClick={() => onUpdateSettings({ deviceModePreference: option.id })}
                className={`tv-focusable p-3.5 min-h-[56px] rounded-xl border text-left transition-colors ${
                  active
                    ? 'bg-white text-zinc-950 border-white'
                    : 'bg-white/[0.03] text-zinc-200 border-white/[0.09] hover:bg-white/[0.08]'
                }`}
              >
                <p className="text-sm font-semibold">{option.label}</p>
                <p className={`text-xs mt-0.5 ${active ? 'text-zinc-600' : 'text-zinc-400'}`}>
                  {option.hint}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Default Launcher setup for Android Phone & TCL / Google TV */}
      <DefaultLauncherPanel deviceMode={deviceMode} />

      {deviceMode === 'tv' && (
        <section className="marse-surface rounded-[24px] p-6 space-y-4" aria-label="Výkon Marse OS">
          <h2 className="font-display text-xl font-medium text-white">Grafický výkon TV</h2>
          <p className="text-sm text-zinc-300">Zvoľte si pomer medzi plynulosťou a vizuálnymi efektmi. Launcher Switch a všetky funkcie zostávajú v každom režime rovnaké.</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {([
              {id: 'auto', title: 'Automaticky', detail: 'Lite na slabšom hardvéri'},
              {id: 'speed', title: 'Lite / Rýchlosť', detail: 'Bez animácií a náročných efektov'},
              {id: 'quality', title: 'Studio / Kvalita', detail: 'Tapety a jemné vizuálne efekty'},
            ] as const).map((option) => (
              <button type="button" key={option.id} data-tv-id={'appearance-performance-' + option.id}
                aria-pressed={settings.tvPerformanceMode === option.id} onClick={() => onUpdateSettings({tvPerformanceMode: option.id})}
                className={'tv-focusable rounded-xl border p-4 text-left ' + (settings.tvPerformanceMode === option.id ? 'bg-white text-zinc-950 border-white' : 'bg-white/[0.05] text-white border-white/[0.14]')}>
                <span className="block font-semibold text-sm">{option.title}</span>
                <span className={'block text-xs mt-1 ' + (settings.tvPerformanceMode === option.id ? 'text-zinc-600' : 'text-zinc-400')}>{option.detail}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* TV Remote keycode 4077 & overlay side panel settings */}
      {deviceMode === 'tv' && <RemoteKeySettingsCard />}

      {/* Dedicated Senior-Friendly Accessibility Mode Panel */}
      <div
        className={`marse-surface relative overflow-hidden p-6 rounded-[24px] border flex flex-col md:flex-row md:items-center justify-between gap-6 ${
          settings.seniorMode ? 'border-white/35' : ''
        }`}
      >
        <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2.5">
            <Eye className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-white">
              Jednoduché ovládanie a veľké písmo
            </h2>
          </div>
          <p className="text-sm text-zinc-300 leading-relaxed">
            {deviceMode === 'phone'
              ? 'Zväčší písmo, ikony a dotykové tlačidlá aplikácií na telefóne a zapne vysoký kontrast pre pohodlné čítanie.'
              : 'Zväčší písmo a ikony, zvýši kontrast a zbalí ďalšie nástroje pod jedno tlačidlo. Po vypnutí sa vráti váš pôvodný vzhľad.'}
          </p>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={settings.seniorMode}
          data-tv-id="senior-mode-settings-toggle"
          onClick={() => onToggleSeniorMode(!settings.seniorMode)}
          className={`tv-focusable px-5 py-3 min-h-[46px] text-sm font-semibold rounded-full whitespace-nowrap shrink-0 ${
            settings.seniorMode
              ? 'bg-white text-zinc-950 hover:bg-zinc-200'
              : 'bg-white/[0.08] text-white border border-white/[0.18] hover:bg-white/[0.16]'
          }`}
        >
          {settings.seniorMode ? 'Prehľadný režim: Zapnutý' : 'Zapnúť prehľadný režim'}
        </button>
      </div>

      {/* Wallpaper picker */}
      <div className="space-y-3">
        <h2 className="font-display text-lg font-medium text-zinc-100">Pozadie plochy</h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {WALLPAPER_OPTIONS.map((wp) => {
            const active = settings.wallpaper === wp.id;
            return (
              <button
                key={wp.id}
                type="button"
                data-tv-id={`wallpaper-${wp.id}`}
                onClick={() => selectWallpaper(wp.id)}
                aria-pressed={active}
                className={`tv-focusable group text-left rounded-[22px] overflow-hidden border bg-[#080A0E] transition-colors ${
                  active ? 'border-[#f5dfb8] ring-1 ring-[#f5dfb8]/50' : 'border-white/[0.12] hover:border-white/35'
                }`}
              >
                <div className="relative h-28 sm:h-32 w-full bg-[#050608] overflow-hidden">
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
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-[#080A0E]/90 to-transparent"
                  />
                  {active && (
                    <span className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-[#f5dfb8] text-zinc-950 flex items-center justify-center">
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </span>
                  )}
                </div>
                <div className="p-3.5">
                  <p className="text-sm font-medium text-white truncate">{wp.name}</p>
                  <p className="text-xs text-zinc-400 mt-0.5 line-clamp-1">{wp.subtitle}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid, Typography & Visibility preferences */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="marse-surface relative overflow-hidden p-6 rounded-[24px] space-y-6">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-lg font-medium text-zinc-100">
                Veľkosť písma
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Zväčšite texty v celom prostredí Marse OS pre pohodlné čítanie.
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
                    className={`tv-focusable p-3 min-h-[56px] rounded-xl border text-left ${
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
            {deviceMode === 'phone' ? (
              <>
                <div>
                  <h2 className="font-display text-lg font-medium text-zinc-100">
                    Rozloženie obľúbených na telefóne
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    Vyberte si čistý jednoručný zoznam alebo kompaktnú mriežku ikon.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  {PHONE_LAYOUTS.map((option) => {
                    const active = settings.phoneLayout === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => onUpdateSettings({ phoneLayout: option.id })}
                        className={`p-3.5 min-h-[56px] rounded-xl border text-left ${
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
              </>
            ) : (
              <>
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
              </>
            )}
          </div>

          <div className="space-y-3 pt-4 border-t border-white/[0.08]">
            <div>
              <h2 className="font-display text-lg font-medium text-zinc-100">
                Tvar ikon aplikácií
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Zmeňte geometriu ikon v štýle prémiových launcherov.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {ICON_SHAPES.map((option) => {
                const active = (settings.iconShape ?? 'squircle') === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    data-tv-id={`icon-shape-${option.id}`}
                    aria-pressed={active}
                    onClick={() => onUpdateSettings({ iconShape: option.id })}
                    className={`tv-focusable p-3 min-h-[56px] rounded-xl border text-left ${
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

        <div className="marse-surface relative overflow-hidden p-6 rounded-[24px] space-y-3">
          <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
          <h2 className="font-display text-lg font-medium text-zinc-100">
            Zobrazenie a kontrast
          </h2>

          {visibilityToggles.map((toggle) => {
            const checked =
              toggle.key === 'showIconLabels'
                ? settings.showIconLabels !== false
                : toggle.key === 'preferTvBanners'
                  ? settings.preferTvBanners !== false
                  : settings[toggle.key];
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
                  data-tv-id={`toggle-${toggle.key}`}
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

      {/* Hidden Apps & Privacy PIN Lock */}
      {onToggleHiddenApp && onSavePrivacyPin && (
        <HiddenAppsPanel
          allApps={allApps}
          hiddenAppIds={fullState?.hiddenAppIds ?? []}
          privacyPin={settings.privacyPin ?? ''}
          onToggleHiddenApp={onToggleHiddenApp}
          onSavePrivacyPin={onSavePrivacyPin}
        />
      )}

      {/* Backup & Restore JSON */}
      {fullState && onImportState && (
        <BackupRestoreCard state={fullState} onImportState={onImportState} />
      )}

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
