/**
 * TypeScript Bridge for Group 1 Native iPadOS/iOS Swift Capabilities
 * (Backed by `NativeMotionPlugin+VaultAndFiles.swift`, `+PencilKit.swift`, `+Keyboard.swift`).
 *
 * Gracefully degrades to safe no-ops on Web / PC browsers so the same codebase runs everywhere.
 */

export interface NativeLinkedFolderInfo {
  linked: boolean;
  cancelled?: boolean;
  folderName?: string;
  path?: string;
}

export interface NativePulledFile {
  path: string;
  content: string;
  isAsset?: boolean;
  updatedAt?: number;
}

export interface NativePencilKitResult {
  saved: boolean;
  drawingBase64?: string;
  imageBase64?: string;
}

export interface NativeKeyCommandSpec {
  id: string;
  input: string;
  title: string;
  modifiers?: Array<'command' | 'shift' | 'alternate' | 'control'>;
}

export interface NativeDocumentScanResult {
  scanned: boolean;
  cancelled?: boolean;
  supported?: boolean;
  text?: string;
  pageCount?: number;
  imageBase64?: string;
  mimeType?: string;
  error?: string;
}

export interface NativeIncomingFile {
  fileName: string;
  content: string;
  isAsset?: boolean;
  receivedAt?: number;
}

export type NativeHapticPattern =
  | 'tap'
  | 'selection'
  | 'medium'
  | 'success'
  | 'warning'
  | 'error'
  | 'celebration';

export interface NativeSpotlightFileInput {
  path: string;
  name: string;
  language: string;
  snippet?: string;
  updatedAt?: number;
}

export interface NativeSpotlightOpenEvent {
  identifier: string;
  workspaceId: string;
  path: string;
}

export interface NativeBiometricStatus {
  available: boolean;
  biometricsEnrolled?: boolean;
  biometryType: 'faceID' | 'touchID' | 'biometrics' | 'passcode' | 'none';
  label: string;
}

export interface NativeBiometricAuthResult {
  authenticated: boolean;
  cancelled?: boolean;
  error?: string;
}

interface NativeIpadPlugin {
  keychainSet?: (opts: { key: string; value: string }) => Promise<{ saved?: boolean }>;
  keychainGet?: (opts: { key: string }) => Promise<{ value?: string | null }>;
  keychainDelete?: (opts: { key: string }) => Promise<{ deleted?: boolean }>;

  pickWorkspaceFolder?: () => Promise<NativeLinkedFolderInfo>;
  getLinkedFolderInfo?: () => Promise<NativeLinkedFolderInfo>;
  unlinkWorkspaceFolder?: () => Promise<{ unlinked?: boolean }>;
  syncLinkedFolder?: (opts: {
    direction: 'push' | 'pull';
    files?: Array<{ path: string; content: string }>;
  }) => Promise<{
    direction?: string;
    count?: number;
    folderName?: string;
    files?: NativePulledFile[];
  }>;
  writeSingleFileToLinkedFolder?: (opts: {
    path: string;
    content: string;
  }) => Promise<{ written?: boolean; path?: string }>;

  openPencilKitScratchpad?: (opts: {
    title?: string;
    drawingBase64?: string;
    isDark?: boolean;
  }) => Promise<NativePencilKitResult>;

  configureNativeKeyboardBar?: (opts: {
    enabled: boolean;
    isDark: boolean;
    accentHex: string;
  }) => Promise<{ configured?: boolean }>;
  registerKeyCommands?: (opts: {
    commands: NativeKeyCommandSpec[];
  }) => Promise<{ registered?: number }>;

  playNativeKeyClick?: (opts: {
    profile: string;
    kind: string;
    volume: number;
  }) => Promise<{ played?: boolean }>;
  shareFileNative?: (opts: {
    fileName: string;
    contentBase64: string;
  }) => Promise<{ shared?: boolean }>;
  setKeepAwake?: (opts: { enabled: boolean }) => Promise<{ keepAwake?: boolean }>;
  startLocalWebServer?: (opts: {
    files: Array<{ path: string; content: string }>;
    entryPath?: string;
  }) => Promise<{ running?: boolean; port?: number; url?: string }>;
  updateLocalWebServerFiles?: (opts: {
    files: Array<{ path: string; content: string }>;
  }) => Promise<{ updated?: boolean; port?: number }>;
  stopLocalWebServer?: () => Promise<{ stopped?: boolean }>;

