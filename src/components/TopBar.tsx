import { useEffect, useLayoutEffect, useRef, useState } from 'react';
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
  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Partial<Record<NavTab, HTMLButtonElement | null>>>({});
  const [indicator, setIndicator] = useState({ left: 0, width: 0, ready: false });

  const syncIndicator = () => {
    const navEl = navRef.current;
    const activeEl = tabRefs.current[activeTab];
    if (!navEl || !activeEl) return;
    const navRect = navEl.getBoundingClientRect();
    const tabRect = activeEl.getBoundingClientRect();
    setIndicator({
      left: Math.round(tabRect.left - navRect.left),
      width: Math.round(tabRect.width),
      ready: true,
    });
  };

  useLayoutEffect(() => {
    syncIndicator();
  }, [activeTab]);

  useEffect(() => {
    window.addEventListener('resize', syncIndicator, { passive: true });
    return () => window.removeEventListener('resize', syncIndicator);
  }, [activeTab]);

  return (
    <header className="marse-tv-header relative z-20 flex items-center justify-between gap-2 sm:gap-8 px-4 sm:px-10 lg:px-14 h-16 sm:h-[78px] border-b border-white/[0.08]">
      {/* Zone 1: Single-line brand wordmark */}
      <button
        type="button"
        data-tv-id="nav-brand"
        onClick={() => onTabChange('home')}
        className="tv-focusable inline-flex items-center gap-2.5 font-display text-base sm:text-xl font-semibold tracking-tight text-white whitespace-nowrap shrink-0 rounded-xl px-2 py-1.5"
      >
        <span
          aria-hidden="true"
          className="w-7 h-7 rounded-lg bg-gradient-to-br from-white via-zinc-100 to-zinc-300 text-zinc-950 font-display text-sm font-bold flex items-center justify-center shadow-[0_6px_18px_rgba(255,255,255,0.24)]"
        >
          M
        </span>
        <span>Marse OS</span>
      </button>

      {/* Zone 2: Clean typographic navigation links with gliding glass pill indicator */}
      <nav
        ref={navRef}
        aria-label="Hlavná navigácia"
        className="relative flex items-center gap-1.5 sm:gap-2 p-1 rounded-2xl bg-white/[0.04] border border-white/[0.08]"
      >
        {/* Gliding active frosted glass pill */}
        <span
          aria-hidden="true"
          className="marse-nav-pill pointer-events-none absolute top-1 bottom-1 left-0 rounded-xl bg-white/[0.12] border border-white/[0.16] shadow-[0_6px_20px_-6px_rgba(255,255,255,0.25)]"
          style={{
            width: `${indicator.width}px`,
            opacity: indicator.ready ? 1 : 0,
            transform: `translate3d(${indicator.left}px, 0, 0)`,
          }}
        />

        {NAV_ITEMS.map((item) => {
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[item.id] = el;
              }}
              type="button"
              data-tv-id={`nav-${item.id}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onTabChange(item.id)}
              className={`tv-focusable relative z-10 py-2 px-3 sm:px-4 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 rounded-xl transition-colors ${
                isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {item.label}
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
            className="tv-focusable inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-xl bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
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
            className={`tv-focusable inline-flex items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-xl whitespace-nowrap shrink-0 ${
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
