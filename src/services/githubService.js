import { DEFAULT_CONFIG, STORAGE_KEYS } from '../config.js';

const GITHUB_API = 'https://api.github.com';

export function getGitHubConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.githubConfig);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        owner: parsed.owner || DEFAULT_CONFIG.githubOwner,
        repo: parsed.repo || DEFAULT_CONFIG.githubRepo,
        branch: parsed.branch || DEFAULT_CONFIG.githubBranch,
        token: parsed.token || ''
      };
    }
  } catch { /* ignore */ }

  return {
    owner: DEFAULT_CONFIG.githubOwner,
    repo: DEFAULT_CONFIG.githubRepo,
    branch: DEFAULT_CONFIG.githubBranch,
    token: ''
  };
}

export function saveGitHubConfig(config) {
  const normalized = {
    owner: (config.owner || DEFAULT_CONFIG.githubOwner).trim(),
    repo: (config.repo || DEFAULT_CONFIG.githubRepo).trim(),
    branch: (config.branch || DEFAULT_CONFIG.githubBranch).trim(),
    token: (config.token || '').trim()
  };
  localStorage.setItem(STORAGE_KEYS.githubConfig, JSON.stringify(normalized));
  return normalized;
}

export function clearGitHubToken() {
  const cfg = getGitHubConfig();
  return saveGitHubConfig({ ...cfg, token: '' });
}

export function isGitHubConfigured() {
  const cfg = getGitHubConfig();
  return Boolean(cfg.owner && cfg.repo && cfg.branch && cfg.token);
}

export function getPagesBaseUrl(cfg = getGitHubConfig()) {
  if (cfg.owner === DEFAULT_CONFIG.githubOwner && cfg.repo === DEFAULT_CONFIG.githubRepo) {
    return DEFAULT_CONFIG.pagesBaseUrl;
  }
  return `https://${cfg.owner}.github.io/${cfg.repo}`;
}

async function ghFetch(path, { method = 'GET', body, token } = {}) {
  const cfg = getGitHubConfig();
  const authToken = token !== undefined ? token : cfg.token;
  if (!authToken) {
    throw new Error('GitHub Personal Access Token is required for write operations.');
  }

  const res = await fetch(`${GITHUB_API}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${authToken}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(body ? { 'Content-Type': 'application/json' } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });

  if (!res.ok) {
    let detail = `${res.status} ${res.statusText}`;
    try {
      const errJson = await res.json();
      if (errJson?.message) detail = errJson.message;
    } catch { /* ignore */ }
    throw new Error(`GitHub API error: ${detail}`);
  }

  return res.status === 204 ? null : res.json();
}

/**
 * Verify that the provided token can access and push to the configured repository.
 */
export async function testGitHubConnection(overrideConfig) {
  const cfg = overrideConfig || getGitHubConfig();
  const repoInfo = await ghFetch(`/repos/${cfg.owner}/${cfg.repo}`, { token: cfg.token });
  const canPush = Boolean(repoInfo?.permissions?.push);
  return {
    ok: true,
    fullName: repoInfo.full_name,
    defaultBranch: repoInfo.default_branch,
    canPush,
    private: Boolean(repoInfo.private)
  };
}

/**
 * Read a JSON file directly from GitHub's latest commit on the configured branch
 * (avoids GitHub Pages CDN caching right after a write).
 */
export async function readRepoJson(filePath) {
  const cfg = getGitHubConfig();
  const res = await ghFetch(
    `/repos/${cfg.owner}/${cfg.repo}/contents/${filePath}?ref=${encodeURIComponent(cfg.branch)}`
  );
  const cleanB64 = String(res.content || '').replace(/\s+/g, '');
  const binary = atob(cleanB64);
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const text = new TextDecoder('utf-8').decode(bytes);
  return JSON.parse(text);
}

/**
 * Create an atomic commit adding/updating multiple files and/or deleting paths.
 *
 * @param {Array<{path: string, content: string, encoding: 'utf-8' | 'base64'}>} upserts
 * @param {string} message
 * @param {string[]} deletions
 */
export async function commitAtomicChanges(upserts, message, deletions = []) {
  const cfg = getGitHubConfig();
  const repoBase = `/repos/${cfg.owner}/${cfg.repo}`;

  // 1. Get current branch HEAD commit SHA
  const refData = await ghFetch(`${repoBase}/git/ref/heads/${encodeURIComponent(cfg.branch)}`);
  const headCommitSha = refData.object.sha;

  // 2. Get base tree SHA from HEAD commit
  const headCommit = await ghFetch(`${repoBase}/git/commits/${headCommitSha}`);
  const baseTreeSha = headCommit.tree.sha;

  // 3. Create blobs for all upserted files (in parallel)
  const treeEntries = await Promise.all(
    upserts.map(async (file) => {
      const blob = await ghFetch(`${repoBase}/git/blobs`, {
        method: 'POST',
        body: {
          content: file.content,
          encoding: file.encoding || 'utf-8'
        }
      });
      return {
        path: file.path,
        mode: '100644',
        type: 'blob',
        sha: blob.sha
      };
    })
  );

  // 4. Add deletions (sha: null removes file from tree)
  for (const delPath of deletions) {
    treeEntries.push({
      path: delPath,
      mode: '100644',
      type: 'blob',
      sha: null
    });
  }

  // 5. Create new tree
  const newTree = await ghFetch(`${repoBase}/git/trees`, {
    method: 'POST',
    body: {
      base_tree: baseTreeSha,
      tree: treeEntries
    }
  });

  // 6. Create new commit
  const newCommit = await ghFetch(`${repoBase}/git/commits`, {
    method: 'POST',
    body: {
      message,
      tree: newTree.sha,
      parents: [headCommitSha]
    }
  });

  // 7. Fast-forward branch ref
  await ghFetch(`${repoBase}/git/refs/heads/${encodeURIComponent(cfg.branch)}`, {
    method: 'PATCH',
    body: {
      sha: newCommit.sha,
      force: false
    }
  });

  return {
    commitSha: newCommit.sha,
    commitUrl: `https://github.com/${cfg.owner}/${cfg.repo}/commit/${newCommit.sha}`
  };
}
