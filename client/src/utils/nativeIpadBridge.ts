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

export interface NativePdfViewerResult {
  closed: boolean;
  lastPage?: number;
  pageCount?: number;
  readingTheme?: 'light' | 'sepia' | 'dark';
}

export interface NativeSqliteResult {
  ok: boolean;
  tables: Array<{
    title: string;
    columns: string[];
    rows: Array<Array<string | number | null>>;
  }>;
  schema: Array<{
    name: string;
    kind: 'table' | 'view';
    rowCount: number;
    columns: Array<{ name: string; type: string; pk: boolean; notnull: boolean }>;
    foreignKeys: Array<{ from: string; table: string; to: string }>;
    triggers?: string[];
  }>;
  tablePreviews: Record<
    string,
    { title: string; columns: string[]; rows: Array<Array<string | number | null>> }
  >;
  rowsModified: number;
  execMs: number;
  errorMessage?: string;
  dbBase64?: string;
}

export interface NativeWebAuthResult {
  cancelled: boolean;
  callbackUrl?: string;
}

export interface NativeActionSheetOption {
  id: string;
  title: string;
  style?: 'default' | 'destructive' | 'cancel';
}

export interface NativeDroppedFile {
  fileName: string;
  ext: string;
  size: number;
  isBinary: boolean;
  content?: string;
  base64?: string;
}

export interface NativePhotoOcrResult {
  picked: boolean;
  cancelled?: boolean;
  text: string;
  imageBase64?: string;
  mimeType?: string;
}

export interface NativeSpeechTranscriptEvent {
  text: string;
  isFinal: boolean;
}

export interface NativeSpeechStateEvent {
  listening: boolean;
  error?: string;
}

export interface NativeHardwareKeyboardStatus {
  connected: boolean;
  supported: boolean;
}

export interface NativeNetworkStatus {
  connected: boolean;
  interfaceType: 'wifi' | 'cellular' | 'wired' | 'other' | 'none';
  isExpensive: boolean;
  isConstrained: boolean;
}

export interface NativeDisplayEnvironment {
  externalDisplayConnected: boolean;
  screenCount: number;
  isPad: boolean;
}

export interface NativePencilHoverEvent {
  x: number;
  y: number;
  phase: 'began' | 'moved' | 'ended';
  zOffset: number;
}

export interface NativeDynamicIslandPayload {
  mode:
    | 'hidden'
    | 'toast'
    | 'running'
    | 'ai-live'
    | 'cloud-sync'
    | 'drive-upload'
    | 'wasm-preload'
    | 'pomodoro'
    | 'shelf'
    | 'zen'
    | 'contest-zen';
  tone?: 'info' | 'success' | 'error' | 'warning';
  title?: string;
  subtitle?: string;
  badge?: string;
  progress?: number;
  accentHex?: string;
  provider?: string;
  status?: string;
  linkUrl?: string;
  canCancel?: boolean;
  canOpenPanel?: boolean;
  openPanelAction?: string;
  canStop?: boolean;
  timerSeconds?: number;
  timerTargetMinutes?: number;
  timerMode?: 'countdown' | 'stopwatch';
  timerRunning?: boolean;
  timerFinished?: boolean;
  dragActive?: boolean;
  dragLabel?: string;
  hoveredSlot?: string;
  isEnglish?: boolean;
  shelfItems?: Array<{ id: string; name: string; subtitle?: string }>;
}

export interface NativeIslandActionEvent {
  action: string;
  id?: string;
  url?: string;
}

export interface NativeThemeSheetOption {
  id: string;
  name: string;
  mode: 'dark' | 'light';
  bgSwatch: string;
  panelSwatch: string;
  accentSwatch: string;
}

export interface NativeThemeSheetResult {
  action: 'theme' | 'density' | 'zen' | 'settings' | 'cancel';
  themeId?: string;
  density?: 'bento' | 'compact';
}

export interface NativeTimerActionEvent {
  action: 'set-mode' | 'set-minutes' | 'toggle-run' | 'reset' | 'lap' | 'toggle-sound';
  mode?: 'countdown' | 'stopwatch';
  minutes?: number;
}

export interface NativeSpotlightResult {
  kind: 'file' | 'command' | 'cancel';
  path?: string;
  id?: string;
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

