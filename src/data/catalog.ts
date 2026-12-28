import { AppCategory, AppIconKey, AppItem, WallpaperId, WidgetType } from '../types/launcher';

export const WALLPAPER_ASSETS = {
  prism: '/src/assets/images/marse_v4_aurora_glass_1798460452461.jpg',
  alpine: '/src/assets/images/marse_v4_solar_alps_1798460451062.jpg',
  liquid: '/src/assets/images/marse_v4_obsidian_silk_1798460451588.jpg',
  fjord: '/src/assets/images/marse_v4_emerald_fjord_1798460451809.jpg',
  horizon: '/src/assets/images/cinema_dusk_peaks_1798397565929.jpg',
  architecture: '/src/assets/images/cinema_concrete_light_1798397566291.jpg',
  ocean: '/src/assets/images/cinema_midnight_water_1798397567715.jpg',
} as const;

export const ALBUM_COVER_ASSET = '/src/assets/images/ambient_album_midnight_1798397566283.jpg';

export interface WallpaperOption {
  id: WallpaperId;
  name: string;
  subtitle: string;
  imageUrl?: string;
}

export const WALLPAPER_OPTIONS: WallpaperOption[] = [
  {
    id: 'prism',
    name: 'Polárne sklo',
    subtitle: 'Dymové sklo s kobaltovým a zlatým lomom svetla',
    imageUrl: WALLPAPER_ASSETS.prism,
  },
  {
    id: 'alpine',
    name: 'Zlaté Dolomity',
    subtitle: 'Horské štíty v súmraku nad indigovým údolím',
    imageUrl: WALLPAPER_ASSETS.alpine,
  },
  {
    id: 'liquid',
    name: 'Brúsený titán',
    subtitle: 'Obsidiánové vlny s teplým šampanským leskom',
    imageUrl: WALLPAPER_ASSETS.liquid,
  },
  {
    id: 'fjord',
    name: 'Severský fjord',
    subtitle: 'Zrkadlová hladina a smaragdové lesy v hmle',
    imageUrl: WALLPAPER_ASSETS.fjord,
  },
  {
    id: 'horizon',
    name: 'Alpský súmrak',
    subtitle: 'Tmavý horský horizont s jemným svetlom',
    imageUrl: WALLPAPER_ASSETS.horizon,
  },
  {
    id: 'architecture',
    name: 'Architektúra',
    subtitle: 'Matný betón a teplý lúč svetla',
    imageUrl: WALLPAPER_ASSETS.architecture,
  },
  {
    id: 'ocean',
    name: 'Nočný oceán',
    subtitle: 'Pokojná hladina v tmavom opare',
    imageUrl: WALLPAPER_ASSETS.ocean,
  },
  {
    id: 'oled',
    name: 'Čistá OLED čierna',
    subtitle: 'Maximálny kontrast a nulové rušenie',
  },
];

export const CATEGORY_LABELS: Record<AppCategory | 'all', string> = {
  all: 'Všetko',
  video: 'Video',
  hudba: 'Hudba',
  hry: 'Hry',
  nastroje: 'Nástroje',
};