  scanDocumentText?: () => Promise<NativeDocumentScanResult>;
  playHapticPattern?: (opts: { pattern: NativeHapticPattern }) => Promise<{ played?: boolean }>;
  consumePendingIncomingFiles?: () => Promise<{ files?: NativeIncomingFile[] }>;
  consumePendingQuickAction?: () => Promise<{ action?: string | null }>;

  indexWorkspaceSpotlight?: (opts: {
    workspaceId: string;
    workspaceName: string;
    items: NativeSpotlightFileInput[];
  }) => Promise<{ indexed?: number; supported?: boolean; error?: string }>;
  clearSpotlightIndex?: () => Promise<{ cleared?: boolean }>;
  consumePendingSpotlightItem?: () => Promise<{ item?: NativeSpotlightOpenEvent | null }>;
  getBiometricStatus?: () => Promise<NativeBiometricStatus>;
  authenticateBiometric?: (opts?: {
    reason?: string;
    fallbackTitle?: string;
  }) => Promise<NativeBiometricAuthResult>;

  addListener?: (
    eventName: string,
    listenerFunc: (data: Record<string, unknown>) => void
  ) => Promise<{ remove: () => Promise<void> }> | { remove: () => void };
}

export const KEYCHAIN_KEYS = {
  GEMINI_API_KEY: 'gemini_api_key',
  GEMINI_EXTRA_KEYS: 'gemini_extra_keys',
  AI_PROVIDER_API_KEY: 'ai_provider_api_key',
  GITHUB_PAT: 'github_pat'
} as const;

function getNativeIpadPlugin(): NativeIpadPlugin | null {
  if (typeof window === 'undefined') return null;
  const cap = (window as unknown as {
    Capacitor?: {
      isNativePlatform?: () => boolean;
      Plugins?: { NativeMotion?: NativeIpadPlugin };
    };
  }).Capacitor;
  if (!cap?.isNativePlatform?.()) return null;
  return cap.Plugins?.NativeMotion ?? null;
}

export function isNativeIpadBridgeAvailable(): boolean {
  const plugin = getNativeIpadPlugin();
  return Boolean(plugin && typeof plugin.keychainGet === 'function');
}

/* ==================== 1. APPLE KEYCHAIN SECURE VAULT ==================== */

export async function nativeKeychainSet(key: string, value: string): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.keychainSet) return false;
  try {
    const res = await plugin.keychainSet({ key, value });
    return Boolean(res?.saved);
  } catch {
    return false;
  }
}

export async function nativeKeychainGet(key: string): Promise<string | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.keychainGet) return null;
  try {
    const res = await plugin.keychainGet({ key });
    return typeof res?.value === 'string' && res.value.length > 0 ? res.value : null;
  } catch {
    return null;
  }
}

export async function nativeKeychainDelete(key: string): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.keychainDelete) return false;
  try {
    const res = await plugin.keychainDelete({ key });
    return Boolean(res?.deleted);
  } catch {
    return false;
  }
}

/* ==================== 2. REAL IPADOS FILES / ICLOUD BOOKMARK FOLDER ==================== */

export async function pickNativeWorkspaceFolder(): Promise<NativeLinkedFolderInfo | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.pickWorkspaceFolder) return null;
  return plugin.pickWorkspaceFolder();
}

export async function getNativeLinkedFolderInfo(): Promise<NativeLinkedFolderInfo> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.getLinkedFolderInfo) return { linked: false };
  try {
    return await plugin.getLinkedFolderInfo();
  } catch {
    return { linked: false };
  }
}

export async function unlinkNativeWorkspaceFolder(): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.unlinkWorkspaceFolder) return false;
  try {
    const res = await plugin.unlinkWorkspaceFolder();
    return Boolean(res?.unlinked);
  } catch {
    return false;
  }
}

export async function pushFilesToNativeFolder(
  files: Array<{ path: string; content: string }>
): Promise<{ count: number; folderName: string } | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.syncLinkedFolder) return null;
  const res = await plugin.syncLinkedFolder({ direction: 'push', files });
  return {
    count: res?.count ?? 0,
    folderName: res?.folderName || 'Files'
  };
}

export async function pullFilesFromNativeFolder(): Promise<{
  count: number;
  folderName: string;
  files: NativePulledFile[];
} | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.syncLinkedFolder) return null;
  const res = await plugin.syncLinkedFolder({ direction: 'pull' });
  return {
    count: res?.count ?? 0,
    folderName: res?.folderName || 'Files',
    files: Array.isArray(res?.files) ? res.files : []
  };
}

