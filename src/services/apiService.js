import {
  commitAtomicChanges,
  getGitHubConfig,
  getPagesBaseUrl,
  isGitHubConfigured,
  readRepoJson
} from './githubService.js';

/**
 * Resolve an asset URL so it works both on GitHub Pages and on localhost preview.
 */
export function resolvePreviewUrl(url) {
  if (!url) return '';
  const pagesBase = getPagesBaseUrl();
  if (url.startsWith(`${pagesBase}/`)) {
    const rel = url.slice(pagesBase.length + 1);
    // Use relative path on localhost or same-origin Pages so local assets load immediately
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
 * Fetch the list of categories from static JSON API (or GitHub API when preferLive is true).
 */
export async function fetchCategories({ preferLive = false } = {}) {
  if (preferLive && isGitHubConfigured()) {
    try {
      return await readRepoJson('api/categories.json');
    } catch {
      // Fall back to static endpoint
    }
  }
  const res = await fetch(`./api/categories.json?t=${Date.now()}`, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`Failed to load categories (${res.status})`);
  return res.json();
}

/**
 * Fetch items for a specific category from static JSON API (or GitHub API when preferLive is true).
 */
export async function fetchCategoryItems(categoryId, { preferLive = false } = {}) {
  const path = `api/categories/${categoryId}.json`;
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
 * Create a new category and commit both api/categories.json and api/categories/<id>.json.
 */
export async function createCategory({ id, name, description }) {
  const baseUrl = getPagesBaseUrl();
  const now = new Date().toISOString();

  // Read latest categories.json from GitHub to avoid stale overwrites
  const categoriesDoc = await readRepoJson('api/categories.json');
  if (categoriesDoc.categories.some((c) => c.id === id)) {
    throw new Error(`Category "${id}" already exists.`);
  }

  const categoryMeta = {
    id,
    name: name.trim(),
    description: (description || '').trim()
  };

  const newCategoryEntry = {
    ...categoryMeta,
    itemCount: 0,
    endpoint: `${baseUrl}/api/categories/${id}.json`
  };

  const updatedCategoriesDoc = {
    ...categoriesDoc,
    baseUrl,
    updatedAt: now,
    categories: [...categoriesDoc.categories, newCategoryEntry]
  };

  const newCategoryDoc = {
    version: '1.0',
    category: categoryMeta,
    updatedAt: now,
    items: []
  };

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
      }
    ],
    `feat(api): add category "${name.trim()}" (${id})`
  );

  return {
    commit,
    categoriesDoc: updatedCategoriesDoc,
    categoryDoc: newCategoryDoc
  };
}

/**
 * Add an item with its generated WebP variants (4k, fullhd, thumbnail) to a category in one atomic commit.
 */
export async function addItemToCategory({ categoryId, itemId, itemName, variants }) {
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

  const newItem = {
    id: itemId,
    name: itemName.trim(),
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
      }
    ],
    `feat(${categoryId}): add item "${itemName.trim()}" (${itemId})`
  );

  // Also attach raw GitHub URLs as immediate fallback before GitHub Pages finishes deploying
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
      }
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
