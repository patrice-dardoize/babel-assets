import {
  ACCENT_PRESETS,
  BUILTIN_WALLPAPERS,
  DEFAULT_APPEARANCE,
  DEFAULT_CONFIG,
  STORAGE_KEYS
} from './config.js';
import { renderQrSvg } from './core/qr.js';
import { SUPPORTED_LANGUAGES, getLang, setLang, t } from './i18n/index.js';
import {
  addItemToCategory,
  createCategory,
  deleteItemFromCategory,
  fetchCategories,
  fetchCategoryItems,
  fetchLanguages,
  getLocalizedDescription,
  getLocalizedName,
  resolvePreviewUrl
} from './services/apiService.js';
import {
  clearGitHubToken,
  getGitHubConfig,
  getPagesBaseUrl,
  isGitHubConfigured,
  saveGitHubConfig,
  testGitHubConnection
} from './services/githubService.js';
import {
  formatBytes,
  generateWebpVariants,
  revokeVariantPreviews,
  slugify
} from './services/imageProcessor.js';

const UI_STYLE_ICONS = {
  modern: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 9-9 9-9-9 9-9z"/></svg>`,
  classic: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="8" y1="14" x2="16" y2="14"/></svg>`
};

const THEME_ICONS = {
  auto: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3v18"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" opacity="0.35"/></svg>`,
  light: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/></svg>`,
  dark: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
};

const VIEWMODE_ICONS = {
  cards: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></svg>`,
  list: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>`,
  compact: `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="4" width="5" height="4" rx="1"/><rect x="10" y="4" width="5" height="4" rx="1"/><rect x="17" y="4" width="4" height="4" rx="1"/><rect x="3" y="10" width="5" height="4" rx="1"/><rect x="10" y="10" width="5" height="4" rx="1"/><rect x="17" y="10" width="4" height="4" rx="1"/><rect x="3" y="16" width="5" height="4" rx="1"/><rect x="10" y="16" width="5" height="4" rx="1"/><rect x="17" y="16" width="4" height="4" rx="1"/></svg>`
};

const state = {
  categoriesDoc: null,
  languagesDoc: null,
  categoryCache: new Map(),
  immediatePreviews: new Map(),
  activeView: 'category', // 'category' | 'api' | 'settings'
  activeCategoryId: 'wallpapers',
  settingsTab: 'appearance', // 'github' | 'appearance' | 'install' | 'about'
  apiLangPreview: 'default', // 'default' | 'en' | 'fr'
  openDropdown: null, // 'lang' | null
  searchQuery: '',
  mobileMenuOpen: false,
  previewBackdropUrl: null,
  deferredInstallPrompt: null,
  appearance: loadAppearanceSettings(),
  loading: false
};

const els = {
  appContainer: document.getElementById('app-container'),
  appBody: document.getElementById('app-body'),
  topbar: document.getElementById('app-topbar'),
  mobileNavWrap: document.getElementById('mobile-nav-wrap'),
  backdrop: document.getElementById('app-backdrop'),
  lblBrandSubtitle: document.getElementById('lbl-brand-subtitle'),
  btnResetBackdrop: document.getElementById('btn-reset-backdrop'),
  lblResetBackdrop: document.getElementById('lbl-reset-backdrop'),
  btnToggleSidebar: document.getElementById('btn-toggle-sidebar'),
  btnNavCollapse: document.getElementById('btn-nav-collapse'),
  btnRefresh: document.getElementById('btn-refresh'),
  btnGithubSettings: document.getElementById('btn-github-settings'),
  githubStatusDot: document.getElementById('github-status-dot'),
  githubStatusLabel: document.getElementById('github-status-label'),
  leftNav: document.getElementById('left-nav'),
  sidebarScrim: document.getElementById('sidebar-scrim'),
  navCategories: document.getElementById('nav-categories'),
  btnAddCategory: document.getElementById('btn-add-category'),
  navBtnApi: document.getElementById('nav-btn-api'),
  navSettings: document.getElementById('nav-settings'),
  lblNavCategories: document.getElementById('lbl-nav-categories'),
  lblNavDev: document.getElementById('lbl-nav-dev'),
  lblNavApi: document.getElementById('lbl-nav-api'),
  lblNavSettings: document.getElementById('lbl-nav-settings'),
  lblNavGithub: document.getElementById('lbl-nav-github'),
  lblNavAppearance: document.getElementById('lbl-nav-appearance'),
  lblNavInstall: document.getElementById('lbl-nav-install'),
  lblNavAbout: document.getElementById('lbl-nav-about'),
  viewContent: document.getElementById('view-content'),
  fabAddItem: document.getElementById('fab-add-item'),
  lblFabAddItem: document.getElementById('lbl-fab-add-item'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalDialog: document.getElementById('modal-dialog'),
  modalTitle: document.getElementById('modal-title'),
  modalBody: document.getElementById('modal-body'),
  btnModalClose: document.getElementById('btn-modal-close'),
  inputCustomWp: document.getElementById('input-custom-wp'),
  toastContainer: document.getElementById('toast-container')
};

/* ---------- Utilities ---------- */

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isMobileViewport() {
  return window.innerWidth <= 820;
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 0.25s ease';
    setTimeout(() => toast.remove(), 260);
  }, 3200);
}

async function copyText(text, label = 'URL') {
  try {
    await navigator.clipboard.writeText(text);
    showToast(t('toastCopied', { label }), 'success');
  } catch {
    showToast(t('toastCopyError'), 'error');
  }
}

function getDisplayImageUrl(categoryId, item, dimKey) {
  const immediate = state.immediatePreviews.get(`${categoryId}/${item.id}`);
  if (immediate?.[dimKey]) return immediate[dimKey];
  const url = item.dimensions?.[dimKey]?.url || '';
  return resolvePreviewUrl(url);
}

function detectPlatform() {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return 'Android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS / iPadOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X|Macintosh/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return t('platformOther');
}

function supportsWebpEncoding() {
  try {
    const c = document.createElement('canvas');
    c.width = 2;
    c.height = 2;
    return c.toDataURL('image/webp').startsWith('data:image/webp');
  } catch {
    return false;
  }
}

/* ---------- Appearance, Language & Theme Engine ---------- */

function loadAppearanceSettings() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.appearance);
    if (raw) {
      return { ...DEFAULT_APPEARANCE, ...JSON.parse(raw) };
    }
  } catch { /* ignore */ }

  const legacyTheme = localStorage.getItem(STORAGE_KEYS.theme);
  return {
    ...DEFAULT_APPEARANCE,
    theme: legacyTheme === 'light' || legacyTheme === 'dark' ? legacyTheme : DEFAULT_APPEARANCE.theme
  };
}

function saveAppearanceSettings() {
  try {
    localStorage.setItem(STORAGE_KEYS.appearance, JSON.stringify(state.appearance));
  } catch {
    showToast(t('toastCustomWpTooBig'), 'error');
  }
}

function resolveThemeSetting(setting) {
  if (setting === 'light' || setting === 'dark') return setting;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function resolveAccentKey(key) {
  return ACCENT_PRESETS[key] ? key : 'teal';
}

function getAssetWallpaperUrl(wpId) {
  if (!wpId?.startsWith('asset:')) return null;
  const itemId = wpId.slice('asset:'.length);
  const wpDoc = state.categoryCache.get('wallpapers');
  const item = wpDoc?.items?.find((it) => it.id === itemId);
  if (!item) return null;
  return getDisplayImageUrl('wallpapers', item, 'fullhd') || getDisplayImageUrl('wallpapers', item, '4k');
}

function syncStaticLabels() {
  if (els.lblBrandSubtitle) els.lblBrandSubtitle.textContent = t('appSubtitle');
  if (els.lblResetBackdrop) els.lblResetBackdrop.textContent = t('resetBackdrop');
  if (els.btnRefresh) els.btnRefresh.title = t('refreshCatalog');
  if (els.btnGithubSettings) els.btnGithubSettings.title = t('githubConfigureTitle');
  if (els.btnAddCategory) els.btnAddCategory.title = t('addCategoryTitle');
  if (els.lblNavCategories) els.lblNavCategories.textContent = t('navCategories');
  if (els.lblNavDev) els.lblNavDev.textContent = t('navDeveloper');
  if (els.lblNavApi) els.lblNavApi.textContent = t('navApiEndpoints');
  if (els.navBtnApi) els.navBtnApi.title = t('navApiEndpoints');
  if (els.lblNavSettings) els.lblNavSettings.textContent = t('navSettings');
  if (els.lblNavGithub) els.lblNavGithub.textContent = t('navGithub');
  if (els.lblNavAppearance) els.lblNavAppearance.textContent = t('navAppearance');
  if (els.lblNavInstall) els.lblNavInstall.textContent = t('navInstall');
  if (els.lblNavAbout) els.lblNavAbout.textContent = t('navAbout');

  els.navSettings?.querySelector('[data-settings-tab="github"]')?.setAttribute('title', t('navGithub'));
  els.navSettings?.querySelector('[data-settings-tab="appearance"]')?.setAttribute('title', t('navAppearance'));
  els.navSettings?.querySelector('[data-settings-tab="install"]')?.setAttribute('title', t('navInstall'));
  els.navSettings?.querySelector('[data-settings-tab="about"]')?.setAttribute('title', t('navAbout'));

  const fabLabel = t('btnAddItem').replace(/^\+\s*/, '');
  if (els.lblFabAddItem) els.lblFabAddItem.textContent = fabLabel;
  if (els.fabAddItem) {
    els.fabAddItem.title = fabLabel;
    els.fabAddItem.setAttribute('aria-label', fabLabel);
  }

  syncGitHubStatus();
  syncSidebar();
  syncFabVisibility();
}

function syncFabVisibility() {
  if (!els.fabAddItem) return;
  const hasActiveCategory = Boolean(
    state.categoriesDoc?.categories?.some((c) => c.id === state.activeCategoryId)
  );
  const show =
    state.activeView === 'category' &&
    hasActiveCategory &&
    !(isMobileViewport() && state.mobileMenuOpen);
  els.fabAddItem.classList.toggle('hidden', !show);
}

function applyThemeAndAppearance() {
  setLang(state.appearance.lang || 'auto');

  const root = document.documentElement;
  const theme = resolveThemeSetting(state.appearance.theme);
  const isClassic = state.appearance.uiStyle === 'classic';
  const accentKey = resolveAccentKey(state.appearance.accent);
  const acc = ACCENT_PRESETS[accentKey];

  root.setAttribute('data-theme', theme);
  root.setAttribute('data-ui-style', isClassic ? 'classic' : 'modern');
  root.setAttribute('data-accent', accentKey);

  const isLight = theme === 'light';

  root.style.setProperty('--accent-hex', acc.hex);
  root.style.setProperty('--accent-soft', acc.soft);
  root.style.setProperty('--accent-soft-light', acc.softLight);
  root.style.setProperty('--accent-border', acc.border);
  root.style.setProperty('--accent-border-light', acc.borderLight);
  root.style.setProperty('--accent-text-light', acc.fgLight);
  root.style.setProperty('--accent-text-dark', acc.fgDark);
  root.style.setProperty('--accent-ring', acc.ring);
  root.style.setProperty('--accent-grad', acc.grad);

  const zoom = Math.max(85, Math.min(120, Number(state.appearance.uiZoom) || 100));
  root.style.setProperty('--ui-zoom-scale', String(zoom / 100));
  if (els.appContainer) els.appContainer.style.zoom = `${zoom}%`;

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isLight ? '#f1f5f9' : '#0f172a');

  const builtinClasses = BUILTIN_WALLPAPERS.map((w) => w.cls);
  [els.backdrop, els.topbar].forEach((el) => {
    if (!el) return;
    builtinClasses.forEach((cls) => el.classList.remove(cls));
    el.style.backgroundImage = '';
    el.style.backgroundSize = '';
    el.style.backgroundPosition = '';
    el.style.backgroundRepeat = '';
  });

  const wp = state.appearance.wallpaper || 'wp-aurora';
  const builtin = BUILTIN_WALLPAPERS.find((w) => w.id === wp);
  const isWpLight =
    !state.previewBackdropUrl &&
    !state.appearance.customWallpaper &&
    Boolean(builtin?.light);

  root.setAttribute('data-backdrop-tone', isWpLight ? 'light' : 'dark');
  if (els.topbar) {
    if (isClassic) els.topbar.dataset.topbarTone = isWpLight ? 'light' : 'dark';
    else delete els.topbar.dataset.topbarTone;
  }

  const applyCover = (el, url) => {
    if (!el || !url) return;
    el.style.backgroundImage = `url("${url}")`;
    el.style.backgroundSize = 'cover';
    el.style.backgroundPosition = 'center';
    el.style.backgroundRepeat = 'no-repeat';
  };

  const target = isClassic ? els.topbar : els.backdrop;
  if (target) {
    if (state.previewBackdropUrl) {
      applyCover(target, state.previewBackdropUrl);
    } else if (state.appearance.customWallpaper) {
      applyCover(target, state.appearance.customWallpaper);
    } else if (wp.startsWith('asset:')) {
      const assetUrl = getAssetWallpaperUrl(wp);
      if (assetUrl) applyCover(target, assetUrl);
      else target.classList.add('wp-aurora');
    } else if (builtin) {
      target.classList.add(builtin.cls);
    } else {
      target.classList.add('wp-aurora');
    }
  }

  els.btnResetBackdrop.classList.toggle('hidden', !state.previewBackdropUrl);
  syncStaticLabels();
}

function setLiveBackdrop(imageUrl) {
  state.previewBackdropUrl = imageUrl || null;
  applyThemeAndAppearance();
}

/* ---------- Sidebar Rail (Desktop) & Drawer (Mobile) ---------- */

function syncSidebar() {
  const mobile = isMobileViewport();
  const collapsed = Boolean(state.appearance.navCollapsed);

  els.leftNav.classList.toggle('collapsed', !mobile && collapsed);
  els.leftNav.classList.toggle('mobile-open', mobile && state.mobileMenuOpen);
  els.appBody?.classList.toggle('mobile-menu-open', mobile && state.mobileMenuOpen);
  els.sidebarScrim.classList.toggle('hidden', true);

  if (els.btnNavCollapse) {
    els.btnNavCollapse.textContent = collapsed ? '»' : '«';
    els.btnNavCollapse.title = collapsed ? t('navExpand') : t('navCollapse');
  }

  els.btnToggleSidebar.setAttribute('aria-expanded', String(mobile ? state.mobileMenuOpen : !collapsed));
  els.btnToggleSidebar.title = mobile
    ? (state.mobileMenuOpen ? t('navCollapse') : t('navExpand'))
    : (collapsed ? t('navExpand') : t('navCollapse'));

  renderMobileScreenHeader();
  syncFabVisibility();
}

function renderMobileScreenHeader() {
  if (!els.mobileNavWrap) return;
  if (!isMobileViewport() || state.mobileMenuOpen) {
    els.mobileNavWrap.classList.add('hidden');
    return;
  }

  els.mobileNavWrap.classList.remove('hidden');

  let title = '';
  let iconSvg = '';
  let actionHtml = '';

  if (state.activeView === 'api') {
    title = t('navApiEndpoints');
    iconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>`;
  } else if (state.activeView === 'settings') {
    if (state.settingsTab === 'github') {
      title = `${t('navSettings')} · ${t('navGithub')}`;
      iconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4"/></svg>`;
    } else if (state.settingsTab === 'appearance') {
      title = `${t('navSettings')} · ${t('navAppearance')}`;
      iconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="13.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="17.5" cy="10.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="8.5" cy="7.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="6.5" cy="12.5" r="1.2" fill="currentColor" stroke="none"/><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.93 0 1.5-.75 1.5-1.5 0-.39-.15-.74-.39-1.01-.23-.26-.38-.61-.38-.99 0-.83.67-1.5 1.5-1.5H16c3.31 0 6-2.69 6-6 0-4.96-4.49-9-10-9z"/></svg>`;
    } else if (state.settingsTab === 'install') {
      title = `${t('navSettings')} · ${t('navInstall')}`;
      iconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M12 7v6"/><path d="M9.5 10.5 12 13l2.5-2.5"/><line x1="10" y1="18" x2="14" y2="18"/></svg>`;
    } else {
      title = `${t('navSettings')} · ${t('navAbout')}`;
      iconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><line x1="12" y1="16" x2="12" y2="12"/><circle cx="12" cy="8.5" r="0.8" fill="currentColor" stroke="none"/></svg>`;
      actionHtml = `<button id="mob-btn-copy-diag" type="button" class="glass-btn mob-hdr-btn">📋 ${escapeHtml(t('aboutCopyDiag'))}</button>`;
    }
  } else {
    const cat = state.categoriesDoc?.categories?.find((c) => c.id === state.activeCategoryId);
    title = cat ? getLocalizedName(cat, getLang()) : t('navCategories');
    iconSvg = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>`;
  }

  els.mobileNavWrap.innerHTML = `
    <div class="mob-screen-header">
      <div class="mob-screen-title">
        <span class="nav-icon" aria-hidden="true">${iconSvg}</span>
        <span>${escapeHtml(title)}</span>
      </div>
      ${actionHtml ? `<div class="mob-header-actions">${actionHtml}</div>` : ''}
    </div>
  `;

  document.getElementById('mob-btn-copy-diag')?.addEventListener('click', () => {
    document.getElementById('btn-copy-diag')?.click();
  });
}