export async function mirrorSingleFileToNativeFolder(
  path: string,
  content: string
): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.writeSingleFileToLinkedFolder) return false;
  try {
    const res = await plugin.writeSingleFileToLinkedFolder({ path, content });
    return Boolean(res?.written);
  } catch {
    return false;
  }
}

/* ==================== 3. NATIVE APPLE PENCILKIT SCRATCHPAD ==================== */

export async function openNativePencilKitScratchpad(opts: {
  title?: string;
  drawingBase64?: string;
  isDark?: boolean;
}): Promise<NativePencilKitResult | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.openPencilKitScratchpad) return null;
  return plugin.openPencilKitScratchpad(opts);
}

/* ==================== 4. NATIVE KEYBOARD BAR & MAGIC KEYBOARD UIKEYCOMMAND ==================== */

export async function configureNativeKeyboardBar(opts: {
  enabled: boolean;
  isDark: boolean;
  accentHex: string;
}): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.configureNativeKeyboardBar) return false;
  try {
    const res = await plugin.configureNativeKeyboardBar(opts);
    return Boolean(res?.configured);
  } catch {
    return false;
  }
}

export async function registerNativeKeyCommands(
  commands: NativeKeyCommandSpec[]
): Promise<number> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.registerKeyCommands) return 0;
  try {
    const res = await plugin.registerKeyCommands({ commands });
    return res?.registered ?? 0;
  } catch {
    return 0;
  }
}

export function subscribeNativeKeyboardEvents(handlers: {
  onKeyInsert?: (action: string, text: string) => void;
  onKeyCommand?: (commandId: string) => void;
}): () => void {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.addListener) return () => {};

  const handles: Array<{ remove: () => Promise<void> | void }> = [];
  let disposed = false;

  const attach = (eventName: string, fn: (data: Record<string, unknown>) => void) => {
    try {
      const maybePromise = plugin.addListener?.(eventName, fn);
      if (!maybePromise) return;
      if (typeof (maybePromise as Promise<unknown>).then === 'function') {
        void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((h) => {
          if (disposed) {
            void h.remove();
          } else {
            handles.push(h);
          }
        });
      } else {
        handles.push(maybePromise as { remove: () => void });
      }
    } catch {
      // Ignore on unsupported runtime
    }
  };

  if (handlers.onKeyInsert) {
    attach('nativeKeyInsert', (data) => {
      const action = typeof data?.action === 'string' ? data.action : 'insert';
      const text = typeof data?.text === 'string' ? data.text : '';
      handlers.onKeyInsert?.(action, text);
    });
  }

  if (handlers.onKeyCommand) {
    attach('nativeKeyCommand', (data) => {
      const id = typeof data?.id === 'string' ? data.id : '';
      if (id) handlers.onKeyCommand?.(id);
    });
  }

  return () => {
    disposed = true;
    handles.forEach((h) => {
      try {
        void h.remove();
      } catch {
        // Ignore
      }
    });
  };
}

/* ==================== 5. AMBIENT TYPING AUDIO (NEVER INTERRUPTS SPOTIFY / MUSIC) ==================== */

export function playNativeAmbientKeyClick(
  profile: 'thock' | 'crystal' | 'typewriter',
  kind: 'normal' | 'space' | 'enter' | 'backspace',
  volume: number
): boolean {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.playNativeKeyClick) return false;
  void plugin.playNativeKeyClick({ profile, kind, volume }).catch(() => {});
  return true;
}

/* ==================== 6. NATIVE IOS SHARE SHEET (AIRDROP / ZALO / FILES) ==================== */

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error || new Error('Failed reading blob'));
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.readAsDataURL(blob);
  });
}

export async function shareBlobNative(fileName: string, blob: Blob): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.shareFileNative) return false;
  try {
    const contentBase64 = await blobToBase64(blob);
    await plugin.shareFileNative({ fileName, contentBase64 });
    return true;
  } catch {
    return false;
  }
}

/* ==================== 7. KEEP-AWAKE WHILE COMPILING / DOWNLOADING WASM ==================== */

export function setNativeKeepAwake(enabled: boolean): void {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.setKeepAwake) return;
  void plugin.setKeepAwake({ enabled }).catch(() => {});
}

/* ==================== 8. LOCAL LOOPBACK LIVE HTTP SERVER (NETWORK.FRAMEWORK) ==================== */

