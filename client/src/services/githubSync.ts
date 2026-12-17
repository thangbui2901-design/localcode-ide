/**
 * Standalone GitHub Source Control Client (100% browser / iPadOS Capacitor — zero backend needed).
 * Uses GitHub REST API v3 & Git Data API (Blobs -> Tree -> Commit -> Ref) directly via fetch().
 * Supports Pull, Multi-file atomic Commit & Push, Repo/Branch creation, Subfolder project mapping,
 * UTF-8/Vietnamese + Binary assets, and AI-assisted commit messages.
 */

import { WorkspaceFile } from '../types/ide';
import { AiSettings, resolveEffectiveModelId, streamGeminiInteraction } from './geminiAi';

const GITHUB_API_BASE = 'https://api.github.com';
const SETTINGS_KEY = 'codeide_github_settings_v1';
const BASELINE_KEY_PREFIX = 'codeide_github_baseline_v1::';

export interface GitHubUser {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
}

export interface GitHubRepo {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string;
  description: string | null;
  htmlUrl: string;
  updatedAt: string;
}

export interface GitHubBranch {
  name: string;
  commitSha: string;
  protected: boolean;
}

export interface GitHubCommitSummary {
  sha: string;
  shortSha: string;
  message: string;
  authorName: string;
  authorDate: string;
  htmlUrl: string;
}

export interface GitHubPullRequest {
  number: number;
  title: string;
  body: string;
  state: 'open' | 'closed';
  draft: boolean;
  headRef: string;
  baseRef: string;
  authorLogin: string;
  authorAvatar: string;
  htmlUrl: string;
  updatedAt: string;
  mergedAt: string | null;
}

export type GitHubMergeMethod = 'merge' | 'squash' | 'rebase';

export interface GitHubFolderBinding {
  owner: string;
  repo: string;
  branch: string;
}

export interface GitHubSettings {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  /** '' = sync entire workspace; 'folderName' = sync only files inside that workspace folder mapped to repo root */
  scopeFolder: string;
  /** Remembered scopeFolder -> repo/branch mapping so switching project folders restores its repo automatically */
  folderBindings?: Record<string, GitHubFolderBinding>;
  userLogin?: string;
  userAvatar?: string;
  lastSyncedAt?: number;
}

export interface GitHubRemoteSnapshot {
  commitSha: string | null;
  files: Record<string, string>;
  fetchedAt: number;
  isEmpty?: boolean;
}

export type GitChangeStatus = 'added' | 'modified' | 'deleted';

export interface GitHubFileChange {
  /** Path inside local workspace (used for opening/editing) */
  localPath: string;
  /** Path inside GitHub repository */
  remotePath: string;
  status: GitChangeStatus;
  localContent: string;
  remoteContent: string;
}

export const DEFAULT_GITHUB_SETTINGS: GitHubSettings = {
  token: '',
  owner: '',
  repo: '',
  branch: 'main',
  scopeFolder: ''
};

export function loadGitHubSettings(): GitHubSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_GITHUB_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<GitHubSettings>;
    const rawBindings = parsed.folderBindings;
    const folderBindings: Record<string, GitHubFolderBinding> = {};
    if (rawBindings && typeof rawBindings === 'object') {
      for (const [k, v] of Object.entries(rawBindings)) {
        if (v && typeof v.owner === 'string' && typeof v.repo === 'string' && v.owner && v.repo) {
          folderBindings[k] = {
            owner: v.owner,
            repo: v.repo,
            branch: typeof v.branch === 'string' && v.branch ? v.branch : 'main'
          };
        }
      }
    }
    return {
      token: typeof parsed.token === 'string' ? parsed.token : '',
      owner: typeof parsed.owner === 'string' ? parsed.owner : '',
      repo: typeof parsed.repo === 'string' ? parsed.repo : '',
      branch: typeof parsed.branch === 'string' && parsed.branch ? parsed.branch : 'main',
      scopeFolder: typeof parsed.scopeFolder === 'string' ? parsed.scopeFolder : '',
      folderBindings: Object.keys(folderBindings).length > 0 ? folderBindings : undefined,
      userLogin: typeof parsed.userLogin === 'string' ? parsed.userLogin : undefined,
      userAvatar: typeof parsed.userAvatar === 'string' ? parsed.userAvatar : undefined,
      lastSyncedAt: typeof parsed.lastSyncedAt === 'number' ? parsed.lastSyncedAt : undefined
    };
  } catch {
    return { ...DEFAULT_GITHUB_SETTINGS };
  }
}

export function saveGitHubSettings(
  next: GitHubSettings,
  options?: { omitToken?: boolean }
): void {
  try {
    const payload: GitHubSettings = options?.omitToken ? { ...next, token: '' } : next;
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload));
  } catch {
    // Ignore quota errors
  }
}

export function repoBaselineKey(owner: string, repo: string, branch: string): string {
  return `${owner}/${repo}@${branch}`;
}

export function loadRemoteBaseline(owner: string, repo: string, branch: string): GitHubRemoteSnapshot | null {
  if (!owner || !repo || !branch) return null;
  try {
    const raw = localStorage.getItem(BASELINE_KEY_PREFIX + repoBaselineKey(owner, repo, branch));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GitHubRemoteSnapshot;
    if (parsed && typeof parsed.files === 'object') {
      return parsed;
    }
  } catch {
    // Ignore parse error
  }
  return null;
}

