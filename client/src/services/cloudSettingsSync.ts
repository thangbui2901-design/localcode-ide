/**
 * Zero-Backend Cloud Settings & Snippets Sync via GitHub.
 * Primary: Secret GitHub Gist (`code-with-you-ide-settings.json`).
 * Automatic Fallback: Private GitHub Repository (`code-with-you-settings/settings-sync.json`)
 * when the user's Classic PAT only has `repo` scope without `gist` scope.
 */

import { EditorSettings } from '../types/ide';
import { UiThemeId } from '../utils/themes';
import { VisualPreferences } from '../utils/visualPrefs';
import { CodeSnippet, loadCustomSnippets, replaceCustomSnippets } from './snippetsStore';
import { GitHubApiError, verifyGitHubToken } from './githubSync';

const GITHUB_API_BASE = 'https://api.github.com';
const GIST_FILENAME = 'code-with-you-ide-settings.json';
const GIST_DESCRIPTION = 'Code With You IDE — Cloud Settings & Snippets Sync';
const FALLBACK_REPO_NAME = 'code-with-you-settings';
const FALLBACK_FILE_PATH = 'settings-sync.json';
const META_STORAGE_KEY = 'codeide_cloud_sync_meta_v1';

export type CloudSyncProvider = 'gist' | 'repo';

export interface CloudSyncMeta {
  provider: CloudSyncProvider;
  gistId?: string;
  repoFullName?: string;
  htmlUrl?: string;
  lastSyncedAt?: number;
  lastDirection?: 'push' | 'pull';
}

export interface CloudSettingsPayload {
  version: 1;
  syncedAt: string;
  deviceLabel: string;
  uiTheme: UiThemeId;
  visualPrefs: VisualPreferences;
  editorSettings: EditorSettings;
  lang: 'vi' | 'en';
  typingSound: boolean;
  customSnippets: CodeSnippet[];
}

export function loadCloudSyncMeta(): CloudSyncMeta | null {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CloudSyncMeta;
    if (parsed && (parsed.provider === 'gist' || parsed.provider === 'repo')) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveCloudSyncMeta(meta: CloudSyncMeta): void {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // ignore
  }
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const cleaned = b64.replace(/\s+/g, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

async function rawGhFetch(
  token: string,
  endpoint: string,
  options: { method?: string; body?: unknown } = {}
): Promise<{ status: number; ok: boolean; json: any; text: string }> {
  const res = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token.trim()}`,
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body !== undefined ? { 'Content-Type': 'application/json' } : {})
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined
  });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, ok: res.ok, json, text };
}

function detectDeviceLabel(): string {
  const ua = navigator.userAgent || '';
  if (/iPad|Macintosh.*Mobile/i.test(ua)) return 'iPadOS';
  if (/iPhone/i.test(ua)) return 'iOS';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Mac OS X/i.test(ua)) return 'macOS';
  return 'Web';
}

function sanitizeVisualPrefsForCloud(prefs: VisualPreferences): VisualPreferences {
  // Avoid syncing massive >180KB custom base64 wallpapers to keep cloud sync instantaneous
  if (prefs.customWallpaper && prefs.customWallpaper.length > 180_000) {
    return { ...prefs, customWallpaper: '' };
  }
  return prefs;
}

async function findExistingSyncGist(token: string, knownId?: string): Promise<any | null> {
  if (knownId) {
    const direct = await rawGhFetch(token, `/gists/${encodeURIComponent(knownId)}`);
    if (direct.ok && direct.json?.files?.[GIST_FILENAME]) {
      return direct.json;
    }
  }
  const list = await rawGhFetch(token, '/gists?per_page=50');
  if (!list.ok) {
    if (list.status === 403 || list.status === 404) {
      throw new GitHubApiError(list.status, 'GIST_SCOPE_UNAVAILABLE', 'GIST_SCOPE_UNAVAILABLE');
    }
    throw new GitHubApiError(list.status, list.json?.message || `HTTP ${list.status}`);
  }
  if (Array.isArray(list.json)) {
    const match = list.json.find((g: any) => Boolean(g?.files?.[GIST_FILENAME]));
    if (match) {
      const full = await rawGhFetch(token, `/gists/${encodeURIComponent(match.id)}`);
      if (full.ok) return full.json;
      return match;
    }
  }
  return null;
}

async function pushToPrivateSyncRepo(
  token: string,
  serialized: string,
  lang: 'vi' | 'en'
): Promise<CloudSyncMeta> {
  const user = await verifyGitHubToken(token, lang);
  const owner = user.login;
  const repoUrl = `/repos/${encodeURIComponent(owner)}/${FALLBACK_REPO_NAME}`;

  // Ensure private sync repository exists
  const checkRepo = await rawGhFetch(token, repoUrl);
  if (!checkRepo.ok) {
    if (checkRepo.status === 404) {
      const created = await rawGhFetch(token, '/user/repos', {
        method: 'POST',
        body: {
          name: FALLBACK_REPO_NAME,
          private: true,
          description: GIST_DESCRIPTION,
          auto_init: true
        }
      });
      if (!created.ok) {
        throw new GitHubApiError(
          created.status,
          created.json?.message ||
            (lang === 'en'
              ? 'Could not create private settings sync repository.'
              : 'Không thể tạo private repo để đồng bộ cài đặt.')
        );
      }
    } else {
      throw new GitHubApiError(checkRepo.status, checkRepo.json?.message || `HTTP ${checkRepo.status}`);
    }
  }

  // Check existing file SHA if present
  const fileEndpoint = `${repoUrl}/contents/${FALLBACK_FILE_PATH}`;
  const existingFile = await rawGhFetch(token, fileEndpoint);
  const existingSha = existingFile.ok ? existingFile.json?.sha : undefined;

  const putRes = await rawGhFetch(token, fileEndpoint, {
    method: 'PUT',
    body: {
      message: `sync: update IDE settings (${detectDeviceLabel()})`,
      content: utf8ToBase64(serialized),
      ...(existingSha ? { sha: existingSha } : {})
    }
  });

  if (!putRes.ok) {
    throw new GitHubApiError(putRes.status, putRes.json?.message || `HTTP ${putRes.status}`);
  }

  const meta: CloudSyncMeta = {
    provider: 'repo',
    repoFullName: `${owner}/${FALLBACK_REPO_NAME}`,
    htmlUrl: `https://github.com/${owner}/${FALLBACK_REPO_NAME}/blob/main/${FALLBACK_FILE_PATH}`,
    lastSyncedAt: Date.now(),
    lastDirection: 'push'
  };
  saveCloudSyncMeta(meta);
  return meta;
}