export async function startNativeLocalWebServer(
  files: Array<{ path: string; content: string }>,
  entryPath?: string
): Promise<{ port: number; url: string } | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.startLocalWebServer) return null;
  try {
    const res = await plugin.startLocalWebServer({ files, entryPath });
    if (res?.running && res.port && res.url) {
      return { port: res.port, url: res.url };
    }
    return null;
  } catch {
    return null;
  }
}

export async function updateNativeLocalWebServerFiles(
  files: Array<{ path: string; content: string }>
): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.updateLocalWebServerFiles) return false;
  try {
    const res = await plugin.updateLocalWebServerFiles({ files });
    return Boolean(res?.updated);
  } catch {
    return false;
  }
}

export async function stopNativeLocalWebServer(): Promise<void> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.stopLocalWebServer) return;
  try {
    await plugin.stopLocalWebServer();
  } catch {
    // Ignore
  }
}

/* ==================== 9. APPLE VISIONKIT DOCUMENT SCANNER + ON-DEVICE OCR ==================== */

export async function scanNativeDocumentText(): Promise<NativeDocumentScanResult | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.scanDocumentText) return null;
  try {
    return await plugin.scanDocumentText();
  } catch (err: unknown) {
    return {
      scanned: false,
      error: err instanceof Error ? err.message : 'VisionKit scan failed'
    };
  }
}

/* ==================== 10. COREHAPTICS TACTILE PATTERNS ==================== */

export function playNativeHapticPattern(pattern: NativeHapticPattern): boolean {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.playHapticPattern) return false;
  void plugin.playHapticPattern({ pattern }).catch(() => {});
  return true;
}

/* ==================== 11. OPEN-IN FILES & HOME SCREEN QUICK ACTIONS ==================== */

export async function consumePendingIncomingFiles(): Promise<NativeIncomingFile[]> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.consumePendingIncomingFiles) return [];
  try {
    const res = await plugin.consumePendingIncomingFiles();
    return Array.isArray(res?.files) ? res.files : [];
  } catch {
    return [];
  }
}

export async function consumePendingQuickAction(): Promise<string | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.consumePendingQuickAction) return null;
  try {
    const res = await plugin.consumePendingQuickAction();
    return typeof res?.action === 'string' && res.action.length > 0 ? res.action : null;
  } catch {
    return null;
  }
}

export function subscribeNativeAppLaunchEvents(handlers: {
  onIncomingFile?: (file: NativeIncomingFile) => void;
  onQuickAction?: (action: string) => void;
}): () => void {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.addListener) return () => {};

  const handles: Array<{ remove: () => Promise<void> | void }> = [];
  let disposed = false;

  const attach = (eventName: string, fn: (data: Record<string, unknown>) => void) => {
    try {
      const maybePromise = plugin.addListener?.(eventName, fn);
      if (!maybePromise) return;
      if (typeof (maybePromise as Promise<unknown>).then === 'function') {
        void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((h) => {
          if (disposed) {
            void h.remove();
          } else {
            handles.push(h);
          }
        });
      } else {
        handles.push(maybePromise as { remove: () => void });
      }
    } catch {
      // Ignore on unsupported runtime
    }
  };

  if (handlers.onIncomingFile) {
    attach('incomingFileOpened', (data) => {
      const fileName = typeof data?.fileName === 'string' ? data.fileName : '';
      const content = typeof data?.content === 'string' ? data.content : '';
      if (!fileName) return;
      handlers.onIncomingFile?.({
        fileName,
        content,
        isAsset: Boolean(data?.isAsset),
        receivedAt: typeof data?.receivedAt === 'number' ? data.receivedAt : Date.now()
      });
    });
  }

  if (handlers.onQuickAction) {
    attach('quickActionTriggered', (data) => {
      const action = typeof data?.action === 'string' ? data.action : '';
      if (action) handlers.onQuickAction?.(action);
    });
  }

  return () => {
    disposed = true;
    handles.forEach((h) => {
      try {
        void h.remove();
      } catch {
        // Ignore
      }
    });
  };
}

/* ==================== 12. CORESPOTLIGHT SEARCH & BIOMETRIC LOCK (TOUCH ID / FACE ID) ==================== */

const BIOMETRIC_APP_LOCK_KEY = 'codeide_biometric_app_lock';
const BIOMETRIC_SECRETS_LOCK_KEY = 'codeide_biometric_secrets_lock';