export const BUILTIN_APPS: AppItem[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    category: 'video',
    packageId: 'com.google.android.youtube.tv',
    accentHex: '#EF4444',
    surfaceHex: '#1F1416',
    icon: 'youtube',
    subtitle: '4K videá a odbery',
  },
  {
    id: 'netflix',
    name: 'Netflix',
    category: 'video',
    packageId: 'com.netflix.ninja',
    accentHex: '#E50914',
    surfaceHex: '#1E1214',
    icon: 'netflix',
    subtitle: 'Filmy a seriály',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    category: 'hudba',
    packageId: 'com.spotify.tv.android',
    accentHex: '#1DB954',
    surfaceHex: '#121D16',
    icon: 'spotify',
    subtitle: 'Hudba a podcasty',
  },
  {
    id: 'kodi',
    name: 'Kodi',
    category: 'video',
    packageId: 'org.xbmc.kodi',
    accentHex: '#38BDF8',
    surfaceHex: '#121A20',
    icon: 'kodi',
    subtitle: 'Domáce mediálne centrum',
  },
  {
    id: 'plex',
    name: 'Plex',
    category: 'video',
    packageId: 'com.plexapp.android',
    accentHex: '#E5A00D',
    surfaceHex: '#1E1A11',
    icon: 'plex',
    subtitle: 'Osobná knižnica filmov',
  },
  {
    id: 'disney',
    name: 'Disney+',
    category: 'video',
    packageId: 'com.disney.disneyplus',
    accentHex: '#3B82F6',
    surfaceHex: '#121824',
    icon: 'disney',
    subtitle: 'Disney, Pixar a National Geographic',
  },
  {
    id: 'stremio',
    name: 'Stremio',
    category: 'video',
    packageId: 'com.stremio.one',
    accentHex: '#8B5CF6',
    surfaceHex: '#181422',
    icon: 'stremio',
    subtitle: 'Knižnica a doplnky',
  },
  {
    id: 'hbomax',
    name: 'Max',
    category: 'video',
    packageId: 'com.wbd.stream',
    accentHex: '#60A5FA',
    surfaceHex: '#131926',
    icon: 'hbomax',
    subtitle: 'HBO a filmové premiéry',
  },
  {
    id: 'prime',
    name: 'Prime Video',
    category: 'video',
    packageId: 'com.amazon.amazonvideo.livingroom',
    accentHex: '#0EA5E9',
    surfaceHex: '#111B21',
    icon: 'prime',
    subtitle: 'Originály a prenosy',
  },
  {
    id: 'appletv',
    name: 'Apple TV',
    category: 'video',
    packageId: 'com.apple.atve.androidtv.appletv',
    accentHex: '#E4E4E7',
    surfaceHex: '#18181B',
    icon: 'appletv',
    subtitle: 'Apple Originals v Dolby Vision',
  },
  {
    id: 'voyo',
    name: 'Voyo',
    category: 'video',
    packageId: 'com.markiza.voyo.tv',
    accentHex: '#F97316',
    surfaceHex: '#201712',
    icon: 'voyo',
    subtitle: 'Slovenské a české relácie',
  },
  {
    id: 'smarttube',
    name: 'SmartTube',
    category: 'video',
    packageId: 'com.teamsmart.videomanager.tv',
    accentHex: '#F43F5E',
    surfaceHex: '#1F1317',
    icon: 'smarttube',
    subtitle: 'Čistý prehrávač pre TV',
  },
  {
    id: 'vlc',
    name: 'VLC',
    category: 'nastroje',
    packageId: 'org.videolan.vlc',
    accentHex: '#FB923C',
    surfaceHex: '#1F1812',
    icon: 'vlc',
    subtitle: 'Lokálne súbory a NAS',
  },
  {
    id: 'jellyfin',
    name: 'Jellyfin',
    category: 'video',
    packageId: 'org.jellyfin.androidtv',
    accentHex: '#818CF8',
    surfaceHex: '#151624',
    icon: 'jellyfin',
    subtitle: 'Open-source media server',
  },
  {
    id: 'twitch',
    name: 'Twitch',
    category: 'hry',
    packageId: 'tv.twitch.android.app',
    accentHex: '#A855F7',
    surfaceHex: '#1A1424',
    icon: 'twitch',
    subtitle: 'Živé herné prenosy',
  },
  {
    id: 'moonlight',
    name: 'Moonlight',
    category: 'hry',
    packageId: 'com.limelight',
    accentHex: '#2DD4BF',
    surfaceHex: '#111D1C',
    icon: 'moonlight',
    subtitle: 'Lokálne streamovanie z PC',
  },
  {
    id: 'steam',
    name: 'Steam Link',
    category: 'hry',
    packageId: 'com.valvesoftware.steamlink',
    accentHex: '#60A5FA',
    surfaceHex: '#131A24',
    icon: 'steam',
    subtitle: 'Knižnica hier v obývačke',
  },
  {
    id: 'settings',
    name: 'Nastavenia TV',
    category: 'nastroje',
    packageId: 'com.android.tv.settings',
    accentHex: '#A1A1AA',
    surfaceHex: '#17181C',
    icon: 'settings',
    subtitle: 'Sieť, obraz a zvuk',
  },
];

