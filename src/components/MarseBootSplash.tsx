import { useCallback, useEffect, useRef, useState } from 'react';

interface MarseBootSplashProps {
  onDone: () => void;
}

/**
 * Lightweight 60fps GPU-composited boot & standby-wake splash for Android TV.
 * Uses strictly opacity + transform (translate3d / scale) — zero letter-spacing
 * relayout, zero bg-clip-text, zero skew sheen, zero scaling gradient blur.
 */
export function MarseBootSplash({ onDone }: MarseBootSplashProps) {
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setLeaving(true);
    window.setTimeout(() => {
      onDoneRef.current();
    }, 340);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(finish, 1850);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [finish]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Marse OS vytvoril Marcel Kubašek"
      data-testid="marse-boot-splash"
      onClick={finish}
      className={`fixed inset-0 z-[95] flex flex-col items-center justify-center bg-[#040508] select-none cursor-pointer overflow-hidden ${
        leaving ? 'marse-splash-leaving pointer-events-none' : ''
      }`}
    >
      {/* Static-size ambient radial glow (animates opacity ONLY for Mali 60fps) */}
      <div
        aria-hidden="true"
        className="marse-splash-glow pointer-events-none absolute w-[460px] h-[460px] sm:w-[560px] sm:h-[560px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(168,208,255,0.20) 0%, rgba(125,211,252,0.06) 42%, transparent 72%)',
        }}
      />

      {/* Solid crisp wordmark (no bg-clip-text / no letter-spacing anim) */}
      <h1 className="marse-splash-wordmark relative font-display text-[48px] sm:text-[68px] lg:text-[78px] font-semibold leading-none tracking-[-0.035em] text-[#F8FAFC]">
        Marse OS
      </h1>

      {/* Razor-thin expanding accent rule (scaleX only) */}
      <span
        aria-hidden="true"
        className="marse-splash-line relative mt-5 block w-[min(62vw,300px)] h-px bg-gradient-to-r from-transparent via-white/45 to-transparent"
      />

      {/* Creator credit */}
      <p className="marse-splash-credit relative mt-5 text-xs sm:text-sm font-medium tracking-[0.18em] uppercase text-zinc-300/90">
        vytvoril Marcel Kubašek
      </p>
    </div>
  );
}
