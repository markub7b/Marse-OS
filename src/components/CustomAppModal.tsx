import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import {
  CATEGORY_LABELS,
  CUSTOM_APP_COLORS,
  CUSTOM_APP_ICONS,
} from '../data/catalog';
import { AppCategory, AppIconKey, CustomAppDraft } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';
import { TvTextInput } from './TvTextInput';

interface CustomAppModalProps {
  onClose: () => void;
  onSubmit: (draft: CustomAppDraft) => { ok: true } | { ok: false; error: string };
}

const CATEGORIES: AppCategory[] = ['video', 'hudba', 'hry', 'nastroje'];

export function CustomAppModal({ onClose, onSubmit }: CustomAppModalProps) {
  const [name, setName] = useState('');
  const [packageId, setPackageId] = useState('');
  const [category, setCategory] = useState<AppCategory>('video');
  const [accentHex, setAccentHex] = useState(CUSTOM_APP_COLORS[2].accentHex);
  const [icon, setIcon] = useState<AppIconKey>('tv');
  const [error, setError] = useState<string | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const rafId = window.requestAnimationFrame(() => {
      const firstInput = document.querySelector<HTMLElement>('[data-tv-id="custom-app-name-input"]');
      if (firstInput) {
        firstInput.focus({ preventScroll: true });
        window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
      }
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      document.body.style.overflow = prevOverflow;
      const prev = previousFocusRef.current;
      if (prev && prev.isConnected) {
        window.requestAnimationFrame(() => {
          prev.focus({ preventScroll: true });
          window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
        });
      }
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const result = onSubmit({ name, packageId, category, accentHex, icon });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="custom-app-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-black/80"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="marse-modal-enter w-full max-w-lg rounded-3xl bg-[#0D1017] border border-white/14 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-white/[0.08]">
          <div>
            <h2 id="custom-app-title" className="font-display text-xl font-medium text-white">
              Pridať vlastnú aplikáciu
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Vytvorte odkaz na sideloadovanú aplikáciu alebo webový prehrávač.
            </p>
          </div>
          <button
            type="button"
            data-tv-id="custom-app-close"
            onClick={onClose}
            aria-label="Zavrieť formulár"
            className="tv-focusable p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label htmlFor="custom-app-name" className="block text-xs font-medium text-zinc-300">
              Názov aplikácie
            </label>
            <TvTextInput
              id="custom-app-name"
              tvId="custom-app-name-input"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="napr. Moja IPTV alebo GeForce NOW"
              className="tv-focusable mt-1.5 w-full px-3.5 pr-20 py-2.5 text-sm bg-white/[0.05] border border-white/12 rounded-xl text-white placeholder:text-zinc-500"
            />
            {error && (
              <p role="alert" className="mt-1.5 text-xs text-red-400">
                {error}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="custom-app-package"
              className="block text-xs font-medium text-zinc-300"
            >
              Android balík alebo URL (voliteľné)
            </label>
            <TvTextInput
              id="custom-app-package"
              tvId="custom-app-package-input"
              type="text"
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              placeholder="napr. com.nvidia.geforcenow"
              className="tv-focusable mt-1.5 w-full px-3.5 pr-20 py-2.5 text-sm font-mono bg-white/[0.05] border border-white/12 rounded-xl text-white placeholder:text-zinc-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-xs font-medium text-zinc-300 mb-2">Kategória</span>
              <div className="grid grid-cols-2 gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    data-tv-id={`custom-cat-${cat}`}
                    onClick={() => setCategory(cat)}
                    className={`tv-focusable py-2 px-2.5 text-xs font-medium rounded-lg border ${
                      category === cat
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-white/[0.04] text-zinc-300 border-white/10 hover:bg-white/[0.08]'
                    }`}
                  >
                    {CATEGORY_LABELS[cat]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-300 mb-2">Ikona</span>
              <div className="flex flex-wrap gap-1.5">
                {CUSTOM_APP_ICONS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    data-tv-id={`custom-icon-${item.key}`}
                    onClick={() => setIcon(item.key)}
                    aria-label={`Ikona ${item.label}`}
                    className={`tv-focusable p-2 rounded-lg border ${
                      icon === item.key
                        ? 'bg-white/[0.15] border-white/50'
                        : 'bg-white/[0.04] border-white/10 hover:bg-white/[0.08]'
                    }`}
                  >
                    <AppBrandIcon icon={item.key} accentHex={accentHex} size="sm" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-zinc-300 mb-2">Farebný akcent</span>
            <div className="flex items-center gap-2.5">
              {CUSTOM_APP_COLORS.map((c) => (
                <button
                  key={c.accentHex}
                  type="button"
                  data-tv-id={`custom-color-${c.name}`}
                  onClick={() => setAccentHex(c.accentHex)}
                  aria-label={`Farba ${c.name}`}
                  className={`tv-focusable w-7 h-7 rounded-full border-2 ${
                    accentHex === c.accentHex ? 'border-white scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c.accentHex }}
                />
              ))}
            </div>
          </div>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              data-tv-id="custom-app-cancel"
              onClick={onClose}
              className="tv-focusable px-4 py-2 text-sm font-medium rounded-lg bg-white/[0.07] text-zinc-200 hover:bg-white/[0.14]"
            >
              Zrušiť
            </button>
            <button
              type="submit"
              data-tv-id="custom-app-submit"
              className="tv-focusable px-4 py-2 text-sm font-medium rounded-lg bg-white text-zinc-950 hover:bg-zinc-200"
            >
              Uložiť a pripnúť
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