export const DEFAULT_FAVORITE_APP_IDS: string[] = [
  'youtube',
  'netflix',
  'spotify',
  'plex',
  'kodi',
  'disney',
  'stremio',
  'settings',
];

export const BUILTIN_PHONE_APPS: AppItem[] = [
  {
    id: 'phone-dialer',
    name: 'Telefón',
    category: 'nastroje',
    packageId: 'com.android.dialer',
    accentHex: '#22C55E',
    surfaceHex: '#121E16',
    icon: 'phone',
    subtitle: 'Hovory a kontakty',
  },
  {
    id: 'phone-messages',
    name: 'Správy',
    category: 'nastroje',
    packageId: 'com.google.android.apps.messaging',
    accentHex: '#38BDF8',
    surfaceHex: '#121A22',
    icon: 'message',
    subtitle: 'SMS a RCS konverzácie',
  },
  {
    id: 'phone-camera',
    name: 'Fotoaparát',
    category: 'nastroje',
    packageId: 'com.android.camera2',
    accentHex: '#E4E4E7',
    surfaceHex: '#191A1E',
    icon: 'camera',
    subtitle: 'Fotky a video',
  },
  {
    id: 'phone-chrome',
    name: 'Chrome',
    category: 'nastroje',
    packageId: 'com.android.chrome',
    accentHex: '#60A5FA',
    surfaceHex: '#131A26',
    icon: 'globe',
    subtitle: 'Webový prehliadač',
  },
  {
    id: 'phone-whatsapp',
    name: 'WhatsApp',
    category: 'nastroje',
    packageId: 'com.whatsapp',
    accentHex: '#10B981',
    surfaceHex: '#111E18',
    icon: 'message',
    subtitle: 'Rýchle správy a hovory',
  },
  {
    id: 'phone-maps',
    name: 'Mapy',
    category: 'nastroje',
    packageId: 'com.google.android.apps.maps',
    accentHex: '#34D399',
    surfaceHex: '#121E1A',
    icon: 'map',
    subtitle: 'Navigácia a doprava',
  },
  {
    id: 'phone-spotify',
    name: 'Spotify',
    category: 'hudba',
    packageId: 'com.spotify.music',
    accentHex: '#1DB954',
    surfaceHex: '#121D16',
    icon: 'spotify',
    subtitle: 'Hudba na cesty',
  },
  {
    id: 'phone-youtube',
    name: 'YouTube',
    category: 'video',
    packageId: 'com.google.android.youtube',
    accentHex: '#EF4444',
    surfaceHex: '#1F1416',
    icon: 'youtube',
    subtitle: 'Videá a odbery',
  },
  {
    id: 'phone-gmail',
    name: 'Gmail',
    category: 'nastroje',
    packageId: 'com.google.android.gm',
    accentHex: '#F87171',
    surfaceHex: '#201415',
    icon: 'mail',
    subtitle: 'Pošta a doručená schránka',
  },
  {
    id: 'phone-photos',
    name: 'Galéria',
    category: 'nastroje',
    packageId: 'com.google.android.apps.photos',
    accentHex: '#FBBF24',
    surfaceHex: '#1F1B12',
    icon: 'photos',
    subtitle: 'Albumy a záloha fotiek',
  },
  {
    id: 'phone-calendar',
    name: 'Kalendár',
    category: 'nastroje',
    packageId: 'com.google.android.calendar',
    accentHex: '#818CF8',
    surfaceHex: '#151624',
    icon: 'calendar',
    subtitle: 'Dnešné udalosti a plán',
  },
  {
    id: 'phone-clock',
    name: 'Budík a hodiny',
    category: 'nastroje',
    packageId: 'com.google.android.deskclock',
    accentHex: '#A1A1AA',
    surfaceHex: '#18181B',
    icon: 'clock',
    subtitle: 'Budíky a stopky',
  },
  {
    id: 'phone-settings',
    name: 'Nastavenia',
    category: 'nastroje',
    packageId: 'com.android.settings',
    accentHex: '#A1A1AA',
    surfaceHex: '#17181C',
    icon: 'settings',
    subtitle: 'Wi-Fi, Bluetooth a systém',
  },
];