function syncGitHubStatus() {
  const connected = isGitHubConfigured();
  els.githubStatusDot.classList.toggle('connected', connected);
  els.githubStatusLabel.textContent = connected ? t('githubConnected') : t('githubReadOnly');
}

/* ---------- Data Loading ---------- */

async function loadCatalog({ preferLive = false } = {}) {
  state.loading = true;
  renderMainView();
  try {
    const [categoriesDoc, languagesDoc] = await Promise.all([
      fetchCategories({ preferLive }),
      fetchLanguages({ preferLive }).catch(() => null)
    ]);
    state.categoriesDoc = categoriesDoc;
    if (languagesDoc) state.languagesDoc = languagesDoc;

    const categories = categoriesDoc.categories || [];
    if (categories.length > 0 && !categories.some((c) => c.id === state.activeCategoryId)) {
      state.activeCategoryId = categories[0].id;
    }

    const toFetch = new Set();
    if (state.activeCategoryId && categories.some((c) => c.id === state.activeCategoryId)) {
      toFetch.add(state.activeCategoryId);
    }
    if (categories.some((c) => c.id === 'wallpapers')) {
      toFetch.add('wallpapers');
    }

    await Promise.all(
      [...toFetch].map(async (catId) => {
        const doc = await fetchCategoryItems(catId, { preferLive });
        state.categoryCache.set(catId, doc);
      })
    );

    applyThemeAndAppearance();
  } catch (err) {
    showToast(err.message || 'Failed to load catalog', 'error');
  } finally {
    state.loading = false;
    renderSidebar();
    renderMainView();
  }
}

async function selectCategory(categoryId) {
  state.activeView = 'category';
  state.activeCategoryId = categoryId;
  state.searchQuery = '';
  state.openDropdown = null;

  if (isMobileViewport()) {
    state.mobileMenuOpen = false;
    syncSidebar();
  }

  renderSidebar();

  if (!state.categoryCache.has(categoryId)) {
    state.loading = true;
    renderMainView();
    try {
      const catDoc = await fetchCategoryItems(categoryId, { preferLive: isGitHubConfigured() });
      state.categoryCache.set(categoryId, catDoc);
    } catch (err) {
      showToast(err.message || 'Failed to load category', 'error');
    } finally {
      state.loading = false;
    }
  }

  renderMainView();
}

function selectSettingsTab(tabId) {
  state.activeView = 'settings';
  state.settingsTab = tabId;
  state.openDropdown = null;

  if (isMobileViewport()) {
    state.mobileMenuOpen = false;
    syncSidebar();
  }

  renderSidebar();
  renderMainView();
}

/* ---------- Rendering ---------- */