export function saveRemoteBaseline(
  owner: string,
  repo: string,
  branch: string,
  snapshot: GitHubRemoteSnapshot
): void {
  if (!owner || !repo || !branch) return;
  try {
    const serialized = JSON.stringify(snapshot);
    // Keep localStorage light (< 2.5MB per baseline)
    if (serialized.length < 2_500_000) {
      localStorage.setItem(BASELINE_KEY_PREFIX + repoBaselineKey(owner, repo, branch), serialized);
    }
  } catch {
    // Ignore quota errors
  }
}

/* ==================== ENCODING / DECODING HELPERS ==================== */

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

function guessAssetMime(filePath: string): string | null {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.ico')) return 'image/x-icon';
  if (lower.endsWith('.woff2')) return 'font/woff2';
  if (lower.endsWith('.woff')) return 'font/woff';
  if (lower.endsWith('.ttf')) return 'font/ttf';
  if (lower.endsWith('.otf')) return 'font/otf';
  return null;
}

function isBinaryAssetPath(filePath: string): boolean {
  return /\.(png|jpe?g|gif|webp|ico|bmp|woff2?|ttf|otf)$/i.test(filePath);
}

function contentToBase64Payload(filePath: string, content: string): string {
  // Binary assets stored in workspace as data:mime;base64,...
  if (content.startsWith('data:') && content.includes(';base64,')) {
    return content.slice(content.indexOf(';base64,') + ';base64,'.length);
  }
  return utf8ToBase64(content);
}

function normalizeLineEndings(s: string): string {
  return s.replace(/\r\n/g, '\n');
}

/* ==================== CORE FETCH WRAPPER ==================== */

