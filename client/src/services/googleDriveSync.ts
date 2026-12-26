/**
 * Client-side Google Drive API v3 + Google Identity Services (GIS) OAuth2 integration.
 * Zero server required, lazy-loads GIS script only when signing in (0 KB startup overhead).
 * Features:
 *  - `drive.file` for app-managed folders (CodeWithYou-IDE/) + optional `drive.readonly` for full 5TB Drive
 *  - Default OAuth Client ID via `VITE_GOOGLE_CLIENT_ID` (overridable in UI)
 *  - `login_hint` fast reconnect + typed `DriveAuthError`
 *  - Automatic Resumable Upload (4 MB chunks) for files > 4.5 MB + streaming progress & `AbortSignal`
 *  - Pagination (`nextPageToken`), My Drive / Shared with me / Starred views
 *  - Native Google Docs / Slides -> PDF and Google Sheets -> CSV export
 *  - Safe Trash (`trashed: true`) instead of irreversible deletion
 */

import {
  isNativeIpadBridgeAvailable,
  startNativeWebAuthSession
} from '../utils/nativeIpadBridge';

const GDRIVE_CONFIG_KEY = 'codeide_gdrive_config_v1';
const GDRIVE_SESSION_KEY = 'codeide_gdrive_session_v1';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER_MIME = 'application/vnd.google-apps.folder';

export const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
export const GOOGLE_SLIDES_MIME = 'application/vnd.google-apps.presentation';
export const GOOGLE_SHEETS_MIME = 'application/vnd.google-apps.spreadsheet';

/** Multipart upload limit in Drive API v3 is 5 MB; switch to Resumable above 4.5 MB */
const RESUMABLE_THRESHOLD_BYTES = Math.floor(4.5 * 1024 * 1024);
/** Drive resumable upload requires chunk sizes to be exact multiples of 256 KiB */
const RESUMABLE_CHUNK_BYTES = 4 * 1024 * 1024;

export function getEnvGoogleClientId(): string {
  try {
    const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return typeof env?.VITE_GOOGLE_CLIENT_ID === 'string' ? env.VITE_GOOGLE_CLIENT_ID.trim() : '';
  } catch {
    return '';
  }
}

export class DriveAuthError extends Error {
  readonly isAuthError = true;
  constructor(message = 'Phiên đăng nhập Google Drive đã hết hạn (401).') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export function isDriveAuthError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DriveAuthError) return true;
  if (typeof err === 'object' && 'isAuthError' in err && (err as { isAuthError?: boolean }).isAuthError) {
    return true;
  }
  const msg = err instanceof Error ? err.message : String(err);
  return /\b401\b/.test(msg);
}

export function isAbortError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof DOMException && err.name === 'AbortError') return true;
  if (err instanceof Error && err.name === 'AbortError') return true;
  return false;
}

export interface DriveRecentPdf {
  id: string;
  name: string;
  size?: number;
  modifiedTime?: string;
  mimeType?: string;
  openedAt: number;
}

export interface GoogleDriveConfig {
  clientId: string;
  /** When true, adds `drive.readonly` so user can browse/read existing PDFs, datasets & images on 5TB Drive */
  readWholeDrive: boolean;
  /** Automatically save a safety backup before restoring an older backup */
  autoSafetyBackup: boolean;
  /** Keep only the newest N non-starred backups (0 = unlimited) */
  maxBackupsToKeep?: number;
  userEmail?: string;
  userName?: string;
  userPhoto?: string;
  quotaUsedBytes?: number;
  quotaLimitBytes?: number;
  lastBackupAt?: number;
  recentPdfs?: DriveRecentPdf[];
}

export interface GoogleDriveSession {
  accessToken: string;
  expiresAt: number;
  scope: string;
}

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: number;
  modifiedTime?: string;
  thumbnailLink?: string;
  webViewLink?: string;
  parents?: string[];
  starred?: boolean;
  shared?: boolean;
}

export interface AppDriveFolderTree {
  rootId: string;
  backupsId: string;
  datasetsId: string;
  wallpapersId: string;
  snapshotsId: string;
  projectsId: string;
  quickDropId: string;
}

export type DriveProgressCallback = (
  loaded: number,
  total: number | undefined,
  percent: number | undefined
) => void;

export interface DriveWorkspaceExportInfo {
  exportMime: string;
  ext: string;
  kind: 'pdf' | 'csv';
  label: string;
}

export function getGoogleWorkspaceExportInfo(mimeType: string): DriveWorkspaceExportInfo | null {
  if (mimeType === GOOGLE_SLIDES_MIME) {
    return { exportMime: 'application/pdf', ext: '.pdf', kind: 'pdf', label: 'Google Slides' };
  }
  if (mimeType === GOOGLE_DOC_MIME) {
    return { exportMime: 'application/pdf', ext: '.pdf', kind: 'pdf', label: 'Google Docs' };
  }
  if (mimeType === GOOGLE_SHEETS_MIME) {
    return { exportMime: 'text/csv', ext: '.csv', kind: 'csv', label: 'Google Sheets' };
  }
  return null;
}

