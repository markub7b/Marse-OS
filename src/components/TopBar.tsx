import { Check, Plus, SlidersHorizontal } from 'lucide-react';
import { NavTab } from '../types/launcher';

interface TopBarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  editMode: boolean;
  onToggleEditMode: () => void;
  onOpenCustomAppModal: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: 'home', label: 'Domov' },
  { id: 'apps', label: 'Aplikácie' },
  { id: 'appearance', label: 'Vzhľad' },
];

export function TopBar({
  activeTab,
  onTabChange,
  editMode,
  onToggleEditMode,
  onOpenCustomAppModal,
}: TopBarProps) {
  return (
    <header className="relative z-20 flex items-center justify-between gap-2 sm:gap-8 px-3 sm:px-10 lg:px-14 h-16 sm:h-20 border-b border-white/[0.07]">
      {/* Zone 1: Single-line brand wordmark */}
      <button
        type="button"
        data-tv-id="nav-brand"
        onClick={() => onTabChange('home')}
        className="tv-focusable font-display text-base sm:text-xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0 rounded-md px-1 py-1"
      >
        Marse OS
      </button>

      {/* Zone 2: Clean typographic navigation links */}
      <nav aria-label="Hlavná navigácia" className="flex items-center gap-3 sm:gap-8">
        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-tv-id={`nav-${item.id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onTabChange(item.id)}
              className={`tv-focusable relative py-2 px-0.5 sm:px-1 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 rounded-sm transition-colors ${
                isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[15px] sm:-bottom-[21px] h-[2px] bg-white"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Single primary contextual action */}
      <div className="flex items-center shrink-0">
        {activeTab === 'apps' ? (
          <button
            type="button"
            data-tv-id="nav-primary-action"
            onClick={onOpenCustomAppModal}
            aria-label="Vlastná aplikácia"
            className="tv-focusable inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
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
            className={`tv-focusable inline-flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium rounded-lg whitespace-nowrap shrink-0 ${
              editMode
                ? 'bg-white text-zinc-950 hover:bg-zinc-200'
                : 'bg-white/[0.08] text-zinc-100 border border-white/10 hover:bg-white/[0.14]'
            }`}
          >
            {editMode ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Hotovo</span>
              </>
            ) : (
              <>
                <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                <span className="hidden sm:inline">Upraviť plochu</span>
              </>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