export class GitHubApiError extends Error {
  status: number;
  code?: string;
  constructor(status: number, message: string, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function ghRequest<T>(
  token: string,
  endpoint: string,
  options: {
    method?: string;
    body?: unknown;
    lang?: 'vi' | 'en';
  } = {}
): Promise<T> {
  const cleanToken = token.trim();
  if (!cleanToken) {
    throw new GitHubApiError(
      401,
      options.lang === 'en' ? 'Missing GitHub token.' : 'Chưa nhập GitHub Token.'
    );
  }

  const res = await fetch(`${GITHUB_API_BASE}${endpoint}`, {
    method: options.method || 'GET',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${cleanToken}`,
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

  if (!res.ok) {
    const firstDetail =
      Array.isArray(json?.errors) && json.errors[0]?.message
        ? String(json.errors[0].message)
        : '';
    const apiMsg = firstDetail
      ? `${json?.message || 'Error'}: ${firstDetail}`
      : json?.message || text.slice(0, 200) || `HTTP ${res.status}`;
    const isEn = options.lang === 'en';
    if (res.status === 401) {
      throw new GitHubApiError(
        401,
        isEn
          ? 'Invalid or expired GitHub Token. Please check your Personal Access Token.'
          : 'GitHub Token không hợp lệ hoặc đã hết hạn. Vui lòng kiểm tra lại token.'
      );
    }
    if (res.status === 403) {
      throw new GitHubApiError(
        403,
        isEn
          ? `Permission denied (${apiMsg}). Make sure your token has "Contents: Read and write" access.`
          : `Token không đủ quyền (${apiMsg}). Hãy cấp quyền "Contents: Read and write" cho repo này.`
      );
    }
    if (res.status === 409 && /empty/i.test(apiMsg)) {
      throw new GitHubApiError(409, apiMsg, 'REPO_EMPTY');
    }
    if (res.status === 422 && /fast forward|reference|already exists/i.test(apiMsg)) {
      throw new GitHubApiError(422, apiMsg, 'CONFLICT');
    }
    throw new GitHubApiError(res.status, `GitHub API (${res.status}): ${apiMsg}`);
  }

  return json as T;
}

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T, idx: number) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      results[idx] = await worker(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

/* ==================== GITHUB ACCOUNT / REPO / BRANCH APIS ==================== */

export async function verifyGitHubToken(token: string, lang: 'vi' | 'en' = 'vi'): Promise<GitHubUser> {
  const data = await ghRequest<any>(token, '/user', { lang });
  return {
    login: data.login,
    name: data.name || null,
    avatarUrl: data.avatar_url || '',
    htmlUrl: data.html_url || `https://github.com/${data.login}`
  };
}

export async function listGitHubRepos(token: string, lang: 'vi' | 'en' = 'vi'): Promise<GitHubRepo[]> {
  const data = await ghRequest<any[]>(
    token,
    '/user/repos?sort=updated&per_page=100&affiliation=owner,collaborator',
    { lang }
  );
  return (Array.isArray(data) ? data : []).map((r) => ({
    id: r.id,
    name: r.name,
    fullName: r.full_name,
    owner: r.owner?.login || '',
    private: Boolean(r.private),
    defaultBranch: r.default_branch || 'main',
    description: r.description || null,
    htmlUrl: r.html_url,
    updatedAt: r.updated_at || ''
  }));
}

export async function createGitHubRepo(
  token: string,
  name: string,
  isPrivate: boolean,
  description = '',
  lang: 'vi' | 'en' = 'vi'
): Promise<GitHubRepo> {
  const cleanName = name.trim().replace(/\s+/g, '-').replace(/[^a-zA-Z0-9._-]/g, '');
  if (!cleanName) {
    throw new GitHubApiError(
      400,
      lang === 'en' ? 'Repository name is invalid.' : 'Tên repository không hợp lệ.'
    );
  }
  const r = await ghRequest<any>(token, '/user/repos', {
    method: 'POST',
    lang,
    body: {
      name: cleanName,
      private: isPrivate,
      description: description.trim() || 'Synced from Code With You IDE',
      auto_init: true
    }
  });
  return {
    id: r.id,
    name: r.name,
    fullName: r.full_name,
    owner: r.owner?.login || '',
    private: Boolean(r.private),
    defaultBranch: r.default_branch || 'main',
    description: r.description || null,
    htmlUrl: r.html_url,
    updatedAt: r.updated_at || new Date().toISOString()
  };
}

export async function listGitHubBranches(
  token: string,
  owner: string,
  repo: string,
  lang: 'vi' | 'en' = 'vi'
): Promise<GitHubBranch[]> {
  try {
    const data = await ghRequest<any[]>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/branches?per_page=100`,
      { lang }
    );
    return (Array.isArray(data) ? data : []).map((b) => ({
      name: b.name,
      commitSha: b.commit?.sha || '',
      protected: Boolean(b.protected)
    }));
  } catch (err) {
    if (
      err instanceof GitHubApiError &&
      (err.code === 'REPO_EMPTY' || err.status === 409 || err.status === 404)
    ) {
      return [];
    }
    throw err;
  }
}

export async function createGitHubBranch(
  token: string,
  owner: string,
  repo: string,
  newBranchName: string,
  fromSha: string,
  lang: 'vi' | 'en' = 'vi'
): Promise<void> {
  const clean = newBranchName.trim().replace(/\s+/g, '-').replace(/^\/+|\/+$/g, '');
  if (!clean) {
    throw new GitHubApiError(
      400,
      lang === 'en' ? 'Branch name is required.' : 'Tên nhánh không được để trống.'
    );
  }
  await ghRequest(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs`, {
    method: 'POST',
    lang,
    body: {
      ref: `refs/heads/${clean}`,
      sha: fromSha
    }
  });
}

export async function deleteGitHubBranch(
  token: string,
  owner: string,
  repo: string,
  branchName: string,
  lang: 'vi' | 'en' = 'vi'
): Promise<void> {
  const clean = branchName.trim().replace(/^\/+|\/+$/g, '');
  if (!clean) {
    throw new GitHubApiError(
      400,
      lang === 'en' ? 'Branch name is required.' : 'Tên nhánh không hợp lệ.'
    );
  }
  await ghRequest(
    token,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs/heads/${encodeURIComponent(clean)}`,
    {
      method: 'DELETE',
      lang
    }
  );
}

export async function listGitHubCommits(
  token: string,
  owner: string,
  repo: string,
  branch: string,
  limit = 10,
  lang: 'vi' | 'en' = 'vi'
): Promise<GitHubCommitSummary[]> {
  try {
    const data = await ghRequest<any[]>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?sha=${encodeURIComponent(branch)}&per_page=${limit}`,
      { lang }
    );
    return (Array.isArray(data) ? data : []).map((c) => ({
      sha: c.sha,
      shortSha: String(c.sha || '').slice(0, 7),
      message: String(c.commit?.message || '').split('\n')[0],
      authorName: c.commit?.author?.name || c.author?.login || 'Unknown',
      authorDate: c.commit?.author?.date || '',
      htmlUrl: c.html_url || ''
    }));
  } catch (err) {
    if (
      err instanceof GitHubApiError &&
      (err.code === 'REPO_EMPTY' || err.status === 409 || err.status === 404)
    ) {
      return [];
    }
    throw err;
  }
}

/* ==================== FETCH / PULL REMOTE TREE ==================== */

const IGNORED_REMOTE_PATHS = [
  /^node_modules\//,
  /^\.git\//,
  /^dist\//,
  /^build\//,
  /\.DS_Store$/,
  /^package-lock\.json$/
];

function shouldSkipRemoteFile(path: string, size: number): boolean {
  if (size > 900_000) return true; // Skip huge binaries (>900KB) for browser safety
  return IGNORED_REMOTE_PATHS.some((re) => re.test(path));
}

export async function fetchRemoteTreeFiles(
  token: string,
  owner: string,
  repo: string,
  branch: string,
  onProgress?: (done: number, total: number) => void,
  lang: 'vi' | 'en' = 'vi',
  persistBaseline = true
): Promise<GitHubRemoteSnapshot> {
  let headSha: string;
  try {
    const refData = await ghRequest<any>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/ref/heads/${encodeURIComponent(branch)}`,
      { lang }
    );
    headSha = refData?.object?.sha;
    if (!headSha) {
      return { commitSha: null, files: {}, fetchedAt: Date.now(), isEmpty: true };
    }
  } catch (err) {
    if (err instanceof GitHubApiError && (err.status === 409 || err.status === 404 || err.code === 'REPO_EMPTY')) {
      return { commitSha: null, files: {}, fetchedAt: Date.now(), isEmpty: true };
    }
    throw err;
  }

  const commitData = await ghRequest<any>(
    token,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/commits/${headSha}`,
    { lang }
  );
  const treeSha = commitData?.tree?.sha;
  if (!treeSha) {
    return { commitSha: headSha, files: {}, fetchedAt: Date.now(), isEmpty: true };
  }

  const treeData = await ghRequest<any>(
    token,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${treeSha}?recursive=1`,
    { lang }
  );

  const blobEntries: Array<{ path: string; sha: string; size: number }> = (
    Array.isArray(treeData?.tree) ? treeData.tree : []
  ).filter(
    (entry: any) =>
      entry.type === 'blob' &&
      typeof entry.path === 'string' &&
      typeof entry.sha === 'string' &&
      !shouldSkipRemoteFile(entry.path, Number(entry.size || 0))
  );

  // Reuse already-cached blobs? We fetch cleanly in a 6-way pool for fresh fidelity
  const files: Record<string, string> = {};
  let completed = 0;
  onProgress?.(0, blobEntries.length);

  await runPool(blobEntries, 6, async (entry) => {
    const blob = await ghRequest<any>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs/${entry.sha}`,
      { lang }
    );
    const rawB64 = String(blob?.content || '').replace(/\s+/g, '');
    if (isBinaryAssetPath(entry.path)) {
      const mime = guessAssetMime(entry.path) || 'application/octet-stream';
      files[entry.path] = `data:${mime};base64,${rawB64}`;
    } else {
      files[entry.path] = base64ToUtf8(rawB64);
    }
    completed++;
    onProgress?.(completed, blobEntries.length);
  });