function renderSidebar() {
  const categories = state.categoriesDoc?.categories || [];
  els.navCategories.innerHTML = '';

  if (categories.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'form-hint nav-label';
    empty.style.padding = '8px';
    empty.textContent = t('noCategoriesYet');
    els.navCategories.appendChild(empty);
  } else {
    const lang = getLang();
    for (const cat of categories) {
      const catLabel = getLocalizedName(cat, lang);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.title = `${catLabel} (${cat.itemCount ?? 0})`;
      btn.className = `nav-item${state.activeView === 'category' && state.activeCategoryId === cat.id ? ' active' : ''}`;
      btn.innerHTML = `
        <span class="nav-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="3"/>
            <circle cx="8.5" cy="8.5" r="1.5"/>
            <polyline points="21 15 16 10 5 21"/>
          </svg>
        </span>
        <span class="nav-label">${escapeHtml(catLabel)}</span>
        <span class="nav-count">${cat.itemCount ?? 0}</span>
      `;
      btn.addEventListener('click', () => selectCategory(cat.id));
      els.navCategories.appendChild(btn);
    }
  }

  els.navBtnApi.classList.toggle('active', state.activeView === 'api');

  els.navSettings?.querySelectorAll('[data-settings-tab]').forEach((btn) => {
    const isAct = state.activeView === 'settings' && state.settingsTab === btn.dataset.settingsTab;
    btn.classList.toggle('active', isAct);
  });
}

function renderMainView() {
  renderMobileScreenHeader();
  syncFabVisibility();

  if (state.activeView === 'api') {
    renderApiExplorer();
    return;
  }

  if (state.activeView === 'settings') {
    renderSettingsView();
    return;
  }

  const catSummary = state.categoriesDoc?.categories?.find((c) => c.id === state.activeCategoryId);
  const catDoc = state.categoryCache.get(state.activeCategoryId);

  if (state.loading && !catDoc) {
    els.viewContent.innerHTML = `
      <div class="glass-panel empty-state">
        <h3>${escapeHtml(t('loadingAssets'))}</h3>
        <p>${escapeHtml(t('loadingAssetsSub'))}</p>
      </div>
    `;
    return;
  }

  if (!catSummary || !catDoc) {
    els.viewContent.innerHTML = `
      <div class="glass-panel empty-state">
        <h3>${escapeHtml(t('noCategorySelected'))}</h3>
        <p>${escapeHtml(t('noCategorySelectedSub'))}</p>
        <button id="btn-empty-add-cat" class="glass-btn glass-btn-primary" type="button">${escapeHtml(t('btnAddCategory'))}</button>
      </div>
    `;
    document.getElementById('btn-empty-add-cat')?.addEventListener('click', openAddCategoryModal);
    return;
  }

  const lang = getLang();
  const catLabel = getLocalizedName(catSummary, lang);
  const catDesc = getLocalizedDescription(catSummary, lang) || t('defaultCategoryDesc');
  const allItems = catDoc.items || [];
  const q = state.searchQuery.trim().toLowerCase();
  const matchesQuery = (it) =>
    it.id.toLowerCase().includes(q) ||
    it.name.toLowerCase().includes(q) ||
    Object.values(it.names || {}).some((n) => String(n).toLowerCase().includes(q));
  const filteredItems = q ? allItems.filter(matchesQuery) : allItems;

  const itemCountLabel = `${allItems.length} ${allItems.length === 1 ? t('itemSingular') : t('itemPlural')}`;

  els.viewContent.innerHTML = `
    <section class="glass-panel view-header">
      <div class="view-header-info">
        <div class="view-title-row">
          <h1 class="view-title">${escapeHtml(catLabel)}</h1>
          <span class="view-badge">${escapeHtml(itemCountLabel)}</span>
          <span class="view-badge mono">${escapeHtml(catSummary.id)}</span>
        </div>
        <p class="view-description">${escapeHtml(catDesc)}</p>
      </div>

      <div class="view-header-actions">
        <div class="search-input-wrap">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <circle cx="11" cy="11" r="8"/>
            <line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input id="input-search" class="glass-input" type="search" placeholder="${escapeHtml(t('filterPlaceholder'))}" value="${escapeHtml(state.searchQuery)}" />
        </div>
        <button id="btn-copy-cat-api" class="glass-btn" type="button" title="${escapeHtml(t('copyApiUrl'))}">
          <span>${escapeHtml(t('copyApiUrl'))}</span>
        </button>
      </div>
    </section>

    <section id="assets-grid-wrap"></section>
  `;

  const searchInput = document.getElementById('input-search');
  searchInput?.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderAssetCards(catSummary.id, catDoc);
  });

  document.getElementById('btn-copy-cat-api')?.addEventListener('click', () => {
    copyText(catSummary.endpoint, t('copyApiUrl'));
  });

  renderAssetCards(catSummary.id, catDoc, filteredItems);
}

function renderAssetCards(categoryId, catDoc, preFiltered) {
  const wrap = document.getElementById('assets-grid-wrap');
  if (!wrap) return;

  const allItems = catDoc.items || [];
  const q = state.searchQuery.trim().toLowerCase();
  const items = preFiltered ?? (q
    ? allItems.filter((it) =>
        it.id.toLowerCase().includes(q) ||
        it.name.toLowerCase().includes(q) ||
        Object.values(it.names || {}).some((n) => String(n).toLowerCase().includes(q))
      )
    : allItems);

  if (items.length === 0) {
    wrap.innerHTML = `
      <div class="glass-panel empty-state">
        <h3>${escapeHtml(allItems.length === 0 ? t('emptyCategoryTitle') : t('noMatchingItems'))}</h3>
        <p>${escapeHtml(allItems.length === 0 ? t('emptyCategorySub') : t('noMatchingItemsSub'))}</p>
        ${allItems.length === 0 ? `<button id="btn-empty-add-item" class="glass-btn glass-btn-primary" type="button">${escapeHtml(t('btnAddFirstItem'))}</button>` : ''}
      </div>
    `;
    document.getElementById('btn-empty-add-item')?.addEventListener('click', () => openAddItemModal(categoryId));
    return;
  }

  const viewMode = state.appearance.viewMode || 'cards';
  const grid = document.createElement('div');
  grid.className = `assets-grid${viewMode === 'list' ? ' view-list' : viewMode === 'compact' ? ' view-compact' : ''}`;

  const lang = getLang();
  const isCompact = viewMode === 'compact';
  for (const item of items) {
    const itemLabel = getLocalizedName(item, lang);
    const thumbSrc = getDisplayImageUrl(categoryId, item, 'thumbnail') || getDisplayImageUrl(categoryId, item, 'fullhd');
    const card = document.createElement('article');
    card.className = 'glass-card asset-card';

    const availableDims = DEFAULT_CONFIG.dimensions.filter((d) => item.dimensions?.[d.key]);

    if (isCompact) {
      const compactPillsHtml = availableDims
        .map((d) => {
          const info = item.dimensions[d.key];
          return `<button class="dim-badge compact-dim-pill" data-copy-url="${escapeHtml(info.url)}" data-copy-label="${escapeHtml(itemLabel)} (${d.label})" title="${escapeHtml(d.label)} (${info.width}×${info.height}) — ${escapeHtml(t('btnCopyUrl'))}" type="button">${escapeHtml(d.label)}</button>`;
        })
        .join('');

      card.innerHTML = `
        <div class="asset-thumb-wrap" data-preview-item="${escapeHtml(item.id)}">
          <img class="asset-thumb" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(itemLabel)}" loading="lazy" />
          <div class="asset-thumb-overlay">
            <span class="mini-action-btn">${escapeHtml(t('btnPreview'))}</span>
            <button class="mini-action-btn" data-try-backdrop="${escapeHtml(item.id)}" type="button">${escapeHtml(t('btnTryBackdrop'))}</button>
          </div>
        </div>
        <div class="asset-compact-row">
          <h3 class="asset-name compact-name" title="${escapeHtml(itemLabel)}">${escapeHtml(itemLabel)}</h3>
          <div class="compact-badges">${compactPillsHtml}</div>
        </div>
      `;
    } else {
      const dimRowsHtml = availableDims
        .map((d) => {
          const info = item.dimensions[d.key];
          return `
            <div class="dimension-row">
              <div class="dim-meta">
                <span class="dim-badge">${escapeHtml(d.label)}</span>
                <span class="dim-res mono">${info.width}×${info.height}</span>
                ${info.sizeBytes ? `<span class="dim-size">${formatBytes(info.sizeBytes)}</span>` : ''}
              </div>
              <div class="dim-actions">
                <button class="mini-action-btn" data-copy-url="${escapeHtml(info.url)}" data-copy-label="${escapeHtml(itemLabel)} (${d.label})" type="button">${escapeHtml(t('btnCopy'))}</button>
                <a class="mini-action-btn" href="${escapeHtml(getDisplayImageUrl(categoryId, item, d.key))}" target="_blank" rel="noopener">${escapeHtml(t('btnOpen'))}</a>
              </div>
            </div>
          `;
        })
        .join('');

      card.innerHTML = `
        <div class="asset-thumb-wrap" data-preview-item="${escapeHtml(item.id)}">
          <img class="asset-thumb" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(itemLabel)}" loading="lazy" />
          <div class="asset-thumb-overlay">
            <span class="mini-action-btn">${escapeHtml(t('btnPreview'))}</span>
            <button class="mini-action-btn" data-try-backdrop="${escapeHtml(item.id)}" type="button">${escapeHtml(t('btnTryBackdrop'))}</button>
          </div>
        </div>
        <div class="asset-body">
          <div class="asset-head">
            <div>
              <h3 class="asset-name">${escapeHtml(itemLabel)}</h3>
              <div class="asset-id mono">${escapeHtml(item.id)}</div>
            </div>
            ${isGitHubConfigured() ? `
              <button class="mini-action-btn" data-delete-item="${escapeHtml(item.id)}" type="button" style="color:var(--accent-rose)">
                ${escapeHtml(t('btnDelete'))}
              </button>
            ` : ''}
          </div>
          <div class="dimension-list">
            ${dimRowsHtml}
          </div>
        </div>
      `;
    }

    card.querySelectorAll('[data-copy-url]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        copyText(btn.dataset.copyUrl, btn.dataset.copyLabel);
      });
    });

    card.querySelector('[data-try-backdrop]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const fullUrl = getDisplayImageUrl(categoryId, item, 'fullhd') || getDisplayImageUrl(categoryId, item, '4k');
      setLiveBackdrop(fullUrl);
      showToast(t('toastPreviewWp', { name: item.name }), 'success');
    });

    card.querySelector('[data-preview-item]')?.addEventListener('click', () => {
      openLightboxModal(categoryId, item);
    });

    card.querySelector('[data-delete-item]')?.addEventListener('click', (e) => {
      e.stopPropagation();
      handleDeleteItem(categoryId, item);
    });

    grid.appendChild(card);
  }

  wrap.innerHTML = '';
  wrap.appendChild(grid);
}

