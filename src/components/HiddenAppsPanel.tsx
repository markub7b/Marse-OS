import { useMemo, useState } from 'react';
import { Eye, EyeOff, Lock, Search, Unlock } from 'lucide-react';
import { AppItem } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';
import { PinLockModal } from './PinLockModal';

interface HiddenAppsPanelProps {
  allApps: AppItem[];
  hiddenAppIds: string[];
  privacyPin: string;
  onToggleHiddenApp: (appId: string) => void;
  onSavePrivacyPin: (pin: string) => void;
}

export function HiddenAppsPanel({
  allApps,
  hiddenAppIds,
  privacyPin,
  onToggleHiddenApp,
  onSavePrivacyPin,
}: HiddenAppsPanelProps) {
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const [pinModal, setPinModal] = useState<'set' | 'verify-open' | 'verify-clear' | null>(null);

  const hiddenSet = useMemo(() => new Set(hiddenAppIds), [hiddenAppIds]);
  const hasPin = privacyPin.length === 4;

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [...allApps].sort((a, b) => {
      const ah = hiddenSet.has(a.id) ? 0 : 1;
      const bh = hiddenSet.has(b.id) ? 0 : 1;
      if (ah !== bh) return ah - bh;
      return a.name.localeCompare(b.name, 'sk');
    });
    if (!q) return sorted;
    return sorted.filter(
      (app) =>
        app.name.toLowerCase().includes(q) || app.packageId.toLowerCase().includes(q)
    );
  }, [allApps, hiddenSet, query]);

  const handleTogglePanel = () => {
    if (!expanded && hasPin) {
      setPinModal('verify-open');
      return;
    }
    setExpanded((v) => !v);
  };

  return (
    <>
      <div className="marse-surface relative overflow-hidden p-6 rounded-[24px] space-y-4">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent"
        />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <EyeOff className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl font-medium tracking-[-0.015em] text-white">
              Skryté aplikácie a PIN zámok
            </h2>
          </div>
          <p className="text-xs text-zinc-400 tabular-nums">
            {hiddenAppIds.length} skrytých · {hasPin ? 'PIN aktívny' : 'Bez PIN'}
          </p>
        </div>

        <p className="text-sm text-zinc-300 leading-relaxed">
          Skryte aplikácie, ktoré nechcete vidieť na domovskej obrazovke ani v hlavnom zozname.
          Voliteľný 4-miestny PIN chráni prístup k skrytým aplikáciám v prostredí Marse OS (nejde o
          systémový zámok Androidu).
        </p>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            data-tv-id="hidden-manage-btn"
            onClick={handleTogglePanel}
            className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full bg-white text-zinc-950 hover:bg-zinc-200 text-xs font-semibold whitespace-nowrap"
          >
            {expanded ? (
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {expanded ? 'Zavrieť zoznam' : hasPin ? 'Odomknúť správu skrytých' : 'Spravovať skryté'}
            </span>
          </button>

          {hasPin ? (
            <>
              <button
                type="button"
                data-tv-id="pin-change-btn"
                onClick={() => setPinModal('set')}
                className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white text-xs font-medium whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Zmeniť PIN</span>
              </button>
              <button
                type="button"
                data-tv-id="pin-remove-btn"
                onClick={() => setPinModal('verify-clear')}
                className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full bg-white/[0.05] hover:bg-rose-500/20 border border-white/[0.10] text-zinc-200 hover:text-rose-200 text-xs font-medium whitespace-nowrap"
              >
                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Zrušiť PIN</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              data-tv-id="pin-set-btn"
              onClick={() => setPinModal('set')}
              className="tv-focusable inline-flex items-center gap-2 px-4 py-2.5 min-h-[42px] rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.14] text-white text-xs font-medium whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Nastaviť 4-miestny PIN</span>
            </button>
          )}
        </div>

        {expanded && (
          <div className="space-y-3 pt-3 border-t border-white/[0.08]">
            <div className="relative">
              <Search
                className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Hľadať aplikáciu na skrytie"
                placeholder="Hľadať aplikáciu..."
                className="w-full min-h-[42px] pl-10 pr-4 rounded-full bg-white/[0.05] border border-white/[0.11] text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-white/35"
              />
            </div>

            <div className="max-h-72 overflow-y-auto marse-liquid-inset rounded-[20px] divide-y divide-white/[0.06]">
              {filteredApps.length === 0 ? (
                <p className="p-4 text-xs text-zinc-400 text-center">
                  Nenašli sa žiadne aplikácie.
                </p>
              ) : (
                filteredApps.map((app) => {
                  const isHidden = hiddenSet.has(app.id);
                  return (
                    <div
                      key={app.id}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-[11px] border border-white/[0.12] flex items-center justify-center shrink-0 overflow-hidden ${
                            isHidden ? 'opacity-50 grayscale' : ''
                          }`}
                          style={{ backgroundColor: app.surfaceHex }}
                        >
                          <AppBrandIcon
                            icon={app.icon}
                            accentHex={app.accentHex}
                            iconDataUrl={app.iconDataUrl}
                            size="sm"
                          />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-white truncate">{app.name}</p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {isHidden ? 'Skrytá v hlavnom zozname' : 'Viditeľná'}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-tv-id={`hide-toggle-${app.id}`}
                        onClick={() => onToggleHiddenApp(app.id)}
                        className={`tv-focusable min-h-[36px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                          isHidden
                            ? 'bg-white text-zinc-950 font-semibold'
                            : 'bg-white/[0.06] text-zinc-200 border border-white/[0.12] hover:bg-white/[0.13]'
                        }`}
                      >
                        {isHidden ? 'Zobraziť' : 'Skryť'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {pinModal === 'set' && (
        <PinLockModal
          title="Nastaviť nový PIN"
          subtitle="Zadajte 4-miestny kód pre skryté aplikácie."
          confirmNewPin
          onSuccess={(newPin) => {
            onSavePrivacyPin(newPin);
            setPinModal(null);
          }}
          onCancel={() => setPinModal(null)}
        />
      )}

      {pinModal === 'verify-open' && (
        <PinLockModal
          title="Odomknúť skryté aplikácie"
          subtitle="Zadajte váš 4-miestny PIN kód."
          expectedPin={privacyPin}
          onSuccess={() => {
            setPinModal(null);
            setExpanded(true);
          }}
          onCancel={() => setPinModal(null)}
        />
      )}

      {pinModal === 'verify-clear' && (
        <PinLockModal
          title="Zrušiť PIN zámok"
          subtitle="Potvrďte aktuálny 4-miestny PIN kód."
          expectedPin={privacyPin}
          onSuccess={() => {
            onSavePrivacyPin('');
            setPinModal(null);
          }}
          onCancel={() => setPinModal(null)}
        />
      )}
    </>
  );
}