  openNativePdfViewer?: (opts: {
    title?: string;
    pdfBase64: string;
    initialPage?: number;
    readingTheme?: 'light' | 'sepia' | 'dark';
    isDarkUi?: boolean;
  }) => Promise<NativePdfViewerResult>;

  runNativeSqlite?: (opts: {
    sql: string;
    setupSqls?: string[];
    dbBase64?: string;
    exportDb?: boolean;
  }) => Promise<NativeSqliteResult>;

  startWebAuthSession?: (opts: {
    url: string;
    callbackScheme?: string;
    preferEphemeral?: boolean;
  }) => Promise<NativeWebAuthResult>;

  requestNotificationPermission?: () => Promise<{ granted?: boolean }>;
  scheduleLocalNotification?: (opts: {
    id: string;
    title: string;
    body: string;
    delaySeconds: number;
    sound?: boolean;
  }) => Promise<{ scheduled?: boolean; id?: string; denied?: boolean }>;
  cancelLocalNotifications?: (opts: { ids: string[] }) => Promise<{ cancelled?: boolean }>;

  presentNativeActionSheet?: (opts: {
    title?: string;
    message?: string;
    cancelTitle?: string;
    actions: NativeActionSheetOption[];
    anchorX?: number;
    anchorY?: number;
  }) => Promise<{ actionId?: string; cancelled?: boolean }>;

  openNativeQuickLook?: (opts: {
    title?: string;
    fileBase64: string;
  }) => Promise<{ closed?: boolean }>;

  pickImageAndRecognizeText?: () => Promise<NativePhotoOcrResult>;

  startSpeechRecognition?: (opts?: {
    locale?: string;
  }) => Promise<{ started?: boolean; denied?: boolean; error?: string }>;
  stopSpeechRecognition?: () => Promise<{ stopped?: boolean }>;

  getHardwareKeyboardStatus?: () => Promise<NativeHardwareKeyboardStatus>;
  getNetworkStatus?: () => Promise<NativeNetworkStatus>;
  getDisplayEnvironment?: () => Promise<NativeDisplayEnvironment>;

  syncNativeDynamicIsland?: (opts: NativeDynamicIslandPayload) => Promise<{ synced?: boolean }>;
  presentNativeThemeSheet?: (opts: {
    activeThemeId: string;
    uiDensity: 'bento' | 'compact';
    isFocusMode: boolean;
    isDark: boolean;
    isEnglish: boolean;
    themes: NativeThemeSheetOption[];
  }) => Promise<NativeThemeSheetResult>;
  presentNativeTimerSheet?: (opts: {
    mode: 'countdown' | 'stopwatch';
    targetMinutes: number;
    seconds: number;
    running: boolean;
    finished: boolean;
    soundEnabled: boolean;
    isDark: boolean;
    isEnglish: boolean;
    accentHex: string;
  }) => Promise<{ closed?: boolean }>;
  presentNativeSpotlight?: (opts: {
    isDark: boolean;
    isEnglish: boolean;
    accentHex: string;
    files: Array<{
      path: string;
      title: string;
      subtitle?: string;
      badge?: string;
      symbol?: string;
      tintHex?: string;
    }>;
    commands: Array<{
      id: string;
      title: string;
      subtitle?: string;
      shortcut?: string;
      symbol?: string;
      tintHex?: string;
    }>;
  }) => Promise<NativeSpotlightResult>;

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


// =========================================================================
// Group 5 Native iPadOS Pro Suite Bridges:
// 1. Apple PDFKit Reader
// 2. Native iOS libsqlite3 Engine
// 3. ASWebAuthenticationSession OAuth
// 4. Local UserNotifications
// 5. Native Action Sheet & Split-View Drag & Drop
// =========================================================================

export async function openNativePdfViewer(opts: {
  title?: string;
  pdfBase64: string;
  initialPage?: number;
  readingTheme?: 'light' | 'sepia' | 'dark';
  isDarkUi?: boolean;
}): Promise<NativePdfViewerResult | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.openNativePdfViewer) return null;
  try {
    return await plugin.openNativePdfViewer(opts);
  } catch {
    return null;
  }
}

