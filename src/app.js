import { DEFAULT_CONFIG, STORAGE_KEYS } from './config.js';
import {
  addItemToCategory,
  createCategory,
  deleteItemFromCategory,
  fetchCategories,
  fetchCategoryItems,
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

const state = {
  categoriesDoc: null,
  categoryCache: new Map(),
  immediatePreviews: new Map(), // `${categoryId}/${itemId}` -> { 4k, fullhd, thumbnail }
  activeView: 'category', // 'category' | 'api'
  activeCategoryId: 'wallpapers',
  searchQuery: '',
  sidebarOpen: window.innerWidth > 820,
  customBackdrop: null,
  loading: false
};

const els = {
  backdrop: document.getElementById('app-backdrop'),
  btnResetBackdrop: document.getElementById('btn-reset-backdrop'),
  btnToggleSidebar: document.getElementById('btn-toggle-sidebar'),
  btnRefresh: document.getElementById('btn-refresh'),
  btnThemeToggle: document.getElementById('btn-theme-toggle'),
  themeIconSun: document.getElementById('theme-icon-sun'),
  themeIconMoon: document.getElementById('theme-icon-moon'),
  btnGithubSettings: document.getElementById('btn-github-settings'),
  githubStatusDot: document.getElementById('github-status-dot'),
  githubStatusLabel: document.getElementById('github-status-label'),
  leftNav: document.getElementById('left-nav'),
  sidebarScrim: document.getElementById('sidebar-scrim'),
  navCategories: document.getElementById('nav-categories'),
  btnAddCategory: document.getElementById('btn-add-category'),
  navBtnApi: document.getElementById('nav-btn-api'),
  viewContent: document.getElementById('view-content'),
  modalBackdrop: document.getElementById('modal-backdrop'),
  modalDialog: document.getElementById('modal-dialog'),
  modalTitle: document.getElementById('modal-title'),
  modalBody: document.getElementById('modal-body'),
  btnModalClose: document.getElementById('btn-modal-close'),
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
    showToast(`${label} copied to clipboard`, 'success');
  } catch {
    showToast('Unable to copy to clipboard', 'error');
  }
}

function getDisplayImageUrl(categoryId, item, dimKey) {
  const immediate = state.immediatePreviews.get(`${categoryId}/${item.id}`);
  if (immediate?.[dimKey]) return immediate[dimKey];
  const url = item.dimensions?.[dimKey]?.url || '';
  return resolvePreviewUrl(url);
}

/* ---------- Theme & Backdrop ---------- */

function initTheme() {
  const saved = localStorage.getItem(STORAGE_KEYS.theme) || 'dark';
  applyTheme(saved);
}

function applyTheme(theme) {
  const isLight = theme === 'light';
  document.documentElement.dataset.theme = isLight ? 'light' : 'dark';
  els.themeIconSun.classList.toggle('hidden', !isLight);
  els.themeIconMoon.classList.toggle('hidden', isLight);
  localStorage.setItem(STORAGE_KEYS.theme, isLight ? 'light' : 'dark');
}

function setLiveBackdrop(imageUrl) {
  state.customBackdrop = imageUrl;
  if (imageUrl) {
    els.backdrop.classList.remove('wp-aurora');
    els.backdrop.style.backgroundImage = `url("${imageUrl}")`;
    els.btnResetBackdrop.classList.remove('hidden');
  } else {
    els.backdrop.style.backgroundImage = '';
    els.backdrop.classList.add('wp-aurora');
    els.btnResetBackdrop.classList.add('hidden');
  }
}

/* ---------- Sidebar & GitHub Status ---------- */

function syncSidebar() {
  const isMobile = window.innerWidth <= 820;
  els.leftNav.classList.toggle('collapsed', !state.sidebarOpen);
  els.btnToggleSidebar.setAttribute('aria-expanded', String(state.sidebarOpen));
  els.sidebarScrim.classList.toggle('hidden', !(isMobile && state.sidebarOpen));
}

function syncGitHubStatus() {
  const connected = isGitHubConfigured();
  els.githubStatusDot.classList.toggle('connected', connected);
  els.githubStatusLabel.textContent = connected ? 'GitHub Connected' : 'Read-only';
}

/* ---------- Data Loading ---------- */

