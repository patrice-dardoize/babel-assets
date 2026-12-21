import { DEFAULT_CONFIG } from '../config.js';
import {
  commitAtomicChanges,
  getGitHubConfig,
  getPagesBaseUrl,
  isGitHubConfigured,
  readRepoJson
} from './githubService.js';

/**
 * Resolve the display name of a category or item in the requested BCP-47 language
 * (e.g. "fr-CA" -> "fr" -> "en" -> legacy `name`).
 */
export function getLocalizedName(entry, lang = 'en') {
  if (!entry) return '';
  const raw = String(lang || 'en').trim();
  const lower = raw.toLowerCase();
  const base = lower.split('-')[0];
  const names = entry.names || {};
  const exactKey = Object.keys(names).find((k) => k.toLowerCase() === lower);
  if (exactKey && names[exactKey]) return names[exactKey];
  return names[base] || names.en || entry.name || entry.id || '';
}

/**
 * Resolve the description of a category in the requested BCP-47 language.
 */
export function getLocalizedDescription(entry, lang = 'en') {
  if (!entry) return '';
  const raw = String(lang || 'en').trim();
  const lower = raw.toLowerCase();
  const base = lower.split('-')[0];
  const descs = entry.descriptions || {};
  const exactKey = Object.keys(descs).find((k) => k.toLowerCase() === lower);
  if (exactKey && descs[exactKey]) return descs[exactKey];
  return descs[base] || descs.en || entry.description || '';
}

/**
 * Resolve an asset URL so it works both on GitHub Pages and on localhost preview.
 */
export function resolvePreviewUrl(url) {
  if (!url) return '';
  const pagesBase = getPagesBaseUrl();
  if (url.startsWith(`${pagesBase}/`)) {
    const rel = url.slice(pagesBase.length + 1);
    if (
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1' ||
      window.location.href.startsWith(pagesBase)
    ) {
      return `./${rel}`;
    }
  }
  return url;
}

/**
 * Build localized static JSON file upserts (/api/<lang>/categories.json and /api/<lang>/categories/<id>.json)
 * from master documents so every language endpoint stays in sync in a single atomic commit.
 */
function buildLocalizedUpserts({ categoriesDoc, categoryDoc, baseUrl }) {
  const langs = categoriesDoc.languages?.length
    ? categoriesDoc.languages
    : DEFAULT_CONFIG.apiLanguages;
  const upserts = [];

  for (const lang of langs) {
    if (categoriesDoc) {
      const locCats = {
        version: '1.1',
        language: lang,
        baseUrl,
        updatedAt: categoriesDoc.updatedAt,
        categories: categoriesDoc.categories.map((cat) => ({
          id: cat.id,
          name: getLocalizedName(cat, lang),
          description: getLocalizedDescription(cat, lang),
          itemCount: cat.itemCount,
          endpoint: `${baseUrl}/api/${lang}/categories/${cat.id}.json`
        }))
      };
      upserts.push({
        path: `api/${lang}/categories.json`,
        content: JSON.stringify(locCats, null, 2) + '\n',
        encoding: 'utf-8'
      });
    }

    if (categoryDoc) {
      const catId = categoryDoc.category.id;
      const locCat = {
        version: '1.1',
        language: lang,
        category: {
          id: catId,
          name: getLocalizedName(categoryDoc.category, lang),
          description: getLocalizedDescription(categoryDoc.category, lang)
        },
        updatedAt: categoryDoc.updatedAt,
        items: (categoryDoc.items || []).map((it) => ({
          id: it.id,
          name: getLocalizedName(it, lang),
          createdAt: it.createdAt,
          dimensions: it.dimensions
        }))
      };
      upserts.push({
        path: `api/${lang}/categories/${catId}.json`,
        content: JSON.stringify(locCat, null, 2) + '\n',
        encoding: 'utf-8'
      });
    }
  }

  return upserts;
}

/**
 * Fetch the list of supported API languages from /api/languages.json.
 */
export async function fetchLanguages({ preferLive = false } = {}) {
  const path = 'api/languages.json';
  if (preferLive && isGitHubConfigured()) {
    try {
      return await readRepoJson(path);
    } catch {
      // Fall back to static endpoint
    }
  }
  const res = await fetch(`./${path}?t=${Date.now()}`, { cache: 'no-cache' });
  if (!res.ok) return null;
  return res.json();
}

/**
 * Fetch the list of categories from static JSON API (or GitHub API when preferLive is true).
 */