export async function runNativeSqliteEngine(opts: {
  sql: string;
  setupSqls?: string[];
  dbBase64?: string;
  exportDb?: boolean;
}): Promise<NativeSqliteResult | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.runNativeSqlite) return null;
  try {
    return await plugin.runNativeSqlite(opts);
  } catch {
    return null;
  }
}

export async function startNativeWebAuthSession(opts: {
  url: string;
  callbackScheme?: string;
  preferEphemeral?: boolean;
}): Promise<NativeWebAuthResult | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.startWebAuthSession) return null;
  return plugin.startWebAuthSession(opts);
}

export async function requestNativeNotificationPermission(): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.requestNotificationPermission) return false;
  try {
    const res = await plugin.requestNotificationPermission();
    return Boolean(res?.granted);
  } catch {
    return false;
  }
}

export async function scheduleNativeLocalNotification(opts: {
  id: string;
  title: string;
  body: string;
  delaySeconds: number;
  sound?: boolean;
}): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.scheduleLocalNotification) return false;
  try {
    const res = await plugin.scheduleLocalNotification(opts);
    return Boolean(res?.scheduled);
  } catch {
    return false;
  }
}

export async function cancelNativeLocalNotifications(ids: string[]): Promise<void> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.cancelLocalNotifications) return;
  try {
    await plugin.cancelLocalNotifications({ ids });
  } catch {
    // Ignore on unsupported runtime
  }
}

export async function presentNativeActionSheet(opts: {
  title?: string;
  message?: string;
  cancelTitle?: string;
  actions: NativeActionSheetOption[];
  anchorX?: number;
  anchorY?: number;
}): Promise<{ actionId: string; cancelled: boolean } | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.presentNativeActionSheet) return null;
  try {
    const res = await plugin.presentNativeActionSheet(opts);
    return {
      actionId: typeof res?.actionId === 'string' ? res.actionId : '',
      cancelled: Boolean(res?.cancelled)
    };
  } catch {
    return null;
  }
}

export type NativeDropZoneTarget = 'drive' | 'ai' | 'shelf' | 'workspace';

export interface NativeDropHoverEvent {
  active: boolean;
  x?: number;
  y?: number;
  slot?: 'drive' | 'ai' | 'shelf' | null;
}

export function subscribeNativeDroppedFiles(
  onFiles: (files: NativeDroppedFile[], meta?: { dropZone?: NativeDropZoneTarget }) => void
): () => void {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.addListener) return () => {};

  let disposed = false;
  let handle: { remove: () => Promise<void> | void } | null = null;

  try {
    const maybePromise = plugin.addListener('nativeFilesDropped', (data) => {
      const rawList = Array.isArray(data?.files) ? (data.files as NativeDroppedFile[]) : [];
      const rawZone = data?.dropZone;
      const dropZone: NativeDropZoneTarget =
        rawZone === 'drive' || rawZone === 'ai' || rawZone === 'shelf' || rawZone === 'workspace'
          ? rawZone
          : 'workspace';
      if (rawList.length > 0) {
        onFiles(rawList, { dropZone });
      }
    });
    if (maybePromise) {
      if (typeof (maybePromise as Promise<unknown>).then === 'function') {
        void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((h) => {
          if (disposed) {
            void h.remove();
          } else {
            handle = h;
          }
        });
      } else {
        handle = maybePromise as { remove: () => void };
      }
    }
  } catch {
    // Ignore on web
  }

  return () => {
    disposed = true;
    try {
      void handle?.remove();
    } catch {
      // Ignore
    }
  };
}

export function subscribeNativeDropHover(
  onHover: (ev: NativeDropHoverEvent) => void
): () => void {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.addListener) return () => {};

  let disposed = false;
  let handle: { remove: () => Promise<void> | void } | null = null;

  try {
    const maybePromise = plugin.addListener('nativeDropHover', (data) => {
      const rawSlot = data?.slot;
      const slot =
        rawSlot === 'drive' || rawSlot === 'ai' || rawSlot === 'shelf' ? rawSlot : null;
      onHover({
        active: Boolean(data?.active),
        x: typeof data?.x === 'number' ? data.x : undefined,
        y: typeof data?.y === 'number' ? data.y : undefined,
        slot
      });
    });
    if (maybePromise) {
      if (typeof (maybePromise as Promise<unknown>).then === 'function') {
        void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((h) => {
          if (disposed) {
            void h.remove();
          } else {
            handle = h;
          }
        });
      } else {
        handle = maybePromise as { remove: () => void };
      }
    }
  } catch {
    // Ignore on web
  }

  return () => {
    disposed = true;
    try {
      void handle?.remove();
    } catch {
      // Ignore
    }
  };
}

