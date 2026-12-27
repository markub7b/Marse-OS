import { ArrowLeft } from 'lucide-react';
import { CATEGORY_LABELS } from '../data/catalog';
import { AppItem } from '../types/launcher';
import { AppBrandIcon } from './AppBrandIcon';

interface AppLaunchOverlayProps {
  app: AppItem;
  onExit: () => void;
}

export function AppLaunchOverlay({ app, onExit }: AppLaunchOverlayProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="launched-app-title"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 bg-[#07080B]/95 backdrop-blur-xl"
    >
      <div
        className="w-full max-w-md rounded-3xl p-8 border border-white/12 text-center space-y-6"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 0%, ${app.surfaceHex}EE 0%, rgba(11,13,18,0.96) 75%)`,
        }}
      >
        <div className="mx-auto w-20 h-20 rounded-2xl bg-white/[0.07] border border-white/12 flex items-center justify-center">
          <AppBrandIcon icon={app.icon} accentHex={app.accentHex} size="lg" />
        </div>

        <div className="space-y-1.5">
          <h2
            id="launched-app-title"
            className="font-display text-2xl font-medium text-white"
          >
            {app.name}
          </h2>
          <p className="text-sm text-zinc-400">
            {CATEGORY_LABELS[app.category]} · {app.subtitle}
          </p>
          <p className="text-xs font-mono text-zinc-500 pt-1">{app.packageId}</p>
        </div>

        <div className="pt-2">
          <button
            type="button"
            autoFocus
            onClick={onExit}
            className="tv-focusable inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl bg-white text-zinc-950 hover:bg-zinc-200"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Späť na plochu</span>
          </button>
          <p className="mt-3 text-xs text-zinc-500">
            Stlačte Esc alebo Backspace pre okamžitý návrat
          </p>
        </div>
      </div>
    </div>
  );
}
