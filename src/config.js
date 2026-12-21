export const DEFAULT_CONFIG = {
  appName: 'Babel Assets',
  version: '1.3.6',
  buildTag: 'Liquid Glass',
  githubOwner: 'patrice-dardoize',
  githubRepo: 'babel-assets',
  githubBranch: 'main',
  pagesBaseUrl: 'https://patrice-dardoize.github.io/babel-assets',
  apiLanguages: ['en', 'fr'],
  dimensions: [
    { key: '4k', label: '4K', width: 3840, height: 2160, quality: 0.86 },
    { key: 'fullhd', label: 'FullHD', width: 1920, height: 1080, quality: 0.84 },
    { key: 'thumbnail', label: 'Thumb', width: 480, height: 270, quality: 0.80 }
  ]
};

export const STORAGE_KEYS = {
  theme: 'babel_assets_theme',
  appearance: 'babel_assets_appearance',
  githubConfig: 'babel_assets_github_config',
  sidebarCollapsed: 'babel_assets_sidebar_collapsed'
};

export const DEFAULT_APPEARANCE = {
  uiStyle: 'modern', // modern | classic
  theme: 'auto', // auto | light | dark
  viewMode: 'cards', // cards | list | compact
  accent: 'teal', // blue | violet | teal | green | amber | pink
  uiZoom: 100, // 85..120
  lang: 'auto', // auto | fr | en | es (+ extensible)
  navCollapsed: false,
  wallpaper: 'wp-aurora', // wp-aquatic | wp-beach | wp-aurora | asset:<id>
  customWallpaper: '' // data URL
};

export const ACCENT_PRESETS = {
  blue:   { labelKey: 'accentBlue',   hex: '#2563eb', soft: 'rgba(37, 99, 235, 0.30)', softLight: 'rgba(37, 99, 235, 0.14)', border: 'rgba(96, 165, 250, 0.85)', borderLight: '#2563eb', fgLight: '#1e40af', fgDark: '#eff6ff', ring: 'rgba(59, 130, 246, 0.36)', grad: 'linear-gradient(135deg, #2563eb, #38bdf8)' },
  violet: { labelKey: 'accentViolet', hex: '#7c3aed', soft: 'rgba(124, 58, 237, 0.28)', softLight: 'rgba(124, 58, 237, 0.14)', border: 'rgba(167, 139, 250, 0.85)', borderLight: '#7c3aed', fgLight: '#5b21b6', fgDark: '#f5f3ff', ring: 'rgba(139, 92, 246, 0.35)', grad: 'linear-gradient(135deg, #7c3aed, #a855f7)' },
  teal:   { labelKey: 'accentTeal',   hex: '#0d9488', soft: 'rgba(13, 148, 136, 0.28)', softLight: 'rgba(13, 148, 136, 0.14)', border: 'rgba(45, 212, 191, 0.85)', borderLight: '#0f766e', fgLight: '#115e59', fgDark: '#f0fdfa', ring: 'rgba(20, 184, 166, 0.36)', grad: 'linear-gradient(135deg, #0ea5e9, #0d9488)' },
  green:  { labelKey: 'accentGreen',  hex: '#16a34a', soft: 'rgba(22, 163, 74, 0.28)', softLight: 'rgba(22, 163, 74, 0.14)', border: 'rgba(74, 222, 128, 0.85)', borderLight: '#15803d', fgLight: '#166534', fgDark: '#f0fdf4', ring: 'rgba(34, 197, 94, 0.36)', grad: 'linear-gradient(135deg, #16a34a, #10b981)' },
  amber:  { labelKey: 'accentAmber',  hex: '#b45309', soft: 'rgba(180, 83, 9, 0.28)', softLight: 'rgba(180, 83, 9, 0.14)', border: 'rgba(251, 191, 36, 0.85)', borderLight: '#b45309', fgLight: '#92400e', fgDark: '#fffbeb', ring: 'rgba(245, 158, 11, 0.36)', grad: 'linear-gradient(135deg, #d97706, #b45309)' },
  pink:   { labelKey: 'accentPink',   hex: '#be185d', soft: 'rgba(190, 24, 93, 0.28)', softLight: 'rgba(190, 24, 93, 0.14)', border: 'rgba(244, 114, 182, 0.85)', borderLight: '#be185d', fgLight: '#9d174d', fgDark: '#fdf2f8', ring: 'rgba(236, 72, 153, 0.36)', grad: 'linear-gradient(135deg, #ec4899, #be185d)' }
};

export const BUILTIN_WALLPAPERS = [
  { id: 'wp-aquatic', labelKey: 'wpAquatic', cls: 'wp-aquatic', light: true },
  { id: 'wp-beach', labelKey: 'wpBeach', cls: 'wp-beach', light: true },
  { id: 'wp-aurora', labelKey: 'wpAurora', cls: 'wp-aurora', light: false }
];
