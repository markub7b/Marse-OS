import { InputHTMLAttributes, useCallback, useEffect, useRef, useState } from 'react';

interface TvTextInputProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'readOnly'> {
  tvId?: string;
  showHint?: boolean;
  wrapperClassName?: string;
}

/**
 * Android TV–safe text input that stays readOnly + inputMode="none" while
 * browsing with D-pad arrows so passing across a field NEVER pops up the
 * system keyboard automatically. Pressing Enter / OK (or tapping) unlocks
 * editing; Escape or moving Up/Down locks it again cleanly.
 */
export function TvTextInput({
  tvId,
  showHint = true,
  wrapperClassName = 'w-full',
  className = '',
  inputMode,
  onKeyDown,
  onClick,
  onBlur,
  onFocus,
  ...rest
}: TvTextInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isTvMode, setIsTvMode] = useState(true);
  const [isFocused, setIsFocused] = useState(false);
  const [isEditing, setIsEditing] = useState(false);

  const detectTvMode = useCallback(() => {
    if (typeof document === 'undefined') return true;
    return document.querySelector('[data-device-mode="phone"]') === null;
  }, []);

  useEffect(() => {
    setIsTvMode(detectTvMode());
  }, [detectTvMode]);

  const unlockEditing = useCallback(() => {
    setIsEditing(true);
    window.requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus({ preventScroll: true });
      try {
        const len = el.value.length;
        el.setSelectionRange(len, len);
      } catch {
        // Ignore for input types that do not support selection ranges (e.g. time)
      }
      window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
    });
  }, []);

  const lockEditing = useCallback(() => {
    setIsEditing(false);
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent('marse-tv-focus-refresh'));
    });
  }, []);

  const lockedForTv = isTvMode && !isEditing;

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        ref={inputRef}
        data-tv-id={tvId}
        data-tv-editing={isEditing ? 'true' : 'false'}
        readOnly={lockedForTv}
        inputMode={lockedForTv ? 'none' : inputMode}
        onFocus={(e) => {
          setIsTvMode(detectTvMode());
          setIsFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setIsFocused(false);
          setIsEditing(false);
          onBlur?.(e);
        }}
        onClick={(e) => {
          if (lockedForTv) {
            unlockEditing();
          }
          onClick?.(e);
        }}
        onKeyDown={(e) => {
          if (lockedForTv) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              unlockEditing();
              return;
            }
          } else if (isTvMode && isEditing) {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              lockEditing();
              return;
            }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              lockEditing();
            }
            if (e.key === 'Enter') {
              // Allow parent form submit while closing TV keyboard afterward
              window.setTimeout(() => lockEditing(), 0);
            }
          }
          onKeyDown?.(e);
        }}
        className={`${className} ${
          isEditing
            ? 'border-sky-300/75 bg-white/[0.10] ring-1 ring-sky-300/40'
            : ''
        }`}
        {...rest}
      />

      {showHint && isTvMode && isFocused && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 px-2 py-0.5 rounded-md bg-black/75 border border-white/15 text-[10px] font-medium text-zinc-200 whitespace-nowrap"
        >
          {isEditing ? 'Esc · Hotovo' : 'OK · Písať'}
        </span>
      )}
    </div>
  );
}