function defaultConfig(): GoogleDriveConfig {
  return {
    clientId: getEnvGoogleClientId(),
    readWholeDrive: true,
    autoSafetyBackup: true,
    maxBackupsToKeep: 0,
    recentPdfs: []
  };
}

export function loadGoogleDriveConfig(): GoogleDriveConfig {
  const base = defaultConfig();
  try {
    const raw = localStorage.getItem(GDRIVE_CONFIG_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<GoogleDriveConfig>;
    const savedId = typeof parsed.clientId === 'string' ? parsed.clientId.trim() : '';
    return {
      ...base,
      ...parsed,
      clientId: savedId || base.clientId,
      readWholeDrive: parsed.readWholeDrive !== false,
      autoSafetyBackup: parsed.autoSafetyBackup !== false,
      maxBackupsToKeep:
        typeof parsed.maxBackupsToKeep === 'number' && parsed.maxBackupsToKeep > 0
          ? Math.min(200, Math.floor(parsed.maxBackupsToKeep))
          : 0,
      recentPdfs: Array.isArray(parsed.recentPdfs) ? parsed.recentPdfs.slice(0, 12) : []
    };
  } catch {
    return base;
  }
}

export function saveGoogleDriveConfig(patch: Partial<GoogleDriveConfig>): GoogleDriveConfig {
  const next: GoogleDriveConfig = { ...loadGoogleDriveConfig(), ...patch };
  try {
    localStorage.setItem(GDRIVE_CONFIG_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function addRecentDrivePdf(item: Omit<DriveRecentPdf, 'openedAt'>): GoogleDriveConfig {
  const cfg = loadGoogleDriveConfig();
  const list = (cfg.recentPdfs || []).filter((p) => p.id !== item.id);
  list.unshift({ ...item, openedAt: Date.now() });
  return saveGoogleDriveConfig({ recentPdfs: list.slice(0, 12) });
}

export function loadGoogleDriveSession(): GoogleDriveSession | null {
  try {
    const raw = sessionStorage.getItem(GDRIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as GoogleDriveSession;
    if (!parsed?.accessToken || !parsed?.expiresAt) return null;
    // Consider expired 60s before actual expiry
    if (Date.now() > parsed.expiresAt - 60_000) {
      sessionStorage.removeItem(GDRIVE_SESSION_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveGoogleDriveSession(session: GoogleDriveSession | null): void {
  try {
    if (!session) {
      sessionStorage.removeItem(GDRIVE_SESSION_KEY);
    } else {
      sessionStorage.setItem(GDRIVE_SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore
  }
}

let gisScriptPromise: Promise<void> | null = null;

function loadGoogleIdentityScript(): Promise<void> {
  if (gisScriptPromise) return gisScriptPromise;
  gisScriptPromise = new Promise<void>((resolve, reject) => {
    const win = window as unknown as { google?: { accounts?: { oauth2?: unknown } } };
    if (win.google?.accounts?.oauth2) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>('script[data-lc-gis="1"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisScriptPromise = null;
          reject(new Error('Không thể tải Google Identity Services (kiểm tra kết nối mạng).'));
        },
        { once: true }
      );
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.dataset.lcGis = '1';
    script.onload = () => resolve();
    script.onerror = () => {
      gisScriptPromise = null;
      reject(new Error('Không thể tải Google Identity Services từ accounts.google.com.'));
    };
    document.head.appendChild(script);
  });
  return gisScriptPromise;
}

export async function fetchDriveAccountAbout(accessToken: string): Promise<{
  email?: string;
  name?: string;
  photo?: string;
  quotaUsedBytes?: number;
  quotaLimitBytes?: number;
}> {
  const res = await fetch(
    `${DRIVE_API_BASE}/about?fields=user(displayName,emailAddress,photoLink),storageQuota(limit,usage)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` }
    }
  );
  if (res.status === 401) {
    invalidateSession();
    throw new DriveAuthError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Google Drive API lỗi HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`);
  }
  const data = await res.json();
  return {
    email: data.user?.emailAddress,
    name: data.user?.displayName,
    photo: data.user?.photoLink,
    quotaUsedBytes: data.storageQuota?.usage ? Number(data.storageQuota.usage) : undefined,
    quotaLimitBytes: data.storageQuota?.limit ? Number(data.storageQuota.limit) : undefined
  };
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function createPkceVerifierAndChallenge(): Promise<{ verifier: string; challenge: string }> {
  const rand = new Uint8Array(32);
  crypto.getRandomValues(rand);
  const verifier = base64UrlEncode(rand);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64UrlEncode(new Uint8Array(digest));
  return { verifier, challenge };
}

async function signInWithNativeAppleWebAuth(
  cleanId: string,
  scope: string,
  forcePrompt: boolean,
  loginHint?: string
): Promise<{ accessToken: string; expiresIn: number; scope: string }> {
  const isGoogleClientId = cleanId.endsWith('.apps.googleusercontent.com');
  const reversedScheme = isGoogleClientId
    ? `com.googleusercontent.apps.${cleanId.slice(0, -'.apps.googleusercontent.com'.length)}`
    : 'com.localcode.ide';
  const redirectUri = `${reversedScheme}:/oauth2redirect`;

  const { verifier, challenge } = await createPkceVerifierAndChallenge();
  const stateBytes = new Uint8Array(12);
  crypto.getRandomValues(stateBytes);
  const state = base64UrlEncode(stateBytes);

  const authParams = new URLSearchParams({
    client_id: cleanId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state,
    ...(forcePrompt ? { prompt: 'consent select_account' } : {}),
    ...(loginHint && !forcePrompt ? { login_hint: loginHint } : {})
  });

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${authParams.toString()}`;
  const res = await startNativeWebAuthSession({
    url: authUrl,
    callbackScheme: reversedScheme,
    preferEphemeral: false
  });

  if (!res || res.cancelled || !res.callbackUrl) {
    throw new Error('Bạn đã đóng cửa sổ đăng nhập Google.');
  }

  const parsedUrl = new URL(res.callbackUrl);
  const queryParams = parsedUrl.searchParams;
  const hashParams = new URLSearchParams(parsedUrl.hash.replace(/^#/, ''));

  const oauthErr = queryParams.get('error') || hashParams.get('error');
  if (oauthErr) {
    throw new Error(
      queryParams.get('error_description') ||
        hashParams.get('error_description') ||
        `Google OAuth trả về lỗi: ${oauthErr}`
    );
  }

  // Direct implicit token fallback if ever returned in hash
  const hashToken = hashParams.get('access_token');
  if (hashToken) {
    return {
      accessToken: hashToken,
      expiresIn: Number(hashParams.get('expires_in')) || 3500,
      scope: hashParams.get('scope') || scope
    };
  }

  const code = queryParams.get('code');
  const returnedState = queryParams.get('state');
  if (!code || (returnedState && returnedState !== state)) {
    throw new Error('Không nhận được mã xác thực hợp lệ từ Google OAuth.');
  }

  // Exchange PKCE code for access token directly with Google OAuth2 token endpoint (no client_secret needed for iOS Client IDs)
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: cleanId,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri
    }).toString()
  });

  const tokenData = await tokenRes.json().catch(() => ({}));
  if (!tokenRes.ok || !tokenData?.access_token) {
    throw new Error(
      tokenData?.error_description ||
        tokenData?.error ||
        'Không đổi được Access Token — trên iOS/iPadOS hãy dùng OAuth Client ID loại iOS.'
    );
  }

  return {
    accessToken: String(tokenData.access_token),
    expiresIn: Number(tokenData.expires_in) || 3500,
    scope: typeof tokenData.scope === 'string' ? tokenData.scope : scope
  };
}

export async function signInWithGoogleDrive(
  clientId: string,
  readWholeDrive: boolean,
  forcePrompt = false,
  loginHint?: string
): Promise<{ session: GoogleDriveSession; config: GoogleDriveConfig }> {
  const cleanId = clientId.trim() || getEnvGoogleClientId();
  if (!cleanId) {
    throw new Error('Hãy nhập Google OAuth Client ID trước khi đăng nhập.');
  }

  const scope = readWholeDrive
    ? 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.readonly'
    : 'https://www.googleapis.com/auth/drive.file';

  const cleanHint = loginHint?.trim() || undefined;
  let tokenResp: { accessToken: string; expiresIn: number; scope: string };

  if (isNativeIpadBridgeAvailable()) {
    tokenResp = await signInWithNativeAppleWebAuth(cleanId, scope, forcePrompt, cleanHint);
  } else {
    await loadGoogleIdentityScript();

    const win = window as unknown as {
      google?: {
        accounts?: {
          oauth2?: {
            initTokenClient: (cfg: {
              client_id: string;
              scope: string;
              hint?: string;
              callback: (resp: {
                access_token?: string;
                expires_in?: number;
                scope?: string;
                error?: string;
                error_description?: string;
              }) => void;
              error_callback?: (err: { type?: string; message?: string }) => void;
            }) => { requestAccessToken: (opts?: { prompt?: string; hint?: string }) => void };
          };
        };
      };
    };

    if (!win.google?.accounts?.oauth2?.initTokenClient) {
      throw new Error('Google Identity Services chưa sẵn sàng trên trình duyệt này.');
    }

    tokenResp = await new Promise<{ accessToken: string; expiresIn: number; scope: string }>(
      (resolve, reject) => {
        let settled = false;
        const tokenClient = win.google!.accounts!.oauth2!.initTokenClient({
          client_id: cleanId,
          scope,
          ...(cleanHint && !forcePrompt ? { hint: cleanHint } : {}),
          callback: (resp) => {
            if (settled) return;
            settled = true;
            if (resp.error || !resp.access_token) {
              reject(new Error(resp.error_description || resp.error || 'Đăng nhập Google thất bại hoặc bị hủy.'));
              return;
            }
            resolve({
              accessToken: resp.access_token,
              expiresIn: Number(resp.expires_in) || 3500,
              scope: resp.scope || scope
            });
          },
          error_callback: (err) => {
            if (settled) return;
            settled = true;
            if (err?.type === 'popup_closed') {
              reject(new Error('Bạn đã đóng cửa sổ đăng nhập Google.'));
            } else if (err?.type === 'popup_failed_to_open') {
              reject(
                new Error('Trình duyệt đã chặn cửa sổ popup đăng nhập Google — hãy cho phép Pop-up rồi thử lại.')
              );
            } else {
              reject(new Error(err?.message || 'Lỗi xác thực Google OAuth2.'));
            }
          }
        });

        tokenClient.requestAccessToken({
          prompt: forcePrompt ? 'consent select_account' : '',
          ...(cleanHint && !forcePrompt ? { hint: cleanHint } : {})
        });
      }
    );
  }

  const session: GoogleDriveSession = {
    accessToken: tokenResp.accessToken,
    expiresAt: Date.now() + tokenResp.expiresIn * 1000,
    scope: tokenResp.scope
  };
  saveGoogleDriveSession(session);
  cachedFolderTree = null;
  inFlightFolderTree = null;

  let about: Awaited<ReturnType<typeof fetchDriveAccountAbout>> = {};
  try {
    about = await fetchDriveAccountAbout(session.accessToken);
  } catch {
    // Allow session even if about metadata fails
  }

  const config = saveGoogleDriveConfig({
    clientId: cleanId,
    readWholeDrive,
    userEmail: about.email,
    userName: about.name,
    userPhoto: about.photo,
    quotaUsedBytes: about.quotaUsedBytes,
    quotaLimitBytes: about.quotaLimitBytes
  });

  return { session, config };
}

export function signOutGoogleDrive(): void {
  const existing = loadGoogleDriveSession();
  invalidateSession();
  if (existing?.accessToken) {
    try {
      const win = window as unknown as {
        google?: { accounts?: { oauth2?: { revoke: (tok: string, cb?: () => void) => void } } };
      };
      win.google?.accounts?.oauth2?.revoke(existing.accessToken, () => {});
    } catch {
      // ignore
    }
  }
}

/* ==================== DRIVE FOLDER TREE & CRUD ==================== */

let cachedFolderTree: { tokenPrefix: string; tree: AppDriveFolderTree } | null = null;
let inFlightFolderTree: Promise<AppDriveFolderTree> | null = null;

function invalidateSession(): void {
  saveGoogleDriveSession(null);
  cachedFolderTree = null;
  inFlightFolderTree = null;
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function mapDriveFile(f: Record<string, unknown>): DriveFileItem {
  return {
    id: String(f.id || ''),
    name: String(f.name || ''),
    mimeType: String(f.mimeType || 'application/octet-stream'),
    size: f.size !== undefined ? Number(f.size) : undefined,
    modifiedTime: typeof f.modifiedTime === 'string' ? f.modifiedTime : undefined,
    thumbnailLink: typeof f.thumbnailLink === 'string' ? f.thumbnailLink : undefined,
    webViewLink: typeof f.webViewLink === 'string' ? f.webViewLink : undefined,
    parents: Array.isArray(f.parents) ? (f.parents as string[]) : undefined,
    starred: Boolean(f.starred),
    shared: Boolean(f.shared)
  };
}

async function driveJsonFetch<T>(accessToken: string, url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {})
    }
  });
  if (res.status === 401) {
    invalidateSession();
    throw new DriveAuthError();
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Google Drive lỗi HTTP ${res.status}${txt ? `: ${txt.slice(0, 160)}` : ''}`);
  }
  if (res.status === 204) return {} as T;
  return (await res.json()) as T;
}

async function findOrCreateFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<string> {
  const escapedName = escapeDriveQuery(name);
  const parentClause = parentId ? ` and '${escapeDriveQuery(parentId)}' in parents` : ` and 'root' in parents`;
  const q = `mimeType='${FOLDER_MIME}' and name='${escapedName}' and trashed=false${parentClause}`;
  const url = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=5&spaces=drive`;
  const list = await driveJsonFetch<{ files?: Array<{ id: string }> }>(accessToken, url);
  if (list.files && list.files.length > 0) {
    return list.files[0].id;
  }

  const created = await driveJsonFetch<{ id: string }>(accessToken, `${DRIVE_API_BASE}/files?fields=id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name,
      mimeType: FOLDER_MIME,
      ...(parentId ? { parents: [parentId] } : {})
    })
  });
  return created.id;
}

export async function ensureAppDriveFolders(accessToken: string): Promise<AppDriveFolderTree> {
  const prefix = accessToken.slice(0, 20);
  if (cachedFolderTree && cachedFolderTree.tokenPrefix === prefix) {
    return cachedFolderTree.tree;
  }
  if (inFlightFolderTree) {
    return inFlightFolderTree;
  }
  inFlightFolderTree = (async () => {
    try {
      const rootId = await findOrCreateFolder(accessToken, 'CodeWithYou-IDE');
      const [backupsId, datasetsId, wallpapersId, snapshotsId, projectsId, quickDropId] =
        await Promise.all([
          findOrCreateFolder(accessToken, 'Backups', rootId),
          findOrCreateFolder(accessToken, 'Datasets', rootId),
          findOrCreateFolder(accessToken, 'Wallpapers', rootId),
          findOrCreateFolder(accessToken, 'Snapshots', rootId),
          findOrCreateFolder(accessToken, 'Projects', rootId),
          findOrCreateFolder(accessToken, 'QuickDrop', rootId)
        ]);
      const tree: AppDriveFolderTree = {
        rootId,
        backupsId,
        datasetsId,
        wallpapersId,
        snapshotsId,
        projectsId,
        quickDropId
      };
      cachedFolderTree = { tokenPrefix: prefix, tree };
      return tree;
    } finally {
      inFlightFolderTree = null;
    }
  })();
  return inFlightFolderTree;
}

export async function findDriveFileByNameInFolder(
  accessToken: string,
  name: string,
  parentId: string
): Promise<DriveFileItem | null> {
  const q = `name='${escapeDriveQuery(name)}' and '${escapeDriveQuery(parentId)}' in parents and trashed=false`;
  const url = `${DRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent('files(id,name,mimeType,size,modifiedTime)')}&pageSize=1&spaces=drive`;
  const data = await driveJsonFetch<{ files?: Array<Record<string, unknown>> }>(accessToken, url);
  return data.files && data.files.length > 0 ? mapDriveFile(data.files[0]) : null;
}

export type DriveFileCategory = 'all' | 'pdf' | 'dataset' | 'image' | 'code';
export type DriveBrowseSource = 'my-drive' | 'shared' | 'starred';

export interface ListDriveFilesResult {
  files: DriveFileItem[];
  nextPageToken?: string;
}

export async function listDriveFiles(
  accessToken: string,
  opts: {
    folderId?: string;
    source?: DriveBrowseSource;
    searchQuery?: string;
    category?: DriveFileCategory;
    pageSize?: number;
    pageToken?: string;
    signal?: AbortSignal;
  } = {}
): Promise<ListDriveFilesResult> {
  const clauses: string[] = ['trashed = false'];
  const qText = opts.searchQuery?.trim();
  const cat = opts.category || 'all';
  const source = opts.source || 'my-drive';

  if (source === 'shared') {
    if (opts.folderId && opts.folderId !== 'root') {
      clauses.push(`'${escapeDriveQuery(opts.folderId)}' in parents`);
    } else {
      clauses.push('sharedWithMe = true');
    }
  } else if (source === 'starred') {
    if (opts.folderId && opts.folderId !== 'root') {
      clauses.push(`'${escapeDriveQuery(opts.folderId)}' in parents`);
    } else {
      clauses.push('starred = true');
    }
  } else if (!qText) {
    if (opts.folderId && (cat === 'all' || opts.folderId !== 'root')) {
      clauses.push(`'${escapeDriveQuery(opts.folderId)}' in parents`);
    }
  }

  if (qText) {
    clauses.push(`name contains '${escapeDriveQuery(qText)}'`);
  }

  if (cat === 'pdf') {
    clauses.push(
      `(mimeType = 'application/pdf' or mimeType = '${GOOGLE_SLIDES_MIME}' or mimeType = '${GOOGLE_DOC_MIME}')`
    );
  } else if (cat === 'image') {
    clauses.push(`mimeType contains 'image/'`);
  } else if (cat === 'dataset') {
    clauses.push(
      `(mimeType = '${GOOGLE_SHEETS_MIME}' or name contains '.sqlite' or name contains '.db' or name contains '.csv' or name contains '.json' or name contains '.sql' or name contains '.xlsx')`
    );
  } else if (cat === 'code') {
    clauses.push(
      `(name contains '.cpp' or name contains '.c' or name contains '.py' or name contains '.java' or name contains '.cs' or name contains '.ts' or name contains '.tsx' or name contains '.js' or name contains '.html' or name contains '.css' or name contains '.sql')`
    );
  }

  const pageSize = opts.pageSize || 50;
  const orderBy =
    cat === 'all' && !qText && source !== 'shared' ? 'folder,modifiedTime desc' : 'modifiedTime desc';
  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields:
      'nextPageToken,files(id,name,mimeType,size,modifiedTime,thumbnailLink,webViewLink,parents,starred,shared)',
    orderBy,
    pageSize: String(pageSize),
    spaces: 'drive'
  });
  if (source === 'shared') {
    params.set('supportsAllDrives', 'true');
    params.set('includeItemsFromAllDrives', 'true');
  }
  if (opts.pageToken) {
    params.set('pageToken', opts.pageToken);
  }

  const data = await driveJsonFetch<{
    files?: Array<Record<string, unknown>>;
    nextPageToken?: string;
  }>(accessToken, `${DRIVE_API_BASE}/files?${params.toString()}`, { signal: opts.signal });

  return {
    files: (data.files || []).map(mapDriveFile),
    nextPageToken: typeof data.nextPageToken === 'string' ? data.nextPageToken : undefined
  };
}

function toBlob(body: Blob | string | Uint8Array, mimeType: string): Blob {
  if (body instanceof Blob) return body;
  if (typeof body === 'string') return new Blob([body], { type: mimeType });
  const copy = new Uint8Array(body.byteLength);
  copy.set(body);
  return new Blob([copy.buffer], { type: mimeType });
}

function uploadMultipartWithProgress(
  accessToken: string,
  url: string,
  method: 'POST' | 'PATCH',
  boundary: string,
  multipartBlob: Blob,
  onProgress?: DriveProgressCallback,
  signal?: AbortSignal
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Đã hủy tải lên.', 'AbortError'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('Content-Type', `multipart/related; boundary=${boundary}`);

    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    let lastEmit = 0;
    if (onProgress) {
      xhr.upload.onprogress = (ev) => {
        const now = performance.now();
        if (ev.lengthComputable && (now - lastEmit > 60 || ev.loaded >= ev.total)) {
          lastEmit = now;
          onProgress(ev.loaded, ev.total, Math.min(99, Math.round((ev.loaded / Math.max(1, ev.total)) * 100)));
        }
      };
    }

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      if (xhr.status === 401) {
        invalidateSession();
        reject(new DriveAuthError());
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(
          new Error(
            `Tải lên Google Drive thất bại (HTTP ${xhr.status})${xhr.responseText ? `: ${xhr.responseText.slice(0, 140)}` : ''}`
          )
        );
        return;
      }
      onProgress?.(multipartBlob.size, multipartBlob.size, 100);
      try {
        resolve(JSON.parse(xhr.responseText || '{}') as Record<string, unknown>);
      } catch {
        resolve({});
      }
    };

    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Lỗi mạng khi tải tệp lên Google Drive.'));
    };

    xhr.onabort = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new DOMException('Đã hủy tải lên.', 'AbortError'));
    };

    xhr.send(multipartBlob);
  });
}

function putResumableChunk(
  sessionUri: string,
  chunk: Blob,
  start: number,
  end: number,
  total: number,
  mimeType: string,
  onProgress?: DriveProgressCallback,
  signal?: AbortSignal
): Promise<{ status: number; bodyText: string }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Đã hủy tải lên.', 'AbortError'));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', sessionUri, true);
    xhr.setRequestHeader('Content-Type', mimeType || 'application/octet-stream');
    xhr.setRequestHeader('Content-Range', `bytes ${start}-${end}/${total}`);

    const onAbort = () => xhr.abort();
    signal?.addEventListener('abort', onAbort, { once: true });

    let lastEmit = 0;
    if (onProgress) {
      xhr.upload.onprogress = (ev) => {
        const now = performance.now();
        const uploaded = start + ev.loaded;
        if (now - lastEmit > 60 || uploaded >= total) {
          lastEmit = now;
          onProgress(uploaded, total, Math.min(99, Math.round((uploaded / Math.max(1, total)) * 100)));
        }
      };
    }

    xhr.onload = () => {
      signal?.removeEventListener('abort', onAbort);
      resolve({ status: xhr.status, bodyText: xhr.responseText || '' });
    };
    xhr.onerror = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new Error('Mất kết nối khi tải lên từng phần.'));
    };
    xhr.onabort = () => {
      signal?.removeEventListener('abort', onAbort);
      reject(new DOMException('Đã hủy tải lên.', 'AbortError'));
    };

    xhr.send(chunk);
  });
}

async function uploadResumable(
  accessToken: string,
  metadata: Record<string, unknown>,
  bodyBlob: Blob,
  mimeType: string,
  existingFileId?: string,
  onProgress?: DriveProgressCallback,
  signal?: AbortSignal
): Promise<Record<string, unknown>> {
  const initUrl = existingFileId
    ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingFileId)}?uploadType=resumable&fields=id,name,mimeType,size,modifiedTime,webViewLink`
    : `${DRIVE_UPLOAD_BASE}/files?uploadType=resumable&fields=id,name,mimeType,size,modifiedTime,webViewLink`;

  const initRes = await fetch(initUrl, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Type': mimeType || 'application/octet-stream',
      'X-Upload-Content-Length': String(bodyBlob.size)
    },
    body: JSON.stringify(metadata),
    signal
  });

  if (initRes.status === 401) {
    invalidateSession();
    throw new DriveAuthError();
  }
  if (!initRes.ok) {
    const txt = await initRes.text().catch(() => '');
    throw new Error(`Không thể khởi tạo phiên tải lên Resumable (HTTP ${initRes.status})${txt ? `: ${txt.slice(0, 140)}` : ''}`);
  }

  const sessionUri = initRes.headers.get('Location');
  if (!sessionUri) {
    throw new Error('Google Drive không trả về đường dẫn Resumable Upload (Location header).');
  }

  const total = bodyBlob.size;
  let offset = 0;
  onProgress?.(0, total, 0);

  while (offset < total) {
    const end = Math.min(offset + RESUMABLE_CHUNK_BYTES, total) - 1;
    const chunk = bodyBlob.slice(offset, end + 1);

    let attempt = 0;
    let chunkResult: { status: number; bodyText: string } | null = null;
    while (attempt < 3) {
      try {
        chunkResult = await putResumableChunk(
          sessionUri,
          chunk,
          offset,
          end,
          total,
          mimeType,
          onProgress,
          signal
        );
        if (chunkResult.status === 200 || chunkResult.status === 201 || chunkResult.status === 308) {
          break;
        }
        if (chunkResult.status === 401) {
          invalidateSession();
          throw new DriveAuthError();
        }
        if (chunkResult.status < 500 && chunkResult.status !== 429) {
          throw new Error(
            `Tải lên thất bại ở phần ${Math.floor(offset / RESUMABLE_CHUNK_BYTES) + 1} (HTTP ${chunkResult.status}).`
          );
        }
      } catch (err) {
        if (isAbortError(err) || isDriveAuthError(err) || attempt === 2) throw err;
      }
      attempt += 1;
      await new Promise((r) => window.setTimeout(r, 700 * attempt));
    }

    if (!chunkResult) {
      throw new Error('Tải lên Resumable thất bại.');
    }

    if (chunkResult.status === 200 || chunkResult.status === 201) {
      onProgress?.(total, total, 100);
      try {
        return JSON.parse(chunkResult.bodyText || '{}') as Record<string, unknown>;
      } catch {
        return {};
      }
    }

    offset = end + 1;
    onProgress?.(offset, total, Math.min(99, Math.round((offset / total) * 100)));
  }

  return {};
}

export async function uploadToGoogleDrive(
  accessToken: string,
  params: {
    name: string;
    mimeType: string;
    body: Blob | string | Uint8Array;
    parentId: string;
    existingFileId?: string;
    onProgress?: DriveProgressCallback;
    signal?: AbortSignal;
  }
): Promise<DriveFileItem> {
  const safeMime = params.mimeType || 'application/octet-stream';
  const bodyBlob = toBlob(params.body, safeMime);
  const metadata: Record<string, unknown> = {
    name: params.name,
    mimeType: safeMime
  };
  if (!params.existingFileId) {
    metadata.parents = [params.parentId];
  }

  let f: Record<string, unknown>;
  if (bodyBlob.size > RESUMABLE_THRESHOLD_BYTES) {
    f = await uploadResumable(
      accessToken,
      metadata,
      bodyBlob,
      safeMime,
      params.existingFileId,
      params.onProgress,
      params.signal
    );
  } else {
    const boundary = `cwy_drive_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const multipartBlob = new Blob([
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n`,
      JSON.stringify(metadata),
      `\r\n--${boundary}\r\nContent-Type: ${safeMime}\r\n\r\n`,
      bodyBlob,
      `\r\n--${boundary}--`
    ]);

    const url = params.existingFileId
      ? `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(params.existingFileId)}?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`
      : `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`;

    f = await uploadMultipartWithProgress(
      accessToken,
      url,
      params.existingFileId ? 'PATCH' : 'POST',
      boundary,
      multipartBlob,
      params.onProgress,
      params.signal
    );
  }

  const uploadedId = String(f.id || params.existingFileId || '');
  return {
    id: uploadedId,
    name: String(f.name || params.name),
    mimeType: String(f.mimeType || safeMime),
    size: f.size !== undefined ? Number(f.size) : bodyBlob.size,
    modifiedTime: typeof f.modifiedTime === 'string' ? f.modifiedTime : new Date().toISOString(),
    webViewLink:
      typeof f.webViewLink === 'string'
        ? f.webViewLink
        : uploadedId
          ? `https://drive.google.com/file/d/${uploadedId}/view`
          : undefined
  };
}

async function readResponseBlobWithProgress(
  res: Response,
  expectedSize?: number,
  onProgress?: DriveProgressCallback,
  mimeOverride?: string
): Promise<Blob> {
  const headerLen = Number(res.headers.get('Content-Length') || '0');
  const total = headerLen > 0 ? headerLen : expectedSize && expectedSize > 0 ? expectedSize : undefined;
  const contentType = mimeOverride || res.headers.get('Content-Type') || 'application/octet-stream';

  if (!onProgress || !res.body) {
    const b = await res.blob();
    onProgress?.(b.size, b.size, 100);
    return mimeOverride && b.type !== mimeOverride ? b.slice(0, b.size, mimeOverride) : b;
  }

  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let lastEmit = 0;
  onProgress(0, total, total ? 0 : undefined);

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      const now = performance.now();
      if (now - lastEmit > 60) {
        lastEmit = now;
        onProgress(loaded, total, total ? Math.min(99, Math.round((loaded / total) * 100)) : undefined);
      }
    }
  }

  onProgress(loaded, total || loaded, 100);
  const blobParts: BlobPart[] = chunks.map((c) => {
    const copy = new Uint8Array(c.byteLength);
    copy.set(c);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: contentType });
}

