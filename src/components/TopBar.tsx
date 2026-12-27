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
  { id: 'optimize', label: 'Údržba' },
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
    <header className="relative z-20 flex items-center justify-between gap-2 sm:gap-8 px-4 sm:px-10 lg:px-14 h-16 sm:h-[76px] bg-[#06070B]/65 backdrop-blur-md border-b border-white/[0.08]">
      {/* Zone 1: Single-line brand wordmark */}
      <button
        type="button"
        data-tv-id="nav-brand"
        onClick={() => onTabChange('home')}
        className="tv-focusable inline-flex items-center gap-2.5 font-display text-base sm:text-xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0 rounded-lg px-1.5 py-1"
      >
        <span
          aria-hidden="true"
          className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-white text-zinc-950 font-display text-xs sm:text-sm font-bold flex items-center justify-center shadow-sm"
        >
          M
        </span>
        <span>Marse OS</span>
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
              className={`tv-focusable relative py-2 px-1 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 rounded-md transition-colors ${
                isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[15px] sm:-bottom-[20px] h-[2px] rounded-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.65)]"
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
            className="tv-focusable inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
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
            className={`tv-focusable inline-flex items-center gap-1.5 sm:gap-2 px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-xl whitespace-nowrap shrink-0 ${
              editMode
                ? 'bg-white text-zinc-950 hover:bg-zinc-200'
                : 'bg-white/[0.08] text-zinc-100 border border-white/12 hover:bg-white/[0.15]'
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