async function pullFromPrivateSyncRepo(
  token: string,
  lang: 'vi' | 'en'
): Promise<{ payload: CloudSettingsPayload; meta: CloudSyncMeta } | null> {
  const user = await verifyGitHubToken(token, lang);
  const owner = user.login;
  const fileEndpoint = `/repos/${encodeURIComponent(owner)}/${FALLBACK_REPO_NAME}/contents/${FALLBACK_FILE_PATH}`;
  const res = await rawGhFetch(token, fileEndpoint);
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new GitHubApiError(res.status, res.json?.message || `HTTP ${res.status}`);
  }
  const rawContent = res.json?.content ? base64ToUtf8(String(res.json.content)) : '';
  if (!rawContent) return null;
  const payload = JSON.parse(rawContent) as CloudSettingsPayload;
  const meta: CloudSyncMeta = {
    provider: 'repo',
    repoFullName: `${owner}/${FALLBACK_REPO_NAME}`,
    htmlUrl: res.json?.html_url || `https://github.com/${owner}/${FALLBACK_REPO_NAME}`,
    lastSyncedAt: Date.now(),
    lastDirection: 'pull'
  };
  saveCloudSyncMeta(meta);
  return { payload, meta };
}

export async function pushCloudSettings(
  token: string,
  snapshot: {
    uiTheme: UiThemeId;
    visualPrefs: VisualPreferences;
    editorSettings: EditorSettings;
    lang: 'vi' | 'en';
    typingSound: boolean;
  }
): Promise<{ meta: CloudSyncMeta; snippetCount: number }> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new GitHubApiError(
      401,
      snapshot.lang === 'en'
        ? 'Connect your GitHub Token first to sync settings.'
        : 'Hãy kết nối GitHub Token trước khi đồng bộ cài đặt.'
    );
  }

  const customSnippets = loadCustomSnippets();
  const payload: CloudSettingsPayload = {
    version: 1,
    syncedAt: new Date().toISOString(),
    deviceLabel: detectDeviceLabel(),
    uiTheme: snapshot.uiTheme,
    visualPrefs: sanitizeVisualPrefsForCloud(snapshot.visualPrefs),
    editorSettings: snapshot.editorSettings,
    lang: snapshot.lang,
    typingSound: snapshot.typingSound,
    customSnippets
  };

  const serialized = JSON.stringify(payload, null, 2);
  const prevMeta = loadCloudSyncMeta();

  // Try Secret Gist first (unless previous sync already settled on private repo fallback)
  if (prevMeta?.provider !== 'repo') {
    try {
      const existing = await findExistingSyncGist(cleanToken, prevMeta?.gistId);
      const endpoint = existing?.id ? `/gists/${encodeURIComponent(existing.id)}` : '/gists';
      const method = existing?.id ? 'PATCH' : 'POST';
      const res = await rawGhFetch(cleanToken, endpoint, {
        method,
        body: {
          description: GIST_DESCRIPTION,
          public: false,
          files: {
            [GIST_FILENAME]: {
              content: serialized
            }
          }
        }
      });

      if (res.ok && res.json?.id) {
        const meta: CloudSyncMeta = {
          provider: 'gist',
          gistId: String(res.json.id),
          htmlUrl: String(res.json.html_url || ''),
          lastSyncedAt: Date.now(),
          lastDirection: 'push'
        };
        saveCloudSyncMeta(meta);
        return { meta, snippetCount: customSnippets.length };
      }

      if (res.status !== 403 && res.status !== 404) {
        throw new GitHubApiError(res.status, res.json?.message || `HTTP ${res.status}`);
      }
      // Otherwise fall through to Private Repo fallback (token lacks `gist` scope)
    } catch (err) {
      if (!(err instanceof GitHubApiError && (err.code === 'GIST_SCOPE_UNAVAILABLE' || err.status === 403 || err.status === 404))) {
        throw err;
      }
    }
  }

  const repoMeta = await pushToPrivateSyncRepo(cleanToken, serialized, snapshot.lang);
  return { meta: repoMeta, snippetCount: customSnippets.length };
}