async function loadCatalog({ preferLive = false } = {}) {
  state.loading = true;
  renderMainView();
  try {
    const categoriesDoc = await fetchCategories({ preferLive });
    state.categoriesDoc = categoriesDoc;

    const categories = categoriesDoc.categories || [];
    if (categories.length > 0 && !categories.some((c) => c.id === state.activeCategoryId)) {
      state.activeCategoryId = categories[0].id;
    }

    if (state.activeCategoryId && categories.some((c) => c.id === state.activeCategoryId)) {
      const catDoc = await fetchCategoryItems(state.activeCategoryId, { preferLive });
      state.categoryCache.set(state.activeCategoryId, catDoc);
    }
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

  if (window.innerWidth <= 820) {
    state.sidebarOpen = false;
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

/* ---------- Rendering ---------- */

function renderSidebar() {
  const categories = state.categoriesDoc?.categories || [];
  els.navCategories.innerHTML = '';

  if (categories.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'form-hint';
    empty.style.padding = '8px';
    empty.textContent = 'No categories yet.';
    els.navCategories.appendChild(empty);
  } else {
    for (const cat of categories) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `nav-item${state.activeView === 'category' && state.activeCategoryId === cat.id ? ' active' : ''}`;
      btn.innerHTML = `
        <span class="nav-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="3"/>
            <circle cx="8.5" cy="8.5" r="1.5"/>
            <polyline points="21 15 16 10 5 21"/>
          </svg>
        </span>
        <span class="nav-label">${escapeHtml(cat.name)}</span>
        <span class="nav-count">${cat.itemCount ?? 0}</span>
      `;
      btn.addEventListener('click', () => selectCategory(cat.id));
      els.navCategories.appendChild(btn);
    }
  }

  els.navBtnApi.classList.toggle('active', state.activeView === 'api');
}

function renderMainView() {
  if (state.activeView === 'api') {
    renderApiExplorer();
    return;
  }

  const catSummary = state.categoriesDoc?.categories?.find((c) => c.id === state.activeCategoryId);
  const catDoc = state.categoryCache.get(state.activeCategoryId);

  if (state.loading && !catDoc) {
    els.viewContent.innerHTML = `
      <div class="glass-panel empty-state">
        <h3>Loading assets...</h3>
        <p>Fetching category manifest from Babel Assets.</p>
      </div>
    `;
    return;
  }

  if (!catSummary || !catDoc) {
    els.viewContent.innerHTML = `
      <div class="glass-panel empty-state">
        <h3>No Category Selected</h3>
        <p>Select a category from the sidebar or create a new one to start hosting assets.</p>
        <button id="btn-empty-add-cat" class="glass-btn glass-btn-primary" type="button">+ Add Category</button>
      </div>
    `;
    document.getElementById('btn-empty-add-cat')?.addEventListener('click', openAddCategoryModal);
    return;
  }

  const allItems = catDoc.items || [];
  const q = state.searchQuery.trim().toLowerCase();
  const filteredItems = q
    ? allItems.filter((it) => it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q))
    : allItems;

  els.viewContent.innerHTML = `
    <section class="glass-panel view-header">
      <div class="view-header-info">
        <div class="view-title-row">
          <h1 class="view-title">${escapeHtml(catSummary.name)}</h1>
          <span class="view-badge">${allItems.length} ${allItems.length === 1 ? 'item' : 'items'}</span>
          <span class="view-badge mono">${escapeHtml(catSummary.id)}</span>
        </div>
        <p class="view-description">${escapeHtml(catSummary.description || 'Shared media assets hosted on GitHub Pages.')}</p>
      </div>

      <div class="view-header-actions">
        <div class="search-input-wrap">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
            <circle cx="11" cy="11" r="8"/>
            <line x1="21" y1="21" x2="16.65" y2="16.65"/>
          </svg>
          <input id="input-search" class="glass-input" type="search" placeholder="Filter items..." value="${escapeHtml(state.searchQuery)}" />
        </div>
        <button id="btn-copy-cat-api" class="glass-btn" type="button" title="Copy JSON API URL for this category">
          <span>Copy API URL</span>
        </button>
        <button id="btn-add-item" class="glass-btn glass-btn-primary" type="button">
          <span>+ Add Item</span>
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
    copyText(catSummary.endpoint, 'Category API URL');
  });

  document.getElementById('btn-add-item')?.addEventListener('click', () => {
    openAddItemModal(catSummary.id);
  });

  renderAssetCards(catSummary.id, catDoc, filteredItems);
}

function renderAssetCards(categoryId, catDoc, preFiltered) {
  const wrap = document.getElementById('assets-grid-wrap');
  if (!wrap) return;

  const allItems = catDoc.items || [];
  const q = state.searchQuery.trim().toLowerCase();
  const items = preFiltered ?? (q
    ? allItems.filter((it) => it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q))
    : allItems);

  if (items.length === 0) {
    wrap.innerHTML = `
      <div class="glass-panel empty-state">
        <h3>${allItems.length === 0 ? 'This category is empty' : 'No matching items'}</h3>
        <p>${allItems.length === 0
          ? 'Upload an image to automatically generate 4K, FullHD and Thumbnail WebP variants.'
          : 'Try another search term.'}</p>
        ${allItems.length === 0 ? '<button id="btn-empty-add-item" class="glass-btn glass-btn-primary" type="button">+ Add First Item</button>' : ''}
      </div>
    `;
    document.getElementById('btn-empty-add-item')?.addEventListener('click', () => openAddItemModal(categoryId));
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'assets-grid';

  for (const item of items) {
    const thumbSrc = getDisplayImageUrl(categoryId, item, 'thumbnail') || getDisplayImageUrl(categoryId, item, 'fullhd');
    const card = document.createElement('article');
    card.className = 'glass-card asset-card';

    const dimRowsHtml = DEFAULT_CONFIG.dimensions
      .filter((d) => item.dimensions?.[d.key])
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
              <button class="mini-action-btn" data-copy-url="${escapeHtml(info.url)}" data-copy-label="${escapeHtml(item.name)} (${d.label})" type="button">Copy</button>
              <a class="mini-action-btn" href="${escapeHtml(getDisplayImageUrl(categoryId, item, d.key))}" target="_blank" rel="noopener">Open</a>
            </div>
          </div>
        `;
      })
      .join('');

    card.innerHTML = `
      <div class="asset-thumb-wrap" data-preview-item="${escapeHtml(item.id)}">
        <img class="asset-thumb" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(item.name)}" loading="lazy" />
        <div class="asset-thumb-overlay">
          <span class="mini-action-btn">Preview</span>
          <button class="mini-action-btn" data-try-backdrop="${escapeHtml(item.id)}" type="button">Try as Backdrop</button>
        </div>
      </div>
      <div class="asset-body">
        <div class="asset-head">
          <div>
            <h3 class="asset-name">${escapeHtml(item.name)}</h3>
            <div class="asset-id mono">${escapeHtml(item.id)}</div>
          </div>
          ${isGitHubConfigured() ? `
            <button class="mini-action-btn" data-delete-item="${escapeHtml(item.id)}" title="Delete item from GitHub" type="button" style="color:var(--accent-rose)">
              Delete
            </button>
          ` : ''}
        </div>
        <div class="dimension-list">
          ${dimRowsHtml}
        </div>
      </div>
    `;

    // Bind events on card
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
      showToast(`Previewing "${item.name}" as backdrop`, 'success');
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