/* ---------- Settings Screens (Babel Echo parity) ---------- */

function renderSettingsView() {
  if (state.settingsTab === 'github') {
    renderGitHubScreen();
  } else if (state.settingsTab === 'appearance') {
    renderAppearanceScreen();
  } else if (state.settingsTab === 'install') {
    renderInstallScreen();
  } else {
    renderAboutScreen();
  }
}

function renderGitHubScreen() {
  const cfg = getGitHubConfig();
  const connected = isGitHubConfigured();

  els.viewContent.innerHTML = `
    <section class="settings-screen">
      <div class="panel-header">
        <div class="panel-header-top">
          <h2 class="panel-title">🔑 ${escapeHtml(t('ghModalTitle'))}</h2>
          <span class="view-badge" style="display:inline-flex;align-items:center;gap:6px;">
            <span class="status-dot ${connected ? 'connected' : ''}"></span>
            <span>${escapeHtml(connected ? t('githubConnected') : t('githubReadOnly'))}</span>
          </span>
        </div>
        <p class="panel-sub">${escapeHtml(t('ghCalloutBody'))}</p>
      </div>

      <form id="form-github-settings" class="glass-card settings-subcard">
        <div class="form-row">
          <div class="form-field">
            <label for="gh-owner">${escapeHtml(t('ghOwner'))}</label>
            <input id="gh-owner" class="glass-input mono" type="text" required value="${escapeHtml(cfg.owner)}" />
          </div>
          <div class="form-field">
            <label for="gh-repo">${escapeHtml(t('ghRepo'))}</label>
            <input id="gh-repo" class="glass-input mono" type="text" required value="${escapeHtml(cfg.repo)}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-field">
            <label for="gh-branch">${escapeHtml(t('ghBranch'))}</label>
            <input id="gh-branch" class="glass-input mono" type="text" required value="${escapeHtml(cfg.branch)}" />
          </div>
          <div class="form-field">
            <label for="gh-token">${escapeHtml(t('ghToken'))}</label>
            <input id="gh-token" class="glass-input mono" type="password" placeholder="github_pat_..." value="${escapeHtml(cfg.token)}" />
          </div>
        </div>

        <div id="gh-test-result" class="form-hint"></div>

        <div class="btn-row" style="justify-content:flex-end;">
          ${cfg.token ? `<button id="btn-gh-disconnect" class="glass-btn glass-btn-danger" type="button">${escapeHtml(t('ghDisconnect'))}</button>` : ''}
          <button id="btn-gh-test" class="glass-btn" type="button">${escapeHtml(t('ghTest'))}</button>
          <button class="glass-btn glass-btn-primary" type="submit">${escapeHtml(t('btnSave'))}</button>
        </div>
      </form>

      <div class="glass-card settings-subcard">
        <strong style="font-size:13.5px;">${escapeHtml(t('ghCalloutLead'))}</strong>
        <ol class="settings-desc" style="padding-left:18px;margin:0;display:flex;flex-direction:column;gap:4px;">
          <li>${escapeHtml(t('ghStep1'))}</li>
          <li>${escapeHtml(t('ghStep2', { repo: cfg.repo }))}</li>
          <li>${escapeHtml(t('ghStep3'))}</li>
        </ol>
        <div class="btn-row">
          <a class="glass-btn" href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub Tokens ↗</a>
        </div>
      </div>
    </section>
  `;

  const getFormValues = () => ({
    owner: document.getElementById('gh-owner').value.trim(),
    repo: document.getElementById('gh-repo').value.trim(),
    branch: document.getElementById('gh-branch').value.trim(),
    token: document.getElementById('gh-token').value.trim()
  });

  const testResultEl = document.getElementById('gh-test-result');

  document.getElementById('btn-gh-test')?.addEventListener('click', async () => {
    const values = getFormValues();
    if (!values.token) {
      testResultEl.textContent = t('ghTestMissing');
      return;
    }
    testResultEl.textContent = t('ghTestLoading');
    try {
      const res = await testGitHubConnection(values);
      testResultEl.textContent = res.canPush
        ? t('ghTestWriteOk', { repo: res.fullName })
        : t('ghTestReadOnly', { repo: res.fullName });
    } catch (err) {
      testResultEl.textContent = err.message;
    }
  });

  document.getElementById('btn-gh-disconnect')?.addEventListener('click', () => {
    clearGitHubToken();
    syncGitHubStatus();
    renderGitHubScreen();
    showToast(t('toastGhDisconnected'), 'info');
  });

  document.getElementById('form-github-settings')?.addEventListener('submit', (e) => {
    e.preventDefault();
    saveGitHubConfig(getFormValues());
    syncGitHubStatus();
    renderGitHubScreen();
    showToast(t('toastGhSaved'), 'success');
  });
}