export async function pullCloudSettings(
  token: string,
  lang: 'vi' | 'en' = 'vi'
): Promise<{ payload: CloudSettingsPayload; meta: CloudSyncMeta; restoredSnippets: number }> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new GitHubApiError(
      401,
      lang === 'en'
        ? 'Connect your GitHub Token first to restore settings.'
        : 'Hãy kết nối GitHub Token trước khi tải cài đặt.'
    );
  }

  const prevMeta = loadCloudSyncMeta();

  // 1. Try Secret Gist first
  try {
    const gist = await findExistingSyncGist(cleanToken, prevMeta?.gistId);
    const fileEntry = gist?.files?.[GIST_FILENAME];
    if (fileEntry) {
      let content = typeof fileEntry.content === 'string' ? fileEntry.content : '';
      if (!content && fileEntry.raw_url) {
        const rawRes = await fetch(fileEntry.raw_url);
        content = await rawRes.text();
      }
      if (content) {
        const payload = JSON.parse(content) as CloudSettingsPayload;
        const restoredSnippets = Array.isArray(payload.customSnippets)
          ? replaceCustomSnippets(payload.customSnippets).length
          : 0;
        const meta: CloudSyncMeta = {
          provider: 'gist',
          gistId: String(gist.id),
          htmlUrl: String(gist.html_url || ''),
          lastSyncedAt: Date.now(),
          lastDirection: 'pull'
        };
        saveCloudSyncMeta(meta);
        return { payload, meta, restoredSnippets };
      }
    }
  } catch (err) {
    if (!(err instanceof GitHubApiError && (err.code === 'GIST_SCOPE_UNAVAILABLE' || err.status === 403 || err.status === 404))) {
      throw err;
    }
  }

  // 2. Try Private Sync Repo fallback
  const fromRepo = await pullFromPrivateSyncRepo(cleanToken, lang);
  if (fromRepo) {
    const restoredSnippets = Array.isArray(fromRepo.payload.customSnippets)
      ? replaceCustomSnippets(fromRepo.payload.customSnippets).length
      : 0;
    return { ...fromRepo, restoredSnippets };
  }

  throw new GitHubApiError(
    404,
    lang === 'en'
      ? 'No cloud settings backup found on this GitHub account yet. Push from your first device first.'
      : 'Chưa có bản đồng bộ cài đặt nào trên tài khoản GitHub này. Hãy bấm "Đẩy lên Cloud" ở máy đầu tiên trước.'
  );
}
