import { useCallback, useEffect, useRef, useState } from 'react';

interface MarseBootSplashProps {
  onDone: () => void;
}

/**
 * Hardware-decoded Apple-style intro splash for Android TV.
 * Plays the bundled 2.5s H.264 MP4 (103 KB, 1280x720, 30fps, silent) so even
 * low-end TV SoCs render at flawless full frame rate with zero CSS/SVG lag.
 */
export function MarseBootSplash({ onDone }: MarseBootSplashProps) {
  const [leaving, setLeaving] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const doneRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const finish = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    setLeaving(true);
    window.setTimeout(() => {
      onDoneRef.current();
    }, 240);
  }, []);

  const attemptPlay = useCallback((video: HTMLVideoElement | null) => {
    if (!video || doneRef.current) return;
    video.muted = true;
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch((err: unknown) => {
        // Ignore transient AbortError while media element is still buffering
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setVideoFailed(true);
      });
    }
  }, []);

  useEffect(() => {
    attemptPlay(videoRef.current);

    // Hard safety fallback in case a device blocks or stalls video decoding
    const safetyTimer = window.setTimeout(finish, videoFailed ? 2100 : 3500);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
        e.preventDefault();
        finish();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(safetyTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [attemptPlay, finish, videoFailed]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Marse OS vytvoril Marcel Kubašek"
      data-testid="marse-boot-splash"
      onClick={finish}
      className={`fixed inset-0 z-[95] flex items-center justify-center bg-[#040508] select-none cursor-pointer overflow-hidden ${
        leaving ? 'marse-splash-leaving pointer-events-none' : ''
      }`}
    >
      {!videoFailed ? (
        <video
          ref={videoRef}
          src="./marse-intro.mp4"
          poster="./marse-intro-poster.jpg"
          autoPlay
          muted
          playsInline
          preload="auto"
          onCanPlay={() => attemptPlay(videoRef.current)}
          onEnded={finish}
          onError={() => setVideoFailed(true)}
          className="w-full h-full object-cover bg-[#040508]"
        />
      ) : (
        <img
          src="./marse-intro-poster.jpg"
          alt="Marse OS vytvoril Marcel Kubašek"
          className="w-full h-full object-cover bg-[#040508]"
        />
      )}
    </div>
  );
}