function renderAppearanceScreen() {
  const curUiStyle = state.appearance.uiStyle === 'classic' ? 'classic' : 'modern';
  const curTheme = state.appearance.theme || 'auto';
  const curViewMode = state.appearance.viewMode || 'cards';
  const curAccent = resolveAccentKey(state.appearance.accent);
  const curZoom = Math.max(85, Math.min(120, Number(state.appearance.uiZoom) || 100));
  const curLangSetting = state.appearance.lang || 'auto';

  const langOpts = [
    ['auto', `${t('langAuto')} (${getLang().toUpperCase()})`],
    ...SUPPORTED_LANGUAGES.map((l) => [l.code, l.label])
  ];
  const curLangLbl = (langOpts.find((x) => x[0] === curLangSetting) || langOpts[0])[1];

  const renderTileBtn = ({ active, attr, val, icon, label, title = '' }) => `
    <button type="button" class="appearance-tile-btn ${active ? 'active' : ''}" data-${attr}="${escapeHtml(val)}"${title ? ` title="${escapeHtml(title)}"` : ''}>
      ${icon}
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;">${escapeHtml(label)}</span>
    </button>
  `;

  const builtinCards = BUILTIN_WALLPAPERS.map((w) => {
    const isAct = !state.appearance.customWallpaper && state.appearance.wallpaper === w.id;
    return `
      <button type="button" class="wp-card ${isAct ? 'active' : ''}" data-wp="${escapeHtml(w.id)}">
        <div class="wp-card-thumb ${escapeHtml(w.cls)}"></div>
        <div class="wp-card-cap">${escapeHtml(t(w.labelKey))}</div>
      </button>
    `;
  }).join('');

  const lang = getLang();
  const hostedWallpapers = state.categoryCache.get('wallpapers')?.items || [];
  const hostedCards = hostedWallpapers.map((item) => {
    const wpId = `asset:${item.id}`;
    const isAct = !state.appearance.customWallpaper && state.appearance.wallpaper === wpId;
    const thumbUrl = getDisplayImageUrl('wallpapers', item, 'thumbnail');
    const wpLabel = getLocalizedName(item, lang);
    return `
      <button type="button" class="wp-card ${isAct ? 'active' : ''}" data-wp="${escapeHtml(wpId)}">
        <div class="wp-card-thumb" style="background-image:url('${escapeHtml(thumbUrl)}');"></div>
        <div class="wp-card-cap">${escapeHtml(wpLabel)}</div>
      </button>
    `;
  }).join('');

  const hasCustom = Boolean(state.appearance.customWallpaper);
  const customThumbStyle = hasCustom
    ? `style="background-image:url('${escapeHtml(state.appearance.customWallpaper)}');"`
    : '';
  const customCard = `
    <div class="wp-card wp-card-custom ${hasCustom ? 'active' : ''}" data-pick-custom-wp="true" role="button" tabindex="0">
      <div class="wp-card-thumb" ${customThumbStyle}>
        ${hasCustom ? '' : '<span class="wp-card-custom-plus">+</span>'}
        ${hasCustom ? `<button type="button" class="wp-swatch-clear" data-clear-custom-wp="true" title="${escapeHtml(t('wpClearCustom'))}">✕</button>` : ''}
      </div>
      <div class="wp-card-cap">${escapeHtml(t('wpCustom'))}</div>
    </div>
  `;

  els.viewContent.innerHTML = `
    <section class="settings-screen">
      <div>
        <h2 class="panel-title">🎨 ${escapeHtml(t('appearanceTitle'))}</h2>
      </div>

      <div class="gen-layout-grid">
        <!-- Left Column -->
        <div class="gen-left-col">
          <div class="appearance-section">
            <span class="field-label">${escapeHtml(t('uiStyleLbl'))}</span>
            <div class="appearance-tile-grid-2">
              ${renderTileBtn({ active: curUiStyle === 'modern', attr: 'set-uistyle', val: 'modern', icon: UI_STYLE_ICONS.modern, label: t('uiStyleModern') })}
              ${renderTileBtn({ active: curUiStyle === 'classic', attr: 'set-uistyle', val: 'classic', icon: UI_STYLE_ICONS.classic, label: t('uiStyleClassic') })}
            </div>
          </div>

          <div class="appearance-section">
            <span class="field-label">${escapeHtml(t('themeLbl'))}</span>
            <div class="appearance-tile-grid-3">
              ${renderTileBtn({ active: curTheme === 'auto', attr: 'set-theme', val: 'auto', icon: THEME_ICONS.auto, label: t('themeAutoShort'), title: t('themeAuto') })}
              ${renderTileBtn({ active: curTheme === 'light', attr: 'set-theme', val: 'light', icon: THEME_ICONS.light, label: t('themeLight') })}
              ${renderTileBtn({ active: curTheme === 'dark', attr: 'set-theme', val: 'dark', icon: THEME_ICONS.dark, label: t('themeDark') })}
            </div>
          </div>

          <div class="appearance-section">
            <span class="field-label">${escapeHtml(t('viewModeLbl'))}</span>
            <div class="appearance-tile-grid-3">
              ${renderTileBtn({ active: curViewMode === 'cards', attr: 'set-viewmode', val: 'cards', icon: VIEWMODE_ICONS.cards, label: t('viewCards') })}
              ${renderTileBtn({ active: curViewMode === 'list', attr: 'set-viewmode', val: 'list', icon: VIEWMODE_ICONS.list, label: t('viewList') })}
              ${renderTileBtn({ active: curViewMode === 'compact', attr: 'set-viewmode', val: 'compact', icon: VIEWMODE_ICONS.compact, label: t('viewCompact') })}
            </div>
          </div>

          <div class="appearance-section">
            <span class="field-label">${escapeHtml(t('accentLbl'))}</span>
            <div class="glass-panel accent-swatch-bar">
              ${Object.entries(ACCENT_PRESETS)
                .map(([key, cfg]) => `
                  <button type="button" class="accent-swatch-btn ${curAccent === key ? 'active' : ''}" data-set-accent="${key}" style="background:${cfg.hex};" title="${escapeHtml(t(cfg.labelKey))}"></button>
                `)
                .join('')}
            </div>
          </div>

          <div class="appearance-section">
            <span class="field-label">${escapeHtml(t('zoomLbl'))}</span>
            <div class="zoom-control-row">
              <button id="btn-zoom-dec" type="button" class="glass-panel zoom-step-btn" title="−">−</button>
              <span id="lbl-zoom-val" class="glass-panel zoom-val-box">${curZoom} %</span>
              <button id="btn-zoom-inc" type="button" class="glass-panel zoom-step-btn" title="+">+</button>
              <button id="btn-zoom-reset" type="button" class="glass-panel zoom-reset-btn">${escapeHtml(t('zoomReset'))}</button>
            </div>
          </div>

          <div class="appearance-section" style="position:relative;z-index:${state.openDropdown === 'lang' ? 40 : 20};">
            <span class="field-label">${escapeHtml(t('langLbl'))}</span>
            <div class="glass-dd">
              <button id="btn-lang-dd" type="button" class="glass-dd-btn">
                <span>${escapeHtml(curLangLbl)}</span><span>▾</span>
              </button>
              ${
                state.openDropdown === 'lang'
                  ? `<div class="glass-dd-menu">
                      ${langOpts
                        .map(([val, lbl]) => `
                          <button type="button" class="glass-dd-item ${curLangSetting === val ? 'active' : ''}" data-set-lang="${escapeHtml(val)}">
                            <span>${escapeHtml(lbl)}</span>${curLangSetting === val ? '<span>✓</span>' : ''}
                          </button>
                        `)
                        .join('')}
                    </div>`
                  : ''
              }
            </div>
          </div>
        </div>

        <!-- Right Column: Framed Wallpaper Gallery -->
        <div class="gen-right-col">
          <span class="field-label">${escapeHtml(t('wallpaperLbl'))}</span>
          <div class="wallpaper-grid">
            ${builtinCards}
            ${hostedCards}
            ${customCard}
          </div>
        </div>
      </div>
    </section>
  `;

  // Bind Appearance controls
  els.viewContent.querySelectorAll('[data-set-uistyle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.appearance.uiStyle = btn.dataset.setUistyle;
      saveAppearanceSettings();
      applyThemeAndAppearance();
      renderAppearanceScreen();
    });
  });

  els.viewContent.querySelectorAll('[data-set-theme]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.appearance.theme = btn.dataset.setTheme;
      saveAppearanceSettings();
      applyThemeAndAppearance();
      renderAppearanceScreen();
    });
  });

  els.viewContent.querySelectorAll('[data-set-viewmode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.appearance.viewMode = btn.dataset.setViewmode;
      saveAppearanceSettings();
      renderAppearanceScreen();
    });
  });

  els.viewContent.querySelectorAll('[data-set-accent]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.appearance.accent = btn.dataset.setAccent;
      saveAppearanceSettings();
      applyThemeAndAppearance();
      renderAppearanceScreen();
    });
  });

  const updateZoom = (val) => {
    state.appearance.uiZoom = Math.max(85, Math.min(120, val));
    saveAppearanceSettings();
    applyThemeAndAppearance();
    const lbl = document.getElementById('lbl-zoom-val');
    if (lbl) lbl.textContent = `${state.appearance.uiZoom} %`;
  };

  document.getElementById('btn-zoom-dec')?.addEventListener('click', () => updateZoom((state.appearance.uiZoom || 100) - 5));
  document.getElementById('btn-zoom-inc')?.addEventListener('click', () => updateZoom((state.appearance.uiZoom || 100) + 5));
  document.getElementById('btn-zoom-reset')?.addEventListener('click', () => updateZoom(100));

  document.getElementById('btn-lang-dd')?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.openDropdown = state.openDropdown === 'lang' ? null : 'lang';
    renderAppearanceScreen();
  });

  els.viewContent.querySelectorAll('[data-set-lang]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.appearance.lang = btn.dataset.setLang;
      state.openDropdown = null;
      saveAppearanceSettings();
      applyThemeAndAppearance();
      renderSidebar();
      renderAppearanceScreen();
    });
  });

  els.viewContent.querySelectorAll('[data-wp]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.previewBackdropUrl = null;
      state.appearance.customWallpaper = '';
      state.appearance.wallpaper = btn.dataset.wp;
      saveAppearanceSettings();
      applyThemeAndAppearance();
      renderAppearanceScreen();
    });
  });

  els.viewContent.querySelector('[data-clear-custom-wp]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    state.appearance.customWallpaper = '';
    saveAppearanceSettings();
    applyThemeAndAppearance();
    renderAppearanceScreen();
  });

  els.viewContent.querySelector('[data-pick-custom-wp]')?.addEventListener('click', () => {
    els.inputCustomWp?.click();
  });
}

function renderInstallScreen() {
  const appUrl =
    window.location.protocol.startsWith('http') && !window.location.hostname.includes('localhost') && !window.location.hostname.includes('127.0.0.1')
      ? window.location.origin + window.location.pathname
      : `${DEFAULT_CONFIG.pagesBaseUrl}/`;

  let installQr = '';
  try {
    installQr = renderQrSvg(appUrl, 200);
  } catch {
    installQr = '';
  }

  els.viewContent.innerHTML = `
    <section class="settings-screen">
      <div>
        <h2 class="panel-title">📲 ${escapeHtml(t('installTitle'))}</h2>
        <p class="panel-sub">${escapeHtml(t('installSub'))}</p>
      </div>

      <div class="glass-card settings-subcard">
        <div style="display:flex;align-items:center;gap:20px;flex-wrap:wrap;">
          ${installQr ? `<div class="qr-box">${installQr}</div>` : ''}
          <div style="flex:1;min-width:220px;display:flex;flex-direction:column;gap:10px;">
            <div>
              <strong style="font-size:14.5px;">${escapeHtml(t('installAndroidTitle'))}</strong>
              <p class="settings-desc" style="margin-top:4px;">
                ${escapeHtml(t('installAndroidStep1'))}<br>
                ${escapeHtml(t('installAndroidStep2'))}<br>
                ${escapeHtml(t('installAndroidStep3'))}
              </p>
            </div>
            <div class="mono" style="font-size:12px;color:var(--pill-active-text);word-break:break-all;">${escapeHtml(appUrl)}</div>
            <div class="btn-row">
              <button id="btn-copy-app-url" type="button" class="glass-btn">📋 ${escapeHtml(t('installCopyLink'))}</button>
              ${
                state.deferredInstallPrompt
                  ? `<button id="btn-install-pwa" type="button" class="glass-btn glass-btn-primary">📲 ${escapeHtml(t('installOnDevice'))}</button>`
                  : ''
              }
            </div>
          </div>
        </div>
      </div>

      <div class="glass-card settings-subcard">
        <strong style="font-size:13.5px;">${escapeHtml(t('installWindowsTitle'))}</strong>
        <p class="settings-desc">${escapeHtml(t('installWindowsDesc'))}</p>
      </div>
    </section>
  `;

  document.getElementById('btn-copy-app-url')?.addEventListener('click', () => {
    copyText(appUrl, t('installCopyLink'));
  });

  const btnInstall = document.getElementById('btn-install-pwa');
  if (btnInstall && state.deferredInstallPrompt) {
    btnInstall.addEventListener('click', async () => {
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      renderInstallScreen();
    });
  }
}

function renderAboutScreen() {
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const platform = detectPlatform();
  const cfg = getGitHubConfig();
  const ghConnected = isGitHubConfigured();
  const categories = state.categoriesDoc?.categories || [];
  const totalItems = categories.reduce((sum, c) => sum + (c.itemCount || 0), 0);
  const webpOk = supportsWebpEncoding();
  const swOk = 'serviceWorker' in navigator;

  els.viewContent.innerHTML = `
    <section class="settings-screen">
      <div class="panel-header">
        <div class="panel-header-top">
          <h2 class="panel-title">ℹ ${escapeHtml(t('aboutTitle'))}</h2>
          <button id="btn-copy-diag" type="button" class="glass-btn">📋 ${escapeHtml(t('aboutCopyDiag'))}</button>
        </div>
        <p class="panel-sub">${escapeHtml(t('aboutSub'))}</p>
      </div>

      <div class="glass-card settings-subcard" style="gap:0;">
        <div class="info-row"><span class="info-key">${escapeHtml(t('aboutApp'))}</span><span class="info-val">${escapeHtml(DEFAULT_CONFIG.appName)} v${escapeHtml(DEFAULT_CONFIG.version)}</span></div>
        <div class="info-row"><span class="info-key">${escapeHtml(t('aboutMode'))}</span><span class="info-val">${escapeHtml(isStandalone ? t('aboutModeInstalled') : t('aboutModeBrowser'))}</span></div>
        <div class="info-row"><span class="info-key">${escapeHtml(t('aboutPlatform'))}</span><span class="info-val">${escapeHtml(platform)}</span></div>
        <div class="info-row"><span class="info-key">${escapeHtml(t('aboutRepo'))}</span><span class="info-val mono">${escapeHtml(cfg.owner)}/${escapeHtml(cfg.repo)} (${escapeHtml(cfg.branch)})</span></div>
        <div class="info-row"><span class="info-key">${escapeHtml(t('aboutWriteAccess'))}</span><span class="info-val">${escapeHtml(ghConnected ? t('aboutWriteConnected') : t('aboutWriteReadOnly'))}</span></div>
        <div class="info-row"><span class="info-key">${escapeHtml(t('aboutCatalog'))}</span><span class="info-val">${escapeHtml(t('aboutCatalogValue', { cats: categories.length, items: totalItems }))}</span></div>
        <div class="info-row"><span class="info-key">${escapeHtml(t('aboutWebp'))}</span><span class="info-val">${escapeHtml(webpOk ? t('aboutSupported') : t('aboutUnavailable'))}</span></div>
        <div class="info-row"><span class="info-key">${escapeHtml(t('aboutOffline'))}</span><span class="info-val">${escapeHtml(swOk ? t('aboutSupported') : t('aboutNotSupported'))}</span></div>
      </div>
    </section>
  `;

  document.getElementById('btn-copy-diag')?.addEventListener('click', () => {
    const diag = [
      `${DEFAULT_CONFIG.appName} v${DEFAULT_CONFIG.version} (${DEFAULT_CONFIG.buildTag})`,
      `Mode: ${isStandalone ? 'PWA Standalone' : 'Browser'}`,
      `Platform: ${platform}`,
      `Lang: ${state.appearance.lang} (${getLang()})`,
      `Repo: ${cfg.owner}/${cfg.repo}@${cfg.branch} (${ghConnected ? 'write' : 'read-only'})`,
      `Catalog: ${categories.length} categories, ${totalItems} items`,
      `WebP encoding: ${webpOk ? 'yes' : 'no'} | ServiceWorker: ${swOk ? 'yes' : 'no'}`,
      `Theme: ${state.appearance.theme} | Style: ${state.appearance.uiStyle} | Accent: ${state.appearance.accent} | Zoom: ${state.appearance.uiZoom}%`
    ].join('\n');
    copyText(diag, t('aboutCopyDiag'));
  });
}