export async function downloadDriveFileBlob(
  accessToken: string,
  fileId: string,
  opts: {
    expectedSize?: number;
    onProgress?: DriveProgressCallback;
    signal?: AbortSignal;
    mimeOverride?: string;
  } = {}
): Promise<Blob> {
  const url = `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: opts.signal
  });
  if (res.status === 401) {
    invalidateSession();
    throw new DriveAuthError();
  }
  if (!res.ok) {
    throw new Error(`Không thể tải tệp từ Google Drive (HTTP ${res.status}).`);
  }
  return await readResponseBlobWithProgress(res, opts.expectedSize, opts.onProgress, opts.mimeOverride);
}

/** Export a native Google Docs / Slides / Sheets file to PDF or CSV (Google API export limit: 10 MB) */
export async function exportDriveFileBlob(
  accessToken: string,
  fileId: string,
  exportMime: string,
  opts: {
    onProgress?: DriveProgressCallback;
    signal?: AbortSignal;
  } = {}
): Promise<Blob> {
  const url = `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}/export?mimeType=${encodeURIComponent(exportMime)}`;
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: opts.signal
  });
  if (res.status === 401) {
    invalidateSession();
    throw new DriveAuthError();
  }
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    if (txt.includes('exportSizeLimitExceeded')) {
      throw new Error('Tệp Google Docs/Slides quá lớn (> 10 MB) để xuất tự động — hãy tải PDF trực tiếp trên Drive.');
    }
    throw new Error(`Không thể xuất tệp Google Workspace (HTTP ${res.status}).`);
  }
  return await readResponseBlobWithProgress(res, undefined, opts.onProgress, exportMime);
}

export async function downloadDriveFileText(
  accessToken: string,
  fileId: string,
  opts?: { expectedSize?: number; onProgress?: DriveProgressCallback; signal?: AbortSignal }
): Promise<string> {
  const blob = await downloadDriveFileBlob(accessToken, fileId, opts);
  return await blob.text();
}

/** Create a new folder inside Google Drive (defaults to root when parentId omitted) */
export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<DriveFileItem> {
  const clean = name.trim();
  if (!clean) throw new Error('Tên thư mục không được để trống.');
  const fields = 'id,name,mimeType,modifiedTime,webViewLink,parents,starred,shared';
  const created = await driveJsonFetch<Record<string, unknown>>(
    accessToken,
    `${DRIVE_API_BASE}/files?fields=${encodeURIComponent(fields)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: clean,
        mimeType: FOLDER_MIME,
        ...(parentId && parentId !== 'root' ? { parents: [parentId] } : {})
      })
    }
  );
  return mapDriveFile(created);
}

