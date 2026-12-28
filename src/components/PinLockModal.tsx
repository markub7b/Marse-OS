import { useEffect, useState } from 'react';
import { Delete, Lock, X } from 'lucide-react';
import { triggerHapticTick } from '../logic/androidBridge';

interface PinLockModalProps {
  title: string;
  subtitle: string;
  expectedPin?: string;
  confirmNewPin?: boolean;
  onSuccess: (pin: string) => void;
  onCancel: () => void;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;

export function PinLockModal({
  title,
  subtitle,
  expectedPin,
  confirmNewPin = false,
  onSuccess,
  onCancel,
}: PinLockModalProps) {
  const [digits, setDigits] = useState('');
  const [firstPin, setFirstPin] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleComplete = (code: string) => {
    if (expectedPin !== undefined) {
      if (code === expectedPin) {
        onSuccess(code);
      } else {
        setError('Nesprávny PIN kód. Skúste znova.');
        setDigits('');
      }
      return;
    }

    if (confirmNewPin && firstPin === null) {
      setFirstPin(code);
      setDigits('');
      setError(null);
      return;
    }

    if (confirmNewPin && firstPin !== null) {
      if (code !== firstPin) {
        setError('Kódy sa nezhodujú. Zadajte nový PIN znova.');
        setFirstPin(null);
        setDigits('');
        return;
      }
    }

    onSuccess(code);
  };

  const pushDigit = (d: string) => {
    if (digits.length >= 4) return;
    triggerHapticTick();
    setError(null);
    const next = digits + d;
    setDigits(next);
    if (next.length === 4) {
      window.setTimeout(() => handleComplete(next), 90);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setDigits((prev) => prev.slice(0, -1));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  const activeSubtitle =
    confirmNewPin && firstPin !== null ? 'Pre potvrdenie zadajte rovnaký PIN ešte raz.' : subtitle;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      data-testid="pin-lock-modal"
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-[#040508]/80"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="marse-vision-modal marse-modal-enter relative w-full max-w-[340px] rounded-[28px] p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-[14px] bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4 text-white" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-medium text-white truncate">{title}</h2>
              <p className="text-xs text-zinc-400 mt-0.5">{activeSubtitle}</p>
            </div>
          </div>
          <button
            type="button"
            data-tv-id="pin-close-btn"
            onClick={onCancel}
            aria-label="Zavrieť PIN"
            className="tv-focusable w-9 h-9 rounded-full bg-white/[0.07] hover:bg-white/[0.15] border border-white/[0.12] inline-flex items-center justify-center text-zinc-300 shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* 4-dot PIN display */}
        <div
          aria-label={`Zadané číslice: ${digits.length} zo 4`}
          className="flex items-center justify-center gap-4 py-2"
        >
          {[0, 1, 2, 3].map((slot) => {
            const filled = slot < digits.length;
            return (
              <span
                key={slot}
                className={`w-3.5 h-3.5 rounded-full border transition-all ${
                  filled
                    ? 'bg-white border-white scale-110'
                    : 'bg-transparent border-white/30'
                }`}
              />
            );
          })}
        </div>

        {error && (
          <p role="alert" className="text-xs text-rose-300 text-center -mt-2">
            {error}
          </p>
        )}

        {/* Touch & D-pad keypad */}
        <div className="grid grid-cols-3 gap-2.5">
          {KEYS.map((key) => {
            if (key === 'clear') {
              return (
                <button
                  key={key}
                  type="button"
                  data-tv-id="pin-key-clear"
                  onClick={() => {
                    setDigits('');
                    setError(null);
                  }}
                  className="tv-focusable min-h-[52px] rounded-2xl bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.08] text-xs font-medium text-zinc-300"
                >
                  Zmazať
                </button>
              );
            }
            if (key === 'back') {
              return (
                <button
                  key={key}
                  type="button"
                  data-tv-id="pin-key-back"
                  aria-label="Vymazať poslednú číslicu"
                  onClick={() => setDigits((prev) => prev.slice(0, -1))}
                  className="tv-focusable min-h-[52px] rounded-2xl bg-white/[0.04] hover:bg-white/[0.10] border border-white/[0.08] inline-flex items-center justify-center text-zinc-300"
                >
                  <Delete className="w-4 h-4" aria-hidden="true" />
                </button>
              );
            }
            return (
              <button
                key={key}
                type="button"
                data-tv-id={`pin-key-${key}`}
                onClick={() => pushDigit(key)}
                className="tv-focusable min-h-[52px] rounded-2xl bg-white/[0.07] hover:bg-white/[0.15] border border-white/[0.10] font-display text-xl font-medium text-white tabular-nums active:scale-95 transition-transform"
              >
                {key}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
