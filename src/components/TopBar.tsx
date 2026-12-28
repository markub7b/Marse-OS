import { Check, Plus, Settings, SlidersHorizontal, Home, LayoutGrid, Gauge, Palette } from 'lucide-react';
import { NavTab } from '../types/launcher';

interface TopBarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  editMode: boolean;
  onToggleEditMode: () => void;
  onOpenCustomAppModal: () => void;
  onOpenQuickSettings?: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'home', label: 'Domov' },
  { id: 'apps', label: 'Aplikácie' },
  { id: 'optimize', label: 'Údržba' },
  { id: 'appearance', label: 'Vzhľad' },
];

export function TopBar({
  activeTab,
  onTabChange,
  editMode,
  onToggleEditMode,
  onOpenCustomAppModal,
  onOpenQuickSettings,
}: TopBarProps) {
  return (
    <header className="marse-tv-header relative z-20 w-full">
      <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-10 lg:px-16 h-[64px] sm:h-[72px]">
        {/* Zone 1: Pure 1-line brand wordmark */}
        <button
          type="button"
          data-tv-id="nav-brand"
          onClick={() => onTabChange('home')}
          className="tv-focusable font-display text-lg sm:text-[22px] font-semibold tracking-[-0.03em] text-white whitespace-nowrap shrink-0 rounded-full px-3 py-1.5"
        >
          <span className="marse-wordmark"><span className="marse-wordmark-emblem" aria-hidden="true">M</span><span>Marse <b>OS</b></span></span>
        </button>

        {/* Zone 2: Floating Apple visionOS Dark Liquid Glass Navigation Capsule */}
        <nav
          aria-label="Hlavná navigácia"
          className="marse-floating-nav relative flex items-center p-1.5 rounded-full gap-0.5 sm:gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeTab === item.id;
            const Icon = ({ home: Home, apps: LayoutGrid, optimize: Gauge, appearance: Palette })[item.id];
            return (
              <button
                key={item.id}
                type="button"
                data-tv-id={`nav-${item.id}`}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => onTabChange(item.id)}
                className={`tv-focusable marse-nav-link relative z-10 inline-flex items-center gap-1.5 py-2 px-3.5 sm:px-5 text-xs sm:text-[13.5px] font-medium whitespace-nowrap shrink-0 rounded-full ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Quick Settings gear + single contextual liquid glass action */}
        <div className="flex items-center gap-2 shrink-0">
          {onOpenQuickSettings && (
            <button
              type="button"
              data-tv-id="nav-quick-settings"
              onClick={onOpenQuickSettings}
              aria-label="Rýchle nastavenia TV"
              className="tv-focusable marse-floating-nav w-10 h-10 sm:w-[42px] sm:h-[42px] rounded-full inline-flex items-center justify-center text-zinc-200 hover:text-white shrink-0"
            >
              <Settings className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          {activeTab === 'apps' ? (
            <button
              type="button"
              data-tv-id="nav-primary-action"
              onClick={onOpenCustomAppModal}
              aria-label="Vlastná aplikácia"
              className="tv-focusable inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs sm:text-[13px] font-semibold rounded-full bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Vlastná aplikácia</span>
            </button>
          ) : (
            <button
              type="button"
              data-tv-id="nav-primary-action"
              onClick={onToggleEditMode}
              aria-label={editMode ? 'Hotovo' : 'Upraviť plochu'}
              className={`tv-focusable inline-flex items-center gap-2 px-4 sm:px-5 py-2.5 text-xs sm:text-[13px] font-medium rounded-full whitespace-nowrap shrink-0 ${
                editMode
                  ? 'bg-white text-zinc-950 hover:bg-zinc-200 font-semibold'
                  : 'marse-floating-nav text-zinc-100 hover:text-white'
              }`}
            >
              {editMode ? (
                <>
                  <Check className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">Hotovo</span>
                </>
              ) : (
                <>
                  <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Upraviť</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