/* ---------- API Explorer ---------- */

function getAvailableApiLanguages() {
  const baseUrl = getPagesBaseUrl();
  if (state.languagesDoc?.languages?.length) {
    return state.languagesDoc.languages;
  }
  const codes = state.categoriesDoc?.languages || DEFAULT_CONFIG.apiLanguages;
  return codes.map((code) => ({
    code,
    baseLanguage: String(code).toLowerCase().split('-')[0],
    name: code === 'fr' ? 'French' : code === 'en' ? 'English' : code.toUpperCase(),
    nativeName: code === 'fr' ? 'Français' : code === 'en' ? 'English' : code.toUpperCase(),
    default: code === 'en',
    categoriesEndpoint: `${baseUrl}/api/${String(code).toLowerCase()}/categories.json`
  }));
}

function openApiLanguageModal(languages) {
  let searchQuery = '';

  const renderGrid = () => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = languages.filter((l) =>
      !q ||
      String(l.code).toLowerCase().includes(q) ||
      String(l.name || '').toLowerCase().includes(q) ||
      String(l.nativeName || '').toLowerCase().includes(q) ||
      String(l.region || '').toLowerCase().includes(q)
    );
    const gridEl = document.getElementById('api-lang-modal-grid');
    if (!gridEl) return;

    gridEl.innerHTML = filtered
      .map((l) => {
        const isAct = state.apiLangPreview === l.code;
        return `
          <button type="button" class="lang-modal-item ${isAct ? 'active' : ''}" data-pick-api-lang="${escapeHtml(l.code)}">
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              <span class="api-lang-code mono">${escapeHtml(l.code)}</span>${escapeHtml(l.nativeName || l.name || l.code)}
            </span>
            ${isAct ? '<span>✓</span>' : ''}
          </button>
        `;
      })
      .join('');

    gridEl.querySelectorAll('[data-pick-api-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.apiLangPreview = btn.dataset.pickApiLang;
        closeModal();
        renderApiExplorer();
      });
    });
  };

  openModal(
    t('apiChooseLangTitle'),
    `
      <div class="form-field">
        <input id="input-api-lang-search" class="glass-input" type="search" placeholder="${escapeHtml(t('apiSearchLangPh'))}" />
      </div>
      <div id="api-lang-modal-grid" class="lang-modal-grid"></div>
    `
  );

  renderGrid();
  const input = document.getElementById('input-api-lang-search');
  input?.focus();
  input?.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    renderGrid();
  });
}

function renderApiExplorer() {
  const baseUrl = getPagesBaseUrl();
  const availableLangs = getAvailableApiLanguages();
  const apiLangCodes = availableLangs.map((l) => l.code);
  const selLang = state.apiLangPreview || 'default';
  const isDefault = selLang === 'default';
  const langPrefix = isDefault ? '' : `${selLang.toLowerCase()}/`;
  const activeLangObj = availableLangs.find((l) => l.code === selLang);
  const useModalPicker = availableLangs.length > 6;

  const categoriesEndpoint = `${baseUrl}/api/${langPrefix}categories.json`;
  const activeCatEndpoint = `${baseUrl}/api/${langPrefix}categories/${state.activeCategoryId}.json`;
  const languagesEndpoint = `${baseUrl}/api/languages.json`;
  const openApiEndpoint = `${baseUrl}/api/openapi.json`;
  const llmsTxtEndpoint = `${baseUrl}/llms.txt`;

  const languagesPreview = state.languagesDoc || {
    version: '1.1',
    baseUrl,
    defaultLanguage: 'en',
    updatedAt: state.categoriesDoc?.updatedAt || new Date().toISOString(),
    languages: availableLangs
  };

  const buildPreviewCats = () => {
    const doc = state.categoriesDoc;
    if (!doc || isDefault) return doc || {};
    return {
      version: doc.version || '1.1',
      language: selLang,
      baseUrl: doc.baseUrl || baseUrl,
      updatedAt: doc.updatedAt,
      categories: (doc.categories || []).map((c) => ({
        id: c.id,
        name: getLocalizedName(c, selLang),
        description: getLocalizedDescription(c, selLang),
        itemCount: c.itemCount,
        endpoint: `${baseUrl}/api/${selLang.toLowerCase()}/categories/${c.id}.json`
      }))
    };
  };

  const buildPreviewCat = () => {
    const doc = state.categoryCache.get(state.activeCategoryId);
    if (!doc || isDefault) return doc || {};
    return {
      version: doc.version || '1.1',
      language: selLang,
      category: {
        id: doc.category.id,
        name: getLocalizedName(doc.category, selLang),
        description: getLocalizedDescription(doc.category, selLang)
      },
      updatedAt: doc.updatedAt,
      items: (doc.items || []).map((it) => ({
        id: it.id,
        name: getLocalizedName(it, selLang),
        createdAt: it.createdAt,
        dimensions: it.dimensions
      }))
    };
  };

  const pickerBtnLabel = isDefault
    ? `${t('apiPickLang')} ▾`
    : `${t('apiPickLang')} : ${selLang.toUpperCase()}${activeLangObj?.nativeName ? ` (${activeLangObj.nativeName})` : ''} ▾`;

  els.viewContent.innerHTML = `
    <section class="glass-panel view-header" style="position:relative;z-index:${state.openDropdown === 'apiLang' ? 40 : 5};">
      <div class="view-header-info">
        <div class="view-title-row">
          <h1 class="view-title">${escapeHtml(t('apiTitle'))}</h1>
          <span class="view-badge">CORS</span>
          <span class="view-badge">WebP</span>
          <span class="view-badge">i18n (${escapeHtml(apiLangCodes.join(', ').toUpperCase())})</span>
        </div>
        <p class="view-description">${escapeHtml(t('apiSub'))}</p>
      </div>
      <div class="view-header-actions">
        <button id="btn-api-lang-default" type="button" class="glass-btn ${isDefault ? 'glass-btn-primary' : ''}">
          ${escapeHtml(t('apiDefaultAll'))}
        </button>

        <div class="api-lang-picker">
          <button id="btn-api-lang-picker" type="button" class="glass-btn ${!isDefault ? 'glass-btn-primary' : ''}">
            ${escapeHtml(pickerBtnLabel)}
          </button>
          ${
            !useModalPicker && state.openDropdown === 'apiLang'
              ? `<div class="glass-dd-menu">
                  ${availableLangs
                    .map((l) => {
                      const isAct = selLang === l.code;
                      return `
                        <button type="button" class="glass-dd-item ${isAct ? 'active' : ''}" data-api-lang="${escapeHtml(l.code)}">
                          <span><span class="api-lang-code mono">${escapeHtml(l.code)}</span>${escapeHtml(l.nativeName || l.name || l.code)}</span>
                          ${isAct ? '<span>✓</span>' : ''}
                        </button>
                      `;
                    })
                    .join('')}
                </div>`
              : ''
          }
        </div>
      </div>
    </section>

    <div class="api-grid">
      <details class="glass-panel api-card api-collapsible">
        <summary class="api-card-summary">
          <div class="api-summary-left">
            <span class="api-summary-chevron" aria-hidden="true">▸</span>
            <h3 class="api-summary-title">${escapeHtml(t('apiListDocs'))}</h3>
          </div>
          <span class="api-summary-path mono hide-mobile">/api/openapi.json · /llms.txt</span>
        </summary>
        <div class="api-card-content">
          <div class="api-endpoint-bar">
            <span class="http-method mono">GET</span>
            <span class="api-url-text mono">${escapeHtml(openApiEndpoint)}</span>
            <button id="btn-copy-openapi" class="mini-action-btn" type="button">${escapeHtml(t('btnCopyUrl'))}</button>
          </div>
          <div class="api-endpoint-bar">
            <span class="http-method mono">GET</span>
            <span class="api-url-text mono">${escapeHtml(llmsTxtEndpoint)}</span>
            <button id="btn-copy-llms" class="mini-action-btn" type="button">${escapeHtml(t('btnCopyUrl'))}</button>
          </div>
        </div>
      </details>

      <details class="glass-panel api-card api-collapsible">
        <summary class="api-card-summary">
          <div class="api-summary-left">
            <span class="api-summary-chevron" aria-hidden="true">▸</span>
            <h3 class="api-summary-title">${escapeHtml(t('apiListLangs'))}</h3>
          </div>
          <span class="api-summary-path mono hide-mobile">/api/languages.json</span>
        </summary>
        <div class="api-card-content">
          <div class="api-endpoint-bar">
            <span class="http-method mono">GET</span>
            <span class="api-url-text mono">${escapeHtml(languagesEndpoint)}</span>
            <button id="btn-copy-langs-api" class="mini-action-btn" type="button">${escapeHtml(t('btnCopyUrl'))}</button>
          </div>
          <pre class="json-preview mono">${escapeHtml(JSON.stringify(languagesPreview, null, 2))}</pre>
        </div>
      </details>

      <details class="glass-panel api-card api-collapsible">
        <summary class="api-card-summary">
          <div class="api-summary-left">
            <span class="api-summary-chevron" aria-hidden="true">▸</span>
            <h3 class="api-summary-title">${escapeHtml(t('apiListCategories'))}</h3>
          </div>
          <span class="api-summary-path mono hide-mobile">/api/${escapeHtml(langPrefix)}categories.json</span>
        </summary>
        <div class="api-card-content">
          <div class="api-endpoint-bar">
            <span class="http-method mono">GET</span>
            <span class="api-url-text mono">${escapeHtml(categoriesEndpoint)}</span>
            <button id="btn-copy-root-api" class="mini-action-btn" type="button">${escapeHtml(t('btnCopyUrl'))}</button>
          </div>
          <pre class="json-preview mono">${escapeHtml(JSON.stringify(buildPreviewCats(), null, 2))}</pre>
        </div>
      </details>

      <details class="glass-panel api-card api-collapsible">
        <summary class="api-card-summary">
          <div class="api-summary-left">
            <span class="api-summary-chevron" aria-hidden="true">▸</span>
            <h3 class="api-summary-title">${escapeHtml(t('apiListItems'))} (<span class="mono">${escapeHtml(state.activeCategoryId)}</span>)</h3>
          </div>
          <span class="api-summary-path mono hide-mobile">/api/${escapeHtml(langPrefix)}categories/${escapeHtml(state.activeCategoryId)}.json</span>
        </summary>
        <div class="api-card-content">
          <div class="api-endpoint-bar">
            <span class="http-method mono">GET</span>
            <span class="api-url-text mono">${escapeHtml(activeCatEndpoint)}</span>
            <button id="btn-copy-active-api" class="mini-action-btn" type="button">${escapeHtml(t('btnCopyUrl'))}</button>
          </div>
          <pre class="json-preview mono">${escapeHtml(JSON.stringify(buildPreviewCat(), null, 2))}</pre>
        </div>
      </details>
    </div>
  `;

  document.getElementById('btn-api-lang-default')?.addEventListener('click', () => {
    state.apiLangPreview = 'default';
    state.openDropdown = null;
    renderApiExplorer();
  });

  document.getElementById('btn-api-lang-picker')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (useModalPicker) {
      state.openDropdown = null;
      openApiLanguageModal(availableLangs);
    } else {
      state.openDropdown = state.openDropdown === 'apiLang' ? null : 'apiLang';
      renderApiExplorer();
    }
  });

  els.viewContent.querySelectorAll('[data-api-lang]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      state.apiLangPreview = btn.dataset.apiLang;
      state.openDropdown = null;
      renderApiExplorer();
    });
  });

  document.getElementById('btn-copy-openapi')?.addEventListener('click', () => {
    copyText(openApiEndpoint, 'OpenAPI URL');
  });
  document.getElementById('btn-copy-llms')?.addEventListener('click', () => {
    copyText(llmsTxtEndpoint, 'llms.txt URL');
  });
  document.getElementById('btn-copy-langs-api')?.addEventListener('click', () => {
    copyText(languagesEndpoint, 'Languages API URL');
  });
  document.getElementById('btn-copy-root-api')?.addEventListener('click', () => {
    copyText(categoriesEndpoint, t('apiListCategories'));
  });
  document.getElementById('btn-copy-active-api')?.addEventListener('click', () => {
    copyText(activeCatEndpoint, t('apiListItems'));
  });
}