  const snapshot: GitHubRemoteSnapshot = {
    commitSha: headSha,
    files,
    fetchedAt: Date.now(),
    isEmpty: false
  };
  if (persistBaseline) {
    saveRemoteBaseline(owner, repo, branch, snapshot);
  }
  return snapshot;
}

/* ==================== WORKSPACE <-> REPO PATH MAPPING & DIFF ==================== */

export function mapLocalFilesForScope(
  workspaceFiles: WorkspaceFile[],
  scopeFolder: string
): Map<string, { localPath: string; content: string }> {
  const cleanScope = scopeFolder.trim().replace(/^\/+|\/+$/g, '');
  const map = new Map<string, { localPath: string; content: string }>();

  for (const file of workspaceFiles) {
    const cleanPath = file.path.replace(/^\/+/, '');
    if (cleanScope) {
      if (!cleanPath.startsWith(`${cleanScope}/`)) continue;
      const remotePath = cleanPath.slice(cleanScope.length + 1);
      if (remotePath) {
        map.set(remotePath, { localPath: cleanPath, content: file.content });
      }
    } else {
      map.set(cleanPath, { localPath: cleanPath, content: file.content });
    }
  }
  return map;
}

export function remotePathToLocalPath(remotePath: string, scopeFolder: string): string {
  const cleanRemote = remotePath.replace(/^\/+/, '');
  const cleanScope = scopeFolder.trim().replace(/^\/+|\/+$/g, '');
  return cleanScope ? `${cleanScope}/${cleanRemote}` : cleanRemote;
}

export function computeWorkspaceDiff(
  workspaceFiles: WorkspaceFile[],
  remoteFiles: Record<string, string>,
  scopeFolder: string
): GitHubFileChange[] {
  const localMap = mapLocalFilesForScope(workspaceFiles, scopeFolder);
  const changes: GitHubFileChange[] = [];

  for (const [remotePath, { localPath, content }] of localMap.entries()) {
    if (!(remotePath in remoteFiles)) {
      changes.push({
        localPath,
        remotePath,
        status: 'added',
        localContent: content,
        remoteContent: ''
      });
    } else {
      const rem = remoteFiles[remotePath];
      const same = isBinaryAssetPath(remotePath)
        ? content === rem
        : normalizeLineEndings(content) === normalizeLineEndings(rem);
      if (!same) {
        changes.push({
          localPath,
          remotePath,
          status: 'modified',
          localContent: content,
          remoteContent: rem
        });
      }
    }
  }

  for (const [remotePath, remContent] of Object.entries(remoteFiles)) {
    if (!localMap.has(remotePath)) {
      changes.push({
        localPath: remotePathToLocalPath(remotePath, scopeFolder),
        remotePath,
        status: 'deleted',
        localContent: '',
        remoteContent: remContent
      });
    }
  }

  const order: Record<GitChangeStatus, number> = { modified: 0, added: 1, deleted: 2 };
  changes.sort((a, b) => order[a.status] - order[b.status] || a.remotePath.localeCompare(b.remotePath));
  return changes;
}

/* ==================== ATOMIC MULTI-FILE COMMIT & PUSH ==================== */

export interface PushWorkspaceOptions {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  scopeFolder: string;
  message: string;
  changes: GitHubFileChange[];
  selectedRemotePaths: Set<string>;
  expectedParentSha: string | null;
  remoteFiles: Record<string, string>;
  forcePush?: boolean;
  lang?: 'vi' | 'en';
  onStatus?: (label: string) => void;
}

export interface PushWorkspaceResult {
  commitSha: string;
  shortSha: string;
  htmlUrl: string;
  pushedCount: number;
  nextRemoteFiles: Record<string, string>;
}

