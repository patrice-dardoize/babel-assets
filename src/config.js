export const DEFAULT_CONFIG = {
  appName: 'Babel Assets',
  version: '1.0.0',
  githubOwner: 'patrice-dardoize',
  githubRepo: 'babel-assets',
  githubBranch: 'main',
  pagesBaseUrl: 'https://patrice-dardoize.github.io/babel-assets',
  dimensions: [
    { key: '4k', label: '4K', width: 3840, quality: 0.86 },
    { key: 'fullhd', label: 'FullHD', width: 1920, quality: 0.84 },
    { key: 'thumbnail', label: 'Thumbnail', width: 480, quality: 0.80 }
  ]
};

export const STORAGE_KEYS = {
  theme: 'babel_assets_theme',
  githubConfig: 'babel_assets_github_config',
  sidebarCollapsed: 'babel_assets_sidebar_collapsed'
};