export const DEFAULT_PHONE_FAVORITE_IDS: string[] = [
  'phone-whatsapp',
  'phone-chrome',
  'phone-maps',
  'phone-spotify',
  'phone-youtube',
  'phone-gmail',
];

export interface WidgetCatalogItem {
  type: WidgetType;
  name: string;
  description: string;
  allowMultiple: boolean;
}

export const SLEEP_END_ACTION_LABELS = {
  sleep: 'Uspať televízor',
  screenOff: 'Zhasnúť obrazovku',
  fadeSleep: 'Stlmiť a uspať',
} as const;

export const WIDGET_CATALOG: WidgetCatalogItem[] = [
  {
    type: 'sleepTimer',
    name: 'Časovač vypnutia',
    description: 'Nastavenie času vypnutia, zhasnutia obrazovky alebo plynulého stlmenia zvuku.',
    allowMultiple: false,
  },
  {
    type: 'tvControls',
    name: 'Ovládanie zvuku a reči',
    description: 'Veľké ovládanie hlasitosti, zosilnenie ľudskej reči a rýchle zapnutie titulkov.',
    allowMultiple: false,
  },
  {
    type: 'nightMode',
    name: 'Ochrana očí a obrazovka',
    description: 'Teplý večerný filter, zníženie jasu a okamžité zhasnutie obrazovky pri počúvaní.',
    allowMultiple: false,
  },
  {
    type: 'reminders',
    name: 'Denné pripomienky',
    description: 'Prehľadný zoznam pripomienok s časom — lieky, správy alebo obľúbené relácie.',
    allowMultiple: false,
  },
  {
    type: 'weather',
    name: 'Počasie',
    description: 'Aktuálna teplota, pocitová teplota a krátka predpoveď pre zvolené mesto.',
    allowMultiple: false,
  },
  {
    type: 'media',
    name: 'Práve hrá',
    description: 'Rýchle ovládanie prehrávanej hudby alebo rádia priamo z plochy.',
    allowMultiple: false,
  },
  {
    type: 'notes',
    name: 'Večerný zoznam',
    description: 'Poznámky a filmy, ktoré si chcete pozrieť dnes večer.',
    allowMultiple: false,
  },
  {
    type: 'inputs',
    name: 'HDMI vstupy',
    description: 'Okamžité prepínanie pripojených konzol, set-top boxov a prehrávačov.',
    allowMultiple: false,
  },
  {
    type: 'worldClock',
    name: 'Svetový čas',
    description: 'Prehľad aktuálneho času vo vybraných časových pásmach.',
    allowMultiple: false,
  },
];

export interface WeatherCityData {
  id: string;
  name: string;
  tempC: number;
  feelsLikeC: number;
  condition: string;
  windKmh: number;
  forecast: { time: string; tempC: number }[];
}