export async function pushWorkspaceToGitHub(opts: PushWorkspaceOptions): Promise<PushWorkspaceResult> {
  const {
    token,
    owner,
    repo,
    branch,
    message,
    changes,
    selectedRemotePaths,
    expectedParentSha,
    remoteFiles,
    forcePush = false,
    lang = 'vi',
    onStatus
  } = opts;

  const isEn = lang === 'en';
  const cleanMessage = message.trim();
  if (!cleanMessage) {
    throw new GitHubApiError(
      400,
      isEn ? 'Please enter a commit message.' : 'Vui lòng nhập nội dung Commit message.'
    );
  }

  const staged = changes.filter((c) => selectedRemotePaths.has(c.remotePath));
  if (staged.length === 0) {
    throw new GitHubApiError(
      400,
      isEn ? 'No files selected to commit.' : 'Chưa chọn tệp nào để commit.'
    );
  }

  const repoPath = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;

  // 1. Check current branch HEAD
  onStatus?.(isEn ? 'Checking remote branch...' : 'Đang kiểm tra nhánh trên GitHub...');
  let currentHeadSha: string | null = null;
  let baseTreeSha: string | null = null;

  try {
    const refData = await ghRequest<any>(token, `${repoPath}/git/ref/heads/${encodeURIComponent(branch)}`, {
      lang
    });
    currentHeadSha = refData?.object?.sha || null;
  } catch (err) {
    if (err instanceof GitHubApiError && (err.status === 404 || err.status === 409 || err.code === 'REPO_EMPTY')) {
      currentHeadSha = null;
    } else {
      throw err;
    }
  }

  // Warn if remote moved ahead since last fetch
  if (currentHeadSha && expectedParentSha && currentHeadSha !== expectedParentSha && !forcePush) {
    throw new GitHubApiError(
      409,
      isEn
        ? 'GitHub has newer commits than your last Fetch/Pull. Please Pull or Refresh first to avoid overwriting remote changes.'
        : 'Trên GitHub đã có commit mới hơn lần đồng bộ trước. Hãy bấm Pull hoặc Làm mới trước để tránh ghi đè code mới trên GitHub.',
      'REMOTE_AHEAD'
    );
  }

  // Handle brand-new empty repo by seeding the first non-deleted file via Contents API
  let remainingStaged = [...staged];
  const nextRemoteFiles: Record<string, string> = { ...remoteFiles };
  let effectiveBranch = branch;

  if (!currentHeadSha) {
    const firstWritable = remainingStaged.find((c) => c.status !== 'deleted');
    if (!firstWritable) {
      throw new GitHubApiError(
        400,
        isEn ? 'Cannot push only deletions to an empty repository.' : 'Repository đang trống, cần ít nhất 1 tệp để khởi tạo.'
      );
    }
    onStatus?.(isEn ? 'Initializing empty repository...' : 'Đang khởi tạo repository trống...');
    const seedPath = `${repoPath}/contents/${firstWritable.remotePath.split('/').map(encodeURIComponent).join('/')}`;
    const seedContent = contentToBase64Payload(firstWritable.remotePath, firstWritable.localContent);
    let seedRes: any;
    try {
      seedRes = await ghRequest<any>(token, seedPath, {
        method: 'PUT',
        lang,
        body: {
          message:
            remainingStaged.length === 1
              ? cleanMessage
              : `init: initialize ${branch} with ${firstWritable.remotePath}`,
          content: seedContent,
          branch
        }
      });
    } catch (seedErr) {
      // On completely empty repos, passing a branch ref that doesn't exist yet can return 404;
      // retry without branch so GitHub initializes the repo's default branch automatically.
      if (seedErr instanceof GitHubApiError && seedErr.status === 404) {
        seedRes = await ghRequest<any>(token, seedPath, {
          method: 'PUT',
          lang,
          body: {
            message:
              remainingStaged.length === 1
                ? cleanMessage
                : `init: initialize repository with ${firstWritable.remotePath}`,
            content: seedContent
          }
        });
        const createdBranches = await listGitHubBranches(token, owner, repo, lang);
        if (createdBranches.length > 0) {
          effectiveBranch = createdBranches[0].name;
        }
      } else {
        throw seedErr;
      }
    }

    currentHeadSha = seedRes?.commit?.sha || null;
    nextRemoteFiles[firstWritable.remotePath] = firstWritable.localContent;
    remainingStaged = remainingStaged.filter((c) => c.remotePath !== firstWritable.remotePath);

    if (remainingStaged.length === 0 && currentHeadSha) {
      saveRemoteBaseline(owner, repo, effectiveBranch, {
        commitSha: currentHeadSha,
        files: nextRemoteFiles,
        fetchedAt: Date.now()
      });
      return {
        commitSha: currentHeadSha,
        shortSha: currentHeadSha.slice(0, 7),
        htmlUrl: seedRes?.commit?.html_url || `https://github.com/${owner}/${repo}/commit/${currentHeadSha}`,
        pushedCount: 1,
        nextRemoteFiles
      };
    }
  }

  if (!currentHeadSha) {
    throw new GitHubApiError(500, isEn ? 'Could not resolve branch HEAD.' : 'Không xác định được HEAD của nhánh.');
  }

  const parentCommit = await ghRequest<any>(token, `${repoPath}/git/commits/${currentHeadSha}`, { lang });
  baseTreeSha = parentCommit?.tree?.sha || null;

  // 2. Upload blobs for Added / Modified files
  const toUpload = remainingStaged.filter((c) => c.status !== 'deleted');
  const treeItems: Array<{ path: string; mode: '100644'; type: 'blob'; sha: string | null }> = [];

  if (toUpload.length > 0) {
    let uploaded = 0;
    onStatus?.(
      isEn ? `Uploading files (0/${toUpload.length})...` : `Đang tải tệp lên (0/${toUpload.length})...`
    );

    const blobResults = await runPool(toUpload, 5, async (item) => {
      const b64 = contentToBase64Payload(item.remotePath, item.localContent);
      const blob = await ghRequest<{ sha: string }>(token, `${repoPath}/git/blobs`, {
        method: 'POST',
        lang,
        body: {
          content: b64,
          encoding: 'base64'
        }
      });
      uploaded++;
      onStatus?.(
        isEn
          ? `Uploading files (${uploaded}/${toUpload.length})...`
          : `Đang tải tệp lên (${uploaded}/${toUpload.length})...`
      );
      return { item, sha: blob.sha };
    });

    for (const { item, sha } of blobResults) {
      treeItems.push({
        path: item.remotePath,
        mode: '100644',
        type: 'blob',
        sha
      });
      nextRemoteFiles[item.remotePath] = item.localContent;
    }
  }

  // 3. Mark deleted files with sha: null
  for (const item of remainingStaged) {
    if (item.status === 'deleted') {
      treeItems.push({
        path: item.remotePath,
        mode: '100644',
        type: 'blob',
        sha: null
      });
      delete nextRemoteFiles[item.remotePath];
    }
  }

  // 4. Create new Git Tree
  onStatus?.(isEn ? 'Creating Git tree...' : 'Đang tạo Git tree...');
  const newTree = await ghRequest<{ sha: string }>(token, `${repoPath}/git/trees`, {
    method: 'POST',
    lang,
    body: {
      ...(baseTreeSha ? { base_tree: baseTreeSha } : {}),
      tree: treeItems
    }
  });

  // 5. Create new Commit
  onStatus?.(isEn ? 'Creating commit...' : 'Đang tạo commit...');
  const newCommit = await ghRequest<{ sha: string; html_url?: string }>(token, `${repoPath}/git/commits`, {
    method: 'POST',
    lang,
    body: {
      message: cleanMessage,
      tree: newTree.sha,
      parents: [currentHeadSha]
    }
  });

  // 6. Fast-forward branch ref
  onStatus?.(isEn ? `Pushing to ${effectiveBranch}...` : `Đang đẩy lên nhánh ${effectiveBranch}...`);
  await ghRequest(token, `${repoPath}/git/refs/heads/${encodeURIComponent(effectiveBranch)}`, {
    method: 'PATCH',
    lang,
    body: {
      sha: newCommit.sha,
      force: forcePush
    }
  });

  saveRemoteBaseline(owner, repo, effectiveBranch, {
    commitSha: newCommit.sha,
    files: nextRemoteFiles,
    fetchedAt: Date.now()
  });

  return {
    commitSha: newCommit.sha,
    shortSha: newCommit.sha.slice(0, 7),
    htmlUrl: newCommit.html_url || `https://github.com/${owner}/${repo}/commit/${newCommit.sha}`,
    pushedCount: staged.length,
    nextRemoteFiles
  };
}

