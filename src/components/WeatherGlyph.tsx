interface WeatherGlyphProps {
  code: number;
  size?: 'sm' | 'md' | 'lg';
  isNight?: boolean;
  className?: string;
}

type WeatherKind = 'clear' | 'partly' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';

function classifyWeatherCode(code: number): WeatherKind {
  if (code === 0 || code === 1) return 'clear';
  if (code === 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'partly';
}

const SIZE_CLASSES: Record<NonNullable<WeatherGlyphProps['size']>, string> = {
  sm: 'w-5 h-5',
  md: 'w-8 h-8',
  lg: 'w-11 h-11',
};

export function WeatherGlyph({
  code,
  size = 'md',
  isNight = false,
  className = '',
}: WeatherGlyphProps) {
  const kind = classifyWeatherCode(code);
  const dim = SIZE_CLASSES[size];

  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex items-center justify-center shrink-0 select-none ${dim} ${className}`}
    >
      <svg viewBox="0 0 48 48" className="w-full h-full overflow-visible" fill="none">
        <defs>
          <radialGradient id="mw-sun" cx="45%" cy="40%" r="60%">
            <stop offset="0%" stopColor="#FFF6D1" />
            <stop offset="55%" stopColor="#FCD34D" />
            <stop offset="100%" stopColor="#F59E0B" />
          </radialGradient>
          <linearGradient id="mw-cloud" x1="10" y1="16" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.96" />
            <stop offset="60%" stopColor="#CBD5E1" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#64748B" stopOpacity="0.72" />
          </linearGradient>
          <linearGradient id="mw-cloud-dark" x1="10" y1="16" x2="36" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#CBD5E1" stopOpacity="0.92" />
            <stop offset="100%" stopColor="#475569" stopOpacity="0.82" />
          </linearGradient>
          <linearGradient id="mw-moon" x1="16" y1="10" x2="34" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="100%" stopColor="#94A3B8" />
          </linearGradient>
        </defs>

        {kind === 'clear' && !isNight && (
          <g className="mw-sun-group">
            <circle cx="24" cy="24" r="17" fill="#FBBF24" opacity="0.16" className="mw-glow-pulse" />
            <g className="mw-sun-rays" stroke="#FCD34D" strokeWidth="2.3" strokeLinecap="round">
              <line x1="24" y1="5" x2="24" y2="9.5" />
              <line x1="24" y1="38.5" x2="24" y2="43" />
              <line x1="5" y1="24" x2="9.5" y2="24" />
              <line x1="38.5" y1="24" x2="43" y2="24" />
              <line x1="10.6" y1="10.6" x2="13.8" y2="13.8" />
              <line x1="34.2" y1="34.2" x2="37.4" y2="37.4" />
              <line x1="37.4" y1="10.6" x2="34.2" y2="13.8" />
              <line x1="13.8" y1="34.2" x2="10.6" y2="37.4" />
            </g>
            <circle cx="24" cy="24" r="9.5" fill="url(#mw-sun)" />
          </g>
        )}

        {kind === 'clear' && isNight && (
          <g>
            <circle cx="24" cy="24" r="16" fill="#93C5FD" opacity="0.12" className="mw-glow-pulse" />
            <path
              d="M29.8 11.4a11.5 11.5 0 1 0 6.8 20.6A9.8 9.8 0 0 1 29.8 11.4Z"
              fill="url(#mw-moon)"
              className="mw-cloud-drift"
            />
            <circle cx="35.5" cy="14" r="1.4" fill="#E0F2FE" className="mw-twinkle" />
            <circle cx="13" cy="15" r="1.1" fill="#BAE6FD" className="mw-twinkle-delay" />
          </g>
        )}

        {kind === 'partly' && (
          <g>
            {isNight ? (
              <path
                d="M29 10.5a7.5 7.5 0 1 0 4.6 13.4A6.4 6.4 0 0 1 29 10.5Z"
                fill="url(#mw-moon)"
                opacity="0.92"
              />
            ) : (
              <g className="mw-glow-pulse">
                <circle cx="30" cy="17" r="10.5" fill="#FBBF24" opacity="0.2" />
                <circle cx="30" cy="17" r="6.8" fill="url(#mw-sun)" />
              </g>
            )}
            <path
              d="M15 33h17a6.5 6.5 0 0 0 1.4-12.85A8.5 8.5 0 0 0 17.2 19a6.8 6.8 0 0 0-2.2 14Z"
              fill="url(#mw-cloud)"
              className="mw-cloud-drift"
            />
          </g>
        )}

        {kind === 'cloudy' && (
          <g>
            <path
              d="M22 25h14.5a5 5 0 0 0 .8-9.9A6.8 6.8 0 0 0 24.4 14a5.3 5.3 0 0 0-2.4 11Z"
              fill="#94A3B8"
              opacity="0.62"
              className="mw-cloud-drift-slow"
            />
            <path
              d="M13 35h19a6.8 6.8 0 0 0 1.4-13.4A9 9 0 0 0 16.3 20a7.2 7.2 0 0 0-3.3 15Z"
              fill="url(#mw-cloud)"
              className="mw-cloud-drift"
            />
          </g>
        )}

        {kind === 'fog' && (
          <g strokeLinecap="round">
            <path
              d="M14 23h18a5.6 5.6 0 0 0 1.1-11.05A7.2 7.2 0 0 0 19.3 10.6a5.8 5.8 0 0 0-5.3 12.4Z"
              fill="url(#mw-cloud)"
              opacity="0.82"
              className="mw-cloud-drift-slow"
            />
            <line x1="11" y1="29" x2="37" y2="29" stroke="#CBD5E1" strokeWidth="2.6" opacity="0.72" className="mw-fog-line" />
            <line x1="14" y1="34.5" x2="34" y2="34.5" stroke="#94A3B8" strokeWidth="2.4" opacity="0.58" className="mw-fog-line-delay" />
          </g>
        )}

        {kind === 'rain' && (
          <g>
            <path
              d="M13 28.5h19.5a6.2 6.2 0 0 0 1.1-12.3 8.2 8.2 0 0 0-15.6-1.5 6.6 6.6 0 0 0-5 13.8Z"
              fill="url(#mw-cloud-dark)"
              className="mw-cloud-drift-slow"
            />
            <line x1="17" y1="32" x2="15" y2="37" stroke="#7DD3FC" strokeWidth="2.2" strokeLinecap="round" className="mw-rain-1" />
            <line x1="24.5" y1="33" x2="22.5" y2="38" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" className="mw-rain-2" />
            <line x1="31.5" y1="31.5" x2="29.5" y2="36.5" stroke="#7DD3FC" strokeWidth="2.2" strokeLinecap="round" className="mw-rain-3" />
          </g>
        )}

        {kind === 'snow' && (
          <g>
            <path
              d="M13 28h19.5a6.2 6.2 0 0 0 1.1-12.3 8.2 8.2 0 0 0-15.6-1.5 6.6 6.6 0 0 0-5 13.8Z"
              fill="url(#mw-cloud)"
              className="mw-cloud-drift-slow"
            />
            <circle cx="17" cy="34" r="2.1" fill="#F0F9FF" className="mw-snow-1" />
            <circle cx="24.5" cy="36" r="1.9" fill="#E0F2FE" className="mw-snow-2" />
            <circle cx="31.5" cy="33.5" r="2.0" fill="#F0F9FF" className="mw-snow-3" />
          </g>
        )}

        {kind === 'storm' && (
          <g>
            <path
              d="M13 27h19.5a6.2 6.2 0 0 0 1.1-12.3 8.2 8.2 0 0 0-15.6-1.5 6.6 6.6 0 0 0-5 13.8Z"
              fill="url(#mw-cloud-dark)"
              className="mw-cloud-drift-slow"
            />
            <path
              d="M25 27.5l-4.5 7.5h4.2l-1.5 6.8 6.8-8.8h-4.4l2.2-5.5H25Z"
              fill="#FDE047"
              className="mw-lightning"
            />
            <line x1="15.5" y1="31.5" x2="13.8" y2="36" stroke="#7DD3FC" strokeWidth="2" strokeLinecap="round" className="mw-rain-1" />
            <line x1="33.5" y1="31.5" x2="31.8" y2="36" stroke="#7DD3FC" strokeWidth="2" strokeLinecap="round" className="mw-rain-3" />
          </g>
        )}
      </svg>
    </span>
  );
}