// =========================================================================
// Group 6 Native iPadOS Power Suite Bridges:
// 1. Apple QuickLook (PPTX / DOCX / XLSX / PDF / Video / Images + Markup)
// 2. Automatic Physical Keyboard Detection (GCKeyboard)
// 3. Offline Photo Album OCR (PHPicker + Vision)
// 4. Native Speech-to-Text for AI Assistant (SFSpeechRecognizer)
// 5. Hardware Network Monitor (NWPathMonitor)
// 6. Apple Pencil Hover & External Display / Stage Manager Monitor
// =========================================================================

let cachedNativeOffline = false;

export function isNativeNetworkOffline(): boolean {
  return cachedNativeOffline;
}

export async function openNativeQuickLook(opts: {
  title: string;
  fileBase64: string;
}): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.openNativeQuickLook) return false;
  try {
    const res = await plugin.openNativeQuickLook(opts);
    return Boolean(res?.closed ?? true);
  } catch {
    return false;
  }
}

export async function openBlobInNativeQuickLook(title: string, blob: Blob): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.openNativeQuickLook) return false;
  try {
    const fileBase64 = await blobToBase64(blob);
    await plugin.openNativeQuickLook({ title, fileBase64 });
    return true;
  } catch {
    return false;
  }
}

export async function pickImageAndRecognizeTextNative(): Promise<NativePhotoOcrResult | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.pickImageAndRecognizeText) return null;
  try {
    const res = await plugin.pickImageAndRecognizeText();
    return {
      picked: Boolean(res?.picked),
      cancelled: Boolean(res?.cancelled),
      text: typeof res?.text === 'string' ? res.text : '',
      imageBase64: typeof res?.imageBase64 === 'string' ? res.imageBase64 : undefined,
      mimeType: typeof res?.mimeType === 'string' ? res.mimeType : 'image/jpeg'
    };
  } catch {
    return null;
  }
}

export async function startNativeSpeechRecognition(
  locale = 'vi-VN'
): Promise<{ started: boolean; denied?: boolean; error?: string }> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.startSpeechRecognition) {
    return { started: false, error: 'Native Speech unavailable' };
  }
  try {
    const res = await plugin.startSpeechRecognition({ locale });
    return {
      started: Boolean(res?.started),
      denied: Boolean(res?.denied),
      error: typeof res?.error === 'string' ? res.error : undefined
    };
  } catch (err: unknown) {
    return {
      started: false,
      error: err instanceof Error ? err.message : 'Speech start failed'
    };
  }
}

export async function stopNativeSpeechRecognition(): Promise<void> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.stopSpeechRecognition) return;
  try {
    await plugin.stopSpeechRecognition();
  } catch {
    // Ignore on unsupported runtime
  }
}

