import { useCallback, useEffect, useRef, useState } from 'react';

interface MarseBootSplashProps {
  onDone: () => void;
}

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
    }, 480);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(finish, 2050);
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
      {/* Ambient liquid-light orb */}
      <div
        aria-hidden="true"
        className="marse-splash-orb pointer-events-none absolute w-[520px] h-[520px] sm:w-[680px] sm:h-[680px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(168,208,255,0.22) 0%, rgba(125,211,252,0.08) 36%, rgba(16,185,129,0.03) 56%, transparent 72%)',
        }}
      />

      {/* Specular hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(78vw,460px)] h-px bg-gradient-to-r from-transparent via-white/18 to-transparent mt-7"
      />

      {/* Wordmark with sweeping light sheen */}
      <div className="relative overflow-hidden px-4 py-1">
        <h1 className="marse-splash-wordmark font-display text-[44px] sm:text-[68px] lg:text-[78px] font-semibold leading-none tracking-[-0.04em] bg-gradient-to-b from-white via-white to-zinc-400 bg-clip-text text-transparent">
          Marse OS
        </h1>
        <span
          aria-hidden="true"
          className="marse-splash-sheen pointer-events-none absolute inset-y-0 left-0 w-24 bg-gradient-to-r from-transparent via-white/40 to-transparent"
        />
      </div>

      {/* Creator credit */}
      <p className="marse-splash-credit mt-6 text-xs sm:text-sm font-medium tracking-[0.20em] uppercase text-zinc-300/90">
        vytvoril Marcel Kubašek
      </p>
    </div>
  );
}
