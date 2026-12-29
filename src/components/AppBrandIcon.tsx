import {
  Calendar,
  Camera,
  Clock,
  Disc3,
  Film,
  Gamepad2,
  Globe,
  Headphones,
  Image as ImageIcon,
  Mail,
  MapPin,
  MessageSquare,
  MonitorPlay,
  Music2,
  Phone,
  Play,
  Radio,
  Settings,
  Sparkles,
  Tv,
  Video,
} from 'lucide-react';
import { AppIconKey } from '../types/launcher';

interface AppBrandIconProps {
  icon: AppIconKey;
  accentHex: string;
  iconDataUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function AppBrandIcon({
  icon,
  accentHex,
  iconDataUrl,
  size = 'md',
}: AppBrandIconProps) {
  const iconClass =
    size === 'sm' ? 'w-5 h-5' : size === 'lg' ? 'w-9 h-9' : 'w-7 h-7';

  if (iconDataUrl) {
    return (
      <img
        src={iconDataUrl}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover rounded-[inherit]"
      />
    );
  }

  switch (icon) {
    case 'youtube':
      return (
        <svg viewBox="0 0 28 20" className={iconClass} fill="none" aria-hidden="true">
          <rect x="1" y="1" width="26" height="18" rx="5" fill={accentHex} />
          <path d="M11.5 6.5L18 10L11.5 13.5V6.5Z" fill="#FFFFFF" />
        </svg>
      );
    case 'netflix':
      return (
        <svg viewBox="0 0 24 24" className={iconClass} fill="none" aria-hidden="true">
          <path
            d="M6.5 3.5H10L14.5 16.2V3.5H17.5V20.5H14L9.5 7.8V20.5H6.5V3.5Z"
            fill={accentHex}
          />
        </svg>
      );
    case 'spotify':
      return (
        <svg viewBox="0 0 24 24" className={iconClass} fill="none" aria-hidden="true">
          <circle cx="12" cy="12" r="10" fill={accentHex} fillOpacity="0.18" />
          <path
            d="M7 9.5C10.5 8.5 14.5 8.8 17.5 10.4M7.8 12.6C10.7 11.8 13.9 12.1 16.4 13.4M8.7 15.5C11 14.9 13.4 15.1 15.3 16.2"
            stroke={accentHex}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'kodi':
      return (
        <svg viewBox="0 0 24 24" className={iconClass} fill="none" aria-hidden="true">
          <rect
            x="4.5"
            y="4.5"
            width="15"
            height="15"
            rx="2.5"
            transform="rotate(45 12 12)"
            stroke={accentHex}
            strokeWidth="2"
          />
          <path d="M10.5 8.5L15 12L10.5 15.5V8.5Z" fill={accentHex} />
        </svg>
      );
    case 'plex':
      return (
        <svg viewBox="0 0 24 24" className={iconClass} fill="none" aria-hidden="true">
          <path
            d="M8.5 4.5H12.5L17 12L12.5 19.5H8.5L13 12L8.5 4.5Z"
            fill={accentHex}
          />
        </svg>
      );
    case 'disney':
      return <Sparkles className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'stremio':
      return (
        <svg viewBox="0 0 24 24" className={iconClass} fill="none" aria-hidden="true">
          <path
            d="M12 3L20.5 12L12 21L3.5 12L12 3Z"
            fill={accentHex}
            fillOpacity="0.2"
            stroke={accentHex}
            strokeWidth="1.8"
          />
          <path d="M10.5 9L15 12L10.5 15V9Z" fill={accentHex} />
        </svg>
      );
    case 'hbomax':
      return <Film className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'prime':
      return <Play className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'appletv':
      return <MonitorPlay className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'voyo':
      return <Tv className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'smarttube':
      return <Video className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'vlc':
      return (
        <svg viewBox="0 0 24 24" className={iconClass} fill="none" aria-hidden="true">
          <path
            d="M12 4L16.5 18H7.5L12 4Z"
            stroke={accentHex}
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M5 19.5H19" stroke={accentHex} strokeWidth="2" strokeLinecap="round" />
          <path d="M9.8 11.5H14.2" stroke={accentHex} strokeWidth="1.7" />
        </svg>
      );
    case 'jellyfin':
      return <Disc3 className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'twitch':
      return <Radio className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'moonlight':
      return <Gamepad2 className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'steam':
      return <Gamepad2 className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'settings':
      return <Settings className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'globe':
      return <Globe className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'music':
      return <Music2 className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'gamepad':
      return <Gamepad2 className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'phone':
      return <Phone className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'message':
      return <MessageSquare className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'camera':
      return <Camera className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'map':
      return <MapPin className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'calendar':
      return <Calendar className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'photos':
      return <ImageIcon className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'clock':
      return <Clock className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'mail':
      return <Mail className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
    case 'tv':
    default:
      return <Headphones className={iconClass} style={{ color: accentHex }} aria-hidden="true" />;
  }
}