function renderApiExplorer() {
  const baseUrl = getPagesBaseUrl();
  const categoriesEndpoint = `${baseUrl}/api/categories.json`;
  const activeCatDoc = state.categoryCache.get(state.activeCategoryId);
  const activeCatEndpoint = `${baseUrl}/api/categories/${state.activeCategoryId}.json`;

  els.viewContent.innerHTML = `
    <section class="glass-panel view-header">
      <div class="view-header-info">
        <div class="view-title-row">
          <h1 class="view-title">Static JSON API</h1>
          <span class="view-badge">CORS Enabled</span>
          <span class="view-badge">WebP</span>
        </div>
        <p class="view-description">Public read-only endpoints ready for BabelHub, BabelFlickr and BabelEcho.</p>
      </div>
    </section>

    <div class="api-grid">
      <section class="glass-panel api-card">
        <h3 style="margin:0;font-size:15px;">List Categories</h3>
        <div class="api-endpoint-bar">
          <span class="http-method mono">GET</span>
          <span class="api-url-text mono">${escapeHtml(categoriesEndpoint)}</span>
          <button id="btn-copy-root-api" class="mini-action-btn" type="button">Copy URL</button>
        </div>
        <pre class="json-preview mono">${escapeHtml(JSON.stringify(state.categoriesDoc || {}, null, 2))}</pre>
      </section>

      <section class="glass-panel api-card">
        <h3 style="margin:0;font-size:15px;">List Items in Category (<span class="mono">${escapeHtml(state.activeCategoryId)}</span>)</h3>
        <div class="api-endpoint-bar">
          <span class="http-method mono">GET</span>
          <span class="api-url-text mono">${escapeHtml(activeCatEndpoint)}</span>
          <button id="btn-copy-active-api" class="mini-action-btn" type="button">Copy URL</button>
        </div>
        <pre class="json-preview mono">${escapeHtml(JSON.stringify(activeCatDoc || {}, null, 2))}</pre>
      </section>
    </div>
  `;

  document.getElementById('btn-copy-root-api')?.addEventListener('click', () => {
    copyText(categoriesEndpoint, 'Categories API URL');
  });
  document.getElementById('btn-copy-active-api')?.addEventListener('click', () => {
    copyText(activeCatEndpoint, 'Category Items API URL');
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
            <button class="mini-action-btn" data-lb-copy="${escapeHtml(info.url)}" data-lb-label="${escapeHtml(item.name)} (${d.label})" type="button">Copy URL</button>
            <a class="mini-action-btn" href="${escapeHtml(getDisplayImageUrl(categoryId, item, d.key))}" target="_blank" rel="noopener">Open</a>
          </div>
        </div>
      `;
    })
    .join('');

  openModal(
    item.name,
    `
      <img class="lightbox-img" src="${escapeHtml(fullhdUrl)}" alt="${escapeHtml(item.name)}" />
      <div class="dimension-list">${dimsHtml}</div>
      <div class="modal-footer">
        <button id="btn-lb-backdrop" class="glass-btn" type="button">Preview as App Backdrop</button>
        <button id="btn-lb-close" class="glass-btn glass-btn-primary" type="button">Done</button>
      </div>
    `,
    { wide: true }
  );

  els.modalBody.querySelectorAll('[data-lb-copy]').forEach((btn) => {
    btn.addEventListener('click', () => copyText(btn.dataset.lbCopy, btn.dataset.lbLabel));
  });

  document.getElementById('btn-lb-backdrop')?.addEventListener('click', () => {
    setLiveBackdrop(fullhdUrl);
    showToast(`Previewing "${item.name}" as backdrop`, 'success');
    closeModal();
  });

  document.getElementById('btn-lb-close')?.addEventListener('click', closeModal);
}

/* ---------- GitHub Settings Modal ---------- */

function openGitHubSettingsModal() {
  const cfg = getGitHubConfig();
  openModal(
    'GitHub Write Access',
    `
      <div class="info-callout">
        <strong>How publishing works:</strong> Reading assets is always public. To add categories or upload new items directly from this PWA, connect a scoped GitHub Fine-Grained Personal Access Token (stored only in your browser):
        <ol>
          <li>Open GitHub → <em>Settings → Developer settings → Personal access tokens → Fine-grained tokens</em>.</li>
          <li>Grant access to the <strong>${escapeHtml(cfg.repo)}</strong> repository only.</li>
          <li>Under <em>Repository permissions</em>, enable <strong>Contents: Read and write</strong>.</li>
        </ol>
      </div>

      <form id="form-github-settings" style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-row">
          <div class="form-field">
            <label for="gh-owner">GitHub Owner</label>
            <input id="gh-owner" class="glass-input mono" type="text" required value="${escapeHtml(cfg.owner)}" />
          </div>
          <div class="form-field">
            <label for="gh-repo">Repository</label>
            <input id="gh-repo" class="glass-input mono" type="text" required value="${escapeHtml(cfg.repo)}" />
          </div>
        </div>

        <div class="form-row">
          <div class="form-field">
            <label for="gh-branch">Branch</label>
            <input id="gh-branch" class="glass-input mono" type="text" required value="${escapeHtml(cfg.branch)}" />
          </div>
          <div class="form-field">
            <label for="gh-token">Personal Access Token</label>
            <input id="gh-token" class="glass-input mono" type="password" placeholder="github_pat_..." value="${escapeHtml(cfg.token)}" />
          </div>
        </div>

        <div id="gh-test-result" class="form-hint"></div>

        <div class="modal-footer">
          ${cfg.token ? '<button id="btn-gh-disconnect" class="glass-btn glass-btn-danger" type="button">Disconnect</button>' : ''}
          <button id="btn-gh-test" class="glass-btn" type="button">Test Connection</button>
          <button class="glass-btn glass-btn-primary" type="submit">Save</button>
        </div>
      </form>
    `
  );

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
      testResultEl.textContent = 'Please paste a Personal Access Token first.';
      return;
    }
    testResultEl.textContent = 'Testing connection...';
    try {
      const res = await testGitHubConnection(values);
      testResultEl.textContent = res.canPush
        ? `Connected to ${res.fullName} (write access verified).`
        : `Connected to ${res.fullName}, but this token does not have push permission.`;
    } catch (err) {
      testResultEl.textContent = err.message;
    }
  });

  document.getElementById('btn-gh-disconnect')?.addEventListener('click', () => {
    clearGitHubToken();
    syncGitHubStatus();
    renderMainView();
    showToast('Disconnected from GitHub', 'info');
    closeModal();
  });

  document.getElementById('form-github-settings')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    saveGitHubConfig(getFormValues());
    syncGitHubStatus();
    renderMainView();
    showToast('GitHub settings saved', 'success');
    closeModal();
  });
}

/* ---------- Add Category Modal ---------- */

function openAddCategoryModal() {
  if (!isGitHubConfigured()) {
    showToast('Connect your GitHub token first to create categories', 'info');
    openGitHubSettingsModal();
    return;
  }

  const baseUrl = getPagesBaseUrl();
  openModal(
    'Add Category',
    `
      <form id="form-add-category" style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-field">
          <label for="cat-name">Category Name</label>
          <input id="cat-name" class="glass-input" type="text" required placeholder="e.g. Icons, Avatars, Banners" />
        </div>

        <div class="form-field">
          <label for="cat-id">Category ID (API slug)</label>
          <input id="cat-id" class="glass-input mono" type="text" required pattern="[a-z0-9-]+" placeholder="e.g. icons" />
          <span id="cat-endpoint-preview" class="form-hint mono">${escapeHtml(baseUrl)}/api/categories/&lt;id&gt;.json</span>
        </div>

        <div class="form-field">
          <label for="cat-desc">Description</label>
          <input id="cat-desc" class="glass-input" type="text" placeholder="Short description of this asset category" />
        </div>

        <div class="modal-footer">
          <button id="btn-cat-cancel" class="glass-btn" type="button">Cancel</button>
          <button id="btn-cat-submit" class="glass-btn glass-btn-primary" type="submit">Create Category</button>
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
      showToast('Please enter a valid name and slug ID', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Publishing to GitHub...';

    try {
      const { categoriesDoc, categoryDoc } = await createCategory({ id, name, description });
      state.categoriesDoc = categoriesDoc;
      state.categoryCache.set(id, categoryDoc);
      state.activeCategoryId = id;
      state.activeView = 'category';
      renderSidebar();
      renderMainView();
      showToast(`Category "${name}" published to GitHub`, 'success');
      closeModal();
    } catch (err) {
      showToast(err.message || 'Failed to create category', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Create Category';
    }
  });
}

/* ---------- Add Item Modal ---------- */

function openAddItemModal(defaultCategoryId) {
  if (!isGitHubConfigured()) {
    showToast('Connect your GitHub token first to upload items', 'info');
    openGitHubSettingsModal();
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
    'Add Item to Category',
    `
      <form id="form-add-item" style="display:flex;flex-direction:column;gap:12px;">
        <div class="form-field">
          <label for="item-category">Category</label>
          <select id="item-category" class="glass-input" required>${optionsHtml}</select>
        </div>

        <div id="item-dropzone" class="dropzone" tabindex="0">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <polyline points="17 8 12 3 7 8"/>
            <line x1="12" y1="3" x2="12" y2="15"/>
          </svg>
          <strong>Drop an image here or click to browse</strong>
          <span class="form-hint">Auto-converts to WebP: 4K (3840w), FullHD (1920w) &amp; Thumbnail (480w)</span>
          <input id="item-file" type="file" accept="image/*" class="hidden" />
        </div>

        <div id="item-preview-area" class="hidden"></div>

        <div class="form-row">
          <div class="form-field">
            <label for="item-name">Item Name</label>
            <input id="item-name" class="glass-input" type="text" required placeholder="e.g. Alpine Sunrise" />
          </div>
          <div class="form-field">
            <label for="item-id">Item ID (slug)</label>
            <input id="item-id" class="glass-input mono" type="text" required pattern="[a-z0-9-]+" placeholder="e.g. alpine-sunrise" />
          </div>
        </div>

        <div class="modal-footer">
          <button id="btn-item-cancel" class="glass-btn" type="button">Cancel</button>
          <button id="btn-item-submit" class="glass-btn glass-btn-primary" type="submit" disabled>Publish Item</button>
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
      showToast('Please select a valid image file', 'error');
      return;
    }

    if (generatedResult?.variants) {
      revokeVariantPreviews(generatedResult.variants);
    }

    previewArea.classList.remove('hidden');
    previewArea.innerHTML = '<div class="form-hint">Generating 4K, FullHD and Thumbnail WebP variants...</div>';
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
    const itemId = slugify(idInput.value);

    if (!itemName || !itemId) {
      showToast('Please enter a valid item name and slug ID', 'error');
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = 'Uploading to GitHub...';

    try {
      const { categoriesDoc, categoryDoc, immediatePreviews } = await addItemToCategory({
        categoryId,
        itemId,
        itemName,
        variants: generatedResult.variants
      });

      state.categoriesDoc = categoriesDoc;
      state.categoryCache.set(categoryId, categoryDoc);
      state.immediatePreviews.set(`${categoryId}/${itemId}`, immediatePreviews);
      state.activeCategoryId = categoryId;
      state.activeView = 'category';

      renderSidebar();
      renderMainView();
      showToast(`"${itemName}" published! GitHub Pages will refresh shortly.`, 'success');
      closeModal();
    } catch (err) {
      showToast(err.message || 'Failed to upload item', 'error');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Publish Item';
    }
  });
}

async function handleDeleteItem(categoryId, item) {
  const confirmed = window.confirm(`Delete "${item.name}" (${item.id}) and its WebP files from GitHub?`);
  if (!confirmed) return;

  try {
    showToast(`Deleting "${item.name}"...`, 'info');
    const { categoriesDoc, categoryDoc } = await deleteItemFromCategory({
      categoryId,
      itemId: item.id
    });
    state.categoriesDoc = categoriesDoc;
    state.categoryCache.set(categoryId, categoryDoc);
    state.immediatePreviews.delete(`${categoryId}/${item.id}`);
    renderSidebar();
    renderMainView();
    showToast(`Deleted "${item.name}" from GitHub`, 'success');
  } catch (err) {
    showToast(err.message || 'Failed to delete item', 'error');
  }
}

/* ---------- Event Listeners & Boot ---------- */

function bindEvents() {
  els.btnToggleSidebar.addEventListener('click', () => {
    state.sidebarOpen = !state.sidebarOpen;
    syncSidebar();
  });

  els.sidebarScrim.addEventListener('click', () => {
    state.sidebarOpen = false;
    syncSidebar();
  });

  els.btnThemeToggle.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
  });

  els.btnResetBackdrop.addEventListener('click', () => setLiveBackdrop(null));

  els.btnRefresh.addEventListener('click', () => {
    state.categoryCache.clear();
    loadCatalog({ preferLive: isGitHubConfigured() });
    showToast('Catalog refreshed', 'info');
  });

  els.btnGithubSettings.addEventListener('click', openGitHubSettingsModal);
  els.btnAddCategory.addEventListener('click', openAddCategoryModal);

  els.navBtnApi.addEventListener('click', () => {
    state.activeView = 'api';
    if (window.innerWidth <= 820) {
      state.sidebarOpen = false;
      syncSidebar();
    }
    renderSidebar();
    renderMainView();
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

initTheme();
syncSidebar();
syncGitHubStatus();
bindEvents();
registerServiceWorker();
loadCatalog({ preferLive: isGitHubConfigured() });