/* ==================== SMART / AI COMMIT MESSAGE GENERATOR ==================== */

export async function generateCommitMessageFromDiff(
  stagedChanges: GitHubFileChange[],
  aiSettings?: AiSettings,
  lang: 'vi' | 'en' = 'vi'
): Promise<string> {
  if (stagedChanges.length === 0) return '';

  // Deterministic clean fallback if no Gemini key
  const buildFallback = () => {
    const added = stagedChanges.filter((c) => c.status === 'added');
    const modified = stagedChanges.filter((c) => c.status === 'modified');
    const deleted = stagedChanges.filter((c) => c.status === 'deleted');
    const names = stagedChanges
      .slice(0, 3)
      .map((c) => c.remotePath.split('/').pop() || c.remotePath)
      .join(', ');
    const more = stagedChanges.length > 3 ? ` +${stagedChanges.length - 3}` : '';

    if (added.length > 0 && modified.length === 0 && deleted.length === 0) {
      return `feat: add ${names}${more}`;
    }
    if (deleted.length > 0 && added.length === 0 && modified.length === 0) {
      return `chore: remove ${names}${more}`;
    }
    return `chore: update ${names}${more}`;
  };

  if (!aiSettings?.apiKey?.trim()) {
    return buildFallback();
  }

  try {
    const summaryLines = stagedChanges.slice(0, 12).map((c) => {
      const preview =
        c.status === 'deleted'
          ? ''
          : `\n  snippet: ${c.localContent.slice(0, 260).replace(/\s+/g, ' ')}`;
      return `- [${c.status.toUpperCase()}] ${c.remotePath}${preview}`;
    });

    const prompt =
      lang === 'en'
        ? `Write ONE concise Conventional Commit message (max 68 chars, no quotes, no backticks, no explanation) summarizing these changes:\n${summaryLines.join('\n')}`
        : `Viết DUY NHẤT 1 dòng Conventional Commit ngắn gọn (tối đa 68 ký tự, tiếng Anh hoặc tiếng Việt tự nhiên, không dấu ngoặc kép, không giải thích thêm) cho các thay đổi sau:\n${summaryLines.join('\n')}`;

    const res = await streamGeminiInteraction({
      apiKey: aiSettings.apiKey,
      modelId: resolveEffectiveModelId(aiSettings),
      input: prompt,
      systemInstruction:
        'Return ONLY a single-line git commit message (e.g. "feat: add dijkstra algorithm"). No markdown, no quotes, no commentary.',
      thinkingLevel: 'minimal'
    });

    const cleaned = res.text
      .replace(/^["'`]+|["'`]+$/g, '')
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean);

    return cleaned ? cleaned.slice(0, 80) : buildFallback();
  } catch {
    return buildFallback();
  }
}

/* ==================== PULL REQUESTS (TEAM WORKFLOW) ==================== */

function mapPullRequest(pr: any): GitHubPullRequest {
  return {
    number: Number(pr.number || 0),
    title: String(pr.title || ''),
    body: String(pr.body || ''),
    state: pr.state === 'closed' ? 'closed' : 'open',
    draft: Boolean(pr.draft),
    headRef: String(pr.head?.ref || ''),
    baseRef: String(pr.base?.ref || ''),
    authorLogin: String(pr.user?.login || 'unknown'),
    authorAvatar: String(pr.user?.avatar_url || ''),
    htmlUrl: String(pr.html_url || ''),
    updatedAt: String(pr.updated_at || pr.created_at || ''),
    mergedAt: pr.merged_at ? String(pr.merged_at) : null
  };
}

export async function listGitHubPullRequests(
  token: string,
  owner: string,
  repo: string,
  state: 'open' | 'closed' | 'all' = 'open',
  lang: 'vi' | 'en' = 'vi'
): Promise<GitHubPullRequest[]> {
  try {
    const data = await ghRequest<any[]>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls?state=${state}&sort=updated&direction=desc&per_page=20`,
      { lang }
    );
    return (Array.isArray(data) ? data : []).map(mapPullRequest);
  } catch (err) {
    if (
      err instanceof GitHubApiError &&
      (err.code === 'REPO_EMPTY' || err.status === 409 || err.status === 404)
    ) {
      return [];
    }
    throw err;
  }
}

export async function createGitHubPullRequest(
  token: string,
  owner: string,
  repo: string,
  payload: {
    title: string;
    body?: string;
    head: string;
    base: string;
    draft?: boolean;
  },
  lang: 'vi' | 'en' = 'vi'
): Promise<GitHubPullRequest> {
  const isEn = lang === 'en';
  const cleanTitle = payload.title.trim();
  if (!cleanTitle) {
    throw new GitHubApiError(
      400,
      isEn ? 'Please enter a Pull Request title.' : 'Vui lòng nhập tiêu đề Pull Request.'
    );
  }
  if (!payload.head || !payload.base || payload.head === payload.base) {
    throw new GitHubApiError(
      400,
      isEn
        ? 'Source and target branches must be different.'
        : 'Nhánh nguồn và nhánh đích phải khác nhau.'
    );
  }

  try {
    const pr = await ghRequest<any>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls`,
      {
        method: 'POST',
        lang,
        body: {
          title: cleanTitle,
          body: (payload.body || '').trim(),
          head: payload.head,
          base: payload.base,
          draft: Boolean(payload.draft)
        }
      }
    );
    return mapPullRequest(pr);
  } catch (err) {
    if (err instanceof GitHubApiError && err.status === 422) {
      if (/no commits between/i.test(err.message)) {
        throw new GitHubApiError(
          422,
          isEn
            ? `No new commits between ${payload.base} and ${payload.head}. Push your changes first.`
            : `Chưa có commit mới nào trên nhánh ${payload.head} so với ${payload.base}. Hãy Push trước khi tạo PR.`
        );
      }
      if (/already exists/i.test(err.message)) {
        throw new GitHubApiError(
          422,
          isEn
            ? `A Pull Request already exists for ${payload.head} → ${payload.base}.`
            : `Đã tồn tại một Pull Request đang mở cho ${payload.head} → ${payload.base}.`
        );
      }
    }
    throw err;
  }
}