/* ---------- Modal Helpers ---------- */

let activeModalCleanup = null;

function openModal(title, bodyHtml, { wide = false, onClose = null } = {}) {
  if (activeModalCleanup) {
    activeModalCleanup();
    activeModalCleanup = null;
  }
  activeModalCleanup = onClose;
  els.modalTitle.textContent = title;
  els.modalBody.innerHTML = bodyHtml;
  els.modalDialog.classList.toggle('modal-wide', wide);
  els.modalBackdrop.classList.remove('hidden');
}

function closeModal() {
  if (activeModalCleanup) {
    activeModalCleanup();
    activeModalCleanup = null;
  }
  els.modalBackdrop.classList.add('hidden');
  els.modalBody.innerHTML = '';
}

/* ---------- Lightbox Modal ---------- */

function openLightboxModal(categoryId, item) {
  const itemLabel = getLocalizedName(item, getLang());
  const fullhdUrl = getDisplayImageUrl(categoryId, item, 'fullhd') || getDisplayImageUrl(categoryId, item, '4k');
  const dimsHtml = DEFAULT_CONFIG.dimensions
    .filter((d) => item.dimensions?.[d.key])
    .map((d) => {
      const info = item.dimensions[d.key];
      return `
        <div class="dimension-row">
          <div class="dim-meta">
            <span class="dim-badge">${escapeHtml(d.label)}</span>
            <span class="dim-res mono">${info.width}×${info.height} • WebP</span>
            ${info.sizeBytes ? `<span class="dim-size">${formatBytes(info.sizeBytes)}</span>` : ''}
          </div>
          <div class="dim-actions">
            <button class="mini-action-btn" data-lb-copy="${escapeHtml(info.url)}" data-lb-label="${escapeHtml(itemLabel)} (${d.label})" type="button">${escapeHtml(t('btnCopyUrl'))}</button>
            <a class="mini-action-btn" href="${escapeHtml(getDisplayImageUrl(categoryId, item, d.key))}" target="_blank" rel="noopener">${escapeHtml(t('btnOpen'))}</a>
          </div>
        </div>
      `;
    })
    .join('');

  openModal(
    itemLabel,
    `
      <img class="lightbox-img" src="${escapeHtml(fullhdUrl)}" alt="${escapeHtml(itemLabel)}" />
      <div class="dimension-list">${dimsHtml}</div>
      <div class="modal-footer">
        <button id="btn-lb-backdrop" class="glass-btn" type="button">${escapeHtml(t('btnPreviewBackdrop'))}</button>
        <button id="btn-lb-close" class="glass-btn glass-btn-primary" type="button">${escapeHtml(t('btnClose'))}</button>
      </div>
    `,
    { wide: true }
  );

  els.modalBody.querySelectorAll('[data-lb-copy]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.dataset.lbCopy, btn.dataset.lbLabel));
  });

  document.getElementById('btn-lb-backdrop')?.addEventListener('click', () => {
    setLiveBackdrop(fullhdUrl);
    showToast(t('toastPreviewWp', { name: itemLabel }), 'success');
    closeModal();
  });

  document.getElementById('btn-lb-close')?.addEventListener('click', closeModal);
}

/* ---------- Add Category Modal ---------- */