export async function fetchCategories({ preferLive = false, lang = null } = {}) {
  const path = lang ? `api/${lang}/categories.json` : 'api/categories.json';
  if (preferLive && isGitHubConfigured()) {
    try {
      return await readRepoJson(path);
    } catch {
      // Fall back to static endpoint
    }
  }
  const res = await fetch(`./${path}?t=${Date.now()}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load categories (${res.status})`);
  return res.json();
}

/**
 * Fetch items for a specific category from static JSON API (or GitHub API when preferLive is true).
 */
export async function fetchCategoryItems(categoryId, { preferLive = false, lang = null } = {}) {
  const path = lang
    ? `api/${lang}/categories/${categoryId}.json`
    : `api/categories/${categoryId}.json`;
  if (preferLive && isGitHubConfigured()) {
    try {
      return await readRepoJson(path);
    } catch {
      // Fall back to static endpoint
    }
  }
  const res = await fetch(`./${path}?t=${Date.now()}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load category "${categoryId}" (${res.status})`);
  return res.json();
}

/**
 * Create a new category and commit both master & localized API JSONs atomically.
 */
export async function createCategory({ id, name, names, description, descriptions }) {
  const baseUrl = getPagesBaseUrl();
  const now = new Date().toISOString();

  const categoriesDoc = await readRepoJson('api/categories.json');
  if (categoriesDoc.categories.some((c) => c.id === id)) {
    throw new Error(`Category "${id}" already exists.`);
  }

  const langs = categoriesDoc.languages?.length
    ? categoriesDoc.languages
    : DEFAULT_CONFIG.apiLanguages;

  const normalizedNames = {
    en: (names?.en || name || '').trim(),
    fr: (names?.fr || names?.en || name || '').trim(),
    ...(names || {})
  };
  const normalizedDescs = {
    en: (descriptions?.en || description || '').trim(),
    fr: (descriptions?.fr || descriptions?.en || description || '').trim(),
    ...(descriptions || {})
  };

  const categoryMeta = {
    id,
    name: normalizedNames.en,
    names: normalizedNames,
    description: normalizedDescs.en,
    descriptions: normalizedDescs
  };

  const newCategoryEntry = {
    ...categoryMeta,
    itemCount: 0,
    endpoint: `${baseUrl}/api/categories/${id}.json`,
    localizedEndpoints: Object.fromEntries(
      langs.map((l) => [l, `${baseUrl}/api/${l}/categories/${id}.json`])
    )
  };

  const updatedCategoriesDoc = {
    ...categoriesDoc,
    version: '1.1',
    baseUrl,
    languages: langs,
    defaultLanguage: 'en',
    localizedEndpoints: Object.fromEntries(
      langs.map((l) => [l, `${baseUrl}/api/${l}/categories.json`])
    ),
    updatedAt: now,
    categories: [...categoriesDoc.categories, newCategoryEntry]
  };

  const newCategoryDoc = {
    version: '1.1',
    languages: langs,
    defaultLanguage: 'en',
    category: categoryMeta,
    updatedAt: now,
    items: []
  };

  const localizedUpserts = buildLocalizedUpserts({
    categoriesDoc: updatedCategoriesDoc,
    categoryDoc: newCategoryDoc,
    baseUrl
  });

  const commit = await commitAtomicChanges(
    [
      {
        path: 'api/categories.json',
        content: JSON.stringify(updatedCategoriesDoc, null, 2) + '\n',
        encoding: 'utf-8'
      },
      {
        path: `api/categories/${id}.json`,
        content: JSON.stringify(newCategoryDoc, null, 2) + '\n',
        encoding: 'utf-8'
      },
      ...localizedUpserts
    ],
    `feat(api): add category "${normalizedNames.en}" (${id})`
  );

  return {
    commit,
    categoriesDoc: updatedCategoriesDoc,
    categoryDoc: newCategoryDoc
  };
}

/**
 * Add an item with localized names & generated WebP variants (4k, fullhd, thumbnail)
 * updating master & localized endpoints in one atomic commit.
 */