export async function mergeGitHubPullRequest(
  token: string,
  owner: string,
  repo: string,
  pullNumber: number,
  mergeMethod: GitHubMergeMethod = 'squash',
  lang: 'vi' | 'en' = 'vi'
): Promise<{ sha: string; message: string }> {
  const isEn = lang === 'en';
  try {
    const res = await ghRequest<any>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${pullNumber}/merge`,
      {
        method: 'PUT',
        lang,
        body: {
          merge_method: mergeMethod
        }
      }
    );
    return {
      sha: String(res?.sha || ''),
      message: String(res?.message || '')
    };
  } catch (err) {
    if (err instanceof GitHubApiError && (err.status === 405 || err.status === 409)) {
      throw new GitHubApiError(
        err.status,
        isEn
          ? `PR #${pullNumber} cannot be merged automatically (merge conflict or branch rule). Open it on GitHub.com to resolve.`
          : `PR #${pullNumber} đang có xung đột code (conflict) hoặc chưa đủ điều kiện gộp. Hãy mở trên GitHub.com để xử lý.`,
        'MERGE_CONFLICT'
      );
    }
    throw err;
  }
}

export async function generatePrSummaryFromCommits(
  headBranch: string,
  baseBranch: string,
  commits: GitHubCommitSummary[],
  aiSettings?: AiSettings,
  lang: 'vi' | 'en' = 'vi'
): Promise<{ title: string; body: string }> {
  const isEn = lang === 'en';
  const cleanHead = headBranch.replace(/[-_/]+/g, ' ').trim();
  const fallbackTitle =
    commits[0]?.message?.slice(0, 72) ||
    (isEn ? `Merge ${headBranch} into ${baseBranch}` : `Gộp nhánh ${headBranch} vào ${baseBranch}`);
  const fallbackBody =
    commits.length > 0
      ? (isEn ? '### Summary\n' : '### Tóm tắt thay đổi\n') +
        commits
          .slice(0, 6)
          .map((c) => `- ${c.message} (\`${c.shortSha}\`)`)
          .join('\n')
      : isEn
        ? `Changes from \`${cleanHead}\` targeting \`${baseBranch}\`.`
        : `Các thay đổi từ nhánh \`${headBranch}\` gộp vào \`${baseBranch}\`.`;

  if (!aiSettings?.apiKey?.trim() || commits.length === 0) {
    return { title: fallbackTitle, body: fallbackBody };
  }

  try {
    const commitLines = commits
      .slice(0, 10)
      .map((c) => `- ${c.shortSha}: ${c.message}`)
      .join('\n');

    const prompt = isEn
      ? `Generate a Pull Request title and concise 2-4 bullet description for merging "${headBranch}" into "${baseBranch}" based on these commits:\n${commitLines}\n\nFormat strictly as:\nTITLE: <one-line title>\nBODY:\n- <bullet 1>\n- <bullet 2>`
      : `Tạo tiêu đề Pull Request ngắn gọn và 2-4 gạch đầu dòng mô tả việc gộp nhánh "${headBranch}" vào "${baseBranch}" dựa trên các commit sau:\n${commitLines}\n\nTrả về đúng định dạng:\nTITLE: <tiêu đề 1 dòng>\nBODY:\n- <ý 1>\n- <ý 2>`;

    const res = await streamGeminiInteraction({
      apiKey: aiSettings.apiKey,
      modelId: resolveEffectiveModelId(aiSettings),
      input: prompt,
      systemInstruction:
        'Output ONLY TITLE: and BODY: sections cleanly with no extra commentary or code fences.',
      thinkingLevel: 'minimal'
    });

    const titleMatch = res.text.match(/TITLE:\s*(.+)/i);
    const bodyMatch = res.text.match(/BODY:\s*([\s\S]+)/i);
    const title = titleMatch?.[1]?.trim().replace(/^["'`]+|["'`]+$/g, '') || fallbackTitle;
    const body = bodyMatch?.[1]?.trim() || fallbackBody;
    return { title: title.slice(0, 90), body };
  } catch {
    return { title: fallbackTitle, body: fallbackBody };
  }
}

/* ==================== GITHUB PAGES 1-CLICK DEPLOY ==================== */

export interface GitHubPagesInfo {
  enabled: boolean;
  htmlUrl: string;
  status: 'built' | 'building' | 'errored' | null;
  branch: string;
  path: string;
}

export async function getGitHubPagesStatus(
  token: string,
  owner: string,
  repo: string,
  lang: 'vi' | 'en' = 'vi'
): Promise<GitHubPagesInfo> {
  try {
    const data = await ghRequest<any>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`,
      { lang }
    );
    return {
      enabled: true,
      htmlUrl: String(data?.html_url || `https://${owner}.github.io/${repo}/`),
      status:
        data?.status === 'built' || data?.status === 'building' || data?.status === 'errored'
          ? data.status
          : 'building',
      branch: String(data?.source?.branch || ''),
      path: String(data?.source?.path || '/')
    };
  } catch (err) {
    if (err instanceof GitHubApiError && (err.status === 404 || err.status === 403)) {
      return { enabled: false, htmlUrl: '', status: null, branch: '', path: '/' };
    }
    throw err;
  }
}

export async function enableGitHubPages(
  token: string,
  owner: string,
  repo: string,
  branch: string,
  lang: 'vi' | 'en' = 'vi'
): Promise<GitHubPagesInfo> {
  const isEn = lang === 'en';
  const endpoint = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pages`;
  try {
    const data = await ghRequest<any>(token, endpoint, {
      method: 'POST',
      lang,
      body: {
        source: {
          branch: branch || 'main',
          path: '/'
        }
      }
    });
    return {
      enabled: true,
      htmlUrl: String(data?.html_url || `https://${owner}.github.io/${repo}/`),
      status: data?.status === 'built' ? 'built' : 'building',
      branch: String(data?.source?.branch || branch || 'main'),
      path: String(data?.source?.path || '/')
    };
  } catch (err) {
    if (err instanceof GitHubApiError) {
      if (err.status === 409) {
        // Pages already enabled — update source branch and return fresh status
        try {
          await ghRequest(token, endpoint, {
            method: 'PUT',
            lang,
            body: {
              source: {
                branch: branch || 'main',
                path: '/'
              }
            }
          });
        } catch {
          // ignore if identical
        }
        return getGitHubPagesStatus(token, owner, repo, lang);
      }
      if (err.status === 422 || err.status === 403) {
        throw new GitHubApiError(
          err.status,
          isEn
            ? 'GitHub Pages requires a Public repository on the Free plan (or GitHub Pro for Private repos). Switch this repo to Public or create a Public repo, then click Deploy Pages.'
            : 'GitHub Pages (gói miễn phí) yêu cầu repository ở chế độ Public. Hãy chuyển repo sang Public hoặc tạo 1 repo Public rồi bấm Đăng GitHub Pages.'
        );
      }
    }
    throw err;
  }
}
