import { Check, Plus, Settings, SlidersHorizontal, Home, LayoutGrid, Gauge, Palette, Search, Repeat2 } from 'lucide-react';
import type { NavTab } from '../types/launcher';

interface TopBarProps {
  activeTab: NavTab;
  onTabChange: (tab: NavTab) => void;
  editMode: boolean;
  onToggleEditMode: () => void;
  onOpenCustomAppModal: () => void;
  onOpenQuickSettings?: () => void;
  onOpenSearch?: () => void;
  onOpenSwitcher?: () => void;
}

const NAV_ITEMS = [
  { id: 'home', label: 'Domov', icon: Home },
  { id: 'apps', label: 'Aplikácie', icon: LayoutGrid },
  { id: 'optimize', label: 'Údržba', icon: Gauge },
  { id: 'appearance', label: 'Nastavenia', icon: Palette },
] as const;

export function TopBar({
  activeTab, onTabChange, editMode, onToggleEditMode, onOpenCustomAppModal,
  onOpenQuickSettings, onOpenSearch, onOpenSwitcher,
}: TopBarProps) {
  return (
    <header className="marse-tv-header marse-nova-header relative z-20 w-full">
      <div className="nova-header-inner">
        <button type="button" className="tv-focusable nova-brand" onClick={() => onTabChange('home')} data-tv-id="nav-brand" aria-label="Marse OS domov">
          <span className="nova-logo" aria-hidden="true"><span>M</span><i /></span>
          <span className="nova-brand-text"><strong>MARSE OS</strong><small>H O R I Z O N</small></span>
        </button>
        <nav className="nova-nav" aria-label="Hlavná navigácia">
          {NAV_ITEMS.map(({id, icon: Icon, label}) => (
            <button type="button" key={id} data-tv-id={'nav-' + id} aria-current={activeTab === id ? 'page' : undefined}
              onClick={() => onTabChange(id)} className="tv-focusable nova-nav-item">
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="nova-nav-tools">
          {onOpenSearch && <button type="button" className="tv-focusable nova-nav-icon" data-tv-id="nav-search" aria-label="Hľadať aplikáciu" onClick={onOpenSearch}><Search className="w-5 h-5" /></button>}
          {onOpenSwitcher && <button type="button" className="tv-focusable nova-nav-icon nova-nav-switch" data-tv-id="nav-switcher" aria-label="Launcher Switch" onClick={onOpenSwitcher}><Repeat2 className="w-5 h-5" /></button>}
          {onOpenQuickSettings && <button type="button" className="tv-focusable nova-nav-icon" data-tv-id="nav-quick-settings" aria-label="Rýchle nastavenia TV" onClick={onOpenQuickSettings}><Settings className="w-5 h-5" /></button>}
          <button type="button" data-tv-id="nav-primary-action" className="tv-focusable nova-nav-icon" aria-label={activeTab === 'apps' ? 'Vlastná aplikácia' : editMode ? 'Hotovo' : 'Upraviť plochu'}
            onClick={activeTab === 'apps' ? onOpenCustomAppModal : onToggleEditMode}>
            {activeTab === 'apps' ? <Plus className="w-5 h-5" /> : editMode ? <Check className="w-5 h-5" /> : <SlidersHorizontal className="w-5 h-5" />}
          </button>
        </div>
      </div>
    </header>
  );
}