/** Rename a Drive file or folder */
export async function renameDriveFile(
  accessToken: string,
  fileId: string,
  newName: string
): Promise<DriveFileItem> {
  const clean = newName.trim();
  if (!clean) throw new Error('Tên tệp không được để trống.');
  const fields = 'id,name,mimeType,size,modifiedTime,webViewLink,parents,starred,shared';
  const updated = await driveJsonFetch<Record<string, unknown>>(
    accessToken,
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=${encodeURIComponent(fields)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: clean })
    }
  );
  return mapDriveFile(updated);
}

/** Move a Drive file safely to Google Drive Trash (recoverable for 30 days) */
export async function trashDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveJsonFetch(accessToken, `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,trashed`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true })
  });
}

export async function deleteDriveFile(accessToken: string, fileId: string): Promise<void> {
  await driveJsonFetch(accessToken, `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`, {
    method: 'DELETE'
  });
}

/** Toggle star status on a Drive file */
export async function toggleDriveFileStar(
  accessToken: string,
  fileId: string,
  starred: boolean
): Promise<void> {
  await driveJsonFetch(accessToken, `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,starred`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ starred })
  });
}

/** Downscale an image blob to a compact thumbnail so 4K Drive previews never bloat iPad RAM */
export async function createCompactImageThumbnailUrl(
  blob: Blob,
  maxWidth = 320
): Promise<string> {
  const rawUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('decode failed'));
      el.src = rawUrl;
    });
    if (img.naturalWidth <= maxWidth) {
      return rawUrl;
    }
    const scale = maxWidth / img.naturalWidth;
    const canvas = document.createElement('canvas');
    canvas.width = maxWidth;
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawUrl;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const thumbBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.72)
    );
    URL.revokeObjectURL(rawUrl);
    return thumbBlob ? URL.createObjectURL(thumbBlob) : '';
  } catch {
    URL.revokeObjectURL(rawUrl);
    return '';
  }
}

export function formatDriveBytes(bytes?: number): string {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes < 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes < 1024 * 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  return `${(bytes / (1024 * 1024 * 1024 * 1024)).toFixed(2)} TB`;
}