function openAddCategoryModal() {
  if (!isGitHubConfigured()) {
    showToast(t('toastNeedTokenCat'), 'info');
    selectSettingsTab('github');
    return;
  }

  const baseUrl = getPagesBaseUrl();
  openModal(
    t('catModalTitle'),
    `
      <form id="form-add-category" style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-field">
          <label for="cat-name">${escapeHtml(t('catNameLbl'))}</label>
          <input id="cat-name" class="glass-input" type="text" required placeholder="${escapeHtml(t('catNamePh'))}" />
        </div>

        <div class="form-field">
          <label for="cat-id">${escapeHtml(t('catIdLbl'))}</label>
          <input id="cat-id" class="glass-input mono" type="text" required pattern="[a-z0-9-]+" placeholder="${escapeHtml(t('catIdPh'))}" />
          <span id="cat-endpoint-preview" class="form-hint mono">${escapeHtml(baseUrl)}/api/categories/&lt;id&gt;.json</span>
        </div>

        <div class="form-field">
          <label for="cat-desc">${escapeHtml(t('catDescLbl'))}</label>
          <input id="cat-desc" class="glass-input" type="text" placeholder="${escapeHtml(t('catDescPh'))}" />
        </div>

        <div class="modal-footer">
          <button id="btn-cat-cancel" class="glass-btn" type="button">${escapeHtml(t('btnCancel'))}</button>
          <button id="btn-cat-submit" class="glass-btn glass-btn-primary" type="submit">${escapeHtml(t('catCreateBtn'))}</button>
        </div>
      </form>
    `
  );

  const nameInput = document.getElementById('cat-name');
  const idInput = document.getElementById('cat-id');
  const preview = document.getElementById('cat-endpoint-preview');
  let idEditedManually = false;

  const updatePreview = () => {
    const val = idInput.value.trim() || '<id>';
    preview.textContent = `${baseUrl}/api/categories/${val}.json`;
  };

  nameInput.addEventListener('input', () => {
    if (!idEditedManually) {
      idInput.value = slugify(nameInput.value);
      updatePreview();
    }
  });

  idInput.addEventListener('input', () => {
    idEditedManually = true;
    idInput.value = slugify(idInput.value);
    updatePreview();
  });

  document.getElementById('btn-cat-cancel')?.addEventListener('click', closeModal);

  document.getElementById('form-add-category')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('btn-cat-submit');
    const name = nameInput.value.trim();
    const id = slugify(idInput.value);
    const description = document.getElementById('cat-desc').value.trim();

    if (!name || !id) {
      showToast(t('toastInvalidNameSlug'), 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = t('catPublishing');

    try {
      const { categoriesDoc, categoryDoc } = await createCategory({ id, name, description });
      state.categoriesDoc = categoriesDoc;
      state.categoryCache.set(id, categoryDoc);
      state.activeCategoryId = id;
      state.activeView = 'category';
      renderSidebar();
      renderMainView();
      showToast(t('toastCatCreated', { name }), 'success');
      closeModal();
    } catch (err) {
      showToast(err.message || 'Error', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = t('catCreateBtn');
    }
  });
}

/* ---------- Add Item Modal ---------- */

function openAddItemModal(defaultCategoryId) {
  if (!isGitHubConfigured()) {
    showToast(t('toastNeedTokenItem'), 'info');
    selectSettingsTab('github');
    return;
  }

  const categories = state.categoriesDoc?.categories || [];
  let generatedResult = null;

  const optionsHtml = categories
    .map(
      (c) => `<option value="${escapeHtml(c.id)}" ${c.id === defaultCategoryId ? 'selected' : ''}>${escapeHtml(c.name)} (${escapeHtml(c.id)})</option>`
    )
    .join('');

  openModal(
    t('itemModalTitle'),
    `
      <form id="form-add-item" style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-field">
          <label for="item-category">${escapeHtml(t('itemCatLbl'))}</label>
          <select id="item-category" class="glass-input" required>${optionsHtml}</select>
        </div>

        <div id="item-dropzone" class="dropzone" tabindex="0">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
          <strong>${escapeHtml(t('itemDropLead'))}</strong>
          <span class="form-hint">${escapeHtml(t('itemDropHint'))}</span>
          <input id="item-file" type="file" accept="image/*" class="hidden" />
        </div>

        <div id="item-preview-area" class="hidden"></div>

        <div class="form-row">
          <div class="form-field">
            <label for="item-name">${escapeHtml(t('itemNameLbl'))} (EN)</label>
            <input id="item-name" class="glass-input" type="text" required placeholder="e.g. Seaside" />
          </div>
          <div class="form-field">
            <label for="item-name-fr">${escapeHtml(t('itemNameLbl'))} (FR)</label>
            <input id="item-name-fr" class="glass-input" type="text" placeholder="ex. Bord de mer" />
          </div>
        </div>

        <div class="form-field">
          <label for="item-id">${escapeHtml(t('itemIdLbl'))}</label>
          <input id="item-id" class="glass-input mono" type="text" required pattern="[a-z0-9-]+" placeholder="${escapeHtml(t('itemIdPh'))}" />
        </div>

        <div class="modal-footer">
          <button id="btn-item-cancel" class="glass-btn" type="button">${escapeHtml(t('btnCancel'))}</button>
          <button id="btn-item-submit" class="glass-btn glass-btn-primary" type="submit" disabled>${escapeHtml(t('itemPublishBtn'))}</button>
        </div>
      </form>
    `,
    {
      onClose: () => {
        if (generatedResult?.variants) {
          revokeVariantPreviews(generatedResult.variants);
        }
      }
    }
  );

  const dropzone = document.getElementById('item-dropzone');
  const fileInput = document.getElementById('item-file');
  const previewArea = document.getElementById('item-preview-area');
  const nameInput = document.getElementById('item-name');
  const idInput = document.getElementById('item-id');
  const submitBtn = document.getElementById('btn-item-submit');
  let idEditedManually = false;

  nameInput.addEventListener('input', () => {
    if (!idEditedManually) {
      idInput.value = slugify(nameInput.value);
    }
  });

  idInput.addEventListener('input', () => {
    idEditedManually = true;
    idInput.value = slugify(idInput.value);
  });

  async function handleFileSelection(file) {
    if (!file || !file.type.startsWith('image/')) {
      showToast(t('toastInvalidImage'), 'error');
      return;
    }

    if (generatedResult?.variants) {
      revokeVariantPreviews(generatedResult.variants);
    }

    previewArea.classList.remove('hidden');
    previewArea.innerHTML = `<div class="form-hint">${escapeHtml(t('itemGenerating'))}</div>`;
    submitBtn.disabled = true;

    try {
      generatedResult = await generateWebpVariants(file, { allowUpscale: true });

      if (!nameInput.value.trim()) {
        const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
        const prettyName = baseName.replace(/\b\w/g, (c) => c.toUpperCase());
        nameInput.value = prettyName;
        if (!idEditedManually) {
          idInput.value = slugify(prettyName);
        }
      }

      const summaryRows = DEFAULT_CONFIG.dimensions
        .map((d) => {
          const v = generatedResult.variants[d.key];
          return `<div><span class="dim-badge">${d.label}</span> <span class="mono">${v.width}×${v.height}</span> • ${formatBytes(v.sizeBytes)}</div>`;
        })
        .join('');

      previewArea.innerHTML = `
        <div class="upload-preview-box">
          <img src="${generatedResult.variants.thumbnail.previewUrl}" alt="Preview" />
          <div class="variant-summary">
            <div style="font-weight:600;">Source: ${generatedResult.source.width}×${generatedResult.source.height} (${formatBytes(generatedResult.source.sizeBytes)})</div>
            ${summaryRows}
          </div>
        </div>
      `;
      submitBtn.disabled = false;
    } catch (err) {
      previewArea.innerHTML = `<div class="form-hint" style="color:var(--accent-rose)">${escapeHtml(err.message)}</div>`;
    }
  }

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('drag-over');
  });
  dropzone.addEventListener('dragleave', () => dropzone.classList.remove('drag-over'));
  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('drag-over');
    handleFileSelection(e.dataTransfer.files?.[0]);
  });
  fileInput.addEventListener('change', () => handleFileSelection(fileInput.files?.[0]));
  document.getElementById('btn-item-cancel')?.addEventListener('click', closeModal);

  document.getElementById('form-add-item')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!generatedResult) return;

    const categoryId = document.getElementById('item-category').value;
    const itemName = nameInput.value.trim();
    const itemNameFr = (document.getElementById('item-name-fr')?.value || '').trim();
    const itemId = slugify(idInput.value);

    if (!itemName || !itemId) {
      showToast(t('toastInvalidNameSlug'), 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = t('itemUploading');

    try {
      const { categoriesDoc, categoryDoc, immediatePreviews } = await addItemToCategory({
        categoryId,
        itemId,
        itemName,
        names: {
          en: itemName,
          fr: itemNameFr || itemName
        },
        variants: generatedResult.variants
      });

      state.categoriesDoc = categoriesDoc;
      state.categoryCache.set(categoryId, categoryDoc);
      state.immediatePreviews.set(`${categoryId}/${itemId}`, immediatePreviews);
      state.activeCategoryId = categoryId;
      state.activeView = 'category';

      renderSidebar();
      renderMainView();
      showToast(t('toastItemCreated', { name: itemName }), 'success');
      closeModal();
    } catch (err) {
      showToast(err.message || 'Error', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = t('itemPublishBtn');
    }
  });
}

async function handleDeleteItem(categoryId, item) {
  const confirmed = window.confirm(t('confirmDelete', { name: item.name, id: item.id }));
  if (!confirmed) return;

  try {
    showToast(t('toastDeleting', { name: item.name }), 'info');
    const { categoriesDoc, categoryDoc } = await deleteItemFromCategory({
      categoryId,
      itemId: item.id
    });
    state.categoriesDoc = categoriesDoc;
    state.categoryCache.set(categoryId, categoryDoc);
    state.immediatePreviews.delete(`${categoryId}/${item.id}`);
    renderSidebar();
    renderMainView();
    showToast(t('toastDeleted', { name: item.name }), 'success');
  } catch (err) {
    showToast(err.message || 'Error', 'error');
  }
}

/* ---------- Event Listeners & Boot ---------- */

function bindEvents() {
  const toggleSidebar = () => {
    if (isMobileViewport()) {
      state.mobileMenuOpen = !state.mobileMenuOpen;
    } else {
      state.appearance.navCollapsed = !state.appearance.navCollapsed;
      saveAppearanceSettings();
    }
    syncSidebar();
  };

  els.btnToggleSidebar.addEventListener('click', toggleSidebar);
  els.btnNavCollapse?.addEventListener('click', () => {
    state.appearance.navCollapsed = !state.appearance.navCollapsed;
    saveAppearanceSettings();
    syncSidebar();
  });

  els.sidebarScrim.addEventListener('click', () => {
    state.mobileMenuOpen = false;
    syncSidebar();
  });

  els.btnResetBackdrop.addEventListener('click', () => setLiveBackdrop(null));

  els.btnRefresh.addEventListener('click', () => {
    state.categoryCache.clear();
    loadCatalog({ preferLive: isGitHubConfigured() });
    showToast(t('toastRefreshed'), 'info');
  });

  els.btnGithubSettings.addEventListener('click', () => selectSettingsTab('github'));
  els.btnAddCategory.addEventListener('click', openAddCategoryModal);
  els.fabAddItem?.addEventListener('click', () => openAddItemModal(state.activeCategoryId));

  els.navBtnApi.addEventListener('click', () => {
    state.activeView = 'api';
    state.openDropdown = null;
    if (isMobileViewport()) {
      state.mobileMenuOpen = false;
      syncSidebar();
    }
    renderSidebar();
    renderMainView();
  });

  els.navSettings?.querySelectorAll('[data-settings-tab]').forEach((btn) => {
    btn.addEventListener('click', () => selectSettingsTab(btn.dataset.settingsTab));
  });

  els.inputCustomWp?.addEventListener('change', () => {
    const file = els.inputCustomWp.files?.[0];
    els.inputCustomWp.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.previewBackdropUrl = null;
      state.appearance.customWallpaper = String(reader.result || '');
      saveAppearanceSettings();
      applyThemeAndAppearance();
      if (state.activeView === 'settings' && state.settingsTab === 'appearance') {
        renderAppearanceScreen();
      }
    };
    reader.readAsDataURL(file);
  });

  // Close open dropdowns when clicking outside
  document.addEventListener('click', () => {
    if (state.openDropdown) {
      const prev = state.openDropdown;
      state.openDropdown = null;
      if (prev === 'lang' && state.activeView === 'settings' && state.settingsTab === 'appearance') {
        renderAppearanceScreen();
      } else if (prev === 'apiLang' && state.activeView === 'api') {
        renderApiExplorer();
      }
    }
  });

  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (state.appearance.theme === 'auto') applyThemeAndAppearance();
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    state.deferredInstallPrompt = e;
    if (state.activeView === 'settings' && state.settingsTab === 'install') {
      renderInstallScreen();
    }
  });

  els.btnModalClose.addEventListener('click', closeModal);
  els.modalBackdrop.addEventListener('click', (e) => {
    if (e.target === els.modalBackdrop) closeModal();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.modalBackdrop.classList.contains('hidden')) {
      closeModal();
    }
  });

  window.addEventListener('resize', syncSidebar);
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => { /* ignore */ });
  }
}

applyThemeAndAppearance();
syncSidebar();
syncGitHubStatus();
bindEvents();
registerServiceWorker();
loadCatalog({ preferLive: isGitHubConfigured() });