export const WEATHER_CITIES: WeatherCityData[] = [
  {
    id: 'bratislava',
    name: 'Bratislava',
    tempC: 4,
    feelsLikeC: 2,
    condition: 'Polojasno',
    windKmh: 12,
    forecast: [
      { time: '18:00', tempC: 3 },
      { time: '21:00', tempC: 1 },
      { time: '00:00', tempC: -1 },
    ],
  },
  {
    id: 'kosice',
    name: 'Košice',
    tempC: 2,
    feelsLikeC: -1,
    condition: 'Jasná noc',
    windKmh: 9,
    forecast: [
      { time: '18:00', tempC: 0 },
      { time: '21:00', tempC: -2 },
      { time: '00:00', tempC: -3 },
    ],
  },
  {
    id: 'zilina',
    name: 'Žilina',
    tempC: 1,
    feelsLikeC: -2,
    condition: 'Mierny opar',
    windKmh: 7,
    forecast: [
      { time: '18:00', tempC: -1 },
      { time: '21:00', tempC: -3 },
      { time: '00:00', tempC: -4 },
    ],
  },
  {
    id: 'praha',
    name: 'Praha',
    tempC: 5,
    feelsLikeC: 3,
    condition: 'Oblačno',
    windKmh: 15,
    forecast: [
      { time: '18:00', tempC: 4 },
      { time: '21:00', tempC: 2 },
      { time: '00:00', tempC: 1 },
    ],
  },
  {
    id: 'vieden',
    name: 'Viedeň',
    tempC: 5,
    feelsLikeC: 3,
    condition: 'Polojasno',
    windKmh: 14,
    forecast: [
      { time: '18:00', tempC: 4 },
      { time: '21:00', tempC: 2 },
      { time: '00:00', tempC: 0 },
    ],
  },
];

export interface AmbientTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationSec: number;
  initialProgressSec: number;
  coverUrl?: string;
  accentHex: string;
}

export const AMBIENT_TRACKS: AmbientTrack[] = [
  {
    id: 't1',
    title: 'Midnight Refraction',
    artist: 'Kiasmos',
    album: 'Nordic Sessions',
    durationSec: 264,
    initialProgressSec: 94,
    coverUrl: ALBUM_COVER_ASSET,
    accentHex: '#D97706',
  },
  {
    id: 't2',
    title: 'Quiet Horizon',
    artist: 'Nils Frahm',
    album: 'Spaces Live',
    durationSec: 312,
    initialProgressSec: 128,
    accentHex: '#64748B',
  },
  {
    id: 't3',
    title: 'Stillness at Dusk',
    artist: 'Ólafur Arnalds',
    album: 'Re:member',
    durationSec: 228,
    initialProgressSec: 52,
    accentHex: '#94A3B8',
  },
];

export interface TvInputSource {
  id: string;
  port: string;
  label: string;
  signal: string;
}

export const TV_INPUT_SOURCES: TvInputSource[] = [
  { id: 'hdmi1', port: 'HDMI 1', label: 'PlayStation 5', signal: '4K 120 Hz' },
  { id: 'hdmi2', port: 'HDMI 2', label: 'Soundbar eARC', signal: 'Dolby Atmos' },
  { id: 'hdmi3', port: 'HDMI 3', label: 'Apple TV 4K', signal: 'Dolby Vision' },
];

export const CUSTOM_APP_COLORS: { name: string; accentHex: string; surfaceHex: string }[] = [
  { name: 'Oceľová', accentHex: '#94A3B8', surfaceHex: '#15181E' },
  { name: 'Karmínová', accentHex: '#EF4444', surfaceHex: '#1F1416' },
  { name: 'Modrá', accentHex: '#3B82F6', surfaceHex: '#131926' },
  { name: 'Smaragdová', accentHex: '#10B981', surfaceHex: '#121E1A' },
  { name: 'Jantárová', accentHex: '#F59E0B', surfaceHex: '#1F1A11' },
  { name: 'Fialová', accentHex: '#8B5CF6', surfaceHex: '#191424' },
];

export const CUSTOM_APP_ICONS: { key: AppIconKey; label: string }[] = [
  { key: 'tv', label: 'Televízia' },
  { key: 'globe', label: 'Web / Portál' },
  { key: 'music', label: 'Hudba' },
  { key: 'gamepad', label: 'Hry' },
  { key: 'settings', label: 'Nástroj' },
];