export function subscribeNativeSpeechEvents(handlers: {
  onTranscript?: (ev: NativeSpeechTranscriptEvent) => void;
  onStateChange?: (ev: NativeSpeechStateEvent) => void;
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

  if (handlers.onTranscript) {
    attach('speechTranscript', (data) => {
      handlers.onTranscript?.({
        text: typeof data?.text === 'string' ? data.text : '',
        isFinal: Boolean(data?.isFinal)
      });
    });
  }

  if (handlers.onStateChange) {
    attach('speechStateChanged', (data) => {
      handlers.onStateChange?.({
        listening: Boolean(data?.listening),
        error: typeof data?.error === 'string' ? data.error : undefined
      });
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


export async function getNativeHardwareKeyboardStatus(): Promise<NativeHardwareKeyboardStatus> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.getHardwareKeyboardStatus) {
    return { connected: false, supported: false };
  }
  try {
    const res = await plugin.getHardwareKeyboardStatus();
    return {
      connected: Boolean(res?.connected),
      supported: Boolean(res?.supported)
    };
  } catch {
    return { connected: false, supported: false };
  }
}

export async function getNativeNetworkStatus(): Promise<NativeNetworkStatus> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.getNetworkStatus) {
    const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    return {
      connected: online,
      interfaceType: online ? 'other' : 'none',
      isExpensive: false,
      isConstrained: false
    };
  }
  try {
    const res = await plugin.getNetworkStatus();
    const connected = res?.connected !== false;
    cachedNativeOffline = !connected;
    const rawIface = res?.interfaceType;
    const interfaceType: NativeNetworkStatus['interfaceType'] =
      rawIface === 'wifi' ||
      rawIface === 'cellular' ||
      rawIface === 'wired' ||
      rawIface === 'none' ||
      rawIface === 'other'
        ? rawIface
        : connected
          ? 'other'
          : 'none';
    return {
      connected,
      interfaceType,
      isExpensive: Boolean(res?.isExpensive),
      isConstrained: Boolean(res?.isConstrained)
    };
  } catch {
    return {
      connected: true,
      interfaceType: 'other',
      isExpensive: false,
      isConstrained: false
    };
  }
}

export async function getNativeDisplayEnvironment(): Promise<NativeDisplayEnvironment> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.getDisplayEnvironment) {
    return { externalDisplayConnected: false, screenCount: 1, isPad: false };
  }
  try {
    const res = await plugin.getDisplayEnvironment();
    return {
      externalDisplayConnected: Boolean(res?.externalDisplayConnected),
      screenCount: typeof res?.screenCount === 'number' ? res.screenCount : 1,
      isPad: Boolean(res?.isPad)
    };
  } catch {
    return { externalDisplayConnected: false, screenCount: 1, isPad: false };
  }
}

export function subscribeNativeHardwareAndSystemEvents(handlers: {
  onHardwareKeyboardChanged?: (st: NativeHardwareKeyboardStatus) => void;
  onNetworkStatusChanged?: (st: NativeNetworkStatus) => void;
  onExternalDisplayChanged?: (ev: { connected: boolean; screenCount: number }) => void;
  onPencilHover?: (ev: NativePencilHoverEvent) => void;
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

  if (handlers.onHardwareKeyboardChanged) {
    attach('hardwareKeyboardChanged', (data) => {
      handlers.onHardwareKeyboardChanged?.({
        connected: Boolean(data?.connected),
        supported: data?.supported !== false
      });
    });
  }

  if (handlers.onNetworkStatusChanged) {
    attach('networkStatusChanged', (data) => {
      const connected = data?.connected !== false;
      cachedNativeOffline = !connected;
      const rawIface = data?.interfaceType;
      const interfaceType: NativeNetworkStatus['interfaceType'] =
        rawIface === 'wifi' ||
        rawIface === 'cellular' ||
        rawIface === 'wired' ||
        rawIface === 'none' ||
        rawIface === 'other'
          ? rawIface
          : connected
            ? 'other'
            : 'none';
      handlers.onNetworkStatusChanged?.({
        connected,
        interfaceType,
        isExpensive: Boolean(data?.isExpensive),
        isConstrained: Boolean(data?.isConstrained)
      });
    });
  }

  if (handlers.onExternalDisplayChanged) {
    attach('externalDisplayChanged', (data) => {
      handlers.onExternalDisplayChanged?.({
        connected: Boolean(data?.connected),
        screenCount: typeof data?.screenCount === 'number' ? data.screenCount : 1
      });
    });
  }

  if (handlers.onPencilHover) {
    attach('pencilHover', (data) => {
      const rawPhase = data?.phase;
      const phase: NativePencilHoverEvent['phase'] =
        rawPhase === 'began' || rawPhase === 'moved' || rawPhase === 'ended' ? rawPhase : 'moved';
      handlers.onPencilHover?.({
        x: typeof data?.x === 'number' ? data.x : 0,
        y: typeof data?.y === 'number' ? data.y : 0,
        phase,
        zOffset: typeof data?.zOffset === 'number' ? data.zOffset : 0
      });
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



// ============================================================================
// Group 7 Hybrid Native UI Suite (Packages 1, 2 & 3):
// Hardware Dynamic Island, Native Theme/Timer Sheets & Native Spotlight Palette
// ============================================================================

export function isNativeDynamicIslandAvailable(): boolean {
  return Boolean(getNativeIpadPlugin()?.syncNativeDynamicIsland);
}

export async function syncNativeDynamicIsland(
  payload: NativeDynamicIslandPayload
): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.syncNativeDynamicIsland) return false;
  try {
    const res = await plugin.syncNativeDynamicIsland(payload);
    return Boolean(res?.synced);
  } catch {
    return false;
  }
}

export function subscribeNativeIslandActions(
  handler: (ev: NativeIslandActionEvent) => void
): () => void {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.addListener) return () => {};
  let handle: { remove: () => Promise<void> | void } | null = null;
  let disposed = false;

  try {
    const maybePromise = plugin.addListener('nativeIslandAction', (data) => {
      const action = typeof data?.action === 'string' ? data.action : '';
      if (!action) return;
      handler({
        action,
        id: typeof data?.id === 'string' ? data.id : undefined,
        url: typeof data?.url === 'string' ? data.url : undefined
      });
    });
    if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
      void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((h) => {
        if (disposed) {
          void h.remove();
        } else {
          handle = h;
        }
      });
    } else if (maybePromise) {
      handle = maybePromise as { remove: () => void };
    }
  } catch {
    // Ignore on unsupported runtime
  }

  return () => {
    disposed = true;
    try {
      void handle?.remove();
    } catch {
      // Ignore
    }
  };
}

export async function presentNativeThemeSheet(opts: {
  activeThemeId: string;
  uiDensity: 'bento' | 'compact';
  isFocusMode: boolean;
  isDark: boolean;
  isEnglish: boolean;
  themes: NativeThemeSheetOption[];
}): Promise<NativeThemeSheetResult | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.presentNativeThemeSheet) return null;
  try {
    return await plugin.presentNativeThemeSheet(opts);
  } catch {
    return null;
  }
}