export async function addItemToCategory({ categoryId, itemId, itemName, names, variants }) {
  const baseUrl = getPagesBaseUrl();
  const cfg = getGitHubConfig();
  const now = new Date().toISOString();

  const [categoriesDoc, categoryDoc] = await Promise.all([
    readRepoJson('api/categories.json'),
    readRepoJson(`api/categories/${categoryId}.json`)
  ]);

  if (categoryDoc.items.some((it) => it.id === itemId)) {
    throw new Error(`Item "${itemId}" already exists in "${categoryId}".`);
  }

  const dimensions = {};
  const imageUpserts = [];

  for (const [key, variant] of Object.entries(variants)) {
    const assetRelPath = `assets/${categoryId}/${itemId}/${key}.webp`;
    dimensions[key] = {
      width: variant.width,
      height: variant.height,
      format: 'webp',
      sizeBytes: variant.sizeBytes,
      url: `${baseUrl}/${assetRelPath}`
    };
    imageUpserts.push({
      path: assetRelPath,
      content: variant.base64,
      encoding: 'base64'
    });
  }

  const normalizedNames = {
    en: (names?.en || itemName || '').trim(),
    fr: (names?.fr || names?.en || itemName || '').trim(),
    ...(names || {})
  };

  const newItem = {
    id: itemId,
    name: normalizedNames.en,
    names: normalizedNames,
    createdAt: now,
    dimensions
  };

  const updatedItems = [...categoryDoc.items, newItem];
  const updatedCategoryDoc = {
    ...categoryDoc,
    updatedAt: now,
    items: updatedItems
  };

  const updatedCategoriesDoc = {
    ...categoriesDoc,
    baseUrl,
    updatedAt: now,
    categories: categoriesDoc.categories.map((cat) =>
      cat.id === categoryId
        ? { ...cat, itemCount: updatedItems.length }
        : cat
    )
  };

  const localizedUpserts = buildLocalizedUpserts({
    categoriesDoc: updatedCategoriesDoc,
    categoryDoc: updatedCategoryDoc,
    baseUrl
  });

  const commit = await commitAtomicChanges(
    [
      ...imageUpserts,
      {
        path: `api/categories/${categoryId}.json`,
        content: JSON.stringify(updatedCategoryDoc, null, 2) + '\n',
        encoding: 'utf-8'
      },
      {
        path: 'api/categories.json',
        content: JSON.stringify(updatedCategoriesDoc, null, 2) + '\n',
        encoding: 'utf-8'
      },
      ...localizedUpserts
    ],
    `feat(${categoryId}): add item "${normalizedNames.en}" (${itemId})`
  );

  const rawBase = `https://raw.githubusercontent.com/${cfg.owner}/${cfg.repo}/${cfg.branch}`;
  const immediatePreviews = {};
  for (const key of Object.keys(variants)) {
    immediatePreviews[key] = `${rawBase}/assets/${categoryId}/${itemId}/${key}.webp`;
  }

  return {
    commit,
    item: newItem,
    immediatePreviews,
    categoriesDoc: updatedCategoriesDoc,
    categoryDoc: updatedCategoryDoc
  };
}

/**
 * Remove an item and its WebP assets from a category in one atomic commit.
 */
export async function deleteItemFromCategory({ categoryId, itemId }) {
  const baseUrl = getPagesBaseUrl();
  const now = new Date().toISOString();

  const [categoriesDoc, categoryDoc] = await Promise.all([
    readRepoJson('api/categories.json'),
    readRepoJson(`api/categories/${categoryId}.json`)
  ]);

  const target = categoryDoc.items.find((it) => it.id === itemId);
  if (!target) {
    throw new Error(`Item "${itemId}" not found in "${categoryId}".`);
  }

  const deletions = Object.keys(target.dimensions || {}).map(
    (key) => `assets/${categoryId}/${itemId}/${key}.webp`
  );

  const updatedItems = categoryDoc.items.filter((it) => it.id !== itemId);
  const updatedCategoryDoc = {
    ...categoryDoc,
    updatedAt: now,
    items: updatedItems
  };

  const updatedCategoriesDoc = {
    ...categoriesDoc,
    baseUrl,
    updatedAt: now,
    categories: categoriesDoc.categories.map((cat) =>
      cat.id === categoryId
        ? { ...cat, itemCount: updatedItems.length }
        : cat
    )
  };

  const localizedUpserts = buildLocalizedUpserts({
    categoriesDoc: updatedCategoriesDoc,
    categoryDoc: updatedCategoryDoc,
    baseUrl
  });

  const commit = await commitAtomicChanges(
    [
      {
        path: `api/categories/${categoryId}.json`,
        content: JSON.stringify(updatedCategoryDoc, null, 2) + '\n',
        encoding: 'utf-8'
      },
      {
        path: 'api/categories.json',
        content: JSON.stringify(updatedCategoriesDoc, null, 2) + '\n',
        encoding: 'utf-8'
      },
      ...localizedUpserts
    ],
    `chore(${categoryId}): remove item "${target.name}" (${itemId})`,
    deletions
  );

  return {
    commit,
    categoriesDoc: updatedCategoriesDoc,
    categoryDoc: updatedCategoryDoc
  };
}