export function isBiometricAppLockEnabled(): boolean {
  try {
    return localStorage.getItem(BIOMETRIC_APP_LOCK_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setBiometricAppLockEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(BIOMETRIC_APP_LOCK_KEY, String(enabled));
    window.dispatchEvent(new CustomEvent('lci:biometric-settings-changed'));
  } catch {
    // Ignore storage error
  }
}

export function isBiometricSecretsLockEnabled(): boolean {
  try {
    return localStorage.getItem(BIOMETRIC_SECRETS_LOCK_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setBiometricSecretsLockEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(BIOMETRIC_SECRETS_LOCK_KEY, String(enabled));
    window.dispatchEvent(new CustomEvent('lci:biometric-settings-changed'));
  } catch {
    // Ignore storage error
  }
}

export async function indexNativeWorkspaceSpotlight(
  workspaceId: string,
  workspaceName: string,
  items: NativeSpotlightFileInput[]
): Promise<{ indexed: number; supported: boolean }> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.indexWorkspaceSpotlight) return { indexed: 0, supported: false };
  try {
    const res = await plugin.indexWorkspaceSpotlight({ workspaceId, workspaceName, items });
    return {
      indexed: typeof res?.indexed === 'number' ? res.indexed : 0,
      supported: Boolean(res?.supported)
    };
  } catch {
    return { indexed: 0, supported: false };
  }
}

export async function clearNativeSpotlightIndex(): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.clearSpotlightIndex) return false;
  try {
    const res = await plugin.clearSpotlightIndex();
    return Boolean(res?.cleared);
  } catch {
    return false;
  }
}

export async function consumePendingSpotlightItem(): Promise<NativeSpotlightOpenEvent | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.consumePendingSpotlightItem) return null;
  try {
    const res = await plugin.consumePendingSpotlightItem();
    const item = res?.item;
    if (item && typeof item.path === 'string' && item.path.length > 0) {
      return {
        identifier: typeof item.identifier === 'string' ? item.identifier : '',
        workspaceId: typeof item.workspaceId === 'string' ? item.workspaceId : '',
        path: item.path
      };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getNativeBiometricStatus(): Promise<NativeBiometricStatus> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.getBiometricStatus) {
    return {
      available: false,
      biometricsEnrolled: false,
      biometryType: 'none',
      label: 'Touch ID / Face ID'
    };
  }
  try {
    return await plugin.getBiometricStatus();
  } catch {
    return {
      available: false,
      biometricsEnrolled: false,
      biometryType: 'none',
      label: 'Touch ID / Face ID'
    };
  }
}

export async function authenticateNativeBiometric(
  reason?: string,
  fallbackTitle?: string
): Promise<NativeBiometricAuthResult> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.authenticateBiometric) {
    return { authenticated: true };
  }
  try {
    return await plugin.authenticateBiometric({ reason, fallbackTitle });
  } catch (err: unknown) {
    return {
      authenticated: false,
      error: err instanceof Error ? err.message : 'Biometric authentication failed'
    };
  }
}

export function subscribeNativeSpotlightAndLifecycle(handlers: {
  onSpotlightOpen?: (item: NativeSpotlightOpenEvent) => void;
  onAppWillBackground?: () => void;
}): () => void {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.addListener) return () => {};

  const handles: Array<{ remove: () => Promise<void> | void }> = [];
  let disposed = false;

  const attach = (eventName: string, fn: (data: Record<string, unknown>) => void) => {
    try {
      const maybePromise = plugin.addListener?.(eventName, fn);
      if (!maybePromise) return;
      if (typeof (maybePromise as Promise<unknown>).then === 'function') {
        void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((h) => {
          if (disposed) {
            void h.remove();
          } else {
            handles.push(h);
          }
        });
      } else {
        handles.push(maybePromise as { remove: () => void });
      }
    } catch {
      // Ignore on unsupported runtime
    }
  };

  if (handlers.onSpotlightOpen) {
    attach('spotlightItemOpened', (data) => {
      const path = typeof data?.path === 'string' ? data.path : '';
      if (!path) return;
      handlers.onSpotlightOpen?.({
        identifier: typeof data?.identifier === 'string' ? data.identifier : '',
        workspaceId: typeof data?.workspaceId === 'string' ? data.workspaceId : '',
        path
      });
    });
  }

  if (handlers.onAppWillBackground) {
    attach('appWillBackground', () => {
      handlers.onAppWillBackground?.();
    });
  }

  return () => {
    disposed = true;
    handles.forEach((h) => {
      try {
        void h.remove();
      } catch {
        // Ignore
      }
    });
  };
}

