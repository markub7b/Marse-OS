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
  const [line, setLine] = useState({ left: 0, width: 0, ready: false });

  const syncLine = () => {
    const navEl = navRef.current;
    const activeEl = tabRefs.current[activeTab];
    if (!navEl || !activeEl) return;
    const navRect = navEl.getBoundingClientRect();
    const tabRect = activeEl.getBoundingClientRect();
    setLine({
      left: Math.round(tabRect.left - navRect.left + 8),
      width: Math.max(16, Math.round(tabRect.width - 16)),
      ready: true,
    });
  };

  useLayoutEffect(() => {
    syncLine();
  }, [activeTab]);

  useEffect(() => {
    window.addEventListener('resize', syncLine, { passive: true });
    return () => window.removeEventListener('resize', syncLine);
  }, [activeTab]);

  return (
    <header className="marse-tv-header relative z-20 w-full">
      <div className="max-w-[1400px] mx-auto flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-10 lg:px-16 h-16 sm:h-[76px] border-b border-white/[0.07]">
        {/* Zone 1: Pure 1-line brand wordmark */}
        <button
          type="button"
          data-tv-id="nav-brand"
          onClick={() => onTabChange('home')}
          className="tv-focusable font-display text-lg sm:text-[21px] font-semibold tracking-[-0.025em] text-white whitespace-nowrap shrink-0 rounded-lg px-2 py-1"
        >
          Marse OS
        </button>

        {/* Zone 2: Unboxed typographic navigation with razor-thin sliding underline */}
        <nav
          ref={navRef}
          aria-label="Hlavná navigácia"
          className="relative flex items-center gap-1 sm:gap-5"
        >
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
                className={`tv-focusable relative z-10 py-2 px-2.5 sm:px-3 text-xs sm:text-[14px] font-medium whitespace-nowrap shrink-0 rounded-lg ${
                  isActive ? 'text-white' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}

          <span
            aria-hidden="true"
            className="marse-nav-line pointer-events-none absolute bottom-0 left-0 h-[1.5px] rounded-full bg-white"
            style={{
              width: `${line.width}px`,
              opacity: line.ready ? 1 : 0,
              transform: `translate3d(${line.left}px, 0, 0)`,
            }}
          />
        </nav>

        {/* Zone 3: Single contextual action */}
        <div className="flex items-center shrink-0">
          {activeTab === 'apps' ? (
            <button
              type="button"
              data-tv-id="nav-primary-action"
              onClick={onOpenCustomAppModal}
              aria-label="Vlastná aplikácia"
              className="tv-focusable inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-[13px] font-semibold rounded-lg bg-white text-zinc-950 hover:bg-zinc-200 whitespace-nowrap shrink-0"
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
              className={`tv-focusable inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-[13px] font-medium rounded-lg whitespace-nowrap shrink-0 ${
                editMode
                  ? 'bg-white text-zinc-950 hover:bg-zinc-200 font-semibold'
                  : 'text-zinc-200 hover:text-white border border-white/[0.14] hover:border-white/30 bg-white/[0.03]'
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
                  <span className="hidden sm:inline">Upraviť plochu</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