export async function presentNativeTimerSheet(opts: {
  mode: 'countdown' | 'stopwatch';
  targetMinutes: number;
  seconds: number;
  running: boolean;
  finished: boolean;
  soundEnabled: boolean;
  isDark: boolean;
  isEnglish: boolean;
  accentHex: string;
}): Promise<boolean> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.presentNativeTimerSheet) return false;
  try {
    await plugin.presentNativeTimerSheet(opts);
    return true;
  } catch {
    return false;
  }
}

export function subscribeNativeTimerActions(
  handler: (ev: NativeTimerActionEvent) => void
): () => void {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.addListener) return () => {};
  let handle: { remove: () => Promise<void> | void } | null = null;
  let disposed = false;

  try {
    const maybePromise = plugin.addListener('nativeTimerAction', (data) => {
      const rawAction = data?.action;
      if (
        rawAction !== 'set-mode' &&
        rawAction !== 'set-minutes' &&
        rawAction !== 'toggle-run' &&
        rawAction !== 'reset' &&
        rawAction !== 'lap' &&
        rawAction !== 'toggle-sound'
      ) {
        return;
      }
      handler({
        action: rawAction,
        mode: data?.mode === 'stopwatch' ? 'stopwatch' : data?.mode === 'countdown' ? 'countdown' : undefined,
        minutes: typeof data?.minutes === 'number' ? data.minutes : undefined
      });
    });
    if (maybePromise && typeof (maybePromise as Promise<unknown>).then === 'function') {
      void (maybePromise as Promise<{ remove: () => Promise<void> }>).then((h) => {
        if (disposed) {
          void h.remove();
        } else {
          handle = h;
        }
      });
    } else if (maybePromise) {
      handle = maybePromise as { remove: () => void };
    }
  } catch {
    // Ignore
  }

  return () => {
    disposed = true;
    try {
      void handle?.remove();
    } catch {
      // Ignore
    }
  };
}

export async function presentNativeSpotlight(opts: {
  isDark: boolean;
  isEnglish: boolean;
  accentHex: string;
  files: Array<{
    path: string;
    title: string;
    subtitle?: string;
    badge?: string;
    symbol?: string;
    tintHex?: string;
  }>;
  commands: Array<{
    id: string;
    title: string;
    subtitle?: string;
    shortcut?: string;
    symbol?: string;
    tintHex?: string;
  }>;
}): Promise<NativeSpotlightResult | null> {
  const plugin = getNativeIpadPlugin();
  if (!plugin?.presentNativeSpotlight) return null;
  try {
    return await plugin.presentNativeSpotlight(opts);
  } catch {
    return null;
  }
}
