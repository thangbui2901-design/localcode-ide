import React, {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState
} from 'react';
import type * as monaco from 'monaco-editor';
import { getLoadedMonaco, onMonacoReady } from './utils/monacoRuntime';
import { FileTypeIcon } from './components/FileTypeIcon';
import {
  Play,
  Square,
  Palette,
  FolderOpen,
  Search,
  Settings,
  Columns,
  Columns2,
  Rows2,
  ArrowLeftRight,
  Sparkles,
  Wand2,
  Download,
  Upload,
  PanelLeft,
  PanelBottom,
  X,
  Plus,
  MoreHorizontal,
  Cpu,
  Check,
  CheckCheck,
  Maximize2,
  Minimize2,
  Radio,
  ImagePlus,
  Home,
  Command,
  ListTree,
  ChevronRight,
  History,
  BookOpen,
  Fingerprint,
  Trophy,
  Activity,
  Terminal,
  Database,
  Globe,
  FilePlus,
  Trash2
} from 'lucide-react';
import { GitHubLogo } from './components/GitHubLogo';
import { GoogleDriveLogo } from './components/GoogleDriveLogo';
import { SeasonalHeaderGarland } from './components/SeasonalAmbient';
import {
  CompilerSettings,
  EditorSettings,
  ExecutionMode,
  FileNode,
  IdeDiagnostic,
  SupportedLanguage,
  TestCaseItem,
  TestCaseResult,
  WorkspaceFile
} from './types/ide';
import { useViewport } from './hooks/useViewport';
import { useLspClient } from './hooks/useLspClient';
import { useLocalSnapshots } from './hooks/useLocalSnapshots';
import type { FileSnapshot } from './services/localSnapshots';
import { useI18n } from './utils/i18n';
import {
  WorkspaceProfile,
  WorkspaceTemplate,
  createIdbFolder,
  createWorkspace,
  deleteIdbEntry,
  deleteWorkspace,
  exportIdbWorkspaceJson,
  getActiveWorkspace,
  importIdbWorkspaceJson,
  listWorkspaces,
  loadIdbWorkspace,
  renameIdbEntry,
  renameWorkspace,
  saveIdbFile,
  setActiveWorkspaceId
} from './services/indexedDbWorkspace';
import {
  executeWithPiston,
  isOfflineCppPreloaded,
  preloadOfflineCppCompiler,
  releaseIdleRuntimes,
  terminateCloudExecution
} from './services/pistonRunner';
import {
  inspectImportedSqliteFile,
  type SqlExecutionPayload
} from './services/sqlRunner';
import {
  CursorPosition,
  loadWorkspaceSession,
  saveWorkspaceSession
} from './services/sessionPersistence';
import { ExplorerSidebar } from './components/ExplorerSidebar';
import { SearchSidebar } from './components/SearchSidebar';
import type { EditorCodeSelection } from './components/CodeEditor';
import { BottomPanel, TerminalChunk } from './components/BottomPanel';
import { StatusBar } from './components/StatusBar';
import { CustomSelect } from './components/CustomSelect';
import { MobileCodingToolbar } from './components/MobileCodingToolbar';
import { MobileNav, MobileTab } from './components/MobileNav';
import { HeaderTimer } from './components/HeaderTimer';
import { QuickThemePicker } from './components/QuickThemePicker';
import { FloatingToast, ToastItem, ToastTone } from './components/FloatingToast';
import {
  DynamicIslandLive,
  INTERNAL_WORKSPACE_DRAG_MIME,
  IslandDragPayload,
  IslandDriveUploadState,
  IslandDropSlot,
  IslandShelfItem
} from './components/DynamicIslandLive';
import {
  ensureAppDriveFolders,
  isAbortError as isDriveAbortError,
  isDriveAuthError,
  loadGoogleDriveSession,
  uploadToGoogleDrive
} from './services/googleDriveSync';
import { focusTimerActions, useFocusTimerActive } from './utils/focusTimerStore';
import { cursorPosActions } from './utils/cursorPosStore';
import { islandDragActions, useIslandDragActive } from './utils/islandDragStore';
import { islandLiveActions, useIslandLive } from './utils/islandLiveStore';
import { FloatingPipWindow } from './components/FloatingPipWindow';
import { HeroMorphOverlay, HeroMorphSnapshot } from './components/HeroMorphOverlay';
import { HomeScreen, NewProjectTemplate, QuickStartKind } from './components/HomeScreen';
import type { PaletteCommand } from './components/CommandPalette';
import { SplashScreen } from './components/SplashScreen';
import { OutlinePanel, ActiveBreadcrumbSymbolPill } from './components/ipad/OutlinePanel';
import { DropZoneOverlay } from './components/ipad/DropZoneOverlay';
import { LeftActivityPill } from './components/ipad/LeftActivityPill';
import { IpadRightTool } from './components/ipad/IpadFloatingDock';

// Tải lười (Code-Splitting) Monaco Editor, SQL Studio, Spotlight & các panel/modal phụ để khởi động siêu nhẹ & tiết kiệm RAM trên iOS/iPadOS
const CodeEditor = lazy(() =>
  import('./components/CodeEditor').then((m) => ({ default: m.CodeEditor }))
);
const SqlStudioPane = lazy(() =>
  import('./components/SqlStudioPane').then((m) => ({ default: m.SqlStudioPane }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const WebPreviewPane = lazy(() =>
  import('./components/WebPreviewPane').then((m) => ({ default: m.WebPreviewPane }))
);
const MarkdownPreviewPane = lazy(() =>
  import('./components/MarkdownPreviewPane').then((m) => ({ default: m.MarkdownPreviewPane }))
);
const PencilScratchpad = lazy(() =>
  import('./components/ipad/PencilScratchpad').then((m) => ({ default: m.PencilScratchpad }))
);
const ProblemNotesPane = lazy(() =>
  import('./components/ipad/ProblemNotesPane').then((m) => ({ default: m.ProblemNotesPane }))
);
const AiAssistantPane = lazy(() => import('./components/ipad/AiAssistantPane'));
const GitHubPanel = lazy(() =>
  import('./components/ipad/GitHubPanel').then((m) => ({ default: m.GitHubPanel }))
);
const GoogleDrivePanel = lazy(() =>
  import('./components/ipad/GoogleDrivePanel').then((m) => ({ default: m.GoogleDrivePanel }))
);
const PdfSlideViewerPane = lazy(() =>
  import('./components/ipad/PdfSlideViewerPane').then((m) => ({ default: m.PdfSlideViewerPane }))
);
import type { DrivePanelTab } from './components/ipad/GoogleDrivePanel';
import type { ActivePdfDocument } from './components/ipad/PdfSlideViewerPane';
import {
  IDB_HD_WALLPAPER_REF,
  loadHdWallpaperBlob,
  saveHdWallpaperBlob
} from './utils/wallpaperVault';
const CppStlCheatSheet = lazy(() => import('./components/ipad/CppStlCheatSheet'));
const DsaArenaModal = lazy(() => import('./components/ipad/DsaArenaModal'));
import type { DsaArenaProblem } from './data/dsaArenaProblems';
import {
  linkFileToArenaProblem,
  loadActivityState,
  recordArenaSubmission,
  recordCodingActivity
} from './services/activityTracker';
import {
  ContestPresetId,
  ContestSession,
  appendContestHistory,
  createContestSession,
  getArenaProblemById,
  loadActiveContest,
  saveActiveContest
} from './services/contestEngine';
import { ContestHudBar } from './components/ipad/ContestHudBar';
const ContestScorecardModal = lazy(() => import('./components/ipad/ContestScorecardModal'));
import type { AiAutoPromptRequest } from './components/ipad/AiAssistantPane';
import type { AutoFixJudgeSummary } from './services/aiAutoFixLoop';
import { AiSettings, loadAiSettings, saveAiSettings } from './services/geminiAi';
import {
  GitHubFileChange,
  GitHubSettings,
  computeWorkspaceDiff,
  loadGitHubSettings,
  loadRemoteBaseline,
  saveGitHubSettings
} from './services/githubSync';
import { formatCodeAsync } from './services/codeFormatter';
import { fixJavaScript, lintJavaScript } from './services/jsLinter';
const DiffViewerModal = lazy(() =>
  import('./components/ipad/DiffViewerModal').then((m) => ({ default: m.DiffViewerModal }))
);
import type { AiDiffProposal, DiffModalMode, GitDiffPreview } from './components/ipad/DiffViewerModal';
const VirtualTrackpad = lazy(() =>
  import('./components/ipad/VirtualTrackpad').then((m) => ({ default: m.VirtualTrackpad }))
);
const KeyboardShortcutsHud = lazy(() =>
  import('./components/ipad/KeyboardShortcutsHud').then((m) => ({
    default: m.KeyboardShortcutsHud
  }))
);
import { downloadZipArchive } from './utils/zipExporter';
import {
  VisualPreferences,
  getLanguageAmbientColors,
  loadVisualPreferences,
  resolveActiveSeason,
  resolveWallpaperStyle,
  saveVisualPreferences
} from './utils/visualPrefs';
import {
  ensurePointerOriginTracker,
  runThemeRippleTransition
} from './utils/themeTransition';
import {
  isNativeMotionAvailable,
  runNativePageTransition,
  syncNativeBackdropColor
} from './utils/nativeMotion';
import {
  hapticCelebration,
  hapticError,
  hapticLight,
  hapticMedium,
  hapticSelection,
  hapticSuccess,
  hapticWarning,
  isHapticsEnabled,
  isNativeIosFilesSyncAvailable,
  setHapticsEnabled,
  syncWorkspaceWithDeviceFiles
} from './utils/iosNative';
import {
  KEYCHAIN_KEYS,
  NativeBiometricStatus,
  NativeDroppedFile,
  NativeIncomingFile,
  NativeLinkedFolderInfo,
  NativeSpotlightOpenEvent,
  authenticateNativeBiometric,
  cancelNativeLocalNotifications,
  configureNativeKeyboardBar,
  consumePendingIncomingFiles,
  consumePendingQuickAction,
  consumePendingSpotlightItem,
  getNativeBiometricStatus,
  getNativeDisplayEnvironment,
  getNativeHardwareKeyboardStatus,
  getNativeLinkedFolderInfo,
  getNativeNetworkStatus,
  indexNativeWorkspaceSpotlight,
  isBiometricAppLockEnabled,
  isNativeIpadBridgeAvailable,
  nativeKeychainDelete,
  nativeKeychainGet,
  nativeKeychainSet,
  pickNativeWorkspaceFolder,
  presentNativeActionSheet,
  presentNativeSpotlight,
  presentNativeThemeSheet,
  presentNativeTimerSheet,
  pullFilesFromNativeFolder,
  pushFilesToNativeFolder,
  registerNativeKeyCommands,
  scheduleNativeLocalNotification,
  setNativeKeepAwake,
  shareBlobNative,
  subscribeNativeAppLaunchEvents,
  subscribeNativeDropHover,
  subscribeNativeDroppedFiles,
  subscribeNativeHardwareAndSystemEvents,
  subscribeNativeKeyboardEvents,
  subscribeNativeSpotlightAndLifecycle,
  subscribeNativeTimerActions,
  unlinkNativeWorkspaceFolder
} from './utils/nativeIpadBridge';
import { UI_THEMES, UiThemeId, getThemeById } from './utils/themes';

export type { UiThemeId };
export type UiDensity = 'bento' | 'compact';

interface HeaderSpotlightPillProps {
  occupiedBase: boolean;
  activeSeason: 'none' | 'christmas' | 'tet';
  activeFilePath?: string;
  placeholder: string;
  title: string;
  seasonTitle: string;
  onOpen: () => void;
}

/**
 * Isolated center Spotlight search pill that subscribes directly to `useIslandDragActive()`
 * so starting/ending a drag NEVER triggers a 10,500-line App.tsx re-render.
 */
const HeaderSpotlightPill: React.FC<HeaderSpotlightPillProps> = React.memo(
  ({ occupiedBase, activeSeason, activeFilePath, placeholder, title, seasonTitle, onOpen }) => {
    const isDragging = useIslandDragActive();
    const hidden = occupiedBase || isDragging;
    const isApplePlatform =
      typeof navigator !== 'undefined' &&
      /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

    return (
      <button
        type="button"
        onClick={onOpen}
        aria-hidden={hidden || undefined}
        tabIndex={hidden ? -1 : 0}
        style={{
          backgroundColor: 'var(--bg-panel)',
          boxShadow:
            activeSeason === 'christmas'
              ? 'var(--shadow-card), inset 0 1px 0 rgba(186, 230, 253, 0.24)'
              : activeSeason === 'tet'
                ? 'var(--shadow-card), inset 0 1px 0 rgba(251, 191, 36, 0.28)'
                : 'var(--shadow-card)',
          color: 'var(--text-secondary)',
          opacity: hidden ? 0 : 1,
          transform: hidden ? 'translate3d(0, -6px, 0) scale(0.92)' : 'translate3d(0, 0, 0) scale(1)',
          pointerEvents: hidden ? 'none' : 'auto',
          transition: hidden
            ? 'opacity 0.16s cubic-bezier(0.32, 0.72, 0, 1), transform 0.24s cubic-bezier(0.32, 0.72, 0, 1)'
            : 'opacity 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.06s, transform 0.4s cubic-bezier(0.22, 1, 0.36, 1) 0.04s, background-color 0.2s ease',
          willChange: 'transform, opacity'
        }}
        className="liquid-glass-surface vscode-chrome-pill relative z-10 hidden sm:flex flex-1 max-w-md h-9 px-3.5 rounded-full items-center justify-between gap-2 text-xs hover:bg-[var(--bg-panel-alt)] min-w-0"
        title={title}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Search size={13} className="shrink-0 opacity-70" />
          <span className="truncate font-normal opacity-85" style={{ color: 'var(--text-primary)' }}>
            {activeFilePath || placeholder}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {activeSeason !== 'none' && (
            <span aria-hidden="true" className="text-[11px] leading-none opacity-85" title={seasonTitle}>
              {activeSeason === 'christmas' ? '❄️' : '🌸'}
            </span>
          )}
          <kbd
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="px-2 py-0.5 rounded-full font-mono text-[10px] shrink-0"
          >
            {isApplePlatform ? '⌘P' : 'Ctrl+P'}
          </kbd>
        </div>
      </button>
    );
  }
);

function getAllMonacoNamespaces(): Array<typeof monaco> {
  const namespaces: Array<typeof monaco> = [];
  const loaded = getLoadedMonaco();
  if (loaded?.languages && loaded?.editor) {
    namespaces.push(loaded);
  }
  if (typeof window !== 'undefined') {
    const winMonaco = (window as any).monaco;
    if (winMonaco?.languages && winMonaco?.editor && !namespaces.includes(winMonaco)) {
      namespaces.push(winMonaco);
    }
  }
  return namespaces;
}

function ensureBuiltInIntelliSense() {
  // Đã chuyển sang CodeEditor.tsx
}

function applyEnhancedEditorBehavior(_editor: monaco.editor.ICodeEditor) {
  // Đã chuyển sang CodeEditor.tsx
}

function applyMonacoThemeForUi(themeId: UiThemeId) {
  const themeMeta = getThemeById(themeId);
  const accentHex = themeMeta.accentSwatch;
  const syn = themeMeta.syntax;
  getAllMonacoNamespaces().forEach((m) => {
    try {
      if (themeMeta.mode === 'dark') {
        m.editor.defineTheme('vs-dark-modern', {
          base: 'vs-dark',
          inherit: true,
          rules: [
            { token: 'comment', foreground: syn.comment, fontStyle: 'italic' },
            { token: 'keyword', foreground: syn.keyword, fontStyle: 'bold' },
            { token: 'string', foreground: syn.string },
            { token: 'number', foreground: syn.number },
            { token: 'type', foreground: syn.type }
          ],
          colors: {
            'editor.background': themeMeta.bgSwatch,
            'editor.foreground': syn.foreground,
            'editor.lineHighlightBackground': '#FFFFFF08',
            'editor.selectionBackground': `${accentHex}38`,
            'editorCursor.foreground': accentHex,
            'editorLineNumber.foreground': syn.lineNumber,
            'editorLineNumber.activeForeground': accentHex,
            'editorIndentGuide.background1': '#FFFFFF10',
            'editorIndentGuide.activeBackground1': `${accentHex}55`,
            'menu.background': themeMeta.bgSwatch,
            'menu.foreground': syn.foreground,
            'menu.selectionBackground': `${accentHex}2E`,
            'menu.selectionForeground': syn.foreground,
            'menu.separatorBackground': '#FFFFFF14',
            'menu.border': '#FFFFFF1A',
            'editorWidget.background': themeMeta.bgSwatch,
            'editorWidget.foreground': syn.foreground,
            'editorWidget.border': '#FFFFFF14',
            'editorSuggestWidget.background': themeMeta.bgSwatch,
            'editorSuggestWidget.selectedBackground': `${accentHex}2A`,
            'editorHoverWidget.background': themeMeta.bgSwatch,
            'quickInput.background': themeMeta.bgSwatch,
            'quickInput.foreground': syn.foreground,
            'quickInputList.focusBackground': `${accentHex}28`,
            focusBorder: '#00000000'
          }
        });
        m.editor.setTheme('vs-dark-modern');
      } else {
        m.editor.defineTheme('code-ide-light', {
          base: 'vs',
          inherit: true,
          rules: [
            { token: 'comment', foreground: syn.comment, fontStyle: 'italic' },
            { token: 'keyword', foreground: syn.keyword, fontStyle: 'bold' },
            { token: 'string', foreground: syn.string },
            { token: 'number', foreground: syn.number },
            { token: 'type', foreground: syn.type }
          ],
          colors: {
            'editor.background': themeMeta.bgSwatch,
            'editor.foreground': syn.foreground,
            'editor.lineHighlightBackground': '#00000006',
            'editor.selectionBackground': `${accentHex}24`,
            'editorCursor.foreground': accentHex,
            'editorLineNumber.foreground': syn.lineNumber,
            'editorLineNumber.activeForeground': accentHex,
            'editorIndentGuide.background1': '#00000010',
            'editorIndentGuide.activeBackground1': `${accentHex}55`,
            'menu.background': themeMeta.bgSwatch,
            'menu.foreground': syn.foreground,
            'menu.selectionBackground': `${accentHex}22`,
            'menu.selectionForeground': syn.foreground,
            'menu.separatorBackground': '#00000014',
            'menu.border': '#00000014',
            'editorWidget.background': themeMeta.bgSwatch,
            'editorWidget.foreground': syn.foreground,
            'editorWidget.border': '#00000012',
            'editorSuggestWidget.background': themeMeta.bgSwatch,
            'editorSuggestWidget.selectedBackground': `${accentHex}1F`,
            'editorHoverWidget.background': themeMeta.bgSwatch,
            'quickInput.background': themeMeta.bgSwatch,
            'quickInput.foreground': syn.foreground,
            'quickInputList.focusBackground': `${accentHex}1D`,
            focusBorder: '#00000000'
          }
        });
        m.editor.setTheme('code-ide-light');
      }
    } catch {
      // Bỏ qua nếu Monaco chưa mount xong
    }
  });
}

function detectLanguage(fileName: string): SupportedLanguage {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.py')) return 'python';
  if (lower.endsWith('.c')) return 'c';
  if (lower.endsWith('.java')) return 'java';
  if (lower.endsWith('.cs')) return 'csharp';
  if (lower.endsWith('.sql')) return 'sql';
  if (lower.endsWith('.md')) return 'markdown';
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.ts') || lower.endsWith('.tsx')) return 'typescript';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.jsx')) return 'javascript';
  if (lower.endsWith('.json')) return 'json';
  if (/\.(txt|in|inp|out|csv|dat|log)$/i.test(lower)) return 'plaintext';
  if (/\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i.test(lower)) return 'asset';
  return 'cpp';
}

function isWebLanguage(lang?: SupportedLanguage): boolean {
  return (
    lang === 'html' ||
    lang === 'css' ||
    lang === 'javascript' ||
    lang === 'typescript' ||
    lang === 'json' ||
    lang === 'asset'
  );
}

/** True when a plain `.ts` file has no sibling HTML and no React/DOM calls → run directly in offline TS Console */
function isStandaloneTsConsoleFile(file: WorkspaceFile, allFiles: WorkspaceFile[]): boolean {
  if (file.language !== 'typescript') return false;
  if (file.name.toLowerCase().endsWith('.tsx')) return false;
  const dir = file.path.includes('/') ? file.path.slice(0, file.path.lastIndexOf('/')) : '';
  const hasSiblingHtml = allFiles.some(
    (f) =>
      f.language === 'html' &&
      (f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : '') === dir
  );
  if (hasSiblingHtml) return false;
  if (
    /from\s+['"]react(?:-dom)?(?:\/client)?['"]|\bdocument\.(?:getElementById|querySelector|createElement|body)\b/.test(
      file.content
    )
  ) {
    return false;
  }
  return true;
}

function getFileBadgeColor(lang: SupportedLanguage): string {
  if (lang === 'python') return 'bg-emerald-500/15 text-emerald-500';
  if (lang === 'c') return 'bg-sky-500/15 text-sky-500';
  if (lang === 'java') return 'bg-orange-500/15 text-orange-400';
  if (lang === 'csharp') return 'bg-violet-500/15 text-violet-400';
  if (lang === 'sql') return 'bg-cyan-500/15 text-cyan-400';
  if (lang === 'typescript') return 'bg-blue-500/15 text-blue-400';
  if (lang === 'markdown') return 'bg-amber-500/15 text-amber-500';
  if (lang === 'html') return 'bg-orange-500/15 text-orange-500';
  if (lang === 'css') return 'bg-cyan-500/15 text-cyan-500';
  if (lang === 'javascript') return 'bg-yellow-500/15 text-yellow-500';
  if (lang === 'json') return 'bg-lime-500/15 text-lime-500';
  if (lang === 'asset') return 'bg-pink-500/15 text-pink-500';
  return 'bg-violet-500/15 text-violet-500';
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function useMountOnce(active: boolean): boolean {
  const [mounted, setMounted] = useState(active);
  useEffect(() => {
    if (active && !mounted) setMounted(true);
  }, [active, mounted]);
  return mounted;
}

export default function App() {
  const { isEn, pick } = useI18n();
  const { breakpoint, width, height, isKeyboardOpen } = useViewport();
  const primaryEditorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const secondaryEditorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const runWsRef = useRef<WebSocket | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const sidebarAssetInputRef = useRef<HTMLInputElement | null>(null);

  const liveContentMapRef = useRef<Record<string, string>>({});

  const [toast, setToast] = useState<ToastItem | null>(null);
  const [heroMorph, setHeroMorph] = useState<HeroMorphSnapshot | null>(null);
  const heroNavTimerRef = useRef<number | null>(null);
  const lastHeroCardRef = useRef<{
    rect: { left: number; top: number; width: number; height: number };
    accentTint?: string;
  } | null>(null);
  const handleHeroMorphDone = useCallback(() => setHeroMorph(null), []);
  const [consolePipOpen, setConsolePipOpen] = useState(false);
  const [lastSavedAt, setLastSavedAt] = useState<number>(0);
  const [editorEdgePulse, setEditorEdgePulse] = useState<{
    kind: 'ac' | 'ce' | 'flash';
    seq: number;
  } | null>(null);
  const editorEdgeTimerRef = useRef<number | null>(null);

  const triggerEditorEdge = useCallback((kind: 'ac' | 'ce' | 'flash') => {
    if (editorEdgeTimerRef.current) window.clearTimeout(editorEdgeTimerRef.current);
    setEditorEdgePulse({ kind, seq: Date.now() });
    editorEdgeTimerRef.current = window.setTimeout(() => {
      setEditorEdgePulse(null);
    }, kind === 'ac' ? 1450 : kind === 'ce' ? 1050 : 680);
  }, []);

  const showToast = useCallback((message: string, tone: ToastTone = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now() + Math.random(), message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 1850);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const [uiTheme, setUiTheme] = useState<UiThemeId>(() => {
    const saved = localStorage.getItem('codeide_ui_theme') as UiThemeId | null;
    return UI_THEMES.some((t) => t.id === saved) ? (saved as UiThemeId) : 'midnight-indigo';
  });

  const [uiDensity, setUiDensity] = useState<UiDensity>(() => {
    const saved = localStorage.getItem('codeide_ui_density');
    return saved === 'compact' ? 'compact' : 'bento';
  });

  const [typingSound, setTypingSound] = useState<boolean>(() => {
    const saved = localStorage.getItem('codeide_typing_sound');
    return saved === null ? true : saved === 'true';
  });

  const [hapticsEnabled, setHapticsEnabledState] = useState<boolean>(() => isHapticsEnabled());
  const [isSyncingFiles, setIsSyncingFiles] = useState<boolean>(false);
  const [offlineCppState, setOfflineCppState] = useState<'idle' | 'loading' | 'ready'>(() =>
    isOfflineCppPreloaded() ? 'ready' : 'idle'
  );
  const [offlineCppPercent, setOfflineCppPercent] = useState<number>(() =>
    isOfflineCppPreloaded() ? 100 : 0
  );

  const handleChangeHapticsEnabled = useCallback((enabled: boolean) => {
    setHapticsEnabled(enabled);
    setHapticsEnabledState(enabled);
  }, []);

  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [splashPhase, setSplashPhase] = useState<'active' | 'exiting' | 'done'>('active');
  const [showHomeScreen, setShowHomeScreenRaw] = useState<boolean>(true);
  const showHomeScreenRef = useRef<boolean>(true);
  showHomeScreenRef.current = showHomeScreen;

  // Khi cài trên iPad/iPhone (.ipa), mọi thao tác chuyển Home <-> Editor tự động chạy
  // bằng Swift Native UINavigationController Parallax Spring (120Hz Metal CoreAnimation)!
  const setShowHomeScreen = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(showHomeScreenRef.current) : next;
    if (resolved === showHomeScreenRef.current) return;
    showHomeScreenRef.current = resolved;
    const direction: 'push' | 'pop' = resolved ? 'pop' : 'push';
    if (isNativeMotionAvailable()) {
      void runNativePageTransition(direction, () => {
        setShowHomeScreenRaw(resolved);
      });
    } else {
      setShowHomeScreenRaw(resolved);
    }
  }, []);
  const [zenMode, setZenMode] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [celebrateKey, setCelebrateKey] = useState(0);
  const [visualPrefs, setVisualPrefs] = useState<VisualPreferences>(() => loadVisualPreferences());
  const dsaModeEnabled = visualPrefs.dsaMode !== false;

  useEffect(() => {
    ensurePointerOriginTracker();
  }, []);

  const [sheetDragY, setSheetDragY] = useState(0);
  const sheetDragStartRef = useRef<number | null>(null);
  const edgeSwipeStartRef = useRef<{ x: number; y: number } | null>(null);

  const handleUpdateVisualPrefs = useCallback((patch: Partial<VisualPreferences>) => {
    setVisualPrefs((prev) => {
      const next = { ...prev, ...patch };
      saveVisualPreferences(next);
      return next;
    });
  }, []);

  const [hdWallpaperUrl, setHdWallpaperUrl] = useState<string | null>(null);
  const hdWallpaperUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (visualPrefs.customWallpaper !== IDB_HD_WALLPAPER_REF) return;
    if (hdWallpaperUrlRef.current) return;
    let cancelled = false;
    void loadHdWallpaperBlob().then((res) => {
      if (cancelled || !res?.blob) return;
      const url = URL.createObjectURL(res.blob);
      hdWallpaperUrlRef.current = url;
      setHdWallpaperUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [visualPrefs.customWallpaper]);

  useEffect(() => {
    return () => {
      if (hdWallpaperUrlRef.current) {
        URL.revokeObjectURL(hdWallpaperUrlRef.current);
        hdWallpaperUrlRef.current = null;
      }
    };
  }, []);

  const wallpaperStyle = useMemo(
    () => resolveWallpaperStyle(visualPrefs, hdWallpaperUrl),
    [visualPrefs, hdWallpaperUrl]
  );

  const lastAppliedMonacoKeyRef = useRef<string>('');
  const isThemeRipplingRef = useRef<boolean>(false);
  const activeThemeRef = useRef<UiThemeId>(uiTheme);
  activeThemeRef.current = isThemeRipplingRef.current ? activeThemeRef.current : uiTheme;

  const syncThemeMetadataAndEditor = useCallback(
    (themeId: UiThemeId) => {
      const meta = getThemeById(themeId);
      localStorage.setItem('codeide_ui_theme', themeId);
      document.documentElement.setAttribute('data-ui-theme', themeId);
      document.documentElement.classList.toggle('dark', meta.mode === 'dark');
      document.documentElement.style.colorScheme = meta.mode;

      const themeMeta = document.querySelector('meta[name="theme-color"]');
      if (themeMeta) themeMeta.setAttribute('content', meta.bgSwatch);
      syncNativeBackdropColor(meta.canvasBg);

      const iosStatusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
      if (iosStatusMeta) {
        iosStatusMeta.setAttribute('content', meta.mode === 'light' ? 'default' : 'black-translucent');
      }
      try {
        const capStatusBar = (window as any).Capacitor?.Plugins?.StatusBar;
        if (capStatusBar?.setStyle) {
          void capStatusBar.setStyle({
            style: meta.mode === 'light' ? 'LIGHT' : 'DARK'
          });
        }
      } catch {
        // Bỏ qua nếu chạy trên trình duyệt web thông thường
      }

      setEditorSettings((prev) =>
        prev.theme === meta.monacoTheme ? prev : { ...prev, theme: meta.monacoTheme }
      );

      if (lastAppliedMonacoKeyRef.current !== themeId && getAllMonacoNamespaces().length > 0) {
        applyMonacoThemeForUi(themeId);
        lastAppliedMonacoKeyRef.current = themeId;
      }
    },
    []
  );

  const handleChangeUiTheme = useCallback(
    (nextTheme: UiThemeId, toastLabel?: string) => {
      if (nextTheme === activeThemeRef.current) return;
      activeThemeRef.current = nextTheme;
      hapticSelection();
      const nextMeta = getThemeById(nextTheme);
      const ringAccent = nextMeta.accentSwatch;

      isThemeRipplingRef.current = true;

      runThemeRippleTransition(
        () => {
          // Siêu nhẹ (< 0.5ms): chỉ đổi attribute CSS biến màu (KHÔNG chạy flushSync re-render 4.500 dòng App.tsx!)
          document.documentElement.setAttribute('data-ui-theme', nextTheme);

          if (!showHomeScreen && getAllMonacoNamespaces().length > 0) {
            applyMonacoThemeForUi(nextTheme);
            lastAppliedMonacoKeyRef.current = nextTheme;
          }
        },
        {
          targetBg: nextMeta.canvasBg,
          accentColor: ringAccent,
          onFinished: () => {
            // Đồng bộ React state sau khi sóng tròn đã chạy xong 100% -> 0 khựng ở cả đầu lẫn cuối!
            startTransition(() => {
              setUiTheme(nextTheme);
              if (toastLabel) {
                showToast(toastLabel, 'info');
              }
            });

            const runDeferredMeta = () => {
              isThemeRipplingRef.current = false;
              syncThemeMetadataAndEditor(nextTheme);
            };

            const ric = (window as unknown as {
              requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
            }).requestIdleCallback;
            if (ric) {
              ric(runDeferredMeta, { timeout: 140 });
            } else {
              window.setTimeout(runDeferredMeta, 32);
            }
          }
        }
      );
    },
    [uiTheme, showHomeScreen, showToast, syncThemeMetadataAndEditor]
  );
  const [pinnedPaths, setPinnedPaths] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('codeide_pinned_paths');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [testCasesByFile, setTestCasesByFile] = useState<Record<string, TestCaseItem[]>>(() => {
    try {
      const raw = localStorage.getItem('codeide_test_cases_v1');
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [testResultsByFile, setTestResultsByFile] = useState<
    Record<string, Record<string, TestCaseResult>>
  >({});
  const [isRunningTests, setIsRunningTests] = useState(false);
  const [stlCheatSheetOpen, setStlCheatSheetOpen] = useState(false);
  const [dsaArenaOpen, setDsaArenaOpen] = useState(false);
  const [arenaInitialProblemId, setArenaInitialProblemId] = useState<string | null>(null);
  const [activeContest, setActiveContest] = useState<ContestSession | null>(() => loadActiveContest());
  const [contestScorecard, setContestScorecard] = useState<ContestSession | null>(null);
  const [contestNowMs, setContestNowMs] = useState<number>(() => Date.now());

  const contestExamLocked = Boolean(
    dsaModeEnabled && activeContest && activeContest.examLockEnabled && activeContest.finishedAt === null
  );
  const contestRemainingSec = activeContest
    ? Math.max(0, activeContest.durationSec - Math.floor((contestNowMs - activeContest.startedAt) / 1000))
    : 0;

  useEffect(() => {
    saveActiveContest(activeContest);
  }, [activeContest]);

  useEffect(() => {
    if (!dsaModeEnabled) {
      setDsaArenaOpen(false);
      setStlCheatSheetOpen(false);
      setContestScorecard(null);
    }
  }, [dsaModeEnabled]);
  const [ocrAutoScanTrigger, setOcrAutoScanTrigger] = useState(0);
  const [spotlightIndexedCount, setSpotlightIndexedCount] = useState(0);
  const [biometricStatus, setBiometricStatus] = useState<NativeBiometricStatus | null>(null);
  const [isBiometricLocked, setIsBiometricLocked] = useState<boolean>(() =>
    isNativeIpadBridgeAvailable() && isBiometricAppLockEnabled()
  );
  const [biometricUnlockError, setBiometricUnlockError] = useState<string | null>(null);
  const [isAuthenticatingBiometric, setIsAuthenticatingBiometric] = useState(false);
  const isAuthenticatingBiometricRef = useRef(false);
  const lastBiometricUnlockAtRef = useRef(0);

  const currentThemeObj = UI_THEMES.find((t) => t.id === uiTheme) || UI_THEMES[0];

  useEffect(() => {
    try {
      localStorage.setItem('codeide_pinned_paths', JSON.stringify(pinnedPaths));
    } catch {
      // Bỏ qua
    }
  }, [pinnedPaths]);

  useEffect(() => {
    try {
      localStorage.setItem('codeide_test_cases_v1', JSON.stringify(testCasesByFile));
    } catch {
      // Bỏ qua
    }
  }, [testCasesByFile]);

  useEffect(() => {
    localStorage.setItem('codeide_typing_sound', String(typingSound));
  }, [typingSound]);

  useEffect(() => {
    const syncAllMonaco = (force = false) => {
      const namespaces = getAllMonacoNamespaces();
      if (namespaces.length === 0) return;
      if (!force && (isThemeRipplingRef.current || lastAppliedMonacoKeyRef.current === uiTheme)) return;
      ensureBuiltInIntelliSense();
      applyMonacoThemeForUi(uiTheme);
      lastAppliedMonacoKeyRef.current = uiTheme;
      namespaces.forEach((m) => {
        m.editor.getEditors().forEach((ed) => applyEnhancedEditorBehavior(ed));
      });
      if (primaryEditorRef.current) applyEnhancedEditorBehavior(primaryEditorRef.current);
      if (secondaryEditorRef.current) applyEnhancedEditorBehavior(secondaryEditorRef.current);
    };

    const disposables: monaco.IDisposable[] = [];
    const unsubMonaco = onMonacoReady((m) => {
      syncAllMonaco(true);
      disposables.push(
        m.editor.onDidCreateEditor((ed) => {
          syncAllMonaco(true);
          applyEnhancedEditorBehavior(ed);
        })
      );
    });

    return () => {
      unsubMonaco();
      disposables.forEach((d) => d.dispose());
    };
  }, [uiTheme]);

  // Pre-warm lazy CodeEditor + Monaco chunk quietly during idle time AFTER initial paint
  useEffect(() => {
    let cancelled = false;
    const warm = () => {
      if (cancelled) return;
      void import('./components/CodeEditor');
    };
    const ric = (window as any).requestIdleCallback as
      | ((cb: () => void, opts?: { timeout: number }) => number)
      | undefined;
    if (typeof ric === 'function') {
      const id = ric(warm, { timeout: 1800 });
      return () => {
        cancelled = true;
        (window as any).cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(warm, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  // Đồng bộ Con trỏ phát sáng & Chế độ Kính mờ lên <html>
  useEffect(() => {
    const root = document.documentElement;
    root.style.removeProperty('--accent-primary');
    root.style.removeProperty('--accent-secondary');
    root.style.removeProperty('--accent-glow');
    root.style.removeProperty('--bg-active');

    const perfOn = Boolean(visualPrefs.performanceMode);
    const liquidOn = !perfOn && visualPrefs.liquidGlass !== false;
    const livingEdgeOn = !perfOn && visualPrefs.livingEdgeFeedback !== false;
    const cardTiltOn = !perfOn && visualPrefs.cardTilt3d !== false;
    root.setAttribute('data-perf-mode', perfOn ? 'true' : 'false');
    root.setAttribute('data-glow-caret', !perfOn && visualPrefs.glowCaret ? 'on' : 'off');
    root.setAttribute('data-liquid-glass', liquidOn ? 'true' : 'false');
    root.setAttribute('data-living-edge', livingEdgeOn ? 'true' : 'false');
    root.setAttribute('data-card-tilt', cardTiltOn ? 'true' : 'false');
    root.removeAttribute('data-film-grain');
    root.setAttribute('data-wallpaper-active', !perfOn && wallpaperStyle ? 'true' : 'false');
    root.style.setProperty('--glass-blur', perfOn ? '0px' : `${visualPrefs.glassBlur}px`);
    root.style.setProperty('--glass-opacity', perfOn ? '98%' : `${visualPrefs.glassOpacity}%`);
  }, [visualPrefs, wallpaperStyle]);

  // #2 Apple Liquid Glass Specular Rim — RAF-throttled pointer tracker updating --lg-x / --lg-y
  useEffect(() => {
    const active = !visualPrefs.performanceMode && visualPrefs.liquidGlass !== false;
    if (!active) return;

    let rafId = 0;
    let lastTarget: HTMLElement | null = null;
    let lastClientX = 0;
    let lastClientY = 0;

    const flush = () => {
      rafId = 0;
      if (!lastTarget) return;
      const rect = lastTarget.getBoundingClientRect();
      lastTarget.style.setProperty('--lg-x', `${Math.round(lastClientX - rect.left)}px`);
      lastTarget.style.setProperty('--lg-y', `${Math.round(lastClientY - rect.top)}px`);
    };

    const onPointerMove = (e: PointerEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.('.liquid-glass-surface') as HTMLElement | null;
      if (!target) return;
      lastTarget = target;
      lastClientX = e.clientX;
      lastClientY = e.clientY;
      if (!rafId) {
        rafId = window.requestAnimationFrame(flush);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [visualPrefs.performanceMode, visualPrefs.liquidGlass]);

  useEffect(() => {
    if (visualPrefs.floatingPipEnabled === false) {
      setConsolePipOpen(false);
      setGdrivePipOpen(false);
      setPdfPipOpen(false);
      setWebPreviewPipOpen(false);
      setMdPreviewPipOpen(false);
    }
  }, [visualPrefs.floatingPipEnabled]);

  const [mode, setMode] = useState<ExecutionMode>('standalone');
  const [tree, setTree] = useState<FileNode[]>([]);
  const [files, setFiles] = useState<WorkspaceFile[]>([]);
  const [openTabPaths, setOpenTabPaths] = useState<string[]>([]);

  const [primaryPath, setPrimaryPath] = useState<string | null>(null);
  const [secondaryPath, setSecondaryPath] = useState<string | null>(null);
  const [splitOpen, setSplitOpen] = useState(false);
  const [splitMounted, setSplitMounted] = useState(false);
  const [splitVisible, setSplitVisible] = useState(false);
  const [isResizingSplit, setIsResizingSplit] = useState(false);
  const [splitLayoutOverride, setSplitLayoutOverride] = useState<'auto' | 'horizontal' | 'vertical'>('auto');
  const [activePane, setActivePane] = useState<'primary' | 'secondary'>('primary');
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabElMapRef = useRef<Map<string, HTMLDivElement | null>>(new Map());
  const [tabPill, setTabPill] = useState<{ left: number; width: number; visible: boolean }>({
    left: 0,
    width: 0,
    visible: false
  });

  const [livePreviewOpen, setLivePreviewOpen] = useState(false);
  const [webPreviewPipOpen, setWebPreviewPipOpen] = useState(false);
  const [markdownPreviewOpen, setMarkdownPreviewOpen] = useState(false);
  const [mdPreviewPipOpen, setMdPreviewPipOpen] = useState(false);
  const [mdPreviewPipPath, setMdPreviewPipPath] = useState<string | null>(null);
  const [eslintFixableCount, setEslintFixableCount] = useState(0);
  const [previewHtmlPath, setPreviewHtmlPath] = useState<string | null>(null);
  const [liveRevision, setLiveRevision] = useState(0);

  const [activeLineCount, setActiveLineCount] = useState<number>(1);
  const [sidebarView, setSidebarView] = useState<'explorer' | 'search' | 'outline' | null>('explorer');
  const [bottomOpen, setBottomOpen] = useState(true);
  const [bottomHeight, setBottomHeight] = useState<number>(() => {
    const saved = Number(localStorage.getItem('codeide_bottom_height'));
    return saved >= 150 && saved <= 560 ? saved : 240;
  });

  // ===== iPad Pro Exclusive Layout & Tool States =====
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('codeide_sidebar_width'));
    return saved >= 195 && saved <= 420 ? saved : 256;
  });
  const [isResizingSidebar, setIsResizingSidebar] = useState(false);
  const [isResizingRightPanel, setIsResizingRightPanel] = useState(false);
  const [isResizingBottom, setIsResizingBottom] = useState(false);
  const [renderedSidebarView, setRenderedSidebarView] = useState<'explorer' | 'search' | 'outline'>(
    'explorer'
  );
  const [renderedRightKind, setRenderedRightKind] = useState<
    'scratchpad' | 'notes' | 'ai' | 'github' | 'gdrive' | 'pdf' | 'console'
  >('scratchpad');
  const [tabletDrawerMounted, setTabletDrawerMounted] = useState(false);
  const [tabletDrawerVisible, setTabletDrawerVisible] = useState(false);

  useEffect(() => {
    if (sidebarView) {
      setRenderedSidebarView(sidebarView);
    }
  }, [sidebarView]);

  useEffect(() => {
    if (breakpoint !== 'tablet') {
      setTabletDrawerMounted(false);
      setTabletDrawerVisible(false);
      return;
    }
    if (sidebarView) {
      setTabletDrawerMounted(true);
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setTabletDrawerVisible(true));
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setTabletDrawerVisible(false);
    const t = window.setTimeout(() => setTabletDrawerMounted(false), 300);
    return () => window.clearTimeout(t);
  }, [sidebarView, breakpoint]);
  const [splitRatio, setSplitRatio] = useState<number>(() => {
    const saved = Number(localStorage.getItem('codeide_split_ratio'));
    return saved >= 25 && saved <= 75 ? saved : 50;
  });
  const [consoleDock, setConsoleDock] = useState<'bottom' | 'right'>(() =>
    localStorage.getItem('codeide_console_dock') === 'right' ? 'right' : 'bottom'
  );
  const [rightPanelWidth, setRightPanelWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem('codeide_right_panel_width'));
    return saved >= 280 && saved <= 680 ? saved : 390;
  });
  const [ipadRightTool, setIpadRightTool] = useState<IpadRightTool>(null);

  useEffect(() => {
    if (ipadRightTool) {
      setRenderedRightKind(ipadRightTool);
    } else if (bottomOpen && consoleDock === 'right') {
      setRenderedRightKind('console');
    }
  }, [ipadRightTool, bottomOpen, consoleDock]);
  const [diffOpen, setDiffOpen] = useState(false);
  const [diffModalMode, setDiffModalMode] = useState<DiffModalMode>('snapshots');
  const [aiDiffProposal, setAiDiffProposal] = useState<AiDiffProposal | null>(null);
  const [gitDiffPreview, setGitDiffPreview] = useState<GitDiffPreview | null>(null);
  const {
    snapshotsStore,
    saveSnapshot,
    deleteSnapshot,
    reloadSnapshots
  } = useLocalSnapshots();
  const [trackpadOpen, setTrackpadOpen] = useState(false);
  const [shortcutsHudOpen, setShortcutsHudOpen] = useState(false);
  const [shortcutsHudHoldMode, setShortcutsHudHoldMode] = useState(false);
  const diffMounted = useMountOnce(diffOpen);
  const trackpadMounted = useMountOnce(trackpadOpen);
  const shortcutsHudMounted = useMountOnce(shortcutsHudOpen);
  const scratchpadMounted = useMountOnce(ipadRightTool === 'scratchpad');
  const notesMounted = useMountOnce(ipadRightTool === 'notes');
  const [aiSettings, setAiSettings] = useState<AiSettings>(() => loadAiSettings());
  const [mobileAiOpen, setMobileAiOpen] = useState(false);
  const [aiAutoPrompt, setAiAutoPrompt] = useState<AiAutoPromptRequest | null>(null);
  const [editorSelection, setEditorSelection] = useState<EditorCodeSelection | null>(null);
  const [sqlResult, setSqlResult] = useState<SqlExecutionPayload | null>(null);
  const [importedSqliteDb, setImportedSqliteDb] = useState<{
    name: string;
    bytes: Uint8Array;
  } | null>(null);
  const aiMounted = useMountOnce(ipadRightTool === 'ai' || mobileAiOpen);
  const [githubSettings, setGithubSettings] = useState<GitHubSettings>(() => loadGitHubSettings());
  const [mobileGitHubOpen, setMobileGitHubOpen] = useState(false);
  const githubMounted = useMountOnce(ipadRightTool === 'github' || mobileGitHubOpen);
  const [gdrivePipOpen, setGdrivePipOpen] = useState(false);
  const [pdfPipOpen, setPdfPipOpen] = useState(false);
  const [pdfPipOpacity, setPdfPipOpacity] = useState<number>(() => {
    try {
      const raw = Number(window.localStorage.getItem('codeide_pdf_pip_opacity_v1'));
      if (Number.isFinite(raw) && raw >= 55 && raw <= 100) return Math.round(raw);
    } catch {
      // ignore
    }
    return 100;
  });
  const [mobileGdriveOpen, setMobileGdriveOpen] = useState(false);
  const [mobilePdfOpen, setMobilePdfOpen] = useState(false);
  const [gdriveInitialTab, setGdriveInitialTab] = useState<DrivePanelTab>('backup');
  const [activePdfDoc, setActivePdfDoc] = useState<ActivePdfDocument | null>(null);
  const activePdfUrlRef = useRef<string | null>(null);
  const gdriveMounted = useMountOnce(ipadRightTool === 'gdrive' || mobileGdriveOpen || gdrivePipOpen);
  const pdfMounted = useMountOnce(ipadRightTool === 'pdf' || mobilePdfOpen || pdfPipOpen);

  useEffect(() => {
    return () => {
      if (activePdfUrlRef.current) {
        URL.revokeObjectURL(activePdfUrlRef.current);
        activePdfUrlRef.current = null;
      }
    };
  }, []);
  const [linkedIosFolder, setLinkedIosFolder] = useState<NativeLinkedFolderInfo>({ linked: false });

  const handleUpdateGitHubSettings = useCallback((patch: Partial<GitHubSettings>) => {
    setGithubSettings((prev) => {
      const next = { ...prev, ...patch };
      const nativeVault = isNativeIpadBridgeAvailable();
      if (typeof patch.token === 'string') {
        const cleaned = patch.token.trim();
        if (nativeVault) {
          if (cleaned) {
            void nativeKeychainSet(KEYCHAIN_KEYS.GITHUB_PAT, cleaned).then((saved) => {
              saveGitHubSettings(next, { omitToken: saved });
            });
          } else {
            void nativeKeychainDelete(KEYCHAIN_KEYS.GITHUB_PAT);
            saveGitHubSettings(next, { omitToken: true });
          }
        } else {
          saveGitHubSettings(next);
        }
      } else {
        saveGitHubSettings(next, { omitToken: nativeVault });
      }
      return next;
    });
  }, []);

  const githubPendingCount = useMemo(() => {
    if (!githubSettings.token.trim() || !githubSettings.owner || !githubSettings.repo) {
      return 0;
    }
    const baseline = loadRemoteBaseline(
      githubSettings.owner,
      githubSettings.repo,
      githubSettings.branch
    );
    if (!baseline) return 0;
    return computeWorkspaceDiff(files, baseline.files, githubSettings.scopeFolder).length;
  }, [
    files,
    githubSettings.token,
    githubSettings.owner,
    githubSettings.repo,
    githubSettings.branch,
    githubSettings.scopeFolder,
    githubSettings.lastSyncedAt
  ]);

  const handleUpdateAiSettings = useCallback((patch: Partial<AiSettings>) => {
    setAiSettings((prev) => {
      const next = { ...prev, ...patch };
      const nativeVault = isNativeIpadBridgeAvailable();
      const secretTasks: Array<Promise<boolean>> = [];

      if (nativeVault) {
        if (typeof patch.apiKey === 'string') {
          const cleaned = patch.apiKey.trim();
          secretTasks.push(
            cleaned
              ? nativeKeychainSet(KEYCHAIN_KEYS.GEMINI_API_KEY, cleaned)
              : nativeKeychainDelete(KEYCHAIN_KEYS.GEMINI_API_KEY)
          );
        }
        if (typeof patch.extraApiKeys === 'string') {
          const cleaned = patch.extraApiKeys.trim();
          secretTasks.push(
            cleaned
              ? nativeKeychainSet(KEYCHAIN_KEYS.GEMINI_EXTRA_KEYS, cleaned)
              : nativeKeychainDelete(KEYCHAIN_KEYS.GEMINI_EXTRA_KEYS)
          );
        }
        if (typeof patch.providerApiKey === 'string') {
          const cleaned = patch.providerApiKey.trim();
          secretTasks.push(
            cleaned
              ? nativeKeychainSet(KEYCHAIN_KEYS.AI_PROVIDER_API_KEY, cleaned)
              : nativeKeychainDelete(KEYCHAIN_KEYS.AI_PROVIDER_API_KEY)
          );
        }
      }

      if (nativeVault && secretTasks.length > 0) {
        void Promise.all(secretTasks).then((results) => {
          const allStored = results.every(Boolean);
          saveAiSettings(next, { omitSecrets: allStored });
        });
      } else {
        saveAiSettings(next, { omitSecrets: nativeVault });
      }

      if (patch.showDockButton === false) {
        setIpadRightTool((cur) => (cur === 'ai' ? null : cur));
        setMobileAiOpen(false);
      }
      return next;
    });
  }, []);

  // Hydrate all secrets from Apple Keychain & migrate any legacy plaintext localStorage keys on boot
  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    let cancelled = false;
    void (async () => {
      const [kcGemini, kcExtra, kcProvider, kcGithub, folderInfo] = await Promise.all([
        nativeKeychainGet(KEYCHAIN_KEYS.GEMINI_API_KEY),
        nativeKeychainGet(KEYCHAIN_KEYS.GEMINI_EXTRA_KEYS),
        nativeKeychainGet(KEYCHAIN_KEYS.AI_PROVIDER_API_KEY),
        nativeKeychainGet(KEYCHAIN_KEYS.GITHUB_PAT),
        getNativeLinkedFolderInfo()
      ]);
      if (cancelled) return;
      if (folderInfo) setLinkedIosFolder(folderInfo);

      const resolvedGemini = kcGemini || aiSettings.apiKey.trim();
      const resolvedExtra = kcExtra || (aiSettings.extraApiKeys || '').trim();
      const resolvedProvider = kcProvider || (aiSettings.providerApiKey || '').trim();

      const backfillAi: Array<Promise<boolean>> = [];
      if (!kcGemini && resolvedGemini) {
        backfillAi.push(nativeKeychainSet(KEYCHAIN_KEYS.GEMINI_API_KEY, resolvedGemini));
      }
      if (!kcExtra && resolvedExtra) {
        backfillAi.push(nativeKeychainSet(KEYCHAIN_KEYS.GEMINI_EXTRA_KEYS, resolvedExtra));
      }
      if (!kcProvider && resolvedProvider) {
        backfillAi.push(nativeKeychainSet(KEYCHAIN_KEYS.AI_PROVIDER_API_KEY, resolvedProvider));
      }
      const aiBackfillOk = backfillAi.length === 0 || (await Promise.all(backfillAi)).every(Boolean);

      if (!cancelled) {
        setAiSettings((prev) => {
          const next: AiSettings = {
            ...prev,
            apiKey: prev.apiKey.trim() || resolvedGemini,
            extraApiKeys: (prev.extraApiKeys || '').trim() || resolvedExtra,
            providerApiKey: (prev.providerApiKey || '').trim() || resolvedProvider
          };
          saveAiSettings(next, { omitSecrets: aiBackfillOk });
          return next;
        });
      }

      const resolvedGithub = kcGithub || githubSettings.token.trim();
      let ghBackfillOk = true;
      if (!kcGithub && resolvedGithub) {
        ghBackfillOk = await nativeKeychainSet(KEYCHAIN_KEYS.GITHUB_PAT, resolvedGithub);
      }
      if (!cancelled) {
        setGithubSettings((prev) => {
          const next = prev.token.trim() ? prev : { ...prev, token: resolvedGithub };
          saveGitHubSettings(next, { omitToken: ghBackfillOk });
          return next;
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const hasActiveFocusTimer = useFocusTimerActive();
  const { aiActivity: liveAiActivity, syncActivity: liveSyncActivity } = useIslandLive();
  const internalDragPathRef = useRef<string | null>(null);
  const [islandDriveUpload, setIslandDriveUpload] = useState<IslandDriveUploadState | null>(null);
  const islandDriveAbortRef = useRef<AbortController | null>(null);
  const islandDriveDismissTimerRef = useRef<number | null>(null);
  const [shelfItems, setShelfItems] = useState<IslandShelfItem[]>([]);
  const [requestedConsoleTab, setRequestedConsoleTab] = useState<{
    tab: 'terminal' | 'input' | 'tests' | 'problems';
    seq: number;
  } | null>(null);

  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const dragDepthRef = useRef(0);
  const cmdHoldTimerRef = useRef<number | null>(null);
  const cmdComboUsedRef = useRef(false);

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<MobileTab>('editor');
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const [logs, setLogs] = useState<TerminalChunk[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [isWaitingForInput, setIsWaitingForInput] = useState(false);
  const [lastElapsedMs, setLastElapsedMs] = useState<number | null>(null);
  const interactiveSessionRef = useRef<{
    id: number;
    activeFile: WorkspaceFile;
    latestFiles: WorkspaceFile[];
    accumulatedStdin: string;
    printedStdout: string;
    selectedSql?: string;
    selectionRange?: { startLine: number; endLine: number };
  } | null>(null);
  const [diagnosticsMap, setDiagnosticsMap] = useState<Record<string, IdeDiagnostic[]>>({});

  const [stdinPreset, setStdinPreset] = useState<string>(() => localStorage.getItem('localcode_stdin') || '');
  const [autoEof, setAutoEof] = useState<boolean>(true);

  useEffect(() => {
    localStorage.setItem('localcode_stdin', stdinPreset);
  }, [stdinPreset]);

  useEffect(() => {
    localStorage.setItem('codeide_bottom_height', String(bottomHeight));
  }, [bottomHeight]);

  useEffect(() => {
    localStorage.setItem('codeide_sidebar_width', String(sidebarWidth));
  }, [sidebarWidth]);

  useEffect(() => {
    localStorage.setItem('codeide_split_ratio', String(splitRatio));
  }, [splitRatio]);

  useEffect(() => {
    localStorage.setItem('codeide_console_dock', consoleDock);
  }, [consoleDock]);

  useEffect(() => {
    localStorage.setItem('codeide_right_panel_width', String(rightPanelWidth));
  }, [rightPanelWidth]);

  useEffect(() => {
    ensureBuiltInIntelliSense();
    if (primaryEditorRef.current) applyEnhancedEditorBehavior(primaryEditorRef.current);
    if (secondaryEditorRef.current) applyEnhancedEditorBehavior(secondaryEditorRef.current);
  }, [breakpoint, splitOpen, livePreviewOpen, primaryPath, secondaryPath]);

  const startResizeBottom = (e: React.PointerEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startH = bottomHeight;
    setIsResizingBottom(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const delta = startY - moveEvent.clientY;
      const nextH = Math.min(560, Math.max(150, startH + delta));
      setBottomHeight(nextH);
    };

    const onPointerUp = () => {
      setIsResizingBottom(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const startResizeSidebar = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    setIsResizingSidebar(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const nextW = Math.min(420, Math.max(195, startW + (moveEvent.clientX - startX)));
      setSidebarWidth(nextW);
    };

    const onPointerUp = () => {
      setIsResizingSidebar(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const startResizeRightPanel = (e: React.PointerEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = rightPanelWidth;
    setIsResizingRightPanel(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const nextW = Math.min(680, Math.max(280, startW + (startX - moveEvent.clientX)));
      setRightPanelWidth(nextW);
    };

    const onPointerUp = () => {
      setIsResizingRightPanel(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const startResizeSplit = (e: React.PointerEvent, vertical: boolean) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    setIsResizingSplit(true);

    const onPointerMove = (moveEvent: PointerEvent) => {
      const pct = vertical
        ? ((moveEvent.clientY - rect.top) / Math.max(1, rect.height)) * 100
        : ((moveEvent.clientX - rect.left) / Math.max(1, rect.width)) * 100;
      setSplitRatio(Math.min(75, Math.max(25, Math.round(pct * 10) / 10)));
    };

    const onPointerUp = () => {
      setIsResizingSplit(false);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
  };

  const [editorSettings, setEditorSettings] = useState<EditorSettings>(() => ({
    fontSize: 14,
    fontFamily: 'JetBrains Mono',
    tabSize: 4,
    wordWrap: 'off',
    minimap: false,
    lineNumbers: 'on',
    autoSave: true,
    formatOnSave: false,
    quickSuggestions: true,
    suggestOnTriggerCharacters: true,
    hardwareKeyboardMode: localStorage.getItem('codeide_hw_keyboard_mode') === 'true',
    theme: currentThemeObj.monacoTheme
  }));

  useEffect(() => {
    localStorage.setItem('codeide_hw_keyboard_mode', String(Boolean(editorSettings.hardwareKeyboardMode)));
  }, [editorSettings.hardwareKeyboardMode]);

  const handleToggleHardwareKeyboardMode = useCallback(() => {
    hapticSelection();
    setEditorSettings((prev) => {
      const next = !prev.hardwareKeyboardMode;
      showToast(
        next
          ? 'Đã bật chế độ Bàn phím rời (Ẩn bàn phím ảo iPad)'
          : 'Đã tắt chế độ Bàn phím rời (Hiện lại phím ảo khi chạm)',
        'info'
      );
      return { ...prev, hardwareKeyboardMode: next };
    });
  }, [showToast]);

  const [compilerSettings, setCompilerSettings] = useState<CompilerSettings>(() => {
    const savedEngine = localStorage.getItem('codeide_cpp_engine');
    const cppEngine =
      savedEngine === 'offline-wasm' || savedEngine === 'cloud' || savedEngine === 'auto'
        ? savedEngine
        : 'auto';
    const savedDebugLocal = localStorage.getItem('codeide_cpp_debug_local');
    const savedTle = Number(localStorage.getItem('codeide_cpp_time_limit_ms') || '2000');
    return {
      cStandard: localStorage.getItem('codeide_c_standard') || 'c11',
      cppStandard: localStorage.getItem('codeide_cpp_standard') || 'gnu++17',
      pistonUrl: 'https://emkc.org/api/v2/piston/execute',
      cppEngine,
      debugLocal: savedDebugLocal === null ? true : savedDebugLocal === 'true',
      timeLimitMs: [1000, 2000, 3000, 5000].includes(savedTle) ? savedTle : 2000
    };
  });

  useEffect(() => {
    localStorage.setItem('codeide_ui_density', uiDensity);
    document.documentElement.setAttribute('data-ui-density', uiDensity);
    if (isThemeRipplingRef.current) return;
    syncThemeMetadataAndEditor(uiTheme);
  }, [uiTheme, uiDensity, syncThemeMetadataAndEditor]);

  const cycleNextTheme = () => {
    const idx = UI_THEMES.findIndex((t) => t.id === activeThemeRef.current);
    const next = UI_THEMES[(idx + 1) % UI_THEMES.length];
    handleChangeUiTheme(next.id, `Theme: ${next.name}`);
  };

  const isFocusMode = zenMode;
  const toggleFocusMode = useCallback(() => {
    setZenMode((prev) => {
      const next = !prev;
      if (next) {
        setSidebarView(null);
        setBottomOpen(false);
        showToast('Chế độ Tập trung (Zen Mode)', 'info');
      } else {
        if (breakpoint === 'desktop') {
          setSidebarView('explorer');
          setBottomOpen(true);
        }
        showToast('Đã thoát chế độ Tập trung', 'info');
      }
      return next;
    });
  }, [breakpoint, showToast]);

  const primaryFile = files.find((f) => f.path === primaryPath) || null;
  const secondaryFile = files.find((f) => f.path === secondaryPath) || null;
  const activeFile = splitOpen && activePane === 'secondary' ? secondaryFile : primaryFile;
  const activeEditorRef = splitOpen && activePane === 'secondary' ? secondaryEditorRef : primaryEditorRef;

  // #8 2-Way Elastic Split View Curtain lifecycle
  useEffect(() => {
    if (splitOpen) {
      setSplitMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setSplitVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    if (splitMounted) {
      setSplitVisible(false);
      const t = window.setTimeout(() => setSplitMounted(false), 340);
      return () => window.clearTimeout(t);
    }
  }, [splitOpen]);

  // #2 Sliding Liquid Tab Pill tracker
  useLayoutEffect(() => {
    if (showHomeScreen || !activeFile?.path) {
      setTabPill((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const tabEl = tabElMapRef.current.get(activeFile.path);
    if (!tabEl) {
      setTabPill((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    setTabPill({
      left: tabEl.offsetLeft,
      width: tabEl.offsetWidth,
      visible: true
    });
  }, [activeFile?.path, openTabPaths.join('|'), uiDensity, showHomeScreen, width, splitOpen]);

  const hasWebFiles = useMemo(() => files.some((f) => isWebLanguage(f.language)), [files]);
  const showLiveServerBtn = isWebLanguage(activeFile?.language) || hasWebFiles || livePreviewOpen;

  const liveFiles = useMemo(
    () =>
      files.map((f) => ({
        ...f,
        content: liveContentMapRef.current[f.path] ?? f.content
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [files, liveRevision]
  );

  useEffect(() => {
    if (!activeFile) {
      setActiveLineCount(0);
      return;
    }
    if (activeFile.language === 'asset') {
      setActiveLineCount(1);
      return;
    }
    const content = liveContentMapRef.current[activeFile.path] ?? activeFile.content;
    setActiveLineCount(content.split('\n').length);
  }, [activeFile]);

  const openTabs = openTabPaths
    .map((p) => files.find((f) => f.path === p))
    .filter((f): f is WorkspaceFile => Boolean(f));

  const allDiagnostics = Object.values(diagnosticsMap).flat();

  const flushLiveContent = useCallback(() => {
    const map = liveContentMapRef.current;
    setFiles((prev) =>
      prev.map((f) =>
        map[f.path] !== undefined && map[f.path] !== f.content ? { ...f, content: map[f.path] } : f
      )
    );
  }, []);

  const loadWorkspaceForMode = useCallback(async (targetMode: ExecutionMode) => {
    if (targetMode === 'local') {
      const data = await fetch('/api/files').then((r) => r.json());
      const loaded: WorkspaceFile[] = (data.files || []).map((f: any) => ({
        ...f,
        language: detectLanguage(f.name)
      }));
      const nextMap: Record<string, string> = {};
      loaded.forEach((f) => {
        nextMap[f.path] = f.content;
      });
      liveContentMapRef.current = nextMap;
      setTree(data.tree || []);
      setFiles(loaded);
      return loaded;
    } else {
      const data = await loadIdbWorkspace();
      const loaded: WorkspaceFile[] = data.files.map((f) => ({
        ...f,
        language: detectLanguage(f.name)
      }));
      const nextMap: Record<string, string> = {};
      loaded.forEach((f) => {
        nextMap[f.path] = f.content;
      });
      liveContentMapRef.current = nextMap;
      setTree(data.tree);
      setFiles(loaded);
      return loaded;
    }
  }, []);

  /* ==================== MULTI-WORKSPACE (INDEPENDENT INDEXEDDB PER PROJECT) ==================== */
  const [workspaces, setWorkspaces] = useState<WorkspaceProfile[]>(() => listWorkspaces());
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceProfile>(() => getActiveWorkspace());
  const cursorByPathRef = useRef<Record<string, CursorPosition>>({});
  const sessionReadyRef = useRef(false);

  const persistCurrentSession = useCallback(
    (overrideWorkspaceId?: string) => {
      if (!sessionReadyRef.current) return;
      saveWorkspaceSession(overrideWorkspaceId || activeWorkspace.id, {
        openTabPaths,
        primaryPath,
        secondaryPath,
        activePane,
        splitOpen,
        splitRatio,
        splitLayoutOverride,
        showHomeScreen,
        cursors: cursorByPathRef.current
      });
    },
    [
      activeWorkspace.id,
      openTabPaths,
      primaryPath,
      secondaryPath,
      activePane,
      splitOpen,
      splitRatio,
      splitLayoutOverride,
      showHomeScreen
    ]
  );

  const persistSessionRef = useRef(persistCurrentSession);
  persistSessionRef.current = persistCurrentSession;

  const filesRef = useRef(files);
  filesRef.current = files;
  const modeRef = useRef(mode);
  modeRef.current = mode;

  /** Immediately flush all unsaved edits in memory to IndexedDB (critical on iPad backgrounding/app switch) */
  const flushAllDirtyFilesToStorage = useCallback(async () => {
    const currentFiles = filesRef.current;
    const liveMap = liveContentMapRef.current;
    const dirtyEntries: Array<{ path: string; content: string }> = [];

    for (const f of currentFiles) {
      const liveVal = liveMap[f.path];
      if (liveVal !== undefined && (liveVal !== f.content || f.dirty)) {
        dirtyEntries.push({ path: f.path, content: liveVal });
      }
    }

    persistSessionRef.current();

    if (dirtyEntries.length === 0) return;

    if (modeRef.current !== 'local') {
      await Promise.allSettled(
        dirtyEntries.map((entry) => saveIdbFile(entry.path, entry.content, true))
      );
      setFiles((prev) =>
        prev.map((f) => {
          const saved = dirtyEntries.find((e) => e.path === f.path);
          return saved ? { ...f, content: saved.content, dirty: false } : f;
        })
      );
    }
  }, []);

  const applyLoadedWorkspaceTabs = useCallback(
    (loaded: WorkspaceFile[], workspaceId: string, allowRestoreScreen = false) => {
      const pathSet = new Set(loaded.map((f) => f.path));
      const saved = loadWorkspaceSession(workspaceId);

      if (saved) {
        cursorByPathRef.current = { ...(saved.cursors || {}) };
        const validTabs = saved.openTabPaths.filter((p) => pathSet.has(p));
        const validPrimary = saved.primaryPath && pathSet.has(saved.primaryPath)
          ? saved.primaryPath
          : validTabs[0] || loaded.find((f) => f.language !== 'asset')?.path || loaded[0]?.path || null;
        const validSecondary = saved.secondaryPath && pathSet.has(saved.secondaryPath)
          ? saved.secondaryPath
          : null;

        setOpenTabPaths(
          validTabs.length > 0 ? validTabs : validPrimary ? [validPrimary] : []
        );
        setPrimaryPath(validPrimary);
        setSecondaryPath(validSecondary);
        setSplitOpen(Boolean(saved.splitOpen && validSecondary));
        setActivePane(saved.splitOpen && validSecondary ? saved.activePane : 'primary');
        setSplitRatio(saved.splitRatio);
        setSplitLayoutOverride(saved.splitLayoutOverride);

        // If WebKit killed & reloaded while the user was actively coding (saved < 12h ago),
        // seamlessly resume straight back into the editor instead of kicking back to Home.
        if (
          allowRestoreScreen &&
          saved.showHomeScreen === false &&
          validPrimary &&
          Date.now() - saved.savedAt < 12 * 60 * 60 * 1000
        ) {
          setShowHomeScreen(false);
        }
        return;
      }

      cursorByPathRef.current = {};
      const firstEditable = loaded.find((f) => f.language !== 'asset') || loaded[0];
      setOpenTabPaths(firstEditable ? [firstEditable.path] : []);
      setPrimaryPath(firstEditable?.path || null);
      setSecondaryPath(loaded[1]?.path || null);
      setSplitOpen(false);
      setActivePane('primary');
    },
    []
  );

  // Persist workspace session automatically whenever tabs, active file, split, or screen changes
  useEffect(() => {
    if (!sessionReadyRef.current) return;
    const timer = window.setTimeout(() => {
      persistCurrentSession();
    }, 250);
    return () => window.clearTimeout(timer);
  }, [persistCurrentSession]);

  // iPadOS / iOS / Browser Data-Loss Protection & Idle Runtime Memory Reclamation
  useEffect(() => {
    let hiddenReleaseTimer: number | null = null;

    const handleBackground = () => {
      void flushAllDirtyFilesToStorage();
      if (hiddenReleaseTimer !== null) window.clearTimeout(hiddenReleaseTimer);
      // If user stays out of app > 90s, release idle Clang/Pyodide workers to reclaim WKWebView RAM
      hiddenReleaseTimer = window.setTimeout(() => {
        hiddenReleaseTimer = null;
        if (document.hidden) {
          releaseIdleRuntimes();
        }
      }, 90_000);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        handleBackground();
      } else if (hiddenReleaseTimer !== null) {
        window.clearTimeout(hiddenReleaseTimer);
        hiddenReleaseTimer = null;
      }
    };

    const handlePageHide = () => {
      void flushAllDirtyFilesToStorage();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    // Native Capacitor iOS/iPadOS lifecycle events (from NativeMotionPlugin.swift)
    let nativeHandles: Array<{ remove?: () => void }> = [];
    try {
      const nativePlugin = (window as any).Capacitor?.Plugins?.NativeMotion;
      if (nativePlugin?.addListener) {
        Promise.resolve(
          nativePlugin.addListener('appWillBackground', () => {
            handleBackground();
          })
        ).then((h) => {
          if (h) nativeHandles.push(h);
        });
        Promise.resolve(
          nativePlugin.addListener('memoryWarning', () => {
            void flushAllDirtyFilesToStorage();
            releaseIdleRuntimes();
          })
        ).then((h) => {
          if (h) nativeHandles.push(h);
        });
      }
    } catch {
      // Running in standard browser
    }

    return () => {
      if (hiddenReleaseTimer !== null) window.clearTimeout(hiddenReleaseTimer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      nativeHandles.forEach((h) => {
        try {
          h.remove?.();
        } catch {
          // ignore
        }
      });
      nativeHandles = [];
    };
  }, [flushAllDirtyFilesToStorage]);

  const handleSwitchWorkspace = useCallback(
    async (workspaceId: string) => {
      if (workspaceId === activeWorkspace.id) return;
      try {
        await flushAllDirtyFilesToStorage();
        const next = setActiveWorkspaceId(workspaceId);
        setActiveWorkspace(next);
        setWorkspaces(listWorkspaces());
        reloadSnapshots();
        const loaded = await loadWorkspaceForMode('standalone');
        applyLoadedWorkspaceTabs(loaded, next.id, false);
        hapticSelection();
        showToast(pick(`Đã chuyển sang ${next.name}`, `Switched to ${next.name}`), 'success');
      } catch {
        showToast(pick('Không thể chuyển Workspace', 'Could not switch workspace'), 'error');
      }
    },
    [activeWorkspace.id, flushAllDirtyFilesToStorage, loadWorkspaceForMode, applyLoadedWorkspaceTabs, showToast, pick]
  );

  const handleCreateWorkspace = useCallback(
    async (name: string, template: WorkspaceTemplate, color: string) => {
      try {
        await flushAllDirtyFilesToStorage();
        const created = await createWorkspace(name, template, color);
        setActiveWorkspace(created);
        setWorkspaces(listWorkspaces());
        reloadSnapshots();
        const loaded = await loadWorkspaceForMode('standalone');
        applyLoadedWorkspaceTabs(loaded, created.id, false);
        hapticSuccess();
        showToast(pick(`Đã tạo Workspace ${created.name}`, `Created workspace ${created.name}`), 'success');
      } catch {
        showToast(pick('Không thể tạo Workspace', 'Could not create workspace'), 'error');
      }
    },
    [flushAllDirtyFilesToStorage, loadWorkspaceForMode, applyLoadedWorkspaceTabs, showToast, pick]
  );

  const handleRenameWorkspace = useCallback(
    (id: string, nextName: string) => {
      const list = renameWorkspace(id, nextName);
      setWorkspaces(list);
      if (id === activeWorkspace.id) {
        setActiveWorkspace(list.find((w) => w.id === id) || activeWorkspace);
      }
    },
    [activeWorkspace]
  );

  const handleDeleteWorkspace = useCallback(
    async (id: string) => {
      const wasActive = id === activeWorkspace.id;
      const list = await deleteWorkspace(id);
      setWorkspaces(list);
      if (wasActive) {
        const fallback = getActiveWorkspace();
        setActiveWorkspace(fallback);
        reloadSnapshots();
        const loaded = await loadWorkspaceForMode('standalone');
        applyLoadedWorkspaceTabs(loaded, fallback.id, false);
      }
      showToast(pick('Đã xóa Workspace', 'Workspace deleted'), 'info');
    },
    [activeWorkspace.id, loadWorkspaceForMode, applyLoadedWorkspaceTabs, showToast, pick]
  );

  // Khởi động trực tiếp chế độ Standalone (IndexedDB) — không tự dò Local Server (/api/files) gây chờ & lỗi proxy
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const detectedMode: ExecutionMode = 'standalone';
      if (cancelled) return;
      setMode(detectedMode);
      let loaded = await loadWorkspaceForMode(detectedMode);

      // Trên ứng dụng iOS/iPadOS (Capacitor), đồng bộ thầm lặng 2 chiều với app Tệp (Files) ngay khi mở app
      if (detectedMode === 'standalone' && isNativeIosFilesSyncAvailable()) {
        try {
          const syncRes = await syncWorkspaceWithDeviceFiles(loaded, saveIdbFile, createIdbFolder, {
            allowWebPicker: false
          });
          if (!cancelled && syncRes.pulled > 0) {
            loaded = await loadWorkspaceForMode('standalone');
          }
        } catch {
          // Bỏ qua nếu iOS chưa cấp quyền sẵn
        }
      }

      if (cancelled) return;
      if (loaded.length > 0) {
        applyLoadedWorkspaceTabs(loaded, getActiveWorkspace().id, true);
      }
      sessionReadyRef.current = true;
    })();

    return () => {
      cancelled = true;
    };
  }, [loadWorkspaceForMode, applyLoadedWorkspaceTabs]);

  useEffect(() => {
    setSidebarView(breakpoint === 'desktop' ? 'explorer' : null);
    setBottomOpen(breakpoint === 'desktop');
  }, [breakpoint]);

  const handleSwitchMode = async (nextMode: ExecutionMode) => {
    try {
      const loaded = await loadWorkspaceForMode(nextMode);
      setMode(nextMode);
      setDiagnosticsMap({});
      if (loaded.length > 0) {
        setOpenTabPaths(loaded.slice(0, 4).map((f) => f.path));
        setPrimaryPath(loaded[0].path);
        setSecondaryPath(loaded[1]?.path || null);
      }
      showToast(
        nextMode === 'local' ? 'Đã chuyển sang Local PC Server' : 'Đã chuyển sang Cloud + WASM',
        'info'
      );
    } catch {
      setMode('standalone');
      showToast('Không kết nối được Local PC Server', 'error');
      setLogs((prev) => [
        ...prev,
        {
          type: 'stderr',
          text: 'Không kết nối được Local PC Server. Đang giữ chế độ Cloud + WASM.\n'
        }
      ]);
    }
  };

  const openFileInActivePane = useCallback(
    (file: WorkspaceFile) => {
      hapticSelection();
      flushLiveContent();
      if (!openTabPaths.includes(file.path)) {
        setOpenTabPaths((prev) => [...prev, file.path]);
      }
      if (file.language === 'html') {
        setPreviewHtmlPath(file.path);
      }
      if (splitOpen && activePane === 'secondary') {
        setSecondaryPath(file.path);
      } else {
        setPrimaryPath(file.path);
      }
    },
    [openTabPaths, splitOpen, activePane, flushLiveContent]
  );

  const handleDiagnostics = useCallback((uri: string, diags: IdeDiagnostic[]) => {
    setDiagnosticsMap((prev) => ({ ...prev, [uri]: diags }));
  }, []);

  const handleNavigate = useCallback(
    (uri: string, line: number, column: number) => {
      const target = files.find((f) => f.uri === uri);
      if (target) {
        openFileInActivePane(target);
        setTimeout(() => {
          activeEditorRef.current?.revealLineInCenter(line);
          activeEditorRef.current?.setPosition({ lineNumber: line, column });
          activeEditorRef.current?.focus();
        }, 60);
      }
    },
    [files, openFileInActivePane, activeEditorRef]
  );

  const { lspStatus, syncDocument } = useLspClient(mode, activeFile, files, handleDiagnostics, handleNavigate);

  // Lazy Browser ESLint: ONLY loads & runs when the active file is JavaScript (.js/.jsx/.mjs)
  useEffect(() => {
    if (!activeFile || activeFile.language !== 'javascript') {
      setEslintFixableCount(0);
      const model = activeEditorRef.current?.getModel();
      const loadedMonaco = getLoadedMonaco();
      if (model && loadedMonaco) {
        loadedMonaco.editor.setModelMarkers(model, 'eslint', []);
      }
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(() => {
      const currentCode =
        liveContentMapRef.current[activeFile.path] ?? activeFile.content;
      void lintJavaScript(currentCode, activeFile.uri).then((res) => {
        if (cancelled) return;
        setEslintFixableCount(res.fixableCount);
        setDiagnosticsMap((prev) => ({ ...prev, [activeFile.uri]: res.diagnostics }));

        const editor = activeEditorRef.current;
        const model = editor?.getModel();
        const loadedMonaco = getLoadedMonaco();
        if (model && loadedMonaco) {
          loadedMonaco.editor.setModelMarkers(
            model,
            'eslint',
            res.diagnostics.map((d) => ({
              startLineNumber: d.line,
              startColumn: d.column,
              endLineNumber: d.endLineNumber ?? d.line,
              endColumn: d.endColumn ?? d.column + 1,
              message: d.message,
              severity:
                d.severity === 'error'
                  ? loadedMonaco.MarkerSeverity.Error
                  : loadedMonaco.MarkerSeverity.Warning,
              source: 'ESLint'
            }))
          );
        }
      });
    }, 360);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [activeFile?.path, activeFile?.uri, activeFile?.language, activeFile?.content, liveRevision, activeEditorRef]);

  const handleEslintAutoFix = async () => {
    if (!activeFile || activeFile.language !== 'javascript') return;
    const editor = activeEditorRef.current;
    const currentCode =
      editor?.getValue() ??
      liveContentMapRef.current[activeFile.path] ??
      activeFile.content;

    const res = await fixJavaScript(currentCode);
    if (!res.fixed || res.output === currentCode) {
      hapticLight();
      showToast(
        pick('Không có lỗi ESLint nào có thể tự sửa', 'No auto-fixable ESLint issues'),
        'info'
      );
      return;
    }

    const model = editor?.getModel();
    if (editor && model) {
      const prevPos = editor.getPosition();
      editor.pushUndoStop();
      editor.executeEdits('code-with-you-eslint-fix', [
        {
          range: model.getFullModelRange(),
          text: res.output,
          forceMoveMarkers: true
        }
      ]);
      editor.pushUndoStop();
      if (prevPos) {
        const clampedLine = Math.min(prevPos.lineNumber, model.getLineCount());
        const clampedCol = Math.min(prevPos.column, model.getLineMaxColumn(clampedLine));
        editor.setPosition({ lineNumber: clampedLine, column: clampedCol });
      }
    } else {
      liveContentMapRef.current[activeFile.path] = res.output;
      setFiles((prev) =>
        prev.map((f) =>
          f.path === activeFile.path ? { ...f, content: res.output, dirty: true } : f
        )
      );
    }

    setLiveRevision((r) => r + 1);
    hapticSuccess();
    showToast(
      pick(`ESLint đã tự sửa lỗi trong ${activeFile.name}`, `ESLint auto-fixed ${activeFile.name}`),
      'success'
    );
  };

  const saveFile = useCallback(
    async (fileToSave?: WorkspaceFile, explicitContent?: string, manualTrigger = false) => {
      const target = fileToSave || activeFile;
      if (!target) return;
      let content = explicitContent ?? liveContentMapRef.current[target.path] ?? target.content;

      if (editorSettings.formatOnSave && target.language !== 'asset') {
        const fmt = await formatCodeAsync(content, target.language, editorSettings.tabSize);
        if (!fmt.error && fmt.changed) {
          content = fmt.formatted;
          triggerEditorEdge('flash');
        }
      }

      if (mode === 'local') {
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: target.path, content })
        });
      } else {
        await saveIdbFile(target.path, content);
      }

      const latestLive = liveContentMapRef.current[target.path];
      if (latestLive === undefined || latestLive === content) {
        liveContentMapRef.current[target.path] = content;
        setFiles((prev) =>
          prev.map((f) => (f.path === target.path ? { ...f, content, dirty: false } : f))
        );
      }

      setLastSavedAt(Date.now());

      if (manualTrigger) {
        hapticLight();
        showToast(`Đã lưu ${target.name}`, 'success');
      }
    },
    [activeFile, mode, editorSettings.formatOnSave, editorSettings.tabSize, showToast, triggerEditorEdge]
  );

  const handleCodeChange = (targetFile: WorkspaceFile | null, newCode: string) => {
    if (!targetFile) return;

    liveContentMapRef.current[targetFile.path] = newCode;
    syncDocument(targetFile, newCode);

    if (isWebLanguage(targetFile.language)) {
      setLiveRevision((r) => r + 1);
    }

    if (activeFile?.path === targetFile.path) {
      setActiveLineCount(newCode.split('\n').length);
    }

    if (!targetFile.dirty) {
      setFiles((prev) =>
        prev.map((f) => (f.path === targetFile.path ? { ...f, dirty: true } : f))
      );
    }

    if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = window.setTimeout(() => {
      if (editorSettings.autoSave) {
        const latest = liveContentMapRef.current[targetFile.path] ?? newCode;
        saveFile(targetFile, latest, false);
      }
    }, 450);
  };

  const handleImportAssets = useCallback(
    async (fileList: FileList) => {
      flushLiveContent();
      const items = Array.from(fileList);
      if (items.length === 0) return;

      let lastImportedName = '';
      for (const item of items) {
        const isJson = item.name.toLowerCase().endsWith('.json');
        const content = isJson ? await item.text() : await readFileAsDataUrl(item);
        const relPath = item.name;

        if (mode === 'local') {
          await fetch('/api/files', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: relPath, content })
          });
        } else {
          await saveIdbFile(relPath, content);
        }
        lastImportedName = relPath;
      }

      await loadWorkspaceForMode(mode);
      setLiveRevision((r) => r + 1);
      showToast(
        items.length === 1
          ? `Đã thêm ${lastImportedName} (dùng ./${lastImportedName})`
          : `Đã thêm ${items.length} tệp tài nguyên vào Workspace`,
        'success'
      );
    },
    [flushLiveContent, mode, loadWorkspaceForMode, showToast]
  );

  const handleToggleLiveServer = () => {
    if (webPreviewPipOpen) {
      setWebPreviewPipOpen(false);
      showToast('Đã tắt Live Server', 'info');
      return;
    }
    setLivePreviewOpen((prev) => {
      const next = !prev;
      if (next) {
        if (splitOpen) setSplitOpen(false);
        if (activeFile?.language === 'html') setPreviewHtmlPath(activeFile.path);
        setLiveRevision((r) => r + 1);
        showToast('Live Server đang chạy (Cổng 5500)', 'success');
      } else {
        showToast('Đã tắt Live Server', 'info');
      }
      return next;
    });
  };

  const handlePreviewConsole = useCallback((type: 'stdout' | 'stderr', text: string) => {
    setLogs((prev) => [...prev, { type, text }]);
  }, []);

  const executeRunCore = async (forceSqlSelection = false) => {
    if (!activeFile || isRunning) return;
    hapticMedium();

    const liveContent =
      activeFile.language === 'asset'
        ? activeFile.content
        : (activeEditorRef.current?.getValue() ??
          liveContentMapRef.current[activeFile.path] ??
          activeFile.content);
    const currentFile: WorkspaceFile = { ...activeFile, content: liveContent };

    await saveFile(currentFile, liveContent, false);

    if (isWebLanguage(currentFile.language) && !isStandaloneTsConsoleFile(currentFile, files)) {
      if (splitOpen) setSplitOpen(false);
      if (currentFile.language === 'html') setPreviewHtmlPath(currentFile.path);
      setLivePreviewOpen(true);
      setLiveRevision((r) => r + 1);
      setLogs([
        {
          type: 'status',
          text: `[Live Server] Đang phục vụ ${currentFile.name} tại http://127.0.0.1:5500 (CSS Hot-Reload đang bật)\n`
        }
      ]);
      showToast(`Live Server: ${currentFile.name}`, 'success');
      return;
    }

    setIsRunning(true);
    setLastElapsedMs(null);
    setLogs([]);
    setSqlResult(null);
    if (breakpoint === 'mobile') {
      setMobileTab('terminal');
    } else {
      setBottomOpen(true);
    }

    if (mode === 'standalone') {
      const latestFiles = files.map((f) => ({
        ...f,
        content: f.path === currentFile.path ? liveContent : (liveContentMapRef.current[f.path] ?? f.content)
      }));
      const initialStdin = stdinPreset
        ? stdinPreset.endsWith('\n')
          ? stdinPreset
          : `${stdinPreset}\n`
        : '';

      const matchingSqlSel =
        currentFile.language === 'sql' &&
        editorSelection &&
        editorSelection.filePath === currentFile.path
          ? editorSelection
          : null;
      const trimmedSqlSel = matchingSqlSel?.text.trim() || '';
      const strippedSqlSel = trimmedSqlSel
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/--[^\n]*/g, '')
        .trim();
      const selStartsWithSqlStmt =
        /^(?:select|with|insert|update|delete|create|drop|alter|pragma|explain)\b/i.test(
          strippedSqlSel
        );
      const useSqlSelection =
        strippedSqlSel.length >= 4 &&
        (forceSqlSelection || (selStartsWithSqlStmt && /\s/.test(strippedSqlSel)));

      const session = {
        id: Date.now(),
        activeFile: { ...currentFile, content: liveContent },
        latestFiles,
        accumulatedStdin: initialStdin,
        printedStdout: '',
        selectedSql: useSqlSelection ? trimmedSqlSel : undefined,
        selectionRange:
          useSqlSelection && matchingSqlSel
            ? { startLine: matchingSqlSel.startLine, endLine: matchingSqlSel.endLine }
            : undefined
      };
      interactiveSessionRef.current = session;
      setIsWaitingForInput(false);
      await runStandaloneInteractiveStep(session, false, false);
      return;
    }

    runWsRef.current?.close();
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws/run`);
    runWsRef.current = ws;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'run',
          filePath: currentFile.path,
          fileName: currentFile.name,
          code: liveContent,
          language: currentFile.language,
          cStandard: compilerSettings.cStandard,
          cppStandard: compilerSettings.cppStandard,
          initialStdin: stdinPreset,
          autoEof
        })
      );
    };

    ws.onmessage = (e) => {
      const msg = JSON.parse(e.data);
      if (msg.type === 'exit') {
        setIsRunning(false);
        setLastElapsedMs(msg.elapsedMs);
        setLogs((prev) => [
          ...prev,
          { type: 'status', text: `\n[Tiến trình kết thúc với mã ${msg.code} trong ${msg.elapsedMs}ms]\n` }
        ]);
        void loadWorkspaceForMode('local');
      } else {
        setLogs((prev) => [...prev, { type: msg.type, text: msg.text }]);
      }
    };

    ws.onerror = () => {
      setIsRunning(false);
      setLogs((prev) => [...prev, { type: 'stderr', text: 'Không thể kết nối tới LocalCode Execution Server.\n' }]);
    };
  };

  const handleImportSqliteFile = useCallback(
    async (file: File) => {
      try {
        hapticLight();
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        setImportedSqliteDb({ name: file.name, bytes });
        const payload = await inspectImportedSqliteFile(bytes, file.name);
        setSqlResult(payload);
        if (breakpoint === 'mobile') {
          setMobileTab('terminal');
        } else {
          setBottomOpen(true);
        }
        hapticSuccess();
        showToast(
          `Đã nạp ${file.name} (${payload.schema.length} bảng sẵn sàng truy vấn)`,
          'success'
        );
      } catch (err: any) {
        hapticError();
        showToast(
          `Không thể mở tệp SQLite: ${err?.message || 'Định dạng không hợp lệ'}`,
          'error'
        );
      }
    },
    [breakpoint, showToast]
  );

  const handleClearImportedDb = useCallback(() => {
    setImportedSqliteDb(null);
    showToast('Đã gỡ tệp .sqlite (chuyển lại chế độ chạy từ mã SQL)', 'info');
  }, [showToast]);

  const handleRun = async () => {
    await executeRunCore(false);
  };

  const handleRunSqlSelection = async () => {
    await executeRunCore(true);
  };

  const handleRunRef = useRef(handleRun);
  handleRunRef.current = handleRun;

  const saveFileRef = useRef(saveFile);
  saveFileRef.current = saveFile;

  useEffect(() => {
    const onGlobalKeyDown = (e: KeyboardEvent) => {
      const isModifier = e.metaKey || e.ctrlKey;
      const keyLower = e.key.toLowerCase();

      if (
        e.key === 'F5' ||
        (isModifier && e.key === 'Enter') ||
        (e.metaKey && !e.shiftKey && keyLower === 'r')
      ) {
        e.preventDefault();
        e.stopPropagation();
        handleRunRef.current();
        return;
      }

      if (isModifier && keyLower === 's') {
        e.preventDefault();
        e.stopPropagation();
        saveFileRef.current(undefined, undefined, true);
      }
    };

    window.addEventListener('keydown', onGlobalKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onGlobalKeyDown, { capture: true });
  }, []);

  const applyCppCompilerDiagnostics = useCallback(
    (diags: IdeDiagnostic[], targetFile: WorkspaceFile) => {
      // Gom diagnostics theo từng URI tệp (kể cả tệp .h liên quan)
      const grouped = new Map<string, IdeDiagnostic[]>();
      grouped.set(targetFile.uri, []);
      for (const d of diags) {
        const list = grouped.get(d.uri) || [];
        list.push(d);
        grouped.set(d.uri, list);
      }

      setDiagnosticsMap((prev) => {
        const next = { ...prev };
        for (const [uri, list] of grouped.entries()) {
          next[uri] = list;
        }
        return next;
      });

      // Đẩy gạch chân đỏ/vàng trực tiếp vào Monaco Editor đang mở
      const activeModel = activeEditorRef.current?.getModel();
      const loadedMonaco = getLoadedMonaco();
      if (activeModel && loadedMonaco) {
        const activeDiags = grouped.get(targetFile.uri) || [];
        loadedMonaco.editor.setModelMarkers(
          activeModel,
          'cpp-compiler',
          activeDiags.map((d) => ({
            startLineNumber: Math.max(1, d.line),
            startColumn: Math.max(1, d.column),
            endLineNumber: Math.max(1, d.endLineNumber ?? d.line),
            endColumn: Math.max(2, d.endColumn ?? d.column + 6),
            message: d.message,
            severity:
              d.severity === 'error'
                ? loadedMonaco.MarkerSeverity.Error
                : loadedMonaco.MarkerSeverity.Warning,
            source: d.source || 'C/C++'
          }))
        );
      }
    },
    [activeEditorRef]
  );

  // Xóa gạch chân lỗi biên dịch cũ khi chuyển sang tệp khác
  useEffect(() => {
    const model = activeEditorRef.current?.getModel();
    const loadedMonaco = getLoadedMonaco();
    if (!model || !activeFile || !loadedMonaco) return;
    if (
      activeFile.language !== 'cpp' &&
      activeFile.language !== 'c' &&
      activeFile.language !== 'java' &&
      activeFile.language !== 'csharp'
    ) {
      loadedMonaco.editor.setModelMarkers(model, 'cpp-compiler', []);
      return;
    }
    const existing = diagnosticsMap[activeFile.uri] || [];
    loadedMonaco.editor.setModelMarkers(
      model,
      'cpp-compiler',
      existing.map((d) => ({
        startLineNumber: Math.max(1, d.line),
        startColumn: Math.max(1, d.column),
        endLineNumber: Math.max(1, d.endLineNumber ?? d.line),
        endColumn: Math.max(2, d.endColumn ?? d.column + 6),
        message: d.message,
        severity:
          d.severity === 'error'
            ? loadedMonaco.MarkerSeverity.Error
            : loadedMonaco.MarkerSeverity.Warning,
        source: d.source || 'C/C++'
      }))
    );
  }, [activeFile?.uri]);

  const runStandaloneInteractiveStep = async (
    session: {
      id: number;
      activeFile: WorkspaceFile;
      latestFiles: WorkspaceFile[];
      accumulatedStdin: string;
      printedStdout: string;
      selectedSql?: string;
      selectionRange?: { startLine: number; endLine: number };
    },
    forceEof: boolean,
    suppressHeader: boolean
  ) => {
    setIsRunning(true);
    setIsWaitingForInput(false);
    let stepStdout = '';
    const stepStderr: string[] = [];

    try {
      await executeWithPiston(
        session.activeFile,
        session.latestFiles,
        compilerSettings,
        session.accumulatedStdin,
        {
          onChunk: (type, text) => {
            if (interactiveSessionRef.current?.id !== session.id) return;
            if (type === 'stdout') {
              stepStdout += text;
            } else if (type === 'stderr') {
              stepStderr.push(text);
            } else {
              setLogs((prev) => [...prev, { type, text }]);
            }
          },
          onSyncedFiles: async (syncedFiles) => {
            if (!syncedFiles || syncedFiles.length === 0) return;
            const activeDir = session.activeFile.path.includes('/')
              ? session.activeFile.path.slice(0, session.activeFile.path.lastIndexOf('/'))
              : '';
            const savedNames: string[] = [];
            for (const sf of syncedFiles) {
              const targetPath = activeDir ? `${activeDir}/${sf.name}` : sf.name;
              await saveIdbFile(targetPath, sf.content);
              liveContentMapRef.current[targetPath] = sf.content;
              savedNames.push(sf.name);
            }
            await loadWorkspaceForMode('standalone');
            const summary =
              savedNames.length === 1
                ? `Đã đồng bộ tệp ${savedNames[0]} vào Workspace`
                : `Đã đồng bộ ${savedNames.length} tệp (${savedNames.join(', ')}) vào Workspace`;
            setLogs((prev) => [...prev, { type: 'status', text: `\n[Workspace] ${summary}\n` }]);
            showToast(summary, 'success');
          },
          onDiagnostics: (diags) => {
            applyCppCompilerDiagnostics(diags, session.activeFile);
          },
          onSqlResult: (payload) => {
            if (interactiveSessionRef.current?.id !== session.id) return;
            setSqlResult(payload);
          },
          onFinish: (code, elapsedMs, waitingForInput) => {
            if (interactiveSessionRef.current?.id !== session.id) return;
            setIsRunning(false);
            setLastElapsedMs(elapsedMs);
            if (!waitingForInput || forceEof) {
              recordCodingActivity('run');
            }

            const prevOut = session.printedStdout;
            const deltaStdout = stepStdout.startsWith(prevOut)
              ? stepStdout.slice(prevOut.length)
              : stepStdout.slice(Math.min(stepStdout.length, prevOut.length));
            session.printedStdout = stepStdout;

            const chunksToAdd: TerminalChunk[] = [];
            if (deltaStdout) {
              chunksToAdd.push({ type: 'stdout', text: deltaStdout });
            }
            if (stepStderr.length > 0) {
              chunksToAdd.push({ type: 'stderr', text: stepStderr.join('') });
            }

            if (waitingForInput && !forceEof) {
              hapticLight();
              setIsWaitingForInput(true);
              if (chunksToAdd.length > 0) {
                setLogs((prev) => [...prev, ...chunksToAdd]);
              }
            } else {
              interactiveSessionRef.current = null;
              setIsWaitingForInput(false);
              if (code === 0) {
                hapticSuccess();
              } else {
                hapticError();
                if (!visualPrefs.performanceMode && visualPrefs.livingEdgeFeedback !== false) {
                  triggerEditorEdge('ce');
                }
              }
              if (isOfflineCppPreloaded()) {
                setOfflineCppState('ready');
                setOfflineCppPercent(100);
              }
              chunksToAdd.push({
                type: 'status',
                text: `\n[Hoàn thành với mã ${code} trong ${elapsedMs}ms]\n`
              });
              setLogs((prev) => [...prev, ...chunksToAdd]);
            }
          }
        },
        {
          interactive: !forceEof,
          suppressHeader,
          syncFiles: true,
          selectedSql: session.selectedSql,
          selectionRange: session.selectionRange,
          importedDbBytes: importedSqliteDb?.bytes || null,
          importedDbName: importedSqliteDb?.name || null
        }
      );
    } catch (err: any) {
      if (interactiveSessionRef.current?.id !== session.id) return;
      interactiveSessionRef.current = null;
      setIsRunning(false);
      setIsWaitingForInput(false);
      setLogs((prev) => [
        ...prev,
        { type: 'stderr', text: `Lỗi thực thi Cloud: ${err?.message || 'Không xác định'}\n` }
      ]);
    }
  };

  const handleSendStdin = (line: string) => {
    setLogs((prev) => [...prev, { type: 'stdin', text: line }]);
    if (mode === 'standalone') {
      const session = interactiveSessionRef.current;
      if (session) {
        const normalized = line.endsWith('\n') ? line : `${line}\n`;
        session.accumulatedStdin += normalized;
        void runStandaloneInteractiveStep(session, false, true);
      }
      return;
    }
    if (runWsRef.current?.readyState === WebSocket.OPEN) {
      runWsRef.current.send(JSON.stringify({ type: 'stdin', data: line }));
    }
  };

  const handleSendEof = () => {
    if (mode === 'standalone') {
      const session = interactiveSessionRef.current;
      if (session) {
        setLogs((prev) => [...prev, { type: 'status', text: ' [EOF]\n' }]);
        void runStandaloneInteractiveStep(session, true, true);
      }
      return;
    }
    runWsRef.current?.send(JSON.stringify({ type: 'eof' }));
  };

  const handleKill = () => {
    if (mode === 'standalone') {
      interactiveSessionRef.current = null;
      setIsWaitingForInput(false);
      setIsRunning(false);
      terminateCloudExecution();
      setLogs((prev) => [...prev, { type: 'status', text: '\n[Đã dừng tiến trình]\n' }]);
    } else {
      runWsRef.current?.send(JSON.stringify({ type: 'kill' }));
    }
    showToast('Đã dừng thực thi', 'info');
  };

  const handleInsertToken = (token: string) => {
    const editor = activeEditorRef.current;
    if (!editor) return;
    const selection = editor.getSelection();
    if (!selection) return;

    const needsSpace = [
      'def',
      'if',
      'else',
      'for',
      'while',
      'import',
      'return',
      '#include',
      'public',
      'class',
      'new',
      'void',
      'var',
      'async',
      'await',
      'const',
      'interface',
      'type',
      'SELECT',
      'FROM',
      'WHERE',
      'JOIN',
      'ON',
      'GROUP BY',
      'ORDER BY'
    ].includes(token);
    const text = needsSpace ? `${token} ` : token;

    editor.executeEdits('mobile-toolbar', [{ range: selection, text, forceMoveMarkers: true }]);
    editor.focus();
  };

  const handleEditorUndo = () => {
    const editor = activeEditorRef.current;
    if (!editor) return;
    editor.trigger('mobile-toolbar', 'undo', null);
    editor.focus();
  };

  const handleEditorRedo = () => {
    const editor = activeEditorRef.current;
    if (!editor) return;
    editor.trigger('mobile-toolbar', 'redo', null);
    editor.focus();
  };

  const handleMoveCursor = (delta: -1 | 1) => {
    const editor = activeEditorRef.current;
    if (!editor) return;
    editor.trigger('mobile-toolbar', delta < 0 ? 'cursorLeft' : 'cursorRight', null);
    editor.focus();
  };

  const isTouchDevice =
    typeof window !== 'undefined' &&
    (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);

  const isNativeCapacitor =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'capacitor:' ||
      Boolean(
        (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
          ?.isNativePlatform?.()
      ));

  const handleUpdateCompiler = async (next: CompilerSettings) => {
    hapticSelection();
    setCompilerSettings(next);
    try {
      localStorage.setItem('codeide_cpp_standard', next.cppStandard);
      localStorage.setItem('codeide_c_standard', next.cStandard);
      if (next.cppEngine) localStorage.setItem('codeide_cpp_engine', next.cppEngine);
      if (typeof next.debugLocal === 'boolean') {
        localStorage.setItem('codeide_cpp_debug_local', String(next.debugLocal));
      }
      if (typeof next.timeLimitMs === 'number') {
        localStorage.setItem('codeide_cpp_time_limit_ms', String(next.timeLimitMs));
      }
    } catch {
      // ignore
    }
    if (mode === 'local') {
      await fetch('/api/compiler-config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cppStandard: next.cppStandard, cStandard: next.cStandard })
      });
    }
  };

  const handleSyncDeviceFiles = useCallback(async () => {
    if (isSyncingFiles) return;
    flushLiveContent();
    hapticLight();
    setIsSyncingFiles(true);
    try {
      const latestSnap = files.map((f) => ({
        ...f,
        content: liveContentMapRef.current[f.path] ?? f.content
      }));
      const res = await syncWorkspaceWithDeviceFiles(latestSnap, saveIdbFile, createIdbFolder, {
        allowWebPicker: true
      });
      if (res.mode === 'unsupported') {
        hapticWarning();
        showToast('Trình duyệt hiện tại chưa hỗ trợ chọn thư mục — hãy dùng app iOS/iPadOS (.ipa) hoặc Chrome/Edge', 'info');
        return;
      }
      if (res.pulled > 0) {
        await loadWorkspaceForMode('standalone');
      }
      hapticSuccess();
      if (res.pushed === 0 && res.pulled === 0) {
        showToast(`Mọi tệp đã đồng bộ khớp với ${res.folderName || 'app Tệp'}`, 'success');
      } else {
        showToast(
          `Đồng bộ ${res.folderName || 'app Tệp'}: ↑${res.pushed} đẩy ra, ↓${res.pulled} kéo vào`,
          'success'
        );
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        hapticError();
        showToast(`Lỗi đồng bộ tệp: ${err?.message || 'Không xác định'}`, 'error');
      }
    } finally {
      setIsSyncingFiles(false);
    }
  }, [files, flushLiveContent, isSyncingFiles, loadWorkspaceForMode, showToast]);

  const handlePickIosFolder = useCallback(async () => {
    if (isSyncingFiles) return;
    hapticLight();
    setIsSyncingFiles(true);
    try {
      const res = await pickNativeWorkspaceFolder();
      if (!res || res.cancelled || !res.linked) return;
      setLinkedIosFolder(res);
      flushLiveContent();
      const latestSnap = files.map((f) => ({
        path: f.path,
        content: liveContentMapRef.current[f.path] ?? f.content
      }));
      const pushed = await pushFilesToNativeFolder(latestSnap);
      hapticSuccess();
      showToast(
        pick(
          `Đã liên kết thư mục "${res.folderName || 'Tệp'}" & lưu ${pushed?.count ?? 0} tệp`,
          `Linked "${res.folderName || 'Files'}" & saved ${pushed?.count ?? 0} files`
        ),
        'success'
      );
    } catch (err: any) {
      hapticError();
      showToast(err?.message || pick('Không thể liên kết thư mục iPadOS', 'Failed to link iPadOS folder'), 'error');
    } finally {
      setIsSyncingFiles(false);
    }
  }, [files, flushLiveContent, isSyncingFiles, pick, showToast]);

  const handlePushIosFolder = useCallback(async () => {
    if (isSyncingFiles) return;
    flushLiveContent();
    hapticLight();
    setIsSyncingFiles(true);
    try {
      const latestSnap = files.map((f) => ({
        path: f.path,
        content: liveContentMapRef.current[f.path] ?? f.content
      }));
      const res = await pushFilesToNativeFolder(latestSnap);
      hapticSuccess();
      showToast(
        pick(
          `Đã đẩy ${res?.count ?? 0} tệp sang "${res?.folderName || 'Tệp'}"`,
          `Pushed ${res?.count ?? 0} files to "${res?.folderName || 'Files'}"`
        ),
        'success'
      );
    } catch (err: any) {
      hapticError();
      showToast(err?.message || pick('Lỗi đẩy tệp sang iCloud/Tệp', 'Failed pushing to Files folder'), 'error');
    } finally {
      setIsSyncingFiles(false);
    }
  }, [files, flushLiveContent, isSyncingFiles, pick, showToast]);

  const handlePullIosFolder = useCallback(async () => {
    if (isSyncingFiles) return;
    flushLiveContent();
    hapticLight();
    setIsSyncingFiles(true);
    try {
      const res = await pullFilesFromNativeFolder();
      if (!res) return;
      for (const f of res.files) {
        const parts = f.path.split('/');
        if (parts.length > 1) {
          await createIdbFolder(parts.slice(0, -1).join('/'), true);
        }
        await saveIdbFile(f.path, f.content, true);
      }
      await loadWorkspaceForMode('standalone');
      hapticSuccess();
      showToast(
        pick(
          `Đã nạp ${res.count} tệp từ "${res.folderName}" vào Workspace`,
          `Loaded ${res.count} files from "${res.folderName}"`
        ),
        'success'
      );
    } catch (err: any) {
      hapticError();
      showToast(err?.message || pick('Lỗi đọc tệp từ iCloud/Tệp', 'Failed reading Files folder'), 'error');
    } finally {
      setIsSyncingFiles(false);
    }
  }, [flushLiveContent, isSyncingFiles, loadWorkspaceForMode, pick, showToast]);

  const handleUnlinkIosFolder = useCallback(async () => {
    await unlinkNativeWorkspaceFolder();
    setLinkedIosFolder({ linked: false });
    hapticLight();
    showToast(pick('Đã gỡ liên kết thư mục app Tệp', 'Unlinked Files folder'), 'info');
  }, [pick, showToast]);

  const handlePreloadOfflineCpp = useCallback(async () => {
    if (offlineCppState === 'loading') return;
    hapticLight();
    setOfflineCppState('loading');
    setOfflineCppPercent(5);
    try {
      await preloadOfflineCppCompiler((pct) => setOfflineCppPercent(pct));
      setOfflineCppState('ready');
      setOfflineCppPercent(100);
      hapticSuccess();
      showToast('Trình biên dịch C/C++ Offline Clang WASM đã sẵn sàng!', 'success');
    } catch (err: any) {
      setOfflineCppState(isOfflineCppPreloaded() ? 'ready' : 'idle');
      hapticError();
      showToast(err?.message || 'Không thể tải trình biên dịch Clang WASM', 'error');
    }
  }, [offlineCppState, showToast]);

  const handleCreateFile = async (relPath: string) => {
    flushLiveContent();
    const initialContent = relPath.toLowerCase().endsWith('.html')
      ? `<!DOCTYPE html>\n<html lang="vi">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Live Server Demo</title>\n</head>\n<body>\n  <h1>Xin chào Live Server!</h1>\n</body>\n</html>\n`
      : '';

    if (mode === 'local') {
      await fetch('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: relPath, content: initialContent })
      });
    } else {
      await saveIdbFile(relPath, initialContent);
    }

    const updated = await loadWorkspaceForMode(mode);
    const created = updated.find((f) => f.path === relPath);
    if (created) openFileInActivePane(created);
    showToast(`Đã tạo tệp ${relPath}`, 'success');
  };

  const handleCreateFolder = async (relPath: string) => {
    flushLiveContent();
    if (mode === 'local') {
      await fetch('/api/folders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: relPath })
      });
    } else {
      await createIdbFolder(relPath);
    }
    await loadWorkspaceForMode(mode);
    showToast(`Đã tạo thư mục ${relPath}`, 'success');
  };

  const handleDeleteEntry = async (relPath: string) => {
    hapticWarning();
    delete liveContentMapRef.current[relPath];
    if (mode === 'local') {
      await fetch('/api/entry', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: relPath })
      });
    } else {
      await deleteIdbEntry(relPath);
    }
    const updated = await loadWorkspaceForMode(mode);
    const validPaths = new Set(updated.map((f) => f.path));
    setOpenTabPaths((prev) => prev.filter((p) => validPaths.has(p)));
    if (primaryPath && !validPaths.has(primaryPath)) setPrimaryPath(updated[0]?.path || null);
    if (secondaryPath && !validPaths.has(secondaryPath)) setSecondaryPath(updated[0]?.path || null);
    showToast(`Đã xóa ${relPath}`, 'info');
  };

  const handleQuickNewFile = async () => {
    const baseName = `untitled_${files.length + 1}.cpp`;
    await handleCreateFile(baseName);
  };

  const handleCreateTemplateFile = async (relPath: string, initialContent: string) => {
    flushLiveContent();
    if (mode === 'local') {
      await fetch('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: relPath, content: initialContent })
      });
    } else {
      await saveIdbFile(relPath, initialContent);
    }

    const updated = await loadWorkspaceForMode(mode);
    const created = updated.find((f) => f.path === relPath);
    if (created) openFileInActivePane(created);
    showToast(`Đã tạo ${relPath}`, 'success');
  };

  /** Khởi tạo nhanh bộ 3 tệp HTML + CSS + JS đã liên kết sẵn */
  const handleCreateWebStarterProject = async () => {
    flushLiveContent();
    const hasRootIndex = files.some((f) => f.path === 'index.html');
    const prefix = hasRootIndex ? `web_${Date.now().toString().slice(-3)}/` : '';

    const starterFiles: Array<{ path: string; content: string }> = [
      {
        path: `${prefix}index.html`,
        content: [
          '<!DOCTYPE html>',
          '<html lang="vi">',
          '<head>',
          '  <meta charset="UTF-8" />',
          '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
          '  <title>Web Starter Project</title>',
          '  <link rel="stylesheet" href="style.css" />',
          '</head>',
          '<body>',
          '  <main class="card">',
          '    <span class="badge">● LIVE :5500</span>',
          '    <h1>Xin chào Web Starter!</h1>',
          '    <p>Chỉnh sửa <code>style.css</code> hoặc <code>app.js</code> và bấm Go Live để xem trực tiếp.</p>',
          '    <button id="actionBtn">Bấm thử: <span id="counter">0</span></button>',
          '  </main>',
          '  <script type="module" src="app.js"></script>',
          '</body>',
          '</html>',
          ''
        ].join('\n')
      },
      {
        path: `${prefix}style.css`,
        content: [
          ':root {',
          '  --bg: #0f111a;',
          '  --card: #181b2a;',
          '  --accent: #7c5cff;',
          '  --text: #f8fafc;',
          '}',
          '',
          '* {',
          '  box-sizing: border-box;',
          '  margin: 0;',
          '  padding: 0;',
          '}',
          '',
          'body {',
          '  min-height: 100vh;',
          '  display: grid;',
          '  place-items: center;',
          '  background: var(--bg);',
          '  color: var(--text);',
          '  font-family: system-ui, -apple-system, sans-serif;',
          '  padding: 20px;',
          '}',
          '',
          '.card {',
          '  max-width: 440px;',
          '  background: var(--card);',
          '  padding: 28px;',
          '  border-radius: 24px;',
          '  box-shadow: 0 20px 45px rgba(0, 0, 0, 0.35);',
          '}',
          '',
          '.badge {',
          '  display: inline-block;',
          '  font-size: 11px;',
          '  font-weight: 700;',
          '  color: #10b981;',
          '  background: rgba(16, 185, 129, 0.15);',
          '  padding: 4px 10px;',
          '  border-radius: 999px;',
          '  margin-bottom: 12px;',
          '}',
          '',
          'h1 {',
          '  font-size: 22px;',
          '  margin-bottom: 8px;',
          '}',
          '',
          'p {',
          '  font-size: 14px;',
          '  opacity: 0.8;',
          '  line-height: 1.6;',
          '  margin-bottom: 18px;',
          '}',
          '',
          'button {',
          '  border: none;',
          '  border-radius: 12px;',
          '  padding: 10px 18px;',
          '  background: var(--accent);',
          '  color: #fff;',
          '  font-weight: 600;',
          '  cursor: pointer;',
          '}',
          ''
        ].join('\n')
      },
      {
        path: `${prefix}app.js`,
        content: [
          'let count = 0;',
          'const btn = document.getElementById("actionBtn");',
          'const counterEl = document.getElementById("counter");',
          '',
          'console.log("Web Starter đã sẵn sàng!");',
          '',
          'btn?.addEventListener("click", () => {',
          '  count += 1;',
          '  if (counterEl) counterEl.textContent = String(count);',
          '  console.log("Số lần bấm:", count);',
          '});',
          ''
        ].join('\n')
      }
    ];

    if (prefix) {
      if (mode === 'local') {
        await fetch('/api/folders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: prefix.slice(0, -1) })
        });
      } else {
        await createIdbFolder(prefix.slice(0, -1));
      }
    }

    for (const item of starterFiles) {
      if (mode === 'local') {
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: item.path, content: item.content })
        });
      } else {
        await saveIdbFile(item.path, item.content);
      }
    }

    const updated = await loadWorkspaceForMode(mode);
    const createdPaths = starterFiles.map((s) => s.path);
    setOpenTabPaths((prev) => Array.from(new Set([...prev, ...createdPaths])));
    const htmlEntry = updated.find((f) => f.path === createdPaths[0]);
    if (htmlEntry) {
      setPreviewHtmlPath(htmlEntry.path);
      openFileInActivePane(htmlEntry);
    }
    showToast(`Đã tạo Web Starter (${prefix || 'index.html, style.css, app.js'})`, 'success');
  };

  const handleSwapSplitPanes = () => {
    if (!splitOpen) return;
    hapticSelection();
    flushLiveContent();
    setPrimaryPath(secondaryPath);
    setSecondaryPath(primaryPath);
  };

  const handleToggleSplitDirection = () => {
    hapticSelection();
    setSplitLayoutOverride((prev) => {
      const currentlyVertical =
        prev === 'vertical' || (prev === 'auto' && breakpoint === 'tablet' && width < height);
      return currentlyVertical ? 'horizontal' : 'vertical';
    });
  };

  const handleToggleSplit = () => {
    hapticSelection();
    flushLiveContent();
    setSplitOpen((prev) => {
      const next = !prev;
      if (next) {
        setLivePreviewOpen(false);
        if (!secondaryPath) {
          const alt =
            openTabs.find((t) => t.path !== primaryPath) ||
            files.find((f) => f.path !== primaryPath) ||
            primaryFile;
          setSecondaryPath(alt?.path || null);
        }
        setActivePane('secondary');
      } else {
        setActivePane('primary');
      }
      return next;
    });
  };

  const handleFormat = async () => {
    if (!activeFile || activeFile.language === 'asset') return;
    const editor = activeEditorRef.current;
    const currentCode =
      editor?.getValue() ??
      liveContentMapRef.current[activeFile.path] ??
      activeFile.content;

    const result = await formatCodeAsync(currentCode, activeFile.language, editorSettings.tabSize);
    if (result.error) {
      hapticError();
      showToast(
        pick(`Lỗi cú pháp khi Format: ${result.error}`, `Format syntax error: ${result.error}`),
        'error'
      );
      return;
    }

    if (!result.changed) {
      hapticLight();
      showToast(
        pick(`${activeFile.name} đã gọn đẹp sẵn rồi`, `${activeFile.name} is already formatted`),
        'info'
      );
      return;
    }

    const model = editor?.getModel();
    if (editor && model) {
      const prevPos = editor.getPosition();
      editor.pushUndoStop();
      editor.executeEdits('code-with-you-format', [
        {
          range: model.getFullModelRange(),
          text: result.formatted,
          forceMoveMarkers: true
        }
      ]);
      editor.pushUndoStop();
      if (prevPos) {
        const clampedLine = Math.min(prevPos.lineNumber, model.getLineCount());
        const clampedCol = Math.min(prevPos.column, model.getLineMaxColumn(clampedLine));
        editor.setPosition({ lineNumber: clampedLine, column: clampedCol });
      }
    } else {
      liveContentMapRef.current[activeFile.path] = result.formatted;
      setFiles((prev) =>
        prev.map((f) =>
          f.path === activeFile.path ? { ...f, content: result.formatted, dirty: true } : f
        )
      );
    }

    triggerEditorEdge('flash');
    showToast(pick(`Đã căn chỉnh ${activeFile.name}`, `Formatted ${activeFile.name}`), 'success');
    hapticLight();
  };

  const handleExportBackup = async () => {
    flushLiveContent();
    const json = await exportIdbWorkspaceJson();
    const fileName = `code-ide-backup-${new Date().toISOString().slice(0, 10)}.json`;
    const blob = new Blob([json], { type: 'application/json' });
    const sharedNatively = await shareBlobNative(fileName, blob);
    if (!sharedNatively) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      URL.revokeObjectURL(url);
    }
    showToast(
      pick(
        'Đã xuất bản sao lưu Workspace, Snippets & Snapshots (.json)',
        'Exported Workspace, Snippets & Snapshots backup (.json)'
      ),
      'success'
    );
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const summary = await importIdbWorkspaceJson(text);
      reloadSnapshots();
      const loaded = await loadWorkspaceForMode('standalone');
      if (loaded.length > 0) {
        setOpenTabPaths(loaded.slice(0, 4).map((f) => f.path));
        setPrimaryPath(loaded[0].path);
      }
      const extras: string[] = [];
      if (summary.snippetCount > 0) {
        extras.push(`${summary.snippetCount} snippets`);
      }
      if (summary.snapshotCount > 0) {
        extras.push(`${summary.snapshotCount} snapshots`);
      }
      const extraSuffix = extras.length > 0 ? ` · ${extras.join(' · ')}` : '';
      showToast(
        pick(
          `Đã khôi phục ${loaded.length} tệp${extraSuffix}`,
          `Restored ${loaded.length} files${extraSuffix}`
        ),
        'success'
      );
    } catch {
      showToast(pick('Tệp sao lưu không hợp lệ', 'Invalid backup file'), 'error');
    }
  };

  const closeTab = (closedPath: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    flushLiveContent();
    const next = openTabPaths.filter((p) => p !== closedPath);
    setOpenTabPaths(next);
    if (primaryPath === closedPath) setPrimaryPath(next[next.length - 1] || null);
    if (secondaryPath === closedPath) setSecondaryPath(next[next.length - 1] || null);
  };

  const mobileToolbarLang: SupportedLanguage = activeFile?.language || primaryFile?.language || 'cpp';

  const handleQuickStartFromHome = async (kind: QuickStartKind) => {
    const suffix = Date.now().toString().slice(-3);

    if (kind === 'web-starter') {
      await handleCreateWebStarterProject();
      setShowHomeScreen(false);
      setMobileTab('editor');
      return;
    }

    const starterMap: Record<Exclude<QuickStartKind, 'web-starter'>, { name: string; content: string }> = {
      python: {
        name: `main_${suffix}.py`,
        content: `# Python 3 – Code With You\ndef greet(name: str) -> str:\n    return f"Xin chào {name}! Chúc bạn code vui vẻ 🚀"\n\nif __name__ == "__main__":\n    print(greet("Coder"))\n`
      },
      javascript: {
        name: `app_${suffix}.js`,
        content: `// JavaScript ES2024 – Code With You\nconst skills = ["Python", "JavaScript", "C++", "HTML/CSS"];\nconsole.log("Bắt đầu hành trình lập trình:", skills.join(" • "));\n`
      },
      cpp: {
        name: `main_${suffix}.cpp`,
        content: `#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    cout << "Xin chao tu C++!\\n";\n    return 0;\n}\n`
      },
      'cpp-oop': {
        name: `oop_${suffix}.cpp`,
        content: `#include <iostream>\n#include <string>\nusing namespace std;\n\nclass SinhVien {\nprivate:\n    string maSV;\n    string hoTen;\npublic:\n    SinhVien(string ma, string ten) : maSV(ma), hoTen(ten) {}\n    void xuat() const {\n        cout << maSV << " - " << hoTen << "\\n";\n    }\n};\n\nint main() {\n    SinhVien sv("SV01", "Nguyen Van A");\n    sv.xuat();\n    return 0;\n}\n`
      },
      c: {
        name: `main_${suffix}.c`,
        content: `#include <stdio.h>\n\nint main(void) {\n    printf("Xin chao tu C17!\\n");\n    return 0;\n}\n`
      },
      html: {
        name: `index_${suffix}.html`,
        content: `<!DOCTYPE html>\n<html lang="vi">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Code With You</title>\n  <style>\n    body { font-family: system-ui, sans-serif; background: #0f172a; color: #f8fafc; display: grid; place-items: center; min-height: 100vh; margin: 0; }\n    .card { padding: 28px 36px; border-radius: 20px; background: rgba(255,255,255,0.06); text-align: center; }\n  </style>\n</head>\n<body>\n  <div class="card">\n    <h1>Xin chào từ HTML5 🚀</h1>\n    <p>Bấm nút Live / Run để xem trước trực tiếp.</p>\n  </div>\n</body>\n</html>\n`
      },
      css: {
        name: `style_${suffix}.css`,
        content: `/* CSS3 – Code With You */\n:root {\n  --primary: #3b82f6;\n  --surface: #111827;\n}\n\nbody {\n  margin: 0;\n  font-family: -apple-system, BlinkMacSystemFont, sans-serif;\n  background: var(--surface);\n  color: #f9fafb;\n}\n`
      },
      java: {
        name: `Main_${suffix}.java`,
        content: `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        List<String> subjects = List.of("Java OOP", "C# .NET", "SQL", "Web");\n        System.out.println("Xin chao tu OpenJDK! Mon hoc HK5-HK6:");\n        subjects.forEach(s -> System.out.println(" - " + s));\n    }\n}\n`
      },
      csharp: {
        name: `Program_${suffix}.cs`,
        content: `using System;\nusing System.Linq;\n\nclass Program\n{\n    static void Main()\n    {\n        var scores = new[] { 8.5, 9.2, 7.8, 9.6 };\n        var top = scores.Where(s => s >= 8.5).OrderByDescending(s => s);\n        Console.WriteLine("Xin chao tu .NET C#! Diem cao: " + string.Join(", ", top));\n    }\n}\n`
      },
      sql: {
        name: `query_${suffix}.sql`,
        content: `-- SQLite 100% Offline – Code With You\nCREATE TABLE Students (\n    id INTEGER PRIMARY KEY,\n    name TEXT NOT NULL,\n    major TEXT NOT NULL,\n    gpa REAL\n);\n\nINSERT INTO Students (id, name, major, gpa) VALUES\n    (1, 'Bui Duc Thang', 'CNPM', 3.85),\n    (2, 'Nguyen Minh Anh', 'CNPM', 3.60),\n    (3, 'Tran Hoang Nam', 'KTPM', 3.92);\n\nSELECT id, name, major, gpa\nFROM Students\nWHERE gpa >= 3.60\nORDER BY gpa DESC;\n`
      },
      'react-ts': {
        name: `App_${suffix}.tsx`,
        content: `import React, { useState } from 'react';\nimport { createRoot } from 'react-dom/client';\n\nfunction App() {\n  const [count, setCount] = useState<number>(0);\n  return (\n    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#0b1120', color: '#f8fafc', fontFamily: 'system-ui, sans-serif' }}>\n      <div style={{ padding: 28, borderRadius: 24, background: 'rgba(56, 189, 248, 0.12)', textAlign: 'center', minWidth: 260 }}>\n        <h2 style={{ margin: '0 0 8px' }}>React + TypeScript</h2>\n        <p style={{ opacity: 0.75, margin: '0 0 18px', fontSize: 14 }}>Chạy trực tiếp trên Live Preview</p>\n        <button\n          onClick={() => setCount((c) => c + 1)}\n          style={{ padding: '10px 22px', borderRadius: 999, border: 'none', background: '#38bdf8', color: '#082f49', fontWeight: 700, cursor: 'pointer' }}\n        >\n          Count: {count}\n        </button>\n      </div>\n    </div>\n  );\n}\n\ncreateRoot(document.getElementById('root')!).render(<App />);\n`
      }
    };

    const chosen = starterMap[kind];
    await handleCreateTemplateFile(chosen.name, chosen.content);
    setShowHomeScreen(false);
    setMobileTab('editor');
  };

  const handleCreateProjectFromHome = async (projectName: string, template: NewProjectTemplate) => {
    await handleCreateFolder(projectName);

    const projectFiles: Array<{ rel: string; content: string }> =
      template === 'web'
        ? [
            {
              rel: `${projectName}/index.html`,
              content: `<!DOCTYPE html>\n<html lang="vi">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${projectName}</title>\n  <link rel="stylesheet" href="./style.css" />\n</head>\n<body>\n  <main class="hero">\n    <h1>${projectName}</h1>\n    <p>Dự án Web tạo từ Code With You 🚀</p>\n    <button id="btn">Bấm thử</button>\n  </main>\n  <script src="./script.js"></script>\n</body>\n</html>\n`
            },
            {
              rel: `${projectName}/style.css`,
              content: `body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: #0b1120;\n  color: #f8fafc;\n  font-family: -apple-system, BlinkMacSystemFont, sans-serif;\n}\n.hero {\n  text-align: center;\n  padding: 32px;\n  border-radius: 24px;\n  background: rgba(59, 130, 246, 0.12);\n}\nbutton {\n  margin-top: 12px;\n  padding: 10px 20px;\n  border: none;\n  border-radius: 12px;\n  background: #3b82f6;\n  color: white;\n  font-weight: 600;\n}\n`
            },
            {
              rel: `${projectName}/script.js`,
              content: `document.getElementById('btn')?.addEventListener('click', () => {\n  console.log('${projectName} hoạt động tốt!');\n  alert('Xin chào từ ${projectName}!');\n});\n`
            }
          ]
        : template === 'cpp-oop'
          ? [
              {
                rel: `${projectName}/Model.h`,
                content: `#pragma once\n#include <iostream>\n#include <string>\n\nclass AppItem {\npublic:\n    std::string title;\n    explicit AppItem(std::string t) : title(std::move(t)) {}\n    void print() const { std::cout << "[Item] " << title << "\\n"; }\n};\n`
              },
              {
                rel: `${projectName}/main.cpp`,
                content: `#include <iostream>\n#include "Model.h"\nusing namespace std;\n\nint main() {\n    AppItem item("${projectName}");\n    item.print();\n    return 0;\n}\n`
              }
            ]
          : template === 'python'
            ? [
                {
                  rel: `${projectName}/main.py`,
                  content: `# Dự án ${projectName}\nprint("Khởi chạy ${projectName} thành công! 🚀")\n`
                }
              ]
            : template === 'javascript'
              ? [
                  {
                    rel: `${projectName}/index.js`,
                    content: `// Dự án ${projectName}\nconsole.log("Khởi chạy ${projectName} thành công!");\n`
                  }
                ]
              : template === 'java'
                ? [
                    {
                      rel: `${projectName}/Main.java`,
                      content: `import java.util.*;\n\npublic class Main {\n    public static void main(String[] args) {\n        List<Student> list = new ArrayList<>();\n        list.add(new Student("SV01", "Bui Duc Thang", 3.85));\n        list.add(new Student("SV02", "Nguyen Minh Anh", 3.60));\n        list.add(new Student("SV03", "Tran Hoang Nam", 3.92));\n\n        list.sort(Comparator.comparingDouble(Student::getGpa).reversed());\n        System.out.println("=== ${projectName} (Java OOP) ===");\n        list.forEach(System.out::println);\n    }\n}\n`
                    },
                    {
                      rel: `${projectName}/Student.java`,
                      content: `public class Student {\n    private final String id;\n    private final String name;\n    private final double gpa;\n\n    public Student(String id, String name, double gpa) {\n        this.id = id;\n        this.name = name;\n        this.gpa = gpa;\n    }\n\n    public double getGpa() {\n        return gpa;\n    }\n\n    @Override\n    public String toString() {\n        return String.format("[%s] %s - GPA: %.2f", id, name, gpa);\n    }\n}\n`
                    }
                  ]
                : template === 'csharp'
                  ? [
                      {
                        rel: `${projectName}/Program.cs`,
                        content: `using System;\nusing System.Collections.Generic;\nusing System.Linq;\n\nrecord Student(string Id, string Name, double Gpa);\n\nclass Program\n{\n    static void Main()\n    {\n        var students = new List<Student>\n        {\n            new("SV01", "Bui Duc Thang", 3.85),\n            new("SV02", "Nguyen Minh Anh", 3.60),\n            new("SV03", "Tran Hoang Nam", 3.92)\n        };\n\n        var honors = students\n            .Where(s => s.Gpa >= 3.6)\n            .OrderByDescending(s => s.Gpa);\n\n        Console.WriteLine("=== ${projectName} (.NET C# LINQ) ===");\n        foreach (var sv in honors)\n            Console.WriteLine($"[{sv.Id}] {sv.Name} - GPA: {sv.Gpa:F2}");\n    }\n}\n`
                      }
                    ]
                  : template === 'sql'
                    ? [
                        {
                          rel: `${projectName}/query.sql`,
                          content: `-- Dự án SQLite Offline: ${projectName}\n-- Bấm Run để tự nạp schema.sql + thực thi truy vấn & in bảng kết quả\n\nSELECT\n    s.name AS SinhVien,\n    c.title AS MonHoc,\n    e.score AS Diem\nFROM Enrollments e\nINNER JOIN Students s ON s.id = e.student_id\nINNER JOIN Courses c ON c.id = e.course_id\nORDER BY e.score DESC;\n\nSELECT\n    s.name AS SinhVien,\n    ROUND(AVG(e.score), 2) AS DiemTB,\n    COUNT(*) AS SoMon\nFROM Enrollments e\nINNER JOIN Students s ON s.id = e.student_id\nGROUP BY s.id\nORDER BY DiemTB DESC;\n`
                        },
                        {
                          rel: `${projectName}/schema.sql`,
                          content: `CREATE TABLE Students (\n    id INTEGER PRIMARY KEY,\n    name TEXT NOT NULL,\n    class_name TEXT NOT NULL\n);\n\nCREATE TABLE Courses (\n    id INTEGER PRIMARY KEY,\n    title TEXT NOT NULL,\n    credits INTEGER NOT NULL\n);\n\nCREATE TABLE Enrollments (\n    student_id INTEGER REFERENCES Students(id),\n    course_id INTEGER REFERENCES Courses(id),\n    score REAL NOT NULL,\n    PRIMARY KEY (student_id, course_id)\n);\n\nINSERT INTO Students VALUES\n    (1, 'Bui Duc Thang', 'CNPM-K18'),\n    (2, 'Nguyen Minh Anh', 'CNPM-K18'),\n    (3, 'Tran Hoang Nam', 'CNPM-K18');\n\nINSERT INTO Courses VALUES\n    (101, 'Lap trinh Java', 3),\n    (102, 'Lap trinh .NET', 4),\n    (103, 'Web nang cao', 4);\n\nINSERT INTO Enrollments VALUES\n    (1, 101, 9.0), (1, 102, 8.8), (1, 103, 9.5),\n    (2, 101, 8.2), (2, 102, 8.5),\n    (3, 101, 9.4), (3, 103, 9.1);\n`
                        }
                      ]
                    : template === 'react-ts'
                      ? [
                          {
                            rel: `${projectName}/App.tsx`,
                            content: `import React, { useState } from 'react';\n\ninterface Task {\n  id: number;\n  title: string;\n  done: boolean;\n}\n\nexport default function App() {\n  const [tasks, setTasks] = useState<Task[]>([\n    { id: 1, title: 'Ôn tập React Hooks & TypeScript', done: true },\n    { id: 2, title: 'Thực hành bài tập Web nâng cao', done: false }\n  ]);\n  const [draft, setDraft] = useState('');\n\n  const addTask = (e: React.FormEvent) => {\n    e.preventDefault();\n    if (!draft.trim()) return;\n    setTasks((prev) => [...prev, { id: Date.now(), title: draft.trim(), done: false }]);\n    setDraft('');\n  };\n\n  const toggleTask = (id: number) =>\n    setTasks((prev) => prev.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));\n\n  return (\n    <main className="card">\n      <h1>${projectName}</h1>\n      <p className="sub">React 18 + TypeScript · Live Preview</p>\n      <form onSubmit={addTask} className="row">\n        <input\n          value={draft}\n          onChange={(e) => setDraft(e.target.value)}\n          placeholder="Thêm công việc mới..."\n        />\n        <button type="submit">Thêm</button>\n      </form>\n      <ul>\n        {tasks.map((t) => (\n          <li key={t.id} onClick={() => toggleTask(t.id)} className={t.done ? 'done' : ''}>\n            <span>{t.done ? '✓' : '○'}</span> {t.title}\n          </li>\n        ))}\n      </ul>\n    </main>\n  );\n}\n`
                          },
                          {
                            rel: `${projectName}/main.tsx`,
                            content: `import React from 'react';\nimport { createRoot } from 'react-dom/client';\nimport App from './App';\n\ncreateRoot(document.getElementById('root')!).render(<App />);\n`
                          },
                          {
                            rel: `${projectName}/index.html`,
                            content: `<!DOCTYPE html>\n<html lang="vi">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>${projectName}</title>\n  <link rel="stylesheet" href="./styles.css" />\n</head>\n<body>\n  <div id="root"></div>\n  <script type="module" src="./main.tsx"></script>\n</body>\n</html>\n`
                          },
                          {
                            rel: `${projectName}/styles.css`,
                            content: `body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  background: radial-gradient(circle at 20% 0%, #1e293b, #090d16);\n  color: #f8fafc;\n  font-family: -apple-system, BlinkMacSystemFont, sans-serif;\n}\n.card {\n  width: min(380px, 90vw);\n  padding: 24px;\n  border-radius: 24px;\n  background: rgba(255, 255, 255, 0.06);\n  backdrop-filter: blur(20px);\n}\nh1 { margin: 0; font-size: 22px; }\n.sub { margin: 4px 0 18px; font-size: 12px; opacity: 0.65; }\n.row { display: flex; gap: 8px; margin-bottom: 14px; }\ninput {\n  flex: 1; padding: 10px 14px; border-radius: 999px; border: none;\n  background: rgba(255, 255, 255, 0.09); color: #fff; outline: none;\n}\nbutton {\n  padding: 10px 16px; border-radius: 999px; border: none;\n  background: #38bdf8; color: #082f49; font-weight: 700; cursor: pointer;\n}\nul { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }\nli {\n  padding: 10px 14px; border-radius: 14px; background: rgba(255, 255, 255, 0.05);\n  cursor: pointer; font-size: 13.5px;\n}\nli.done { opacity: 0.55; text-decoration: line-through; }\n`
                          }
                        ]
                      : [
                          {
                            rel: `${projectName}/main.cpp`,
                            content: `#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    cout << "Hello ${projectName}!\\n";\n    return 0;\n}\n`
                          }
                        ];

    for (const pf of projectFiles) {
      if (mode === 'local') {
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: pf.rel, content: pf.content })
        });
      } else {
        await saveIdbFile(pf.rel, pf.content);
      }
    }

    const updated = await loadWorkspaceForMode(mode);
    const entry =
      updated.find((f) => f.path === projectFiles[0].rel) ||
      updated.find((f) => f.path.startsWith(`${projectName}/`));

    if (entry) {
      openFileInActivePane(entry);
    }
    setShowHomeScreen(false);
    setMobileTab('editor');
    showToast(`Đã tạo dự án "${projectName}"`, 'success');
  };

  const handleTogglePin = (targetPath: string) => {
    setPinnedPaths((prev) => {
      const exists = prev.includes(targetPath);
      const next = exists ? prev.filter((p) => p !== targetPath) : [targetPath, ...prev];
      showToast(exists ? `Đã bỏ ghim "${targetPath}"` : `Đã ghim "${targetPath}" lên đầu`, 'info');
      return next;
    });
  };

  const handleRenameEntry = async (oldPath: string, newPath: string) => {
    const cleanOld = oldPath.replace(/^\/+|\/+$/g, '');
    const cleanNew = newPath.replace(/^\/+|\/+$/g, '');
    if (!cleanOld || !cleanNew || cleanOld === cleanNew) return;

    flushLiveContent();

    if (mode === 'local') {
      const affected = files.filter(
        (f) => f.path === cleanOld || f.path.startsWith(`${cleanOld}/`)
      );
      for (const f of affected) {
        const nextPath = f.path === cleanOld ? cleanNew : `${cleanNew}${f.path.slice(cleanOld.length)}`;
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: nextPath, content: f.content })
        });
      }
      await fetch('/api/entry', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: cleanOld })
      });
    } else {
      await renameIdbEntry(cleanOld, cleanNew);
    }

    const remapPath = (p: string) =>
      p === cleanOld ? cleanNew : p.startsWith(`${cleanOld}/`) ? `${cleanNew}${p.slice(cleanOld.length)}` : p;

    setOpenTabPaths((prev) => prev.map(remapPath));
    setPrimaryPath((prev) => (prev ? remapPath(prev) : prev));
    setSecondaryPath((prev) => (prev ? remapPath(prev) : prev));
    setPinnedPaths((prev) => prev.map(remapPath));

    await loadWorkspaceForMode(mode);
    showToast(`Đã đổi tên thành "${cleanNew.split('/').pop()}"`, 'success');
  };

  const handleExportProjectZip = (targetPath: string, isFolder: boolean) => {
    flushLiveContent();
    const targetFiles = isFolder
      ? liveFiles.filter((f) => f.path.startsWith(`${targetPath}/`))
      : liveFiles.filter((f) => f.path === targetPath);

    if (targetFiles.length === 0) {
      showToast('Thư mục trống, không có tệp để nén ZIP', 'info');
      return;
    }

    const entries = targetFiles.map((f) => ({
      path: isFolder ? f.path.slice(targetPath.length + 1) : f.name,
      content: f.content
    }));
    const zipBase = targetPath.split('/').pop() || 'project';
    downloadZipArchive(`${zipBase}.zip`, entries);
    showToast(`Đã xuất ${zipBase}.zip (${entries.length} tệp)`, 'success');
  };

  const handleImportCodeFiles = async (fileList: FileList) => {
    flushLiveContent();
    const importedPaths: string[] = [];

    for (const file of Array.from(fileList)) {
      const safeName = file.name.replace(/[\\/:*?"<>|]+/g, '_');
      const isBinary = /\.(png|jpe?g|gif|webp|ico|bmp|woff2?|ttf|otf)$/i.test(safeName);

      const content = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(reader.error);
        if (isBinary) {
          reader.readAsDataURL(file);
        } else {
          reader.readAsText(file);
        }
      });

      if (mode === 'local') {
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: safeName, content })
        });
      } else {
        await saveIdbFile(safeName, content);
      }
      importedPaths.push(safeName);
    }

    const updated = await loadWorkspaceForMode(mode);
    const firstImported = updated.find((f) => f.path === importedPaths[0]);
    if (firstImported) {
      openFileInActivePane(firstImported);
      setShowHomeScreen(false);
      setMobileTab('editor');
    }
    showToast(`Đã nhập ${importedPaths.length} tệp vào Workspace`, 'success');
  };

  const activeTestKey = activeFile?.path || '__global__';
  const activeTestCases = testCasesByFile[activeTestKey] || [];
  const activeTestResults = testResultsByFile[activeTestKey] || {};

  const handleChangeActiveTestCases = (next: TestCaseItem[]) => {
    setTestCasesByFile((prev) => ({ ...prev, [activeTestKey]: next }));
  };

  const normalizeJudgeOutput = (text: string) =>
    text
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((line) => line.trimEnd())
      .join('\n')
      .trim();

  const executeSingleTestCase = async (
    tc: TestCaseItem,
    runOpts?: { forceEngine?: 'auto' | 'offline-wasm' | 'cloud'; emitDiagnostics?: boolean }
  ): Promise<TestCaseResult> => {
    const fileToRun = activeFile;
    if (!fileToRun) {
      return { id: tc.id, status: 'err', actualOutput: '', stderr: 'Chưa mở tệp mã nguồn.' };
    }
    if (
      fileToRun.language !== 'cpp' &&
      fileToRun.language !== 'c' &&
      fileToRun.language !== 'python' &&
      fileToRun.language !== 'java' &&
      fileToRun.language !== 'csharp'
    ) {
      return {
        id: tc.id,
        status: 'err',
        actualOutput: '',
        stderr: 'Bộ chấm Test Case hỗ trợ C, C++, Python, Java và C#.'
      };
    }

    flushLiveContent();
    const latestSnap = liveFiles.map((f) => ({
      ...f,
      content: liveContentMapRef.current[f.path] ?? f.content
    }));
    const currentFile = latestSnap.find((f) => f.path === fileToRun.path) || fileToRun;

    setTestResultsByFile((prev) => ({
      ...prev,
      [activeTestKey]: {
        ...(prev[activeTestKey] || {}),
        [tc.id]: { id: tc.id, status: 'running', actualOutput: '' }
      }
    }));

    let stdoutBuf = '';
    let stderrBuf = '';
    let exitCode = 0;
    let elapsedMs = 0;
    let isCompileError = false;
    let isTimedOut = false;
    const judgeTimeoutMs = compilerSettings.timeLimitMs || 2000;

    await executeWithPiston(
      currentFile,
      latestSnap,
      compilerSettings,
      tc.input,
      {
        onChunk: (type, text) => {
          if (type === 'stdout') stdoutBuf += text;
          if (type === 'stderr') stderrBuf += text;
        },
        onDiagnostics:
          runOpts?.emitDiagnostics !== false
            ? (diags) => applyCppCompilerDiagnostics(diags, currentFile)
            : undefined,
        onFinish: (code, ms, _wait, meta) => {
          exitCode = code;
          elapsedMs = meta?.execMs ?? ms;
          isCompileError = Boolean(meta?.compileError);
          isTimedOut = Boolean(meta?.timedOut);
        }
      },
      {
        suppressHeader: true,
        debugLocal: false,
        timeoutMs: judgeTimeoutMs,
        forceEngine: runOpts?.forceEngine
      }
    );

    const normActual = normalizeJudgeOutput(stdoutBuf);
    const normExpected = normalizeJudgeOutput(tc.expectedOutput);
    const hasExpected = normExpected.length > 0;
    const status: TestCaseResult['status'] = isTimedOut
      ? 'tle'
      : isCompileError
        ? 'ce'
        : exitCode !== 0
          ? 're'
          : !hasExpected || normActual === normExpected
            ? 'ac'
            : 'wa';

    const result: TestCaseResult = {
      id: tc.id,
      status,
      actualOutput: stdoutBuf.trimEnd(),
      stderr: stderrBuf.trim() || undefined,
      elapsedMs
    };

    setTestResultsByFile((prev) => ({
      ...prev,
      [activeTestKey]: {
        ...(prev[activeTestKey] || {}),
        [tc.id]: result
      }
    }));
    return result;
  };

  const handleRunSingleTest = async (tc: TestCaseItem) => {
    if (isRunningTests) return;
    hapticMedium();
    setIsRunningTests(true);
    try {
      const res = await executeSingleTestCase(tc);
      if (res.status === 'ac') {
        hapticSuccess();
      } else {
        hapticError();
      }
      const verdictMsg =
        res.status === 'ac'
          ? `${tc.name}: AC (${res.elapsedMs}ms)`
          : res.status === 'wa'
            ? `${tc.name}: Wrong Answer (WA)`
            : res.status === 'tle'
              ? `${tc.name}: Time Limit Exceeded (>${res.elapsedMs}ms)`
              : res.status === 'ce'
                ? `${tc.name}: Compile Error (CE)`
                : `${tc.name}: Runtime Error (RE)`;
      showToast(verdictMsg, res.status === 'ac' ? 'success' : 'error');
    } finally {
      setIsRunningTests(false);
    }
  };

  const handleFinishContest = useCallback(
    (autoExpired = false, overrideSession?: ContestSession) => {
      const target = overrideSession || activeContest;
      if (!target || target.finishedAt !== null) return;
      const finished: ContestSession = {
        ...target,
        finishedAt: Date.now()
      };
      appendContestHistory(finished);
      setActiveContest(null);
      setContestScorecard(finished);
      void cancelNativeLocalNotifications(['cwy_contest_5min', 'cwy_contest_done']);
      const solvedAny = finished.problems.some((p) => p.solved);
      if (solvedAny) {
        hapticCelebration();
        setCelebrateKey((k) => k + 1);
      } else {
        hapticMedium();
      }
      showToast(
        autoExpired
          ? pick('Hết giờ thi! Đã tổng hợp bảng điểm & mở khóa AI.', 'Time is up! Scorecard ready & AI unlocked.')
          : pick('Đã nộp bài thi thử · AI & Gợi ý đã mở khóa!', 'Contest submitted · AI & Hints unlocked!'),
        solvedAny ? 'success' : 'info'
      );
    },
    [activeContest, pick, showToast]
  );

  const handleRunAllTests = async (overrideCases?: TestCaseItem[] | unknown) => {
    const casesToRun = Array.isArray(overrideCases) ? (overrideCases as TestCaseItem[]) : activeTestCases;
    if (isRunningTests || casesToRun.length === 0) return;
    hapticMedium();
    setIsRunningTests(true);
    let passed = 0;
    let maxMs = 0;
    let stoppedOnCe = false;

    const isCppLang = activeFile?.language === 'cpp' || activeFile?.language === 'c';
    const useFastOfflineCache =
      isCppLang &&
      !compilerSettings.sanitizer &&
      (compilerSettings.cppEngine === 'offline-wasm' ||
        (compilerSettings.cppEngine !== 'cloud' && isOfflineCppPreloaded()));
    const forceEngine = useFastOfflineCache ? 'offline-wasm' : undefined;

    try {
      // Bước 1: Chạy Test đầu tiên để biên dịch & bắt lỗi CE sớm (Early-Stop)
      const firstTc = casesToRun[0];
      const firstRes = await executeSingleTestCase(firstTc, {
        forceEngine,
        emitDiagnostics: true
      });
      if (typeof firstRes.elapsedMs === 'number' && firstRes.elapsedMs > maxMs) {
        maxMs = firstRes.elapsedMs;
      }
      if (firstRes.status === 'ac') passed++;

      const remaining = casesToRun.slice(1);
      if (firstRes.status === 'ce' && remaining.length > 0) {
        // Dừng ngay khi lỗi biên dịch — không gửi thêm 7-9 request thừa!
        stoppedOnCe = true;
        setTestResultsByFile((prev) => {
          const cur = { ...(prev[activeTestKey] || {}) };
          for (const rem of remaining) {
            cur[rem.id] = {
              id: rem.id,
              status: 'ce',
              actualOutput: '',
              stderr: firstRes.stderr || pick('Dừng sớm do lỗi biên dịch (CE).', 'Skipped due to Compile Error (CE).'),
              elapsedMs: 0
            };
          }
          return { ...prev, [activeTestKey]: cur };
        });
      } else if (remaining.length > 0) {
        if (useFastOfflineCache || activeFile?.language === 'python') {
          // Offline Clang WASM (cache module <5ms/test) & Python Worker: chạy tuần tự cực nhanh
          for (const tc of remaining) {
            const res = await executeSingleTestCase(tc, {
              forceEngine,
              emitDiagnostics: false
            });
            if (typeof res.elapsedMs === 'number' && res.elapsedMs > maxMs) {
              maxMs = res.elapsedMs;
            }
            if (res.status === 'ac') passed++;
          }
        } else {
          // Cloud GCC: chạy song song giới hạn 3 luồng giúp nhanh gấp 3-4x mà không vượt rate-limit
          const CONCURRENCY = 3;
          let cursor = 0;
          const runWorker = async () => {
            while (cursor < remaining.length) {
              const tc = remaining[cursor++];
              const res = await executeSingleTestCase(tc, {
                forceEngine,
                emitDiagnostics: false
              });
              if (typeof res.elapsedMs === 'number' && res.elapsedMs > maxMs) {
                maxMs = res.elapsedMs;
              }
              if (res.status === 'ac') passed++;
            }
          };
          await Promise.all(
            Array.from({ length: Math.min(CONCURRENCY, remaining.length) }, () => runWorker())
          );
        }
      }

      const allPassed = !stoppedOnCe && passed === casesToRun.length && casesToRun.length > 0;
      const actState = loadActivityState();
      const linkedArenaId = activeFile?.path ? actState.fileToArenaId[activeFile.path] : undefined;
      if (linkedArenaId) {
        recordArenaSubmission(linkedArenaId, allPassed, maxMs);
      } else if (allPassed) {
        recordCodingActivity('ac');
      } else {
        recordCodingActivity('run');
      }

      // Cập nhật điểm số & tiến độ nếu đang trong phòng thi thử (Contest Mode)
      if (activeContest && activeContest.finishedAt === null) {
        const matchedIdx = activeContest.problems.findIndex(
          (p) =>
            (activeFile?.path && p.fileName === activeFile.path) ||
            (linkedArenaId && p.problemId === linkedArenaId)
        );
        if (matchedIdx !== -1) {
          const nowMs = Date.now();
          const elapsedSec = Math.max(1, Math.floor((nowMs - activeContest.startedAt) / 1000));
          const nextProblems = activeContest.problems.map((p, i) => {
            if (i !== matchedIdx) return p;
            const nextSolved = p.solved || allPassed;
            return {
              ...p,
              attempts: p.attempts + 1,
              solved: nextSolved,
              solvedAtSec: p.solved ? p.solvedAtSec : allPassed ? elapsedSec : null,
              bestMaxMs:
                allPassed && (p.bestMaxMs === null || maxMs < p.bestMaxMs) ? maxMs : p.bestMaxMs
            };
          });
          const nextSession: ContestSession = { ...activeContest, problems: nextProblems };
          setActiveContest(nextSession);
          const allContestSolved = nextProblems.every((p) => p.solved);
          if (allContestSolved && allPassed) {
            window.setTimeout(() => {
              handleFinishContest(false, nextSession);
            }, 650);
          }
        }
      }

      if (allPassed) {
        hapticCelebration();
        setCelebrateKey((k) => k + 1);
        if (!visualPrefs.performanceMode && visualPrefs.livingEdgeFeedback !== false) {
          triggerEditorEdge('ac');
        }
      } else {
        hapticWarning();
        if (stoppedOnCe && !visualPrefs.performanceMode && visualPrefs.livingEdgeFeedback !== false) {
          triggerEditorEdge('ce');
        }
      }
      showToast(
        stoppedOnCe
          ? pick(
              'Lỗi biên dịch (CE) — Đã dừng sớm và đánh dấu dòng lỗi trong Editor.',
              'Compile Error (CE) — Stopped early and highlighted errors in Editor.'
            )
          : allPassed
            ? linkedArenaId
              ? `Chúc mừng! Đã giải AC bài Phòng Luyện (${passed}/${casesToRun.length})!`
              : `All Passed! (${passed}/${casesToRun.length} AC)`
            : `Hoàn tất chấm bài: ${passed}/${casesToRun.length} AC`,
        stoppedOnCe ? 'error' : allPassed ? 'success' : 'info'
      );
    } finally {
      setIsRunningTests(false);
    }
  };

  const handleStartArenaProblem = async (problem: DsaArenaProblem, openAiTutor = false) => {
    flushLiveContent();
    const existing = files.find((f) => f.path === problem.fileName);
    if (!existing) {
      if (mode === 'local') {
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: problem.fileName, content: problem.starterCode })
        });
      } else {
        await saveIdbFile(problem.fileName, problem.starterCode);
      }
    }

    const updated = await loadWorkspaceForMode(mode);
    const targetFile = updated.find((f) => f.path === problem.fileName);

    // Nạp đề bài chuẩn Markdown vào Problem Notes cho tệp này
    const samplesMd = problem.tests
      .filter((t) => !t.isEdgeCase)
      .map(
        (t) =>
          `**${t.name} Input:**\n\`\`\`\n${t.input}\n\`\`\`\n**Expected Output:**\n\`\`\`\n${t.expectedOutput}\n\`\`\``
      )
      .join('\n\n');
    const noteMd = [
      `# ${problem.code}: ${problem.title}`,
      '',
      problem.statement,
      '',
      `### Input\n${problem.inputFormat}`,
      '',
      `### Output\n${problem.outputFormat}`,
      '',
      `### Giới hạn\n${problem.constraints.map((c) => `- \`${c}\``).join('\n')}`,
      '',
      samplesMd
    ].join('\n');

    try {
      localStorage.setItem(
        `localcode.ipad.notes.v1::${problem.fileName}`,
        JSON.stringify({ markdown: noteMd, images: [], quickInput: '', quickExpected: '' })
      );
    } catch {
      // Ignore storage quota
    }

    // Nạp toàn bộ test mẫu + test biên vào tab Tests
    const arenaCases: TestCaseItem[] = problem.tests.map((t, idx) => ({
      id: `arena_${problem.id}_${idx}`,
      name: t.name,
      input: t.input,
      expectedOutput: t.expectedOutput
    }));
    setTestCasesByFile((prev) => ({
      ...prev,
      [problem.fileName]: arenaCases
    }));
    setTestResultsByFile((prev) => ({
      ...prev,
      [problem.fileName]: {}
    }));

    // Đặt TLE Limit khớp với bài toán & liên kết để khi AC tự cập nhật tiến độ
    void handleUpdateCompiler({ ...compilerSettings, timeLimitMs: problem.timeLimitMs });
    linkFileToArenaProblem(problem.fileName, problem.id);

    setShowHomeScreen(false);
    setLivePreviewOpen(false);
    if (targetFile) {
      openFileInActivePane(targetFile);
    }

    const allowAiTutor = openAiTutor && !contestExamLocked;

    if (breakpoint === 'mobile') {
      setMobileTab('editor');
      if (allowAiTutor) {
        setMobileAiOpen(true);
      }
    } else {
      setBottomOpen(true);
      setRequestedConsoleTab({ tab: 'tests', seq: Date.now() });
      setIpadRightTool(allowAiTutor ? 'ai' : 'notes');
    }

    if (allowAiTutor) {
      setAiAutoPrompt({
        id: Date.now(),
        prompt: pick(
          `Tôi đang luyện bài "${problem.code}: ${problem.title}". Hãy đóng vai gia sư DSA: chỉ gợi ý hướng tư duy và cấu trúc dữ liệu phù hợp (độ phức tạp mục tiêu ${problem.targetComplexity}), KHÔNG viết đáp án ngay để tôi tự suy nghĩ!`,
          `I am solving "${problem.code}: ${problem.title}". Act as a DSA tutor: guide my intuition and data structure choice (target ${problem.targetComplexity}) without spoiling the full solution.`
        ),
        includeCode: true,
        includeNotes: true,
        includeConsole: false,
        forceMode: 'tutor'
      });
    }

    showToast(
      pick(
        `Đã nạp "${problem.title}" + ${arenaCases.length} test case!`,
        `Loaded "${problem.title}" + ${arenaCases.length} test cases!`
      ),
      'success'
    );
  };

  // Live 1s countdown tick + auto-submit when clock reaches 00:00
  useEffect(() => {
    if (!activeContest || activeContest.finishedAt !== null) return;
    setContestNowMs(Date.now());
    const id = window.setInterval(() => {
      const now = Date.now();
      setContestNowMs(now);
      const left = activeContest.durationSec - Math.floor((now - activeContest.startedAt) / 1000);
      if (left <= 0) {
        window.clearInterval(id);
        handleFinishContest(true, activeContest);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [activeContest, handleFinishContest]);

  // Enforce Exam Lock: auto-close AI panel whenever lock engages
  useEffect(() => {
    if (!contestExamLocked) return;
    setMobileAiOpen(false);
    setIpadRightTool((cur) => (cur === 'ai' ? null : cur));
  }, [contestExamLocked]);

  const handleSelectContestProblem = async (index: number, sessionOverride?: ContestSession) => {
    const targetSession = sessionOverride || activeContest;
    if (!targetSession) return;
    const entry = targetSession.problems[index];
    if (!entry) return;
    const problem = getArenaProblemById(entry.problemId);
    if (!problem) return;
    setActiveContest((prev) => {
      const base = sessionOverride || prev;
      return base ? { ...base, activeIndex: index } : null;
    });
    await handleStartArenaProblem(problem, false);
  };

  const handleStartContest = async (presetId: ContestPresetId, examLockEnabled: boolean) => {
    const session = createContestSession(presetId, examLockEnabled, loadActivityState());
    setContestScorecard(null);
    setActiveContest(session);
    setContestNowMs(session.startedAt);
    void cancelNativeLocalNotifications(['cwy_contest_5min', 'cwy_contest_done']).then(() => {
      if (session.durationSec > 300) {
        void scheduleNativeLocalNotification({
          id: 'cwy_contest_5min',
          title: pick('Còn 5 phút thi thử DSA', '5 Minutes Left in DSA Contest'),
          body: pick(
            `${session.titleVi}: Hãy kiểm tra lại các test và nộp bài đúng giờ!`,
            `${session.titleEn}: Review your solutions and submit in time!`
          ),
          delaySeconds: session.durationSec - 300,
          sound: true
        });
      }
      void scheduleNativeLocalNotification({
        id: 'cwy_contest_done',
        title: pick('Hết giờ thi thử DSA!', 'DSA Contest Time Up!'),
        body: pick(
          `Đã kết thúc ${session.titleVi}. Mở app để xem bảng điểm xếp hạng.`,
          `${session.titleEn} has ended. Open the app to view your scorecard.`
        ),
        delaySeconds: session.durationSec,
        sound: true
      });
    });
    if (examLockEnabled) {
      setMobileAiOpen(false);
      setIpadRightTool((cur) => (cur === 'ai' ? null : cur));
    }
    await handleSelectContestProblem(0, session);
    hapticCelebration();
    showToast(
      pick(
        `Bắt đầu ${session.titleVi} (${session.problems.length} bài) — Chúc bạn full AC!`,
        `Started ${session.titleEn} (${session.problems.length} problems) — Good luck!`
      ),
      'success'
    );
  };

  const handleImportAiTests = (
    incoming: Array<{ name: string; input: string; expectedOutput: string }>,
    runAfter = false
  ) => {
    if (!incoming.length) return;
    const base = activeTestCases.length;
    const created: TestCaseItem[] = incoming.map((t, idx) => ({
      id: `ai_edge_${Date.now()}_${idx}`,
      name: t.name || `AI Edge #${base + idx + 1}`,
      input: t.input,
      expectedOutput: t.expectedOutput
    }));
    const merged = [...activeTestCases, ...created];
    handleChangeActiveTestCases(merged);
    if (breakpoint === 'mobile') {
      setMobileAiOpen(false);
      setMobileTab('terminal');
    } else {
      setBottomOpen(true);
    }
    setRequestedConsoleTab({ tab: 'tests', seq: Date.now() });
    hapticSuccess();
    showToast(
      pick(`Đã nạp ${created.length} test biên từ AI DSA Coach!`, `Imported ${created.length} AI edge-case tests!`),
      'success'
    );
    if (runAfter) {
      void handleRunAllTests(merged);
    }
  };

  const handleTriggerAiCoachAction = (action: 'big-o' | 'edge-tests') => {
    if (contestExamLocked) {
      hapticWarning();
      showToast(
        pick('Đang trong giờ thi — Trợ lý AI tạm khóa tới khi nộp bài!', 'Contest active — AI is locked until you submit!'),
        'info'
      );
      return;
    }
    setShowHomeScreen(false);
    if (breakpoint === 'mobile') {
      setMobileAiOpen(true);
    } else {
      setIpadRightTool('ai');
    }
    setAiAutoPrompt({
      id: Date.now(),
      prompt: '',
      coachAction: action,
      includeCode: true,
      includeNotes: true
    });
  };

  const handleEvaluateCandidateCode = async (candidateCode: string): Promise<AutoFixJudgeSummary> => {
    const fileToRun = activeFile;
    const casesToRun = activeTestCases;
    if (!fileToRun || fileToRun.language === 'asset' || casesToRun.length === 0) {
      return { passed: 0, total: casesToRun.length, results: {} };
    }

    const candidateFile: WorkspaceFile = { ...fileToRun, content: candidateCode };
    const candidateSnap = liveFiles.map((f) =>
      f.path === fileToRun.path
        ? candidateFile
        : { ...f, content: liveContentMapRef.current[f.path] ?? f.content }
    );
    const judgeTimeoutMs = compilerSettings.timeLimitMs || 2000;
    const results: Record<string, TestCaseResult> = {};
    let passed = 0;

    for (const tc of casesToRun) {
      let stdoutBuf = '';
      let stderrBuf = '';
      let exitCode = 0;
      let elapsedMs = 0;
      let isCompileError = false;
      let isTimedOut = false;

      await executeWithPiston(
        candidateFile,
        candidateSnap,
        compilerSettings,
        tc.input,
        {
          onChunk: (type, text) => {
            if (type === 'stdout') stdoutBuf += text;
            if (type === 'stderr') stderrBuf += text;
          },
          onFinish: (code, ms, _wait, meta) => {
            exitCode = code;
            elapsedMs = meta?.execMs ?? ms;
            isCompileError = Boolean(meta?.compileError);
            isTimedOut = Boolean(meta?.timedOut);
          }
        },
        {
          suppressHeader: true,
          debugLocal: false,
          timeoutMs: judgeTimeoutMs
        }
      );

      const normActual = normalizeJudgeOutput(stdoutBuf);
      const normExpected = normalizeJudgeOutput(tc.expectedOutput);
      const hasExpected = normExpected.length > 0;
      const status: TestCaseResult['status'] = isTimedOut
        ? 'tle'
        : isCompileError
          ? 'ce'
          : exitCode !== 0
            ? 're'
            : !hasExpected || normActual === normExpected
              ? 'ac'
              : 'wa';

      results[tc.id] = {
        id: tc.id,
        status,
        actualOutput: stdoutBuf.trimEnd(),
        stderr: stderrBuf.trim() || undefined,
        elapsedMs
      };

      if (isCompileError) {
        return {
          passed: 0,
          total: casesToRun.length,
          results,
          compileError: stderrBuf.trim() || 'Compile Error'
        };
      }
      if (status === 'ac') passed++;
    }

    return { passed, total: casesToRun.length, results };
  };

  const handleApplyVerifiedFix = (code: string, results: Record<string, TestCaseResult>) => {
    handleApplyAiCode(code, false);
    setTestResultsByFile((prev) => ({
      ...prev,
      [activeTestKey]: results
    }));
    const vals = Object.values(results);
    const allPassed = vals.length > 0 && vals.every((r) => r.status === 'ac');
    if (allPassed) {
      const maxMs = vals.reduce((m, r) => Math.max(m, r.elapsedMs || 0), 0);
      const actState = loadActivityState();
      const linkedArenaId = activeFile?.path ? actState.fileToArenaId[activeFile.path] : undefined;
      if (linkedArenaId) {
        recordArenaSubmission(linkedArenaId, true, maxMs);
      } else {
        recordCodingActivity('ac');
      }
      hapticCelebration();
      setCelebrateKey((k) => k + 1);
      showToast(
        pick(`Đã áp dụng bản sửa đã xác minh AC (${vals.length}/${vals.length})!`, `Applied verified AC fix (${vals.length}/${vals.length})!`),
        'success'
      );
    }
  };

  const handleExplainFailedTest = (tc: TestCaseItem, res: TestCaseResult) => {
    setShowHomeScreen(false);
    if (breakpoint === 'mobile') {
      setMobileAiOpen(true);
    } else {
      setIpadRightTool('ai');
    }
    const verdict = res.status.toUpperCase();
    const actual = (res.actualOutput || res.stderr || '(trống)').slice(0, 600);
    setAiAutoPrompt({
      id: Date.now(),
      prompt: pick(
        `Test "${tc.name}" đang bị ${verdict}${res.elapsedMs !== undefined ? ` (${res.elapsedMs}ms)` : ''}.\n- Input:\n${tc.input.slice(0, 500)}\n- Expected:\n${tc.expectedOutput.slice(0, 500)}\n- Actual:\n${actual}\n\nHãy chỉ chính xác dòng code gây ra sai lệch này, kẻ bảng chạy tay ngắn trên test này và gợi ý cách sửa gọn nhất.`,
        `Test "${tc.name}" failed with ${verdict}${res.elapsedMs !== undefined ? ` (${res.elapsedMs}ms)` : ''}.\n- Input:\n${tc.input.slice(0, 500)}\n- Expected:\n${tc.expectedOutput.slice(0, 500)}\n- Actual:\n${actual}\n\nPinpoint the exact faulty line, trace key variables in a compact Markdown table on this test, and suggest the cleanest fix.`
      ),
      includeCode: true,
      includeNotes: true,
      includeTests: true,
      includeConsole: true
    });
  };

  // Tự động lưu mốc gốc (Local Snapshot) lần đầu mở từng tệp để Time Machine luôn sẵn sàng
  useEffect(() => {
    if (!activeFile || activeFile.language === 'asset') return;
    if ((snapshotsStore[activeFile.path]?.length ?? 0) > 0) return;
    saveSnapshot(
      activeFile.path,
      activeFile.content,
      pick('Mốc ban đầu', 'Initial snapshot'),
      'auto'
    );
  }, [activeFile?.path]);

  const handleSaveDiffSnapshot = useCallback(
    (file: WorkspaceFile, label?: string) => {
      const current = liveContentMapRef.current[file.path] ?? file.content;
      saveSnapshot(
        file.path,
        current,
        label?.trim() || pick('Mốc thủ công', 'Manual snapshot'),
        'manual'
      );
      hapticSuccess();
      showToast(
        pick(`Đã lưu mốc cho ${file.name}`, `Saved snapshot for ${file.name}`),
        'success'
      );
    },
    [pick, saveSnapshot, showToast]
  );

  const handleRestoreSnapshot = useCallback(
    (filePath: string, snapshot: FileSnapshot) => {
      const target = files.find((f) => f.path === filePath);
      if (!target || target.language === 'asset') return;
      const current = liveContentMapRef.current[target.path] ?? target.content;
      if (current !== snapshot.content) {
        saveSnapshot(
          target.path,
          current,
          pick('Trước khi khôi phục', 'Before restore'),
          'auto'
        );
      }
      handleCodeChange(target, snapshot.content);
      if (activeFile?.path === target.path) {
        const ed = activeEditorRef.current;
        if (ed && ed.getValue() !== snapshot.content) {
          const model = ed.getModel();
          if (model) {
            ed.executeEdits('snapshot-restore', [
              {
                range: model.getFullModelRange(),
                text: snapshot.content,
                forceMoveMarkers: true
              }
            ]);
          } else {
            ed.setValue(snapshot.content);
          }
        }
      }
      hapticSuccess();
      showToast(
        pick(`Đã khôi phục mốc "${snapshot.label}"`, `Restored snapshot "${snapshot.label}"`),
        'success'
      );
    },
    [activeFile?.path, activeEditorRef, files, handleCodeChange, pick, saveSnapshot, showToast]
  );

  const handleDeleteSnapshot = useCallback(
    (filePath: string, snapshotId: string) => {
      deleteSnapshot(filePath, snapshotId);
      showToast(pick('Đã xóa mốc lịch sử', 'Deleted snapshot'), 'info');
    },
    [deleteSnapshot, pick, showToast]
  );

  const handleToggleConsoleDock = useCallback(() => {
    hapticSelection();
    setIpadRightTool(null);
    setBottomOpen(true);
    setConsoleDock((prev) => {
      const next = prev === 'bottom' ? 'right' : 'bottom';
      showToast(
        next === 'right'
          ? pick('Console gắn sang Bên phải', 'Console docked to Right')
          : pick('Console gắn xuống Dưới đáy', 'Console docked to Bottom'),
        'info'
      );
      return next;
    });
  }, [pick, showToast]);

  const handleToggleRightTool = useCallback(
    (tool: Exclude<IpadRightTool, null>) => {
      if (tool === 'gdrive' && gdrivePipOpen) {
        hapticSelection();
        setGdrivePipOpen(false);
        return;
      }
      if (tool === 'ai' && contestExamLocked) {
        hapticWarning();
        showToast(
          pick('Đang trong giờ thi — Trợ lý AI tạm khóa tới khi nộp bài!', 'Contest active — AI is locked until you submit!'),
          'info'
        );
        return;
      }
      hapticSelection();
      setShowHomeScreen(false);
      setIpadRightTool((prev) => (prev === tool ? null : tool));
    },
    [contestExamLocked, gdrivePipOpen, pick, showToast]
  );

  const handleOpenGitHubPanel = useCallback(() => {
    hapticSelection();
    setShowHomeScreen(false);
    if (breakpoint === 'mobile') {
      setMobileTab('editor');
      setMobileAiOpen(false);
      setMobileGdriveOpen(false);
      setMobilePdfOpen(false);
      setMobileGitHubOpen(true);
    } else {
      setIpadRightTool('github');
    }
  }, [breakpoint]);

  const handleOpenGoogleDrive = useCallback(
    (tab: DrivePanelTab = 'backup') => {
      hapticSelection();
      setGdriveInitialTab(tab);
      if (breakpoint === 'mobile') {
        setMobileMoreOpen(false);
        setMobileAiOpen(false);
        setMobileGitHubOpen(false);
        setMobilePdfOpen(false);
        setMobileGdriveOpen(true);
        return;
      }
      if (gdrivePipOpen) return;
      if (showHomeScreenRef.current && visualPrefs.floatingPipEnabled !== false) {
        setGdrivePipOpen(true);
        return;
      }
      setShowHomeScreen(false);
      setIpadRightTool('gdrive');
    },
    [breakpoint, gdrivePipOpen, visualPrefs.floatingPipEnabled, setShowHomeScreen]
  );

  const handleImportFromDrive = useCallback(
    async (fileName: string, content: string, isBinaryDataUrl?: boolean) => {
      flushLiveContent();
      const cleanPath = fileName.replace(/^[/\\]+/, '').replace(/[\\]+/g, '/').trim() || 'drive_file.txt';
      if (mode === 'local') {
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: cleanPath, content })
        });
      } else {
        await saveIdbFile(cleanPath, content);
      }
      const updated = await loadWorkspaceForMode(mode);
      const created = updated.find((f) => f.path === cleanPath);
      if (created && !isBinaryDataUrl) {
        openFileInActivePane(created);
        setShowHomeScreen(false);
      }
      setMobileGdriveOpen(false);
      hapticSuccess();
      showToast(pick(`Đã nạp ${cleanPath} vào Workspace`, `Imported ${cleanPath} into Workspace`), 'success');
    },
    [flushLiveContent, mode, loadWorkspaceForMode, openFileInActivePane, showToast, pick]
  );

  const handleOpenSqliteFromDrive = useCallback(
    async (bytes: Uint8Array, fileName: string) => {
      try {
        hapticLight();
        setImportedSqliteDb({ name: fileName, bytes });
        const payload = await inspectImportedSqliteFile(bytes, fileName);
        setSqlResult(payload);

        // Đảm bảo đang mở một tệp .sql để SQL Studio hiển thị ngay lập tức
        if (activeFile?.language !== 'sql') {
          const existingSql = files.find((f) => f.language === 'sql');
          if (existingSql) {
            openFileInActivePane(existingSql);
          } else {
            const sqlPath = 'drive_query.sql';
            const starterSql = `-- Cơ sở dữ liệu từ Google Drive: ${fileName}\n-- Mở tab "Dữ liệu bảng" hoặc "Diagram" bên dưới để xem toàn bộ bảng & khóa ngoại!\n\nSELECT name, type FROM sqlite_master WHERE type IN ('table', 'view');\n`;
            if (mode === 'local') {
              await fetch('/api/files', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ path: sqlPath, content: starterSql })
              });
            } else {
              await saveIdbFile(sqlPath, starterSql);
            }
            const updated = await loadWorkspaceForMode(mode);
            const created = updated.find((f) => f.path === sqlPath);
            if (created) openFileInActivePane(created);
          }
        }

        setMobileGdriveOpen(false);
        setShowHomeScreen(false);
        if (breakpoint === 'mobile') {
          setMobileTab('terminal');
        } else {
          setBottomOpen(true);
        }
        hapticSuccess();
        showToast(
          pick(
            `Đã nạp ${fileName} (${payload.schema.length} bảng)`,
            `Loaded ${fileName} (${payload.schema.length} tables)`
          ),
          'success'
        );
      } catch (err: any) {
        hapticError();
        showToast(
          `Không thể mở tệp SQLite từ Drive: ${err?.message || 'Định dạng không hợp lệ'}`,
          'error'
        );
      }
    },
    [activeFile?.language, files, openFileInActivePane, mode, loadWorkspaceForMode, breakpoint, showToast, pick]
  );

  const handleSaveSqliteToDrive = useCallback(
    async (bytes: Uint8Array, suggestedName: string) => {
      try {
        const gd = await import('./services/googleDriveSync');
        const session = gd.loadGoogleDriveSession();
        if (!session) {
          showToast(
            pick('Hãy đăng nhập Google Drive trước để lưu tệp .sqlite', 'Sign in to Google Drive first to save .sqlite'),
            'info'
          );
          handleOpenGoogleDrive('files');
          return;
        }
        const base = (suggestedName || 'database')
          .replace(/\.(?:sql|sqlite3?|db|s3db)$/i, '')
          .replace(/[^\w.-]+/g, '_');
        const targetName = `${base}.sqlite`;
        const tree = await gd.ensureAppDriveFolders(session.accessToken);
        const existing = await gd.findDriveFileByNameInFolder(
          session.accessToken,
          targetName,
          tree.datasetsId
        );
        await gd.uploadToGoogleDrive(session.accessToken, {
          name: targetName,
          mimeType: 'application/x-sqlite3',
          body: bytes,
          parentId: tree.datasetsId,
          existingFileId: existing?.id
        });
        hapticSuccess();
        showToast(
          existing
            ? pick(`Đã cập nhật ${targetName} trên Drive/Datasets/`, `Updated ${targetName} on Drive/Datasets/`)
            : pick(`Đã lưu ${targetName} lên Drive/Datasets/`, `Saved ${targetName} to Drive/Datasets/`),
          'success'
        );
      } catch (err: any) {
        hapticError();
        const msg = err?.message || 'Lưu .sqlite lên Google Drive thất bại';
        showToast(msg, 'error');
        if (/\b401\b/.test(String(msg))) {
          handleOpenGoogleDrive('files');
        }
      }
    },
    [handleOpenGoogleDrive, showToast, pick]
  );

  const handleOpenPdfFromDrive = useCallback(
    (blob: Blob, fileName: string, size?: number, meta?: { id?: string; fromCache?: boolean }) => {
      if (activePdfUrlRef.current) {
        URL.revokeObjectURL(activePdfUrlRef.current);
      }
      const pdfBlob =
        blob.type === 'application/pdf' ? blob : blob.slice(0, blob.size, 'application/pdf');
      const blobUrl = URL.createObjectURL(pdfBlob);
      activePdfUrlRef.current = blobUrl;
      setActivePdfDoc({
        id: meta?.id,
        name: fileName,
        blobUrl,
        size: size ?? blob.size,
        fromCache: Boolean(meta?.fromCache)
      });
      const shouldOpenInPip =
        breakpoint !== 'mobile' &&
        visualPrefs.floatingPipEnabled !== false &&
        (gdrivePipOpen || pdfPipOpen || showHomeScreenRef.current);
      setGdrivePipOpen(false);
      setMobileGdriveOpen(false);
      if (breakpoint === 'mobile') {
        setShowHomeScreen(false);
        setMobileGitHubOpen(false);
        setMobileAiOpen(false);
        setMobilePdfOpen(true);
      } else if (shouldOpenInPip) {
        setIpadRightTool((prev) => (prev === 'pdf' ? null : prev));
        setPdfPipOpen(true);
      } else {
        setPdfPipOpen(false);
        setShowHomeScreen(false);
        setIpadRightTool('pdf');
      }
      hapticSuccess();
    },
    [breakpoint, gdrivePipOpen, pdfPipOpen, visualPrefs.floatingPipEnabled, setShowHomeScreen]
  );

  const handleReturnToDriveFromPdf = useCallback(
    (fromPip: boolean) => {
      hapticSelection();
      setGdriveInitialTab('pdfs');
      if (breakpoint === 'mobile') {
        setMobilePdfOpen(false);
        setMobileGdriveOpen(true);
        return;
      }
      if (fromPip && visualPrefs.floatingPipEnabled !== false) {
        setPdfPipOpen(false);
        setGdrivePipOpen(true);
        return;
      }
      setPdfPipOpen(false);
      setShowHomeScreen(false);
      setIpadRightTool('gdrive');
    },
    [breakpoint, visualPrefs.floatingPipEnabled, setShowHomeScreen]
  );

  const handleResumeActivePdf = useCallback(() => {
    if (!activePdfDoc) return;
    hapticSelection();
    if (breakpoint === 'mobile') {
      setMobileGdriveOpen(false);
      setMobilePdfOpen(true);
      return;
    }
    if (gdrivePipOpen && visualPrefs.floatingPipEnabled !== false) {
      setGdrivePipOpen(false);
      setPdfPipOpen(true);
      return;
    }
    setGdrivePipOpen(false);
    setShowHomeScreen(false);
    setIpadRightTool('pdf');
  }, [activePdfDoc, breakpoint, gdrivePipOpen, visualPrefs.floatingPipEnabled, setShowHomeScreen]);

  const handlePdfPipOpacityChange = useCallback((nextPercent: number) => {
    const clamped = Math.max(55, Math.min(100, Math.round(nextPercent)));
    setPdfPipOpacity(clamped);
    try {
      window.localStorage.setItem('codeide_pdf_pip_opacity_v1', String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const handleOpenLocalPdf = useCallback(
    (file: File) => {
      handleOpenPdfFromDrive(file, file.name, file.size, {
        id: `local:${file.name}:${file.size}:${file.lastModified}`
      });
    },
    [handleOpenPdfFromDrive]
  );

  const handleApplyHdWallpaper = useCallback(
    async (blob: Blob, fileName: string) => {
      await saveHdWallpaperBlob(blob, fileName);
      if (hdWallpaperUrlRef.current) {
        URL.revokeObjectURL(hdWallpaperUrlRef.current);
      }
      const nextUrl = URL.createObjectURL(blob);
      hdWallpaperUrlRef.current = nextUrl;
      setHdWallpaperUrl(nextUrl);
      handleUpdateVisualPrefs({
        wallpaperPreset: 'custom',
        customWallpaper: IDB_HD_WALLPAPER_REF
      });
      hapticSuccess();
      showToast(pick(`Đã áp dụng hình nền 4K: ${fileName}`, `Applied 4K wallpaper: ${fileName}`), 'success');
    },
    [handleUpdateVisualPrefs, showToast, pick]
  );

  const handleFlushBeforeDriveBackup = useCallback(async () => {
    flushLiveContent();
    await flushAllDirtyFilesToStorage();
    if (modeRef.current === 'local') {
      const liveMap = liveContentMapRef.current;
      const dirty = filesRef.current.filter(
        (f) => liveMap[f.path] !== undefined && (liveMap[f.path] !== f.content || f.dirty)
      );
      await Promise.allSettled(
        dirty.map((f) =>
          fetch('/api/files', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: f.path, content: liveMap[f.path] })
          })
        )
      );
    }
  }, [flushLiveContent, flushAllDirtyFilesToStorage]);

  const getActiveFileLiveContent = useCallback(() => {
    if (!activeFile) return null;
    return liveContentMapRef.current[activeFile.path] ?? activeFile.content;
  }, [activeFile]);

  const handleDriveBackupRestored = useCallback(async () => {
    // Xóa cache nội dung chưa lưu cũ để không đè lên tệp vừa khôi phục
    liveContentMapRef.current = {};
    const wsList = listWorkspaces();
    const activeWs = getActiveWorkspace();
    setWorkspaces(wsList);
    setActiveWorkspace(activeWs);
    reloadSnapshots();
    const loaded = await loadWorkspaceForMode('standalone');
    applyLoadedWorkspaceTabs(loaded, activeWs.id, false);

    // Đồng bộ lại ngay toàn bộ cài đặt giao diện, editor, compiler, test case, AI & DSA streak
    const nextPrefs = loadVisualPreferences();
    setVisualPrefs(nextPrefs);
    if (nextPrefs.customWallpaper === IDB_HD_WALLPAPER_REF) {
      const res = await loadHdWallpaperBlob();
      if (res?.blob) {
        if (hdWallpaperUrlRef.current) URL.revokeObjectURL(hdWallpaperUrlRef.current);
        const url = URL.createObjectURL(res.blob);
        hdWallpaperUrlRef.current = url;
        setHdWallpaperUrl(url);
      }
    } else if (hdWallpaperUrlRef.current) {
      URL.revokeObjectURL(hdWallpaperUrlRef.current);
      hdWallpaperUrlRef.current = null;
      setHdWallpaperUrl(null);
    }

    const savedTheme = localStorage.getItem('codeide_ui_theme') as UiThemeId | null;
    if (savedTheme && UI_THEMES.some((t) => t.id === savedTheme)) {
      setUiTheme(savedTheme);
    }
    const savedDensity = localStorage.getItem('codeide_ui_density');
    if (savedDensity === 'compact' || savedDensity === 'bento') {
      setUiDensity(savedDensity);
    }
    const savedSound = localStorage.getItem('codeide_typing_sound');
    if (savedSound !== null) {
      setTypingSound(savedSound === 'true');
    }
    setEditorSettings((prev) => ({
      ...prev,
      hardwareKeyboardMode: localStorage.getItem('codeide_hw_keyboard_mode') === 'true'
    }));
    setCompilerSettings((prev) => {
      const eng = localStorage.getItem('codeide_cpp_engine');
      const dbg = localStorage.getItem('codeide_cpp_debug_local');
      const tle = Number(localStorage.getItem('codeide_cpp_time_limit_ms') || String(prev.timeLimitMs || 2000));
      return {
        ...prev,
        cStandard: localStorage.getItem('codeide_c_standard') || prev.cStandard,
        cppStandard: localStorage.getItem('codeide_cpp_standard') || prev.cppStandard,
        cppEngine: eng === 'offline-wasm' || eng === 'cloud' || eng === 'auto' ? eng : prev.cppEngine,
        debugLocal: dbg === null ? prev.debugLocal : dbg === 'true',
        timeLimitMs: [1000, 2000, 3000, 5000].includes(tle) ? tle : prev.timeLimitMs
      };
    });
    try {
      const rawPinned = localStorage.getItem('codeide_pinned_paths');
      if (rawPinned) {
        const parsedPinned = JSON.parse(rawPinned);
        if (Array.isArray(parsedPinned)) setPinnedPaths(parsedPinned);
      }
      const rawTests = localStorage.getItem('codeide_test_cases_v1');
      if (rawTests) {
        const parsedTests = JSON.parse(rawTests);
        if (parsedTests && typeof parsedTests === 'object') setTestCasesByFile(parsedTests);
      }
    } catch {
      // ignore malformed
    }
    setAiSettings((prev) => {
      const next = loadAiSettings();
      return {
        ...next,
        apiKey: next.apiKey || prev.apiKey,
        extraApiKeys: next.extraApiKeys || prev.extraApiKeys,
        providerApiKey: next.providerApiKey || prev.providerApiKey
      };
    });
    setLiveRevision((r) => r + 1);
    window.dispatchEvent(new Event('lci:activity-updated'));
    hapticSuccess();
  }, [reloadSnapshots, loadWorkspaceForMode, applyLoadedWorkspaceTabs]);

  const handlePreviewGitDiff = useCallback(
    (change: GitHubFileChange) => {
      setAiDiffProposal(null);
      setGitDiffPreview({
        remotePath: change.remotePath,
        status: change.status,
        remoteContent: change.remoteContent,
        localContent: change.localContent,
        language: detectLanguage(change.remotePath),
        branchLabel: `${githubSettings.repo}@${githubSettings.branch}`
      });
      setDiffModalMode('git-diff');
      setMobileGitHubOpen(false);
      setDiffOpen(true);
      hapticSelection();
    },
    [githubSettings.repo, githubSettings.branch]
  );

  const handlePullFromGitHub = useCallback(
    async (
      pulledFiles: Array<{ localPath: string; content: string }>,
      options: { deletedLocalPaths: string[]; scopeFolder: string; repoLabel: string }
    ) => {
      flushLiveContent();
      const existingByPath = new Map(files.map((f) => [f.path, f]));

      // Tự động chụp mốc Snapshot cho các tệp sắp bị ghi đè để luôn khôi phục được
      for (const item of pulledFiles) {
        const existing = existingByPath.get(item.localPath);
        if (existing && existing.language !== 'asset') {
          const live = liveContentMapRef.current[existing.path] ?? existing.content;
          if (live !== item.content) {
            saveSnapshot(
              existing.path,
              live,
              pick('Trước khi GitHub Pull', 'Before GitHub Pull'),
              'auto'
            );
          }
        }
        await saveIdbFile(item.localPath, item.content);
        liveContentMapRef.current[item.localPath] = item.content;
      }

      for (const delPath of options.deletedLocalPaths) {
        const existing = existingByPath.get(delPath);
        if (existing && existing.language !== 'asset') {
          const live = liveContentMapRef.current[existing.path] ?? existing.content;
          saveSnapshot(
            existing.path,
            live,
            pick('Trước khi GitHub Pull (xóa)', 'Before GitHub Pull (delete)'),
            'auto'
          );
        }
        await deleteIdbEntry(delPath);
        delete liveContentMapRef.current[delPath];
      }

      const loaded = await loadWorkspaceForMode('standalone');
      if (loaded.length > 0 && (!activeFile || !loaded.some((f) => f.path === activeFile.path))) {
        setOpenTabPaths(loaded.slice(0, 4).map((f) => f.path));
        setPrimaryPath(loaded[0].path);
      } else if (activeFile) {
        const updatedActive = loaded.find((f) => f.path === activeFile.path);
        const ed = activeEditorRef.current;
        if (updatedActive && ed && ed.getValue() !== updatedActive.content) {
          const model = ed.getModel();
          if (model) {
            ed.executeEdits('github-pull', [
              {
                range: model.getFullModelRange(),
                text: updatedActive.content,
                forceMoveMarkers: true
              }
            ]);
          } else {
            ed.setValue(updatedActive.content);
          }
        }
      }

      showToast(
        pick(
          `Đã Pull ${pulledFiles.length} tệp từ ${options.repoLabel}`,
          `Pulled ${pulledFiles.length} file${pulledFiles.length === 1 ? '' : 's'} from ${options.repoLabel}`
        ),
        'success'
      );
    },
    [activeFile, activeEditorRef, files, flushLiveContent, loadWorkspaceForMode, pick, saveSnapshot, showToast]
  );

  const handlePreviewAiDiff = useCallback(
    (proposedCode: string) => {
      if (!activeFile || activeFile.language === 'asset') return;
      const current = liveContentMapRef.current[activeFile.path] ?? activeFile.content;
      setGitDiffPreview(null);
      setAiDiffProposal({
        filePath: activeFile.path,
        fileName: activeFile.name,
        originalContent: current,
        proposedContent: proposedCode,
        language: activeFile.language
      });
      setDiffModalMode('ai-proposal');
      setMobileAiOpen(false);
      setDiffOpen(true);
      hapticSelection();
    },
    [activeFile]
  );

  const handleApplyAiCode = useCallback(
    (nextCode: string, openDiffAfter = false) => {
      if (!activeFile || activeFile.language === 'asset') return;
      const prevContent = liveContentMapRef.current[activeFile.path] ?? activeFile.content;
      saveSnapshot(
        activeFile.path,
        prevContent,
        pick('Trước khi AI sửa', 'Before AI apply'),
        'pre-ai'
      );
      handleCodeChange(activeFile, nextCode);
      const ed = activeEditorRef.current;
      if (ed && ed.getValue() !== nextCode) {
        const model = ed.getModel();
        if (model) {
          ed.executeEdits('ai-apply', [
            {
              range: model.getFullModelRange(),
              text: nextCode,
              forceMoveMarkers: true
            }
          ]);
        } else {
          ed.setValue(nextCode);
        }
      }
      triggerEditorEdge('flash');
      hapticSuccess();
      showToast(
        pick(
          `Đã lưu bản gốc & áp dụng vào ${activeFile.name}`,
          `Snapshot saved & applied to ${activeFile.name}`
        ),
        'success'
      );
      if (openDiffAfter) {
        setDiffModalMode('snapshots');
        setDiffOpen(true);
      }
    },
    [activeFile, activeEditorRef, handleCodeChange, pick, saveSnapshot, showToast, triggerEditorEdge]
  );

  const handleAcceptAiProposal = useCallback(
    (proposal: AiDiffProposal) => {
      const target = files.find((f) => f.path === proposal.filePath) || activeFile;
      if (!target || target.language === 'asset') return;
      const prevContent = liveContentMapRef.current[target.path] ?? target.content;
      saveSnapshot(
        target.path,
        prevContent,
        pick('Trước khi AI sửa', 'Before AI apply'),
        'pre-ai'
      );
      handleCodeChange(target, proposal.proposedContent);
      if (activeFile?.path === target.path) {
        const ed = activeEditorRef.current;
        if (ed && ed.getValue() !== proposal.proposedContent) {
          const model = ed.getModel();
          if (model) {
            ed.executeEdits('ai-proposal-apply', [
              {
                range: model.getFullModelRange(),
                text: proposal.proposedContent,
                forceMoveMarkers: true
              }
            ]);
          } else {
            ed.setValue(proposal.proposedContent);
          }
        }
      }
      setAiDiffProposal(null);
      setDiffOpen(false);
      triggerEditorEdge('flash');
      hapticSuccess();
      showToast(
        pick(
          `Đã duyệt & áp dụng thay đổi AI vào ${target.name}`,
          `Accepted & applied AI changes to ${target.name}`
        ),
        'success'
      );
    },
    [activeFile, activeEditorRef, files, handleCodeChange, pick, saveSnapshot, showToast, triggerEditorEdge]
  );

  const handleInsertAiCode = useCallback(
    (snippet: string) => {
      if (!activeFile || activeFile.language === 'asset') return;
      const ed = activeEditorRef.current;
      if (ed) {
        const sel = ed.getSelection();
        if (sel) {
          ed.executeEdits('ai-insert', [
            { range: sel, text: snippet, forceMoveMarkers: true }
          ]);
          ed.focus();
          triggerEditorEdge('flash');
          showToast(
            pick('Đã chèn đoạn mã vào vị trí con trỏ', 'Inserted snippet at cursor'),
            'success'
          );
          return;
        }
      }
      const prevContent = liveContentMapRef.current[activeFile.path] ?? activeFile.content;
      handleCodeChange(activeFile, `${prevContent}\n${snippet}`);
      triggerEditorEdge('flash');
      showToast(
        pick(`Đã chèn đoạn mã vào cuối ${activeFile.name}`, `Appended snippet to ${activeFile.name}`),
        'success'
      );
    },
    [activeFile, activeEditorRef, handleCodeChange, pick, showToast, triggerEditorEdge]
  );

  const handleAskAiAboutError = useCallback(() => {
    hapticSelection();
    if (breakpoint === 'mobile') {
      setMobileTab('editor');
      setMobileAiOpen(true);
    } else {
      setIpadRightTool('ai');
    }
    setAiAutoPrompt({
      id: Date.now(),
      prompt: pick(
        'Hãy giải thích chi tiết lỗi biên dịch / runtime vừa xuất hiện trong Console, chỉ rõ dòng bị sai và hướng dẫn cách sửa gọn nhất.',
        'Please explain the compiler / runtime error that just appeared in the Console, pinpoint the faulty line, and show the cleanest fix.'
      ),
      includeCode: true,
      includeConsole: true
    });
  }, [breakpoint, pick]);

  const handleSendScratchpadToAi = useCallback(
    (imageDataUrl: string, thumbUrl: string) => {
      hapticSelection();
      const base64Data = imageDataUrl.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, '');
      if (!base64Data) return;
      if (breakpoint === 'mobile') {
        setMobileTab('editor');
        setMobileAiOpen(true);
      } else {
        setIpadRightTool('ai');
      }
      setAiAutoPrompt({
        id: Date.now(),
        prompt: pick(
          'Hãy đọc và giải thích ngắn gọn nội dung / hình vẽ tay trên bảng nháp này.',
          'Please read and concisely explain the notes / hand-drawn diagram on this scratchpad.'
        ),
        includeCode: false,
        includeConsole: false,
        attachedImage: {
          mimeType: 'image/jpeg',
          data: base64Data,
          previewUrl: imageDataUrl,
          thumbUrl,
          resolution: 'low'
        }
      });
      showToast(
        pick('Đã gửi hình vẽ bảng nháp sang Trợ lý AI', 'Sent scratchpad sketch to AI Assistant'),
        'info'
      );
    },
    [breakpoint, pick, showToast]
  );

  const handleSendSampleToTests = useCallback(
    (input: string, expectedOutput: string, name?: string) => {
      const nextIdx = activeTestCases.length + 1;
      const newTc: TestCaseItem = {
        id: `tc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: name || `Sample #${nextIdx}`,
        input,
        expectedOutput
      };
      setTestCasesByFile((prev) => ({
        ...prev,
        [activeTestKey]: [...(prev[activeTestKey] || []), newTc]
      }));
      setBottomOpen(true);
      setRequestedConsoleTab({ tab: 'tests', seq: Date.now() });
      showToast(`Đã thêm "${newTc.name}" vào tab Tests`, 'success');
    },
    [activeTestCases.length, activeTestKey, showToast]
  );

  // ===== iPad Virtual Trackpad Handlers =====
  const handleTrackpadMove = useCallback((dx: number, dy: number, select: boolean) => {
    const ed = activeEditorRef.current;
    if (!ed) return;
    const model = ed.getModel();
    const sel = ed.getSelection();
    if (!model || !sel) return;

    const lineCount = model.getLineCount();
    const curLine = sel.positionLineNumber;
    const curCol = sel.positionColumn;

    const nextLine = Math.max(1, Math.min(lineCount, curLine + dy));
    const maxCol = model.getLineMaxColumn(nextLine);
    const nextCol = Math.max(1, Math.min(maxCol, curCol + dx));

    if (select) {
      ed.setSelection({
        selectionStartLineNumber: sel.selectionStartLineNumber,
        selectionStartColumn: sel.selectionStartColumn,
        positionLineNumber: nextLine,
        positionColumn: nextCol
      });
    } else {
      ed.setPosition({ lineNumber: nextLine, column: nextCol });
    }
    ed.revealPosition({ lineNumber: nextLine, column: nextCol });
  }, []);

  const handleTrackpadSelectLine = useCallback(() => {
    const ed = activeEditorRef.current;
    if (!ed) return;
    const model = ed.getModel();
    const pos = ed.getPosition();
    if (!model || !pos) return;
    ed.setSelection({
      startLineNumber: pos.lineNumber,
      startColumn: 1,
      endLineNumber: pos.lineNumber,
      endColumn: model.getLineMaxColumn(pos.lineNumber)
    });
    ed.focus();
  }, []);

  const handleTrackpadSelectBlock = useCallback(() => {
    const ed = activeEditorRef.current;
    if (!ed) return;
    const model = ed.getModel();
    const pos = ed.getPosition();
    if (!model || !pos) return;
    const text = model.getValue();
    const offset = model.getOffsetAt(pos);

    let depth = 0;
    let openIdx = -1;
    for (let i = offset; i >= 0; i--) {
      if (text[i] === '}' && i !== offset) depth++;
      else if (text[i] === '{') {
        if (depth === 0) {
          openIdx = i;
          break;
        }
        depth--;
      }
    }

    if (openIdx !== -1) {
      let closeDepth = 0;
      let closeIdx = -1;
      for (let i = openIdx; i < text.length; i++) {
        if (text[i] === '{') closeDepth++;
        else if (text[i] === '}') {
          closeDepth--;
          if (closeDepth === 0) {
            closeIdx = i + 1;
            break;
          }
        }
      }
      if (closeIdx !== -1) {
        const startPos = model.getPositionAt(openIdx);
        const endPos = model.getPositionAt(closeIdx);
        ed.setSelection({
          startLineNumber: startPos.lineNumber,
          startColumn: startPos.column,
          endLineNumber: endPos.lineNumber,
          endColumn: endPos.column
        });
        ed.revealRangeInCenter({
          startLineNumber: startPos.lineNumber,
          startColumn: startPos.column,
          endLineNumber: endPos.lineNumber,
          endColumn: endPos.column
        });
        ed.focus();
        return;
      }
    }
    handleTrackpadSelectLine();
  }, [handleTrackpadSelectLine]);

  const handleTrackpadJumpEdge = useCallback((edge: 'start' | 'end') => {
    const ed = activeEditorRef.current;
    if (!ed) return;
    const model = ed.getModel();
    const pos = ed.getPosition();
    if (!model || !pos) return;
    const col =
      edge === 'start'
        ? Math.max(1, model.getLineFirstNonWhitespaceColumn(pos.lineNumber) || 1)
        : model.getLineMaxColumn(pos.lineNumber);
    ed.setPosition({ lineNumber: pos.lineNumber, column: col });
    ed.revealPosition({ lineNumber: pos.lineNumber, column: col });
    ed.focus();
  }, []);

  // ===== iPadOS Split View Drag & Drop Files / Code Snippets + Multi-Drop Dynamic Island =====
  const guessMimeFromName = useCallback((name: string, fallback = 'application/octet-stream'): string => {
    const lower = name.toLowerCase();
    if (lower.endsWith('.pdf')) return 'application/pdf';
    if (lower.endsWith('.png')) return 'image/png';
    if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
    if (lower.endsWith('.webp')) return 'image/webp';
    if (lower.endsWith('.gif')) return 'image/gif';
    if (lower.endsWith('.svg')) return 'image/svg+xml';
    if (lower.endsWith('.pptx')) return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    if (lower.endsWith('.docx')) return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    if (lower.endsWith('.xlsx')) return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    if (lower.endsWith('.zip')) return 'application/zip';
    if (lower.endsWith('.sqlite') || lower.endsWith('.db') || lower.endsWith('.sqlite3')) {
      return 'application/x-sqlite3';
    }
    if (lower.endsWith('.json')) return 'application/json';
    if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'text/html';
    if (lower.endsWith('.css')) return 'text/css';
    if (/\.(?:c|cpp|cc|cxx|h|hpp|py|java|cs|sql|js|mjs|jsx|ts|tsx|md|txt|csv|in|inp|out|xml|log)$/i.test(lower)) {
      return 'text/plain; charset=utf-8';
    }
    return fallback;
  }, []);

  const resolveWorkspacePathToFile = useCallback(
    (wsPath: string): File | null => {
      const target = filesRef.current.find((f) => f.path === wsPath);
      if (!target) return null;
      const content = liveContentMapRef.current[target.path] ?? target.content;
      const mime = guessMimeFromName(target.name, target.language === 'asset' ? 'application/octet-stream' : 'text/plain');
      if (content.startsWith('data:') && content.includes(';base64,')) {
        try {
          const [metaPart, b64] = content.split(';base64,');
          const dataMime = metaPart.replace(/^data:/, '') || mime;
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          return new File([bytes], target.name, { type: dataMime, lastModified: Date.now() });
        } catch {
          // Fall through to UTF-8
        }
      }
      return new File([content], target.name, { type: mime, lastModified: Date.now() });
    },
    [guessMimeFromName]
  );

  const scheduleIslandDriveDismiss = useCallback((delayMs: number) => {
    if (islandDriveDismissTimerRef.current) {
      window.clearTimeout(islandDriveDismissTimerRef.current);
      islandDriveDismissTimerRef.current = null;
    }
    islandDriveDismissTimerRef.current = window.setTimeout(() => {
      islandDriveDismissTimerRef.current = null;
      setIslandDriveUpload(null);
    }, delayMs);
  }, []);

  const appendItemsToDropShelf = useCallback(
    (entries: Array<{ name: string; file?: File; textContent?: string; workspacePath?: string }>, silent = false) => {
      if (entries.length === 0) return;
      setShelfItems((prev) => {
        const next = [...prev];
        for (const e of entries) {
          if (e.workspacePath && next.some((x) => x.workspacePath === e.workspacePath)) {
            continue;
          }
          const mimeType = e.file?.type || guessMimeFromName(e.name);
          const size = e.file?.size ?? (e.textContent ? new TextEncoder().encode(e.textContent).length : 0);
          next.unshift({
            id: `shelf_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: e.name,
            size,
            mimeType,
            file: e.file,
            textContent: e.textContent,
            workspacePath: e.workspacePath,
            addedAt: Date.now()
          });
        }
        return next.slice(0, 8);
      });
      if (!silent) {
        hapticSuccess();
        showToast(
          entries.length === 1
            ? pick(`Đã ghim "${entries[0].name}" vào Kệ tạm`, `Pinned "${entries[0].name}" to Drop Shelf`)
            : pick(`Đã ghim ${entries.length} tệp vào Kệ tạm`, `Pinned ${entries.length} files to Drop Shelf`),
          'success'
        );
      }
    },
    [guessMimeFromName, pick, showToast]
  );

  const uploadFilesToDriveQuickDrop = useCallback(
    async (
      items: Array<{ name: string; file: File; workspacePath?: string }>,
      clearShelfOnSuccess = false
    ) => {
      if (items.length === 0) return;
      if (islandDriveDismissTimerRef.current) {
        window.clearTimeout(islandDriveDismissTimerRef.current);
        islandDriveDismissTimerRef.current = null;
      }

      const session = loadGoogleDriveSession();
      if (!session) {
        appendItemsToDropShelf(
          items.map((it) => ({ name: it.name, file: it.file, workspacePath: it.workspacePath })),
          true
        );
        hapticWarning();
        setIslandDriveUpload({
          status: 'auth-required',
          fileName: items[0].name,
          currentIndex: 0,
          totalCount: items.length,
          percent: 0
        });
        scheduleIslandDriveDismiss(9500);
        return;
      }

      islandDriveAbortRef.current?.abort();
      const ctrl = new AbortController();
      islandDriveAbortRef.current = ctrl;

      setIslandDriveUpload({
        status: 'uploading',
        fileName: items[0].name,
        currentIndex: 1,
        totalCount: items.length,
        percent: 4
      });

      try {
        const tree = await ensureAppDriveFolders(session.accessToken);
        const uploadedLinks: Array<{ name: string; url: string }> = [];

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          const mimeType = item.file.type || guessMimeFromName(item.name);
          setIslandDriveUpload({
            status: 'uploading',
            fileName: item.name,
            currentIndex: i + 1,
            totalCount: items.length,
            percent: Math.max(5, Math.round((i / items.length) * 100))
          });

          const uploaded = await uploadToGoogleDrive(session.accessToken, {
            name: item.name,
            mimeType,
            body: item.file,
            parentId: tree.quickDropId || tree.datasetsId,
            signal: ctrl.signal,
            onProgress: (_loaded, _total, pct) => {
              const filePct = typeof pct === 'number' ? pct : 50;
              const overall = Math.min(99, Math.round(((i + filePct / 100) / items.length) * 100));
              setIslandDriveUpload({
                status: 'uploading',
                fileName: item.name,
                currentIndex: i + 1,
                totalCount: items.length,
                percent: Math.max(4, overall)
              });
            }
          });

          const link =
            uploaded.webViewLink ||
            (uploaded.id ? `https://drive.google.com/file/d/${uploaded.id}/view` : '');
          if (link) {
            uploadedLinks.push({ name: uploaded.name || item.name, url: link });
          }
        }

        if (clearShelfOnSuccess) {
          setShelfItems([]);
        }
        hapticSuccess();
        setIslandDriveUpload({
          status: 'done',
          fileName: items[0].name,
          currentIndex: items.length,
          totalCount: items.length,
          percent: 100,
          uploadedLinks
        });
        scheduleIslandDriveDismiss(8500);
      } catch (err) {
        if (isDriveAbortError(err)) {
          setIslandDriveUpload(null);
          showToast(pick('Đã hủy tải lên Google Drive', 'Cancelled Google Drive upload'), 'info');
          return;
        }
        if (isDriveAuthError(err)) {
          appendItemsToDropShelf(
            items.map((it) => ({ name: it.name, file: it.file, workspacePath: it.workspacePath })),
            true
          );
          hapticWarning();
          setIslandDriveUpload({
            status: 'auth-required',
            fileName: items[0].name,
            currentIndex: 0,
            totalCount: items.length,
            percent: 0
          });
          scheduleIslandDriveDismiss(9500);
          return;
        }
        hapticError();
        setIslandDriveUpload({
          status: 'error',
          fileName: items[0].name,
          currentIndex: 0,
          totalCount: items.length,
          percent: 0,
          errorMessage: err instanceof Error ? err.message : pick('Lỗi tải lên Drive', 'Upload failed')
        });
        scheduleIslandDriveDismiss(5500);
      } finally {
        if (islandDriveAbortRef.current === ctrl) {
          islandDriveAbortRef.current = null;
        }
      }
    },
    [appendItemsToDropShelf, guessMimeFromName, pick, scheduleIslandDriveDismiss, showToast]
  );

  const handleDropFilesToAi = useCallback(
    async (filesList: File[], droppedText?: string) => {
      if (contestExamLocked) {
        hapticWarning();
        showToast(
          pick('Đang trong giờ thi — Trợ lý AI tạm khóa tới khi nộp bài!', 'Contest active — AI is locked until you submit!'),
          'info'
        );
        return;
      }

      const imageAttachments: NonNullable<AiAutoPromptRequest['attachedImages']> = [];
      const textSnippets: string[] = [];

      const readFileAsImageAttachment = (file: File) =>
        new Promise<NonNullable<AiAutoPromptRequest['attachedImages']>[number] | null>((resolve) => {
          const reader = new FileReader();
          reader.onerror = () => resolve(null);
          reader.onload = () => {
            const dataUrl = String(reader.result || '');
            if (!dataUrl.startsWith('data:')) {
              resolve(null);
              return;
            }
            const img = new Image();
            img.onerror = () => {
              const comma = dataUrl.indexOf(',');
              resolve(
                comma > 0
                  ? {
                      mimeType: file.type || 'image/jpeg',
                      data: dataUrl.slice(comma + 1),
                      previewUrl: dataUrl,
                      thumbUrl: dataUrl,
                      resolution: 'high'
                    }
                  : null
              );
            };
            img.onload = () => {
              const maxSide = 1400;
              const scale = Math.min(1, maxSide / Math.max(1, img.width, img.height));
              const canvas = document.createElement('canvas');
              canvas.width = Math.max(1, Math.round(img.width * scale));
              canvas.height = Math.max(1, Math.round(img.height * scale));
              const ctx = canvas.getContext('2d');
              if (!ctx) {
                resolve(null);
                return;
              }
              ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
              const compressed = canvas.toDataURL('image/jpeg', 0.85);
              const comma = compressed.indexOf(',');
              resolve({
                mimeType: 'image/jpeg',
                data: compressed.slice(comma + 1),
                previewUrl: compressed,
                thumbUrl: compressed,
                resolution: 'high'
              });
            };
            img.src = dataUrl;
          };
          reader.readAsDataURL(file);
        });

      for (const file of filesList) {
        const isImg =
          file.type.startsWith('image/') ||
          /\.(?:png|jpe?g|webp|gif|bmp)$/i.test(file.name);
        if (isImg) {
          if (imageAttachments.length < 3) {
            const att = await readFileAsImageAttachment(file);
            if (att) imageAttachments.push(att);
          }
          continue;
        }
        if (textSnippets.length < 3 && file.size <= 512 * 1024) {
          try {
            const txt = (await file.text()).slice(0, 7000);
            if (txt.trim()) {
              const ext = file.name.split('.').pop()?.toLowerCase() || '';
              textSnippets.push(`Tệp \`${file.name}\`:\n\`\`\`${ext}\n${txt}\n\`\`\``);
            }
          } catch {
            // Skip unreadable binary
          }
        }
      }

      if (droppedText && droppedText.trim()) {
        textSnippets.push(droppedText.trim().slice(0, 5000));
      }

      if (imageAttachments.length === 0 && textSnippets.length === 0) {
        showToast(
          pick('Hãy thả ảnh hoặc tệp mã nguồn/văn bản để gửi sang AI', 'Drop an image or code/text file for AI'),
          'info'
        );
        return;
      }

      setShowHomeScreen(false);
      if (breakpoint === 'mobile') {
        setMobileTab('editor');
        setMobileAiOpen(true);
      } else {
        setIpadRightTool('ai');
      }

      const prompt =
        textSnippets.length > 0
          ? `${pick('Hãy phân tích và hỗ trợ nội dung sau:', 'Please analyze and help with the following:')}\n\n${textSnippets.join('\n\n')}`
          : pick(
              'Hãy đọc và giải thích chi tiết đề bài / hình ảnh đính kèm này.',
              'Please read and explain this attached problem / image.'
            );

      setAiAutoPrompt({
        id: Date.now(),
        prompt,
        draftOnly: true,
        includeCode: true,
        includeConsole: false,
        attachedImages: imageAttachments.length > 0 ? imageAttachments : undefined
      });
      hapticSuccess();
      showToast(
        pick('Đã đính kèm vào Trợ lý AI — Bấm gửi khi sẵn sàng', 'Attached to AI Assistant — Ready to send'),
        'success'
      );
    },
    [breakpoint, contestExamLocked, pick, setShowHomeScreen, showToast]
  );

  const handleIslandDropToSlot = useCallback(
    async (slot: IslandDropSlot, payload: IslandDragPayload) => {
      const fallbackInternalPath = internalDragPathRef.current;
      internalDragPathRef.current = null;
      islandDragActions.reset();
      dragDepthRef.current = 0;

      const effectiveWorkspacePaths =
        payload.workspacePaths.length > 0
          ? payload.workspacePaths
          : payload.files.length === 0 && fallbackInternalPath
            ? [fallbackInternalPath]
            : [];

      const resolvedItems: Array<{ name: string; file: File; workspacePath?: string }> = [];
      for (const f of payload.files) {
        resolvedItems.push({ name: f.name, file: f });
      }
      for (const wsPath of effectiveWorkspacePaths) {
        const f = resolveWorkspacePathToFile(wsPath);
        if (f) resolvedItems.push({ name: f.name, file: f, workspacePath: wsPath });
      }
      if (resolvedItems.length === 0 && payload.text && payload.text.trim()) {
        const trimmed = payload.text.trim();
        const ext = trimmed.includes('#include') || trimmed.includes('int main')
          ? 'cpp'
          : trimmed.includes('def ') || trimmed.includes('print(')
            ? 'py'
            : trimmed.startsWith('<')
              ? 'html'
              : 'txt';
        const name = `snippet_${Date.now().toString().slice(-4)}.${ext}`;
        const f = new File([trimmed], name, { type: 'text/plain; charset=utf-8' });
        resolvedItems.push({ name, file: f });
      }

      if (resolvedItems.length === 0) return;

      if (slot === 'drive') {
        await uploadFilesToDriveQuickDrop(resolvedItems, false);
        return;
      }

      if (slot === 'ai') {
        await handleDropFilesToAi(
          resolvedItems.map((it) => it.file),
          payload.text
        );
        return;
      }

      // Slot === 'shelf'
      appendItemsToDropShelf(
        resolvedItems.map((it) => ({
          name: it.name,
          file: it.file,
          workspacePath: it.workspacePath
        }))
      );
    },
    [
      appendItemsToDropShelf,
      handleDropFilesToAi,
      resolveWorkspacePathToFile,
      uploadFilesToDriveQuickDrop
    ]
  );

  const handleIslandDropToSlotRef = useRef(handleIslandDropToSlot);
  handleIslandDropToSlotRef.current = handleIslandDropToSlot;

  const resolveShelfToFiles = useCallback((): Array<{ name: string; file: File; workspacePath?: string }> => {
    const out: Array<{ name: string; file: File; workspacePath?: string }> = [];
    for (const item of shelfItems) {
      if (item.file) {
        out.push({ name: item.name, file: item.file, workspacePath: item.workspacePath });
      } else if (item.workspacePath) {
        const f = resolveWorkspacePathToFile(item.workspacePath);
        if (f) out.push({ name: f.name, file: f, workspacePath: item.workspacePath });
      } else if (item.textContent) {
        out.push({
          name: item.name,
          file: new File([item.textContent], item.name, { type: item.mimeType || 'text/plain' })
        });
      }
    }
    return out;
  }, [resolveWorkspacePathToFile, shelfItems]);

  const handleShelfUploadToDrive = useCallback(() => {
    const list = resolveShelfToFiles();
    if (list.length === 0) return;
    void uploadFilesToDriveQuickDrop(list, true);
  }, [resolveShelfToFiles, uploadFilesToDriveQuickDrop]);

  const handleShelfImportToWorkspace = useCallback(async () => {
    const list = resolveShelfToFiles();
    if (list.length === 0) return;
    const codeFiles: File[] = [];
    const assetFiles: File[] = [];
    for (const { file } of list) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.pdf')) {
        handleOpenLocalPdf(file);
        continue;
      }
      if (lower.endsWith('.sqlite') || lower.endsWith('.db') || lower.endsWith('.sqlite3')) {
        await handleImportSqliteFile(file);
        continue;
      }
      if (/\.(?:png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i.test(lower)) {
        assetFiles.push(file);
      } else {
        codeFiles.push(file);
      }
    }
    if (codeFiles.length > 0) {
      const dt = new DataTransfer();
      codeFiles.forEach((f) => dt.items.add(f));
      await handleImportCodeFiles(dt.files);
    }
    if (assetFiles.length > 0) {
      const dt = new DataTransfer();
      assetFiles.forEach((f) => dt.items.add(f));
      await handleImportAssets(dt.files);
    }
    setShelfItems([]);
  }, [resolveShelfToFiles]);

  const handleShelfExportZip = useCallback(async () => {
    const list = resolveShelfToFiles();
    if (list.length === 0) return;
    const entries: Array<{ path: string; content: string }> = [];
    for (const { name, file } of list) {
      const isText =
        file.type.startsWith('text/') ||
        /\.(?:c|cpp|cc|cxx|h|hpp|py|java|cs|sql|js|mjs|jsx|ts|tsx|json|md|txt|csv|html|css|xml|svg)$/i.test(
          name
        );
      if (isText) {
        entries.push({ path: name, content: await file.text() });
      } else {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
        if (dataUrl) entries.push({ path: name, content: dataUrl });
      }
    }
    if (entries.length > 0) {
      downloadZipArchive(`QuickDrop_${new Date().toISOString().slice(0, 10)}.zip`, entries);
      hapticSuccess();
      showToast(pick(`Đã đóng gói ${entries.length} tệp thành .ZIP`, `Exported ${entries.length} files as .ZIP`), 'success');
    }
  }, [pick, resolveShelfToFiles, showToast]);

  const handleShelfSendToAi = useCallback(() => {
    const list = resolveShelfToFiles();
    if (list.length === 0) return;
    void handleDropFilesToAi(list.map((it) => it.file));
  }, [handleDropFilesToAi, resolveShelfToFiles]);

  // Global window drag listener so Multi-Drop Dynamic Island works everywhere (Home, Editor, Zen)
  useEffect(() => {
    let globalDragDepth = 0;
    let leaveDebounceTimer: number | null = null;

    const cancelLeaveDebounce = () => {
      if (leaveDebounceTimer !== null) {
        window.clearTimeout(leaveDebounceTimer);
        leaveDebounceTimer = null;
      }
    };

    const resetAllDragState = () => {
      cancelLeaveDebounce();
      globalDragDepth = 0;
      dragDepthRef.current = 0;
      internalDragPathRef.current = null;
      islandDragActions.reset();
    };

    const onInternalDrag = (e: Event) => {
      cancelLeaveDebounce();
      const detail = (e as CustomEvent<{ active?: boolean; filePath?: string; fileName?: string }>).detail;
      if (detail?.active) {
        internalDragPathRef.current = detail.filePath || null;
        dragDepthRef.current = 0;
        islandDragActions.startInternalDrag(detail.fileName || null);
      } else {
        resetAllDragState();
      }
    };

    const isExternalFileDrag = (e: DragEvent) => {
      const types = e.dataTransfer?.types;
      if (!types) return false;
      return Array.from(types).includes('Files');
    };

    const onWinDragEnter = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      cancelLeaveDebounce();
      globalDragDepth += 1;
      islandDragActions.startExternalDrag();
    };

    const onWinDragOver = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      e.preventDefault();
      cancelLeaveDebounce();
    };

    const onWinDragLeave = (e: DragEvent) => {
      if (!isExternalFileDrag(e)) return;
      globalDragDepth = Math.max(0, globalDragDepth - 1);
      const trulyLeftViewport = e.relatedTarget === null || globalDragDepth === 0;
      if (trulyLeftViewport) {
        cancelLeaveDebounce();
        leaveDebounceTimer = window.setTimeout(() => {
          leaveDebounceTimer = null;
          globalDragDepth = 0;
          dragDepthRef.current = 0;
          islandDragActions.reset();
        }, 130);
      }
    };

    window.addEventListener('lci:internal-file-drag', onInternalDrag);
    window.addEventListener('dragenter', onWinDragEnter, true);
    window.addEventListener('dragover', onWinDragOver, true);
    window.addEventListener('dragleave', onWinDragLeave, true);
    window.addEventListener('drop', resetAllDragState);
    window.addEventListener('dragend', resetAllDragState, true);
    window.addEventListener('blur', resetAllDragState);
    return () => {
      cancelLeaveDebounce();
      window.removeEventListener('lci:internal-file-drag', onInternalDrag);
      window.removeEventListener('dragenter', onWinDragEnter, true);
      window.removeEventListener('dragover', onWinDragOver, true);
      window.removeEventListener('dragleave', onWinDragLeave, true);
      window.removeEventListener('drop', resetAllDragState);
      window.removeEventListener('dragend', resetAllDragState, true);
      window.removeEventListener('blur', resetAllDragState);
      if (islandDriveDismissTimerRef.current) {
        window.clearTimeout(islandDriveDismissTimerRef.current);
      }
      islandDriveAbortRef.current?.abort();
    };
  }, []);

  const handleWorkspaceDragEnter = (e: React.DragEvent) => {
    if (internalDragPathRef.current) return;
    const types = Array.from(e.dataTransfer?.types || []);
    if (types.includes(INTERNAL_WORKSPACE_DRAG_MIME)) return;
    if (types.includes('Files')) {
      e.preventDefault();
      // External file drag is atomically managed by capture-phase window listeners (avoids duplicate state updates)
      return;
    }
    if (types.includes('text/plain')) {
      e.preventDefault();
      dragDepthRef.current += 1;
      islandDragActions.setWorkspaceDragOver(true);
    }
  };

  const handleWorkspaceDragOver = (e: React.DragEvent) => {
    const types = Array.from(e.dataTransfer?.types || []);
    if (internalDragPathRef.current || types.includes(INTERNAL_WORKSPACE_DRAG_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      return;
    }
    if (types.includes('Files') || types.includes('text/plain')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleWorkspaceDragLeave = () => {
    if (internalDragPathRef.current) return;
    // Do NOT tear down DropZoneOverlay when cursor moves from workspace div onto the Dynamic Island Portal!
    if (islandDragActions.getState().dragActive) return;
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      islandDragActions.setWorkspaceDragOver(false);
    }
  };

  const handleWorkspaceDrop = async (e: React.DragEvent) => {
    const wasInternal = Boolean(internalDragPathRef.current);
    const types = Array.from(e.dataTransfer?.types || []);
    e.preventDefault();
    dragDepthRef.current = 0;
    internalDragPathRef.current = null;
    islandDragActions.reset();

    if (wasInternal || types.includes(INTERNAL_WORKSPACE_DRAG_MIME)) {
      return;
    }

    const droppedFiles = e.dataTransfer?.files;
    if (droppedFiles && droppedFiles.length > 0) {
      const assetFiles: File[] = [];
      const codeFiles: File[] = [];
      Array.from(droppedFiles).forEach((f) => {
        if (/\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|otf)$/i.test(f.name)) {
          assetFiles.push(f);
        } else {
          codeFiles.push(f);
        }
      });

      if (codeFiles.length > 0) {
        const dt = new DataTransfer();
        codeFiles.forEach((f) => dt.items.add(f));
        await handleImportCodeFiles(dt.files);
      }
      if (assetFiles.length > 0) {
        const dt = new DataTransfer();
        assetFiles.forEach((f) => dt.items.add(f));
        await handleImportAssets(dt.files);
      }
      return;
    }

    const droppedText = e.dataTransfer?.getData('text/plain');
    if (droppedText && droppedText.trim().length > 0) {
      const trimmed = droppedText.trim();
      const ext = trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html')
        ? 'html'
        : trimmed.includes('#include') || trimmed.includes('int main')
          ? 'cpp'
          : trimmed.includes('def ') || trimmed.includes('print(')
            ? 'py'
            : 'js';
      const fileName = `dropped_${Math.floor(Math.random() * 900 + 100)}.${ext}`;
      await handleCreateTemplateFile(fileName, droppedText);
      showToast(`Đã tạo tệp ${fileName} từ đoạn code kéo thả`, 'success');
    }
  };

  // Phím tắt bàn phím rời iPad (Magic Keyboard / Bluetooth) & Hold ⌘ Cheat Sheet HUD
  useEffect(() => {
    const clearCmdTimer = () => {
      if (cmdHoldTimerRef.current) {
        window.clearTimeout(cmdHoldTimerRef.current);
        cmdHoldTimerRef.current = null;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Nhấn giữ phím ⌘ (hoặc Alt trên Windows) 550ms để hiện bảng phím tắt iPadOS
      if ((e.key === 'Meta' || e.key === 'Alt') && !e.repeat) {
        cmdComboUsedRef.current = false;
        clearCmdTimer();
        cmdHoldTimerRef.current = window.setTimeout(() => {
          if (!cmdComboUsedRef.current && !showHomeScreen && breakpoint !== 'mobile') {
            setShortcutsHudHoldMode(true);
            setShortcutsHudOpen(true);
          }
        }, 550);
        return;
      }

      if (e.metaKey || e.altKey || e.ctrlKey) {
        cmdComboUsedRef.current = true;
        clearCmdTimer();
      }

      if (e.key === 'Escape') {
        if (shortcutsHudOpen) {
          setShortcutsHudOpen(false);
          setShortcutsHudHoldMode(false);
          return;
        }
        if (diffOpen) {
          setDiffOpen(false);
          setAiDiffProposal(null);
          setGitDiffPreview(null);
          return;
        }
        if (zenMode && !commandPaletteOpen && !settingsOpen) {
          setZenMode(false);
          showToast('Đã thoát chế độ Tập trung', 'info');
          return;
        }
      }

      const mod = e.metaKey || e.ctrlKey;
      if (!mod) return;

      const key = e.key.toLowerCase();
      if (key === 'p' && !e.shiftKey) {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
      } else if (key === 'b' && !e.shiftKey) {
        e.preventDefault();
        setShowHomeScreen(false);
        setSidebarView((prev) => (prev ? null : 'explorer'));
      } else if (key === 'j' && e.altKey) {
        e.preventDefault();
        setShowHomeScreen(false);
        handleToggleConsoleDock();
      } else if (key === 'j' && !e.shiftKey) {
        e.preventDefault();
        setShowHomeScreen(false);
        setBottomOpen((v) => !v);
      } else if (e.key === '\\') {
        e.preventDefault();
        setShowHomeScreen(false);
        handleToggleSplit();
      } else if (key === 'f' && e.shiftKey) {
        e.preventDefault();
        setShowHomeScreen(false);
        setSidebarView('search');
      } else if (key === 'o' && e.shiftKey) {
        e.preventDefault();
        setShowHomeScreen(false);
        setSidebarView('outline');
              } else if (key === 'd' && e.shiftKey) {
        e.preventDefault();
        setShowHomeScreen(false);
        setDiffModalMode('snapshots');
        setDiffOpen((v) => !v);
      } else if (key === 'a' && e.shiftKey) {
        e.preventDefault();
        handleToggleRightTool('scratchpad');
      } else if (key === 'n' && e.shiftKey) {
        e.preventDefault();
        handleToggleRightTool('notes');
      } else if (key === 'i' && e.shiftKey) {
        e.preventDefault();
        setShowHomeScreen(false);
        if (breakpoint === 'mobile') {
          setMobileAiOpen((v) => !v);
        } else {
          handleToggleRightTool('ai');
        }
      } else if (key === 'g' && e.shiftKey) {
        e.preventDefault();
        setShowHomeScreen(false);
        if (breakpoint === 'mobile') {
          setMobileGitHubOpen((v) => !v);
        } else {
          handleToggleRightTool('github');
        }
      } else if (key === 'k' && !e.shiftKey) {
        e.preventDefault();
        setLogs([]);
        setLastElapsedMs(null);
        showToast('Đã xóa Console', 'info');
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        setEditorSettings((prev) => {
          const next = Math.min(28, prev.fontSize + 1);
          showToast(`Cỡ chữ Editor: ${next}px`, 'info');
          return { ...prev, fontSize: next };
        });
      } else if (e.key === '-') {
        e.preventDefault();
        setEditorSettings((prev) => {
          const next = Math.max(11, prev.fontSize - 1);
          showToast(`Cỡ chữ Editor: ${next}px`, 'info');
          return { ...prev, fontSize: next };
        });
      } else if (e.key === '0') {
        e.preventDefault();
        setEditorSettings((prev) => ({ ...prev, fontSize: 14 }));
        showToast('Cỡ chữ mặc định: 14px', 'info');
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Meta' || e.key === 'Alt') {
        clearCmdTimer();
        setShortcutsHudOpen((open) => (shortcutsHudHoldMode ? false : open));
        setShortcutsHudHoldMode(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearCmdTimer);
    return () => {
      clearCmdTimer();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearCmdTimer);
    };
  }, [
    handleToggleSplit,
    handleToggleConsoleDock,
    handleToggleRightTool,
    showToast,
    zenMode,
    commandPaletteOpen,
    settingsOpen,
    diffOpen,
    shortcutsHudOpen,
    shortcutsHudHoldMode,
    showHomeScreen,
    breakpoint
  ]);

  // ==================== GROUP 1 SWIFT: NATIVE KEYBOARD BAR & MAGIC KEYBOARD UIKEYCOMMAND ====================
  const nativeActionRef = useRef<{
    onKeyInsert: (action: string, text: string) => void;
    onKeyCommand: (id: string) => void;
  }>({
    onKeyInsert: () => {},
    onKeyCommand: () => {}
  });

  nativeActionRef.current = {
    onKeyInsert: (action, text) => {
      if (action === 'undo') {
        handleEditorUndo();
      } else if (text) {
        handleInsertToken(text);
      }
    },
    onKeyCommand: (id) => {
      switch (id) {
        case 'run':
          void handleRun();
          break;
        case 'save':
          flushLiveContent();
          showToast(pick('Đã lưu tệp', 'File saved'), 'success');
          break;
        case 'quick-open':
          setCommandPaletteOpen((v) => !v);
          break;
        case 'toggle-sidebar':
          setSidebarView((prev) => (prev ? null : 'explorer'));
          break;
        case 'toggle-console':
          setBottomOpen((v) => !v);
          break;
        case 'toggle-split':
          handleToggleSplit();
          break;
        case 'search':
          setShowHomeScreen(false);
          setSidebarView('search');
          break;
        case 'toggle-ai':
          setShowHomeScreen(false);
          if (breakpoint === 'mobile') {
            setMobileAiOpen((v) => !v);
          } else {
            handleToggleRightTool('ai');
          }
          break;
        case 'toggle-github':
          handleOpenGitHubPanel();
          break;
        default:
          break;
      }
    }
  };

  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    const isEditorVisible =
      !showHomeScreen && (breakpoint === 'mobile' ? mobileTab === 'editor' : true);
    void configureNativeKeyboardBar({
      enabled: isEditorVisible && !editorSettings.hardwareKeyboardMode,
      isDark: currentThemeObj.mode === 'dark',
      accentHex: currentThemeObj.accentSwatch
    });
  }, [
    showHomeScreen,
    breakpoint,
    mobileTab,
    editorSettings.hardwareKeyboardMode,
    currentThemeObj.mode,
    currentThemeObj.accentSwatch
  ]);

  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    void registerNativeKeyCommands([
      { id: 'run', input: 'r', modifiers: ['command'], title: pick('Chạy / Xem trước mã nguồn', 'Run / Preview Code') },
      { id: 'save', input: 's', modifiers: ['command'], title: pick('Lưu tệp hiện tại', 'Save Current File') },
      { id: 'quick-open', input: 'p', modifiers: ['command'], title: pick('Mở nhanh & Bảng lệnh', 'Quick Open & Command Palette') },
      { id: 'toggle-sidebar', input: 'b', modifiers: ['command'], title: pick('Ẩn / Hiện thanh tệp', 'Toggle Sidebar') },
      { id: 'toggle-console', input: 'j', modifiers: ['command'], title: pick('Ẩn / Hiện Console', 'Toggle Console') },
      { id: 'toggle-split', input: '\\', modifiers: ['command'], title: pick('Chia đôi màn hình code', 'Toggle Split Editor') },
      { id: 'search', input: 'f', modifiers: ['command', 'shift'], title: pick('Tìm toàn dự án', 'Search Across Workspace') },
      { id: 'toggle-ai', input: 'i', modifiers: ['command', 'shift'], title: pick('Mở Trợ lý AI Gemini', 'Toggle Gemini AI Assistant') },
      { id: 'toggle-github', input: 'g', modifiers: ['command', 'shift'], title: pick('Mở GitHub Source Control', 'Toggle GitHub Panel') }
    ]);

    return subscribeNativeKeyboardEvents({
      onKeyInsert: (action, text) => nativeActionRef.current.onKeyInsert(action, text),
      onKeyCommand: (id) => nativeActionRef.current.onKeyCommand(id)
    });
  }, [pick]);

  // Keep iPad awake while running code, judging tests, or downloading offline Clang WASM
  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    const busy = isRunning || isRunningTests || offlineCppState === 'loading';
    setNativeKeepAwake(busy);
    return () => {
      if (busy) setNativeKeepAwake(false);
    };
  }, [isRunning, isRunningTests, offlineCppState]);

  // Open-In from Zalo / AirDrop / Files App + Home Screen Quick Actions
  const nativeLaunchRef = useRef<{
    onIncomingFile: (file: NativeIncomingFile) => Promise<void>;
    onQuickAction: (action: string) => void;
  }>({
    onIncomingFile: async () => {},
    onQuickAction: () => {}
  });

  nativeLaunchRef.current = {
    onIncomingFile: async (incoming) => {
      const cleanName = incoming.fileName.replace(/^[\\/]+/, '').trim();
      if (!cleanName) return;

      flushLiveContent();
      let targetPath = cleanName;
      const existing = files.find((f) => f.path === targetPath);
      if (existing && existing.content !== incoming.content) {
        const dotIdx = cleanName.lastIndexOf('.');
        const stem = dotIdx > 0 ? cleanName.slice(0, dotIdx) : cleanName;
        const ext = dotIdx > 0 ? cleanName.slice(dotIdx) : '';
        let suffix = 2;
        while (files.some((f) => f.path === `${stem} (${suffix})${ext}`)) {
          suffix += 1;
        }
        targetPath = `${stem} (${suffix})${ext}`;
      }

      if (mode === 'local') {
        await fetch('/api/files', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path: targetPath, content: incoming.content })
        });
      } else {
        await saveIdbFile(targetPath, incoming.content);
      }

      const updated = await loadWorkspaceForMode(mode);
      const opened = updated.find((f) => f.path === targetPath);
      setShowSplash(false);
      setSplashPhase('done');
      setShowHomeScreen(false);
      setMobileTab('editor');
      if (opened) {
        openFileInActivePane(opened);
      }
      hapticSuccess();
      showToast(
        pick(`Đã mở tệp "${targetPath}" từ ứng dụng ngoài`, `Opened "${targetPath}" from external app`),
        'success'
      );
    },
    onQuickAction: (action) => {
      setShowSplash(false);
      setSplashPhase('done');
      setShowHomeScreen(false);
      hapticSelection();

      switch (action) {
        case 'com.localcode.ide.quick.resume':
          setMobileTab('editor');
          break;
        case 'com.localcode.ide.quick.newfile':
          setMobileTab('editor');
          void handleQuickNewFile();
          break;
        case 'com.localcode.ide.quick.scan':
          if (breakpoint === 'mobile') {
            setMobileTab('editor');
            setMobileAiOpen(true);
          } else {
            setIpadRightTool('notes');
            setOcrAutoScanTrigger((v) => v + 1);
          }
          break;
        case 'com.localcode.ide.quick.github':
          if (breakpoint === 'mobile') {
            setMobileGitHubOpen(true);
          } else {
            setIpadRightTool('github');
          }
          break;
        default:
          break;
      }
    }
  };

  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        const pendingFiles = await consumePendingIncomingFiles();
        if (!cancelled) {
          for (const item of pendingFiles) {
            await nativeLaunchRef.current.onIncomingFile(item);
          }
        }
        const pendingAction = await consumePendingQuickAction();
        if (!cancelled && pendingAction) {
          nativeLaunchRef.current.onQuickAction(pendingAction);
        }
      })();
    }, 350);

    const unsubscribe = subscribeNativeAppLaunchEvents({
      onIncomingFile: (file) => {
        void nativeLaunchRef.current.onIncomingFile(file);
      },
      onQuickAction: (action) => {
        nativeLaunchRef.current.onQuickAction(action);
      }
    });

    const decodeDroppedBase64ToFile = (item: NativeDroppedFile, mime: string): File | null => {
      if (!item.base64) return null;
      try {
        const binary = atob(item.base64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
        return new File([bytes], item.fileName, { type: mime, lastModified: Date.now() });
      } catch {
        return null;
      }
    };

    const unsubscribeDropHover = subscribeNativeDropHover((ev) => {
      islandDragActions.setNativeDropHover(ev.active, ev.active ? ev.slot ?? null : null);
    });

    const unsubscribeDrop = subscribeNativeDroppedFiles((droppedList, meta) => {
      islandDragActions.reset();
      void (async () => {
        const dropZone = meta?.dropZone || 'workspace';
        if (dropZone === 'drive' || dropZone === 'ai' || dropZone === 'shelf') {
          const converted: File[] = [];
          for (const item of droppedList) {
            const mime = guessMimeFromName(item.fileName);
            if (item.isBinary && item.base64) {
              const f = decodeDroppedBase64ToFile(item, mime);
              if (f) converted.push(f);
            } else if (typeof item.content === 'string') {
              converted.push(new File([item.content], item.fileName, { type: mime }));
            }
          }
          if (converted.length > 0) {
            await handleIslandDropToSlotRef.current(dropZone, {
              files: converted,
              workspacePaths: []
            });
          }
          return;
        }

        for (const item of droppedList) {
          const ext = (item.ext || '').toLowerCase();
          if (ext === 'pdf' && item.isBinary) {
            const pdfFile = decodeDroppedBase64ToFile(item, 'application/pdf');
            if (pdfFile) {
              handleOpenLocalPdf(pdfFile);
              showToast(pick(`Đã mở PDF: ${item.fileName}`, `Opened PDF: ${item.fileName}`), 'success');
            }
            continue;
          }
          if ((ext === 'sqlite' || ext === 'db' || ext === 'sqlite3') && item.isBinary) {
            const dbFile = decodeDroppedBase64ToFile(item, 'application/x-sqlite3');
            if (dbFile) {
              await handleImportSqliteFile(dbFile);
            }
            continue;
          }
          if (item.isBinary && item.base64) {
            const mime =
              ext === 'png'
                ? 'image/png'
                : ext === 'gif'
                  ? 'image/gif'
                  : ext === 'webp'
                    ? 'image/webp'
                    : 'image/jpeg';
            await nativeLaunchRef.current.onIncomingFile({
              fileName: item.fileName,
              content: `data:${mime};base64,${item.base64}`,
              isAsset: true
            });
            continue;
          }
          if (typeof item.content === 'string') {
            await nativeLaunchRef.current.onIncomingFile({
              fileName: item.fileName,
              content: item.content,
              isAsset: false
            });
          }
        }
      })();
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      unsubscribe();
      unsubscribeDrop();
      unsubscribeDropHover();
    };
  }, []);

  // Group 6 Hardware & System Monitors:
  // 1. GCKeyboard Auto-Detect (Magic Keyboard / Bluetooth) -> auto-toggle hardwareKeyboardMode
  // 2. NWPathMonitor Real Network State -> instant C/C++ Offline Clang WASM switch
  // 3. External Display / Stage Manager Monitor
  // 4. Apple Pencil Hover -> drives Liquid Glass Specular Rim & 3D Tilt before nib touches screen
  const hardwareToastRef = useRef({ showToast, pick });
  hardwareToastRef.current = { showToast, pick };

  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    let cancelled = false;
    let lastKnownConnected: boolean | null = null;
    let lastHoveredTiltEl: HTMLElement | null = null;

    void getNativeHardwareKeyboardStatus().then((st) => {
      if (cancelled || !st.supported) return;
      setEditorSettings((prev) =>
        prev.hardwareKeyboardMode === st.connected
          ? prev
          : { ...prev, hardwareKeyboardMode: st.connected }
      );
    });

    void getNativeNetworkStatus().then((st) => {
      if (cancelled) return;
      lastKnownConnected = st.connected;
    });

    void getNativeDisplayEnvironment().then((env) => {
      if (cancelled) return;
      document.documentElement.dataset.externalDisplay = env.externalDisplayConnected ? 'true' : 'false';
    });

    const resetLastTilt = () => {
      if (!lastHoveredTiltEl) return;
      lastHoveredTiltEl.style.setProperty('--tilt-rx', '0deg');
      lastHoveredTiltEl.style.setProperty('--tilt-ry', '0deg');
      lastHoveredTiltEl = null;
    };

    const unsubscribeHw = subscribeNativeHardwareAndSystemEvents({
      onHardwareKeyboardChanged: (st) => {
        if (!st.supported) return;
        setEditorSettings((prev) => {
          if (prev.hardwareKeyboardMode === st.connected) return prev;
          return { ...prev, hardwareKeyboardMode: st.connected };
        });
        hapticSelection();
        hardwareToastRef.current.showToast(
          st.connected
            ? hardwareToastRef.current.pick(
                'Đã kết nối bàn phím rời — Ẩn bàn phím ảo iPad',
                'External keyboard connected — Virtual keyboard hidden'
              )
            : hardwareToastRef.current.pick(
                'Đã ngắt bàn phím rời — Hiện lại bàn phím ảo',
                'External keyboard disconnected — Virtual keyboard restored'
              ),
          'info'
        );
      },
      onNetworkStatusChanged: (st) => {
        if (lastKnownConnected === null) {
          lastKnownConnected = st.connected;
          return;
        }
        if (lastKnownConnected === st.connected) return;
        lastKnownConnected = st.connected;
        if (!st.connected) {
          hardwareToastRef.current.showToast(
            hardwareToastRef.current.pick(
              'Ngoại tuyến — C/C++ sẽ chạy ngay bằng Offline Clang WASM',
              'Offline — C/C++ will run immediately via Offline Clang WASM'
            ),
            'info'
          );
        } else {
          const ifaceLabel =
            st.interfaceType === 'wifi'
              ? 'Wi-Fi'
              : st.interfaceType === 'cellular'
                ? '4G/5G'
                : st.interfaceType === 'wired'
                  ? 'Ethernet'
                  : 'Online';
          hardwareToastRef.current.showToast(
            hardwareToastRef.current.pick(
              `Đã kết nối mạng trở lại (${ifaceLabel})`,
              `Back online (${ifaceLabel})`
            ),
            'success'
          );
        }
      },
      onExternalDisplayChanged: (ev) => {
        document.documentElement.dataset.externalDisplay = ev.connected ? 'true' : 'false';
        hapticSelection();
        hardwareToastRef.current.showToast(
          ev.connected
            ? hardwareToastRef.current.pick(
                `Đã phát hiện màn hình rời (${ev.screenCount} màn hình · Stage Manager)`,
                `External display connected (${ev.screenCount} displays · Stage Manager)`
              )
            : hardwareToastRef.current.pick(
                'Đã ngắt kết nối màn hình rời',
                'External display disconnected'
              ),
          'info'
        );
      },
      onPencilHover: (ev) => {
        if (ev.phase === 'ended') {
          resetLastTilt();
          return;
        }
        const hit = document.elementFromPoint(ev.x, ev.y);
        if (!(hit instanceof HTMLElement)) {
          resetLastTilt();
          return;
        }
        const glassEl = hit.closest('.liquid-glass-surface') as HTMLElement | null;
        if (glassEl) {
          const rect = glassEl.getBoundingClientRect();
          glassEl.style.setProperty('--lg-x', `${Math.round(ev.x - rect.left)}px`);
          glassEl.style.setProperty('--lg-y', `${Math.round(ev.y - rect.top)}px`);
        }
        const tiltEl = hit.closest('.vision-tilt-card') as HTMLElement | null;
        if (tiltEl) {
          if (lastHoveredTiltEl && lastHoveredTiltEl !== tiltEl) {
            resetLastTilt();
          }
          const rect = tiltEl.getBoundingClientRect();
          const nx = Math.max(-1, Math.min(1, ((ev.x - rect.left) / Math.max(1, rect.width)) * 2 - 1));
          const ny = Math.max(-1, Math.min(1, ((ev.y - rect.top) / Math.max(1, rect.height)) * 2 - 1));
          const proximity = Math.max(0.35, 1 - Math.min(1, Math.max(0, ev.zOffset)));
          const maxTilt = 5.5 * proximity;
          tiltEl.style.setProperty('--tilt-rx', `${(-ny * maxTilt).toFixed(2)}deg`);
          tiltEl.style.setProperty('--tilt-ry', `${(nx * maxTilt).toFixed(2)}deg`);
          lastHoveredTiltEl = tiltEl;
        } else {
          resetLastTilt();
        }
      }
    });

    return () => {
      cancelled = true;
      resetLastTilt();
      unsubscribeHw();
    };
  }, []);

  // CoreSpotlight Indexing (debounced sync so iPad Home Screen search finds every code file)
  const syncSpotlightIndexNow = useCallback(
    async (notifyUser = false) => {
      if (!isNativeIpadBridgeAvailable()) return;
      const items = files
        .filter((f) => f.language !== 'asset')
        .map((f) => {
          const live = liveContentMapRef.current[f.path] ?? f.content;
          return {
            path: f.path,
            name: f.name,
            language: f.language,
            snippet: live.slice(0, 320),
            updatedAt: f.updatedAt || Date.now()
          };
        });
      const res = await indexNativeWorkspaceSpotlight(
        activeWorkspace.id,
        activeWorkspace.name,
        items
      );
      setSpotlightIndexedCount(res.indexed);
      if (notifyUser) {
        hapticSuccess();
        showToast(
          pick(
            `Đã lập chỉ mục ${res.indexed} tệp lên Spotlight iPad`,
            `Indexed ${res.indexed} files to iPad Spotlight`
          ),
          'success'
        );
      }
    },
    [files, activeWorkspace.id, activeWorkspace.name, showToast, pick]
  );

  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    const t = window.setTimeout(() => {
      void syncSpotlightIndexNow(false);
    }, 2200);
    return () => window.clearTimeout(t);
  }, [syncSpotlightIndexNow]);

  // Handle Touch ID / Face ID App Lock unlock & re-lock on background
  const requestBiometricAppUnlock = useCallback(async () => {
    if (!isNativeIpadBridgeAvailable() || isAuthenticatingBiometricRef.current) return;
    isAuthenticatingBiometricRef.current = true;
    setIsAuthenticatingBiometric(true);
    setBiometricUnlockError(null);
    try {
      const res = await authenticateNativeBiometric(
        pick('Mở khóa Code With You bằng Touch ID / Face ID', 'Unlock Code With You with Touch ID / Face ID')
      );
      if (res.authenticated) {
        lastBiometricUnlockAtRef.current = Date.now();
        setIsBiometricLocked(false);
        setBiometricUnlockError(null);
        hapticSuccess();
      } else if (!res.cancelled) {
        setBiometricUnlockError(res.error || pick('Xác thực không thành công', 'Authentication failed'));
      }
    } finally {
      isAuthenticatingBiometricRef.current = false;
      setIsAuthenticatingBiometric(false);
    }
  }, [pick]);

  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    void getNativeBiometricStatus().then((status) => setBiometricStatus(status));
    if (isBiometricAppLockEnabled()) {
      const t = window.setTimeout(() => {
        void requestBiometricAppUnlock();
      }, 320);
      return () => window.clearTimeout(t);
    }
  }, [requestBiometricAppUnlock]);

  // Spotlight Open + Biometric Auto-Lock when entering background
  const spotlightAndLockRef = useRef<{
    onSpotlightOpen: (item: NativeSpotlightOpenEvent) => Promise<void>;
    onAppWillBackground: () => void;
  }>({
    onSpotlightOpen: async () => {},
    onAppWillBackground: () => {}
  });

  spotlightAndLockRef.current = {
    onSpotlightOpen: async (item) => {
      if (!item.path) return;
      let workspaceFiles = files;
      if (item.workspaceId && item.workspaceId !== activeWorkspace.id) {
        await handleSwitchWorkspace(item.workspaceId);
        workspaceFiles = await loadWorkspaceForMode(mode);
      }
      const target = workspaceFiles.find((f) => f.path === item.path);
      setShowSplash(false);
      setSplashPhase('done');
      setShowHomeScreen(false);
      setMobileTab('editor');
      if (target) {
        openFileInActivePane(target);
        hapticSelection();
        showToast(
          pick(`Mở từ Spotlight: ${target.name}`, `Opened from Spotlight: ${target.name}`),
          'info'
        );
      }
    },
    onAppWillBackground: () => {
      if (!isBiometricAppLockEnabled()) return;
      // Do not re-lock while the system Touch ID / Face ID prompt itself temporarily resigns active state
      if (isAuthenticatingBiometricRef.current) return;
      if (Date.now() - lastBiometricUnlockAtRef.current < 1500) return;
      setIsBiometricLocked(true);
    }
  };

  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    let cancelled = false;

    const timer = window.setTimeout(() => {
      void (async () => {
        const pending = await consumePendingSpotlightItem();
        if (!cancelled && pending) {
          await spotlightAndLockRef.current.onSpotlightOpen(pending);
        }
      })();
    }, 420);

    const unsubscribe = subscribeNativeSpotlightAndLifecycle({
      onSpotlightOpen: (item) => {
        void spotlightAndLockRef.current.onSpotlightOpen(item);
      },
      onAppWillBackground: () => {
        spotlightAndLockRef.current.onAppWillBackground();
      }
    });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      unsubscribe();
    };
  }, []);

  const getLiveFileContentForPath = useCallback(
    (path: string, fallback: string) => liveContentMapRef.current[path] ?? fallback,
    []
  );
  const handleOpenOutlineSidebar = useCallback(() => setSidebarView('outline'), []);

  // Cử chỉ vuốt cạnh trái để mở Sidebar & vuốt xuống để đóng Terminal Sheet
  const handleEdgeTouchStart = (e: React.TouchEvent) => {
    const touch = e.touches[0];
    if (touch && touch.clientX <= 28) {
      edgeSwipeStartRef.current = { x: touch.clientX, y: touch.clientY };
    } else {
      edgeSwipeStartRef.current = null;
    }
  };

  const handleEdgeTouchEnd = (e: React.TouchEvent) => {
    const start = edgeSwipeStartRef.current;
    edgeSwipeStartRef.current = null;
    if (!start) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = Math.abs(touch.clientY - start.y);
    if (dx > 55 && dy < 52) {
      if (breakpoint === 'mobile') {
        setMobileTab('files');
      } else {
        setSidebarView('explorer');
      }
    }
  };

  const handleTerminalSheetDragStart = (e: React.PointerEvent) => {
    sheetDragStartRef.current = e.clientY;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleTerminalSheetDragMove = (e: React.PointerEvent) => {
    if (sheetDragStartRef.current === null) return;
    setSheetDragY(Math.max(0, e.clientY - sheetDragStartRef.current));
  };

  const handleTerminalSheetDragEnd = (closeFn: () => void) => {
    if (sheetDragStartRef.current === null) return;
    const pulled = sheetDragY;
    sheetDragStartRef.current = null;
    setSheetDragY(0);
    if (pulled > 85) {
      closeFn();
    }
  };

  const runningIslandLabel = isRunningTests
    ? 'Đang chấm Test Cases...'
    : `Đang chạy ${activeFile?.name || 'mã nguồn'}...`;

  const dynamicIslandEnabled =
    !visualPrefs.performanceMode && visualPrefs.dynamicIslandLive !== false;
  const liquidGlassEnabled =
    !visualPrefs.performanceMode && visualPrefs.liquidGlass !== false;
  const heroMorphEnabled =
    !visualPrefs.performanceMode && visualPrefs.heroCardMorph !== false;
  const floatingPipEnabled = visualPrefs.floatingPipEnabled !== false;
  const livingEdgeEnabled =
    !visualPrefs.performanceMode && visualPrefs.livingEdgeFeedback !== false;

  const isAiPanelVisible =
    !showHomeScreen && (breakpoint === 'mobile' ? mobileAiOpen : !zenMode && ipadRightTool === 'ai');

  useEffect(() => {
    if (isAiPanelVisible && liveAiActivity && liveAiActivity.status !== 'thinking') {
      islandLiveActions.clearAi();
    }
  }, [isAiPanelVisible, liveAiActivity]);

  const visibleIslandAiActivity = !isAiPanelVisible ? liveAiActivity : null;
  const isAiRunningBg = liveAiActivity?.status === 'thinking';
  const isGitHubSyncingBg =
    liveSyncActivity?.provider === 'github' && liveSyncActivity.status === 'syncing';
  const isDriveSyncingBg =
    liveSyncActivity?.provider === 'drive' && liveSyncActivity.status === 'syncing';
  const hasAnyBgRightTask = isAiRunningBg || isGitHubSyncingBg || isDriveSyncingBg;

  const isDynamicIslandOccupied =
    Boolean(islandDriveUpload) ||
    Boolean(liveSyncActivity) ||
    shelfItems.length > 0 ||
    (dynamicIslandEnabled &&
      (Boolean(toast) ||
        isRunning ||
        isRunningTests ||
        Boolean(visibleIslandAiActivity) ||
        (offlineCppState === 'loading' && offlineCppPercent < 100) ||
        (zenMode && !showHomeScreen) ||
        hasActiveFocusTimer));

  const langAura = getLanguageAmbientColors(activeFile?.language);

  const renderWallpaperBackdrop = (
    <>
      {wallpaperStyle && (
        <div
          aria-hidden="true"
          style={wallpaperStyle}
          className="fixed -inset-1 z-0 pointer-events-none transition-all duration-500"
        />
      )}
      {/* #2 Subtle Language-Reactive Living Ambient Aura inside IDE */}
      {!showHomeScreen && liquidGlassEnabled && (
        <div
          aria-hidden="true"
          style={{
            background: `radial-gradient(620px circle at 18% 12%, ${langAura.primary}, transparent 64%), radial-gradient(560px circle at 86% 86%, ${langAura.secondary}, transparent 64%)`
          }}
          className="ambient-lang-aura fixed inset-0 z-0 pointer-events-none transition-all duration-700"
        />
      )}
    </>
  );

  const renderFeedbackIsland = (isMobileView = false) => (
    <>
      <DynamicIslandLive
        enabled={dynamicIslandEnabled}
        toast={toast ? { message: toast.message, tone: toast.tone, seq: toast.id } : null}
        isRunning={isRunning}
        isRunningTests={isRunningTests}
        activeFileName={activeFile?.name}
        activeLanguage={activeFile?.language}
        activeContest={dsaModeEnabled ? activeContest : null}
        contestRemainingSec={contestRemainingSec}
        zenMode={zenMode && !showHomeScreen}
        celebrateKey={celebrateKey}
        onKill={handleKill}
        onRun={handleRun}
        onExitZen={() => setZenMode(false)}
        onSelectContestProblem={(idx) => void handleSelectContestProblem(idx)}
        onFinishContest={() => handleFinishContest(false)}
        onDropToSlot={(slot, payload) => void handleIslandDropToSlot(slot, payload)}
        driveUpload={islandDriveUpload}
        onCancelDriveUpload={() => islandDriveAbortRef.current?.abort()}
        onDismissDriveUpload={() => {
          if (islandDriveDismissTimerRef.current) {
            window.clearTimeout(islandDriveDismissTimerRef.current);
            islandDriveDismissTimerRef.current = null;
          }
          setIslandDriveUpload(null);
        }}
        onOpenDrivePanel={() => handleOpenGoogleDrive('files')}
        onCopyDriveLink={(url) => {
          void navigator.clipboard?.writeText(url).then(() => {
            showToast(pick('Đã sao chép liên kết Google Drive', 'Copied Google Drive link'), 'success');
          });
        }}
        shelfItems={shelfItems}
        onRemoveShelfItem={(id) => setShelfItems((prev) => prev.filter((item) => item.id !== id))}
        onClearShelf={() => setShelfItems([])}
        onShelfUploadToDrive={handleShelfUploadToDrive}
        onShelfImportToWorkspace={() => void handleShelfImportToWorkspace()}
        onShelfExportZip={() => void handleShelfExportZip()}
        onShelfSendToAi={handleShelfSendToAi}
        wasmPreloadPercent={offlineCppState === 'loading' ? offlineCppPercent : null}
        aiActivity={visibleIslandAiActivity}
        onOpenAiPanel={() => {
          setShowHomeScreen(false);
          setZenMode(false);
          if (breakpoint === 'mobile') {
            setMobileGitHubOpen(false);
            setMobileGdriveOpen(false);
            setMobileAiOpen(true);
          } else {
            setIpadRightTool('ai');
          }
        }}
        onDismissAiActivity={() => islandLiveActions.clearAi()}
        syncActivity={liveSyncActivity}
        onOpenGitHubPanel={() => {
          setShowHomeScreen(false);
          setZenMode(false);
          if (breakpoint === 'mobile') {
            setMobileAiOpen(false);
            setMobileGdriveOpen(false);
            setMobileGitHubOpen(true);
          } else {
            setIpadRightTool('github');
          }
        }}
        onDismissSyncActivity={() => islandLiveActions.clearSync()}
      />
      {!dynamicIslandEnabled && (
        <FloatingToast
          toast={toast}
          isMobile={isMobileView}
          isRunning={isRunning || isRunningTests}
          runningLabel={runningIslandLabel}
          celebrateKey={celebrateKey}
        />
      )}
    </>
  );

  const isActiveFileCppOrC = activeFile?.language === 'cpp' || activeFile?.language === 'c';
  const isActiveFileSql = activeFile?.language === 'sql';
  const activeSqlSelection =
    isActiveFileSql &&
    editorSelection &&
    activeFile &&
    editorSelection.filePath === activeFile.path &&
    editorSelection.text.trim().length >= 4
      ? editorSelection
      : null;
  const sqlStudioBaseProps = {
    sqlResult,
    isRunning,
    fileName: activeFile?.name,
    hasSelection: Boolean(activeSqlSelection),
    selectionRange: activeSqlSelection
      ? { startLine: activeSqlSelection.startLine, endLine: activeSqlSelection.endLine }
      : null,
    importedDbName: importedSqliteDb?.name || null,
    onImportSqliteFile: handleImportSqliteFile,
    onOpenDriveSqlite: () => handleOpenGoogleDrive('files'),
    onSaveSqliteToDrive: handleSaveSqliteToDrive,
    onClearImportedDb: handleClearImportedDb,
    onRunAll: handleRun,
    onRunSelection: handleRunSqlSelection,
    onClear: () => {
      setLogs([]);
      setSqlResult(null);
      setLastElapsedMs(null);
    },
    onInsertSqlToken: handleInsertToken,
    onAskAiError: aiSettings.showDockButton ? handleAskAiAboutError : undefined
  };

  const handleToggleDebugLocal = useCallback(() => {
    const next = !compilerSettings.debugLocal;
    void handleUpdateCompiler({ ...compilerSettings, debugLocal: next });
    showToast(
      next
        ? pick('Đã bật -DLOCAL (hiển thị dbg(...) từ debug.h)', 'Enabled -DLOCAL (dbg(...) active)')
        : pick('Đã tắt -DLOCAL (ẩn toàn bộ dbg(...))', 'Disabled -DLOCAL (dbg(...) muted)'),
      'info'
    );
  }, [compilerSettings, showToast, pick]);

  const handleToggleSanitizer = useCallback(() => {
    const next = !compilerSettings.sanitizer;
    void handleUpdateCompiler({ ...compilerSettings, sanitizer: next });
    showToast(
      next
        ? pick(
            'Đã bật Sanitizer (ASan+UBSan) — Bắt tràn mảng & tràn số int trên Cloud GCC',
            'Enabled ASan+UBSan — Detects array bounds & int overflow on Cloud GCC'
          )
        : pick('Đã tắt Sanitizer (chạy tốc độ tối ưu)', 'Disabled Sanitizer (normal speed)'),
      'info'
    );
  }, [compilerSettings, showToast, pick]);

  const handleChangeTimeLimitMs = useCallback(
    (ms: number) => {
      void handleUpdateCompiler({ ...compilerSettings, timeLimitMs: ms });
    },
    [compilerSettings]
  );

  const paletteCommands: PaletteCommand[] = !commandPaletteOpen
    ? []
    : [
    ...(dsaModeEnabled
      ? [
          {
            id: 'dsa-arena',
            title: pick('Mở Phòng Luyện DSA C/C++ (40 bài Offline)', 'Open C/C++ DSA Arena (40 Offline Problems)'),
            subtitle: pick('7 chuyên đề kinh điển kèm test biên, gợi ý từng nấc & Streak', '7 tracks with edge tests, progressive hints & streak'),
            icon: <Trophy size={15} className="text-amber-400" />,
            action: () => setDsaArenaOpen(true)
          },
          {
            id: 'start-dsa-contest',
            title: activeContest
              ? pick('Quay lại phòng thi thử DSA', 'Resume DSA Mock Contest')
              : pick('Bắt đầu Thi thử DSA (Contest 45p / 60p / 90p)', 'Start DSA Mock Contest'),
            subtitle: pick('Đếm ngược thời gian, khóa AI & chấm điểm xếp hạng S/A/B/C', 'Timed mock exam with AI lock & S/A/B/C scorecard'),
            icon: <Trophy size={15} className="text-rose-400" />,
            action: () => {
              if (activeContest) {
                setShowHomeScreen(false);
                void handleSelectContestProblem(activeContest.activeIndex);
              } else {
                setDsaArenaOpen(true);
              }
            }
          },
          {
            id: 'stl-cheatsheet',
            title: pick('Mở C++ STL & DSA Cheat Sheet (Offline)', 'Open C++ STL & DSA Cheat Sheet (Offline)'),
            subtitle: pick('Tra nhanh vector, set, map, priority_queue, debug.h & Big-O', 'Quick STL complexity & syntax reference'),
            icon: <BookOpen size={15} className="text-sky-400" />,
            action: () => setStlCheatSheetOpen(true)
          }
        ]
      : []),
    {
      id: 'ai-big-o',
      title: pick('AI DSA Coach: Phân tích độ phức tạp Big-O', 'AI DSA Coach: Analyze Big-O Complexity'),
      subtitle: pick('Đánh giá O(Time)/O(Space), ước lượng Max N & soi bẫy C++', 'Audit Time/Space, Max N & C++ pitfalls'),
      icon: <Sparkles size={15} className="text-violet-400" />,
      action: () => handleTriggerAiCoachAction('big-o')
    },
    {
      id: 'ai-edge-tests',
      title: pick('AI DSA Coach: Sinh 5 Test biên hiểm', 'AI DSA Coach: Generate 5 Edge-Case Tests'),
      subtitle: pick('Tạo test biên tự động kèm đáp án & nạp thẳng vào tab Tests', 'Auto-craft adversarial tests and inject into Tests'),
      icon: <Sparkles size={15} className="text-sky-400" />,
      action: () => handleTriggerAiCoachAction('edge-tests')
    },
    {
      id: 'go-home',
      title: pick('Về Trang chủ (Home)', 'Go to Home'),
      subtitle: pick('Mở màn hình chào mừng & danh sách dự án', 'Open welcome screen & project library'),
      icon: <Home size={15} className="text-sky-400" />,
      action: () => setShowHomeScreen(true)
    },
    {
      id: 'run-code',
      title: isWebLanguage(activeFile?.language)
        ? pick('Bật Live Server Preview', 'Open Live Server Preview')
        : pick('Chạy mã nguồn (Run)', 'Run Code'),
      subtitle: pick('Biên dịch & thực thi tệp hiện tại', 'Compile & execute active file'),
      shortcut: '⌘Enter',
      icon: <Play size={15} className="text-emerald-400" />,
      action: () => {
        setShowHomeScreen(false);
        handleRun();
      }
    },
    {
      id: 'new-file',
      title: pick('Tạo tệp mới nhanh', 'New File'),
      subtitle: pick('Thêm tệp mới vào Workspace', 'Add a new file to workspace'),
      icon: <FilePlus size={15} className="text-violet-400" />,
      action: () => {
        setShowHomeScreen(false);
        handleQuickNewFile();
      }
    },
    {
      id: 'toggle-ai-assistant',
      title: pick('Mở / Đóng Trợ lý AI Pro', 'Toggle AI Pro Assistant'),
      subtitle: pick('Giải thích lỗi, Auto-Fix tới AC, Big-O & review code', 'Explain errors, Auto-Fix to AC, Big-O & code review'),
      shortcut: '⌘⇧I',
      icon: <Sparkles size={15} className="text-purple-400" />,
      action: () => {
        if (contestExamLocked) {
          hapticWarning();
          showToast(
            pick('Đang trong giờ thi — Trợ lý AI tạm khóa tới khi nộp bài!', 'Contest active — AI is locked until you submit!'),
            'info'
          );
          return;
        }
        setShowHomeScreen(false);
        if (breakpoint === 'mobile') {
          setMobileAiOpen((v) => !v);
        } else {
          handleToggleRightTool('ai');
        }
      }
    },
    {
      id: 'toggle-github',
      title: pick('GitHub Source Control (Commit / Push / Pull)', 'GitHub Source Control (Commit / Push / Pull)'),
      subtitle: pick('Đẩy nhiều tệp lên GitHub, kéo code đồng bộ & xem Diff', 'Push multi-file commits, pull updates & inspect Git diffs'),
      shortcut: '⌘⇧G',
      icon: <GitHubLogo size={15} className="text-[var(--text-primary)]" />,
      action: () => {
        handleOpenGitHubPanel();
      }
    },
    {
      id: 'open-google-drive',
      title: pick('Google Drive (Backup · Dataset · PDF · Nền 4K)', 'Google Drive (Backup · Datasets · PDFs · 4K)'),
      subtitle: pick('Sao lưu Time Machine toàn IDE, mở .sqlite/CSV, đọc Slide PDF & ảnh nền 4K', 'Full IDE Time Machine backup, open .sqlite/CSV, Slide PDF & 4K wallpapers'),
      icon: <GoogleDriveLogo size={15} />,
      action: () => {
        handleOpenGoogleDrive('backup');
      }
    },
    {
      id: 'open-slide-pdf',
      title: pick('Đọc Slide PDF song song cạnh Code', 'Side-by-Side PDF Slide Reader'),
      subtitle: pick('Mở slide bài giảng hoặc đề bài PDF từ Google Drive / máy ngay cạnh Editor', 'Read lecture slides or problem PDFs from Drive or device next to code'),
      icon: <BookOpen size={15} className="text-rose-400" />,
      action: () => {
        if (activePdfDoc) {
          if (pdfPipOpen && breakpoint !== 'mobile') return;
          setShowHomeScreen(false);
          if (breakpoint === 'mobile') setMobilePdfOpen(true);
          else setIpadRightTool('pdf');
        } else {
          handleOpenGoogleDrive('pdfs');
        }
      }
    },
    {
      id: 'open-snapshots',
      title: pick('Lịch sử mốc & So sánh (Local Snapshots)', 'Local Snapshots & Diff Studio'),
      subtitle: pick('Xem mốc lịch sử từng tệp, so sánh Diff & khôi phục 1 chạm', 'Browse per-file history, compare diffs & restore'),
      shortcut: '⌘⇧D',
      icon: <History size={15} className="text-sky-400" />,
      action: () => {
        setShowHomeScreen(false);
        setDiffModalMode('snapshots');
        setDiffOpen(true);
      }
    },
    {
      id: 'save-snapshot-now',
      title: pick('Lưu mốc ngay cho tệp đang mở', 'Save Snapshot for Current File'),
      subtitle: pick('Chụp một mốc Time Machine mới vào bộ nhớ máy', 'Capture a new Time Machine restore point'),
      icon: <History size={15} className="text-emerald-400" />,
      action: () => {
        if (activeFile && activeFile.language !== 'asset') {
          handleSaveDiffSnapshot(activeFile);
        }
      }
    },
    {
      id: 'format-code',
      title: pick('Định dạng mã nguồn (Format)', 'Format Document'),
      subtitle: pick('Căn chỉnh code gọn đẹp', 'Auto-format indentation & spacing'),
      icon: <Wand2 size={15} className="text-amber-400" />,
      action: () => {
        setShowHomeScreen(false);
        handleFormat();
      }
    },
    {
      id: 'toggle-split',
      title: splitOpen
        ? pick('Tắt chế độ Split View', 'Close Split View')
        : pick('Bật chế độ Split View (2 khung)', 'Open Split View'),
      subtitle: pick('Chia đôi màn hình so sánh 2 tệp', 'Edit two files side-by-side'),
      shortcut: '⌘\\',
      icon: <Columns size={15} className="text-sky-400" />,
      action: () => {
        setShowHomeScreen(false);
        handleToggleSplit();
      }
    },
    {
      id: 'toggle-sidebar',
      title: pick('Ẩn / Hiện thanh thư mục (Explorer)', 'Toggle File Explorer'),
      shortcut: '⌘B',
      icon: <PanelLeft size={15} className="text-sky-400" />,
      action: () => {
        setShowHomeScreen(false);
        setSidebarView((prev) => (prev ? null : 'explorer'));
      }
    },
    {
      id: 'search-workspace',
      title: pick('Tìm kiếm toàn dự án (Search)', 'Search Across Project'),
      shortcut: '⌘⇧F',
      icon: <Search size={15} className="text-emerald-400" />,
      action: () => {
        setShowHomeScreen(false);
        setSidebarView('search');
      }
    },
    {
      id: 'toggle-terminal',
      title: pick('Ẩn / Hiện Terminal & Test Cases', 'Toggle Console & Test Cases'),
      shortcut: '⌘J',
      icon: <PanelBottom size={15} className="text-emerald-400" />,
      action: () => {
        setShowHomeScreen(false);
        setBottomOpen((v) => !v);
      }
    },
    {
      id: 'zen-mode',
      title: isFocusMode
        ? pick('Thoát chế độ Tập trung (Zen Mode)', 'Exit Zen Mode')
        : pick('Bật chế độ Tập trung (Zen Mode)', 'Enter Zen Mode'),
      icon: <Maximize2 size={15} className="text-violet-400" />,
      action: () => {
        setShowHomeScreen(false);
        toggleFocusMode();
      }
    },
    {
      id: 'cycle-theme',
      title: pick('Đổi chủ đề màu sắc (Theme)', 'Cycle Color Theme'),
      subtitle: `${pick('Đang dùng', 'Current')}: ${currentThemeObj.name}`,
      icon: <Palette size={15} className="text-pink-400" />,
      action: cycleNextTheme
    },
    {
      id: 'clear-console',
      title: pick('Xóa lịch sử Console', 'Clear Console'),
      shortcut: '⌘K',
      icon: <Trash2 size={15} className="text-rose-400" />,
      action: () => {
        setLogs([]);
        setLastElapsedMs(null);
        showToast(pick('Đã xóa Console', 'Console cleared'), 'info');
      }
    },
    {
      id: 'sync-device-files',
      title: pick('Đồng bộ 2 chiều với app Tệp (Files)', 'Two-Way Sync with Files App'),
      subtitle: pick('Kéo & đẩy tệp với Trên iPad/iPhone của tôi → Code With You', 'Sync workspace with On My iPad/iPhone → Code With You'),
      icon: <PanelLeft size={15} className="text-sky-400" />,
      action: () => {
        void handleSyncDeviceFiles();
      }
    },
    {
      id: 'toggle-offline-cpp',
      title:
        compilerSettings.cppEngine === 'offline-wasm'
          ? pick('Chuyển C/C++ về chế độ Tự động (Cloud + Offline)', 'Switch C/C++ to Auto (Cloud + Offline)')
          : pick('Bật biên dịch C/C++ 100% Offline (LLVM Clang WASM)', 'Enable 100% Offline C/C++ (LLVM Clang WASM)'),
      subtitle: pick('Biên dịch C/C++ ngay trên máy không cần Wi-Fi', 'Compile C/C++ locally without internet'),
      icon: <Play size={15} className="text-emerald-400" />,
      action: () => {
        const next = compilerSettings.cppEngine === 'offline-wasm' ? 'auto' : 'offline-wasm';
        void handleUpdateCompiler({ ...compilerSettings, cppEngine: next });
        showToast(
          next === 'offline-wasm'
            ? pick('Đã bật C/C++ 100% Offline (LLVM Clang WASM)', 'Switched C/C++ to 100% Offline (LLVM Clang WASM)')
            : pick('Đã chuyển C/C++ sang chế độ Tự động (Cloud + Offline)', 'Switched C/C++ to Auto (Cloud + Offline)'),
          'info'
        );
      }
    },
    {
      id: 'open-settings',
      title: pick('Mở Cài đặt Code With You', 'Open Settings'),
      icon: <Settings size={15} className="text-zinc-400" />,
      action: () => {
        if (breakpoint === 'mobile' && !showHomeScreen) {
          setMobileTab('settings');
        } else {
          setSettingsOpen(true);
        }
      }
    }
  ];

  const googleDriveBaseProps = {
    activeFile,
    getActiveFileLiveContent,
    onFlushBeforeBackup: handleFlushBeforeDriveBackup,
    workspaceFiles: liveFiles,
    workspaceName: activeWorkspace.name,
    initialTab: gdriveInitialTab,
    onImportWorkspaceFile: handleImportFromDrive,
    onOpenSqliteFromDrive: handleOpenSqliteFromDrive,
    onOpenPdfFromDrive: handleOpenPdfFromDrive,
    onApplyHdWallpaper: handleApplyHdWallpaper,
    onBackupRestored: handleDriveBackupRestored,
    activePdfName: activePdfDoc?.name ?? null,
    onResumeActivePdf: activePdfDoc ? handleResumeActivePdf : undefined,
    onNotify: showToast
  };

  const renderGoogleDrivePip =
    floatingPipEnabled && gdrivePipOpen && gdriveMounted && breakpoint !== 'mobile' ? (
      <FloatingPipWindow
        title="Google Drive (PiP)"
        icon={<GoogleDriveLogo size={13.5} />}
        initialWidth={500}
        initialHeight={520}
        initialPosition="center"
        dockIcon="right"
        zIndex={105}
        storageKey="gdrive"
        onDockBack={() => {
          setGdrivePipOpen(false);
          setShowHomeScreen(false);
          setIpadRightTool('gdrive');
        }}
        onClose={() => setGdrivePipOpen(false)}
      >
        <Suspense fallback={null}>
          <GoogleDrivePanel {...googleDriveBaseProps} isPip onClose={() => setGdrivePipOpen(false)} />
        </Suspense>
      </FloatingPipWindow>
    ) : null;

  const renderPdfPip =
    floatingPipEnabled && pdfPipOpen && pdfMounted && breakpoint !== 'mobile' ? (
      <FloatingPipWindow
        title={activePdfDoc ? activePdfDoc.name : pick('Slide PDF (PiP)', 'PDF Slides (PiP)')}
        icon={<BookOpen size={13} />}
        accentColor="#F43F5E"
        initialWidth={560}
        initialHeight={640}
        initialPosition="center"
        dockIcon="right"
        zIndex={105}
        storageKey="pdf"
        opacity={pdfPipOpacity / 100}
        onDockBack={() => {
          setPdfPipOpen(false);
          setShowHomeScreen(false);
          setIpadRightTool('pdf');
        }}
        onClose={() => setPdfPipOpen(false)}
      >
        <Suspense fallback={null}>
          <PdfSlideViewerPane
            pdfDoc={activePdfDoc}
            isPip
            pipOpacity={pdfPipOpacity}
            onPipOpacityChange={handlePdfPipOpacityChange}
            onOpenDrivePicker={() => handleReturnToDriveFromPdf(true)}
            onOpenLocalPdf={handleOpenLocalPdf}
            onClose={() => setPdfPipOpen(false)}
          />
        </Suspense>
      </FloatingPipWindow>
    ) : null;

  const renderDiffModal = diffMounted ? (
    <Suspense fallback={null}>
      <DiffViewerModal
        open={diffOpen}
        initialMode={diffModalMode}
        files={liveFiles}
        activeFile={activeFile}
        snapshotsStore={snapshotsStore}
        aiProposal={aiDiffProposal}
        gitDiff={gitDiffPreview}
        monacoTheme={currentThemeObj.monacoTheme}
        fontSize={editorSettings.fontSize}
        onSaveSnapshot={handleSaveDiffSnapshot}
        onRestoreSnapshot={handleRestoreSnapshot}
        onDeleteSnapshot={handleDeleteSnapshot}
        onAcceptAiProposal={handleAcceptAiProposal}
        onClose={() => {
          setDiffOpen(false);
          setAiDiffProposal(null);
          setGitDiffPreview(null);
        }}
      />
    </Suspense>
  ) : null;

  const handleQuickSendFileToIsland = useCallback(
    (file: WorkspaceFile, slot: IslandDropSlot) => {
      void handleIslandDropToSlot(slot, {
        files: [],
        workspacePaths: [file.path]
      });
    },
    [handleIslandDropToSlot]
  );

  const renderBiometricLockOverlay = isBiometricLocked ? (
    <div
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 82%, transparent)',
        backdropFilter: 'blur(32px) saturate(160%)',
        WebkitBackdropFilter: 'blur(32px) saturate(160%)'
      }}
      className="fixed inset-0 z-[9999] flex flex-col items-center justify-center p-6 text-center select-none"
    >
      <div
        style={{
          backgroundColor: 'var(--bg-panel)',
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.36)'
        }}
        className="w-full max-w-[340px] rounded-[28px] px-6 py-7 flex flex-col items-center gap-4"
      >
        <div
          style={{
            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))',
            color: 'var(--accent-primary)'
          }}
          className="w-16 h-16 rounded-2xl flex items-center justify-center"
        >
          <Fingerprint size={32} />
        </div>
        <div className="space-y-1">
          <h2 className="text-[17px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Code With You
          </h2>
          <p className="text-[12.5px]" style={{ color: 'var(--text-secondary)' }}>
            {pick(
              `Ứng dụng đang được bảo vệ bằng ${biometricStatus?.label || 'Touch ID / Face ID'}`,
              `Locked with ${biometricStatus?.label || 'Touch ID / Face ID'}`
            )}
          </p>
        </div>

        {biometricUnlockError && (
          <div className="w-full px-3 py-2 rounded-xl bg-rose-500/12 text-rose-400 text-[11.5px] font-medium">
            {biometricUnlockError}
          </div>
        )}

        <button
          type="button"
          disabled={isAuthenticatingBiometric}
          onClick={() => void requestBiometricAppUnlock()}
          style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
          className="w-full h-11 rounded-2xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60"
        >
          <Fingerprint size={17} />
          <span>
            {isAuthenticatingBiometric
              ? pick('Đang xác thực...', 'Authenticating...')
              : pick(
                  `Mở khóa bằng ${biometricStatus?.label || 'Touch ID / Face ID'}`,
                  `Unlock with ${biometricStatus?.label || 'Touch ID / Face ID'}`
                )}
          </span>
        </button>
      </div>
    </div>
  ) : null;

  // Global native iOS Pomodoro Timer Sheet action listener (active on both iPhone & iPad)
  useEffect(() => {
    if (!isNativeIpadBridgeAvailable()) return;
    return subscribeNativeTimerActions((ev) => {
      if (ev.action === 'set-mode' && ev.mode) {
        focusTimerActions.selectMode(ev.mode);
      } else if (ev.action === 'set-minutes' && typeof ev.minutes === 'number') {
        focusTimerActions.applyMinutes(ev.minutes);
      } else if (ev.action === 'toggle-run') {
        focusTimerActions.toggleRun();
      } else if (ev.action === 'reset') {
        focusTimerActions.reset();
      } else if (ev.action === 'lap') {
        focusTimerActions.recordLap();
      } else if (ev.action === 'toggle-sound') {
        focusTimerActions.toggleSound();
      }
    });
  }, []);

  const paletteCommandsRef = useRef<PaletteCommand[]>(paletteCommands);
  paletteCommandsRef.current = paletteCommands;
  const nativeSpotlightInFlightRef = useRef(false);

  // Package 3: Native Hardware-Glass Spotlight Command Palette on iOS/iPadOS (React fallback on Web/PC)
  useEffect(() => {
    if (!commandPaletteOpen || !isNativeIpadBridgeAvailable() || nativeSpotlightInFlightRef.current) {
      return;
    }
    nativeSpotlightInFlightRef.current = true;
    const isDark = currentThemeObj.mode === 'dark';
    const langSymbolFor = (lang?: SupportedLanguage): { symbol: string; tintHex: string; badge: string } => {
      switch (lang) {
        case 'cpp':
        case 'c':
          return { symbol: 'chevron.left.forwardslash.chevron.right', tintHex: '#38BDF8', badge: lang.toUpperCase() };
        case 'python':
          return { symbol: 'terminal.fill', tintHex: '#FACC15', badge: 'PY' };
        case 'javascript':
        case 'typescript':
          return { symbol: 'bolt.fill', tintHex: '#F59E0B', badge: lang === 'typescript' ? 'TS' : 'JS' };
        case 'sql':
          return { symbol: 'cylinder.split.1x2.fill', tintHex: '#22D3EE', badge: 'SQL' };
        case 'html':
        case 'css':
          return { symbol: 'globe', tintHex: '#FB7185', badge: lang.toUpperCase() };
        case 'markdown':
          return { symbol: 'doc.richtext.fill', tintHex: '#A78BFA', badge: 'MD' };
        default:
          return { symbol: 'doc.text.fill', tintHex: '#94A3B8', badge: (lang || 'TXT').toUpperCase().slice(0, 4) };
      }
    };

    const cmds = paletteCommandsRef.current;
    void presentNativeSpotlight({
      isDark,
      isEnglish: isEn,
      accentHex: currentThemeObj.accentSwatch,
      files: files.map((f) => {
        const meta = langSymbolFor(f.language);
        const dirIdx = f.path.lastIndexOf('/');
        return {
          path: f.path,
          title: f.name,
          subtitle: dirIdx > 0 ? f.path.slice(0, dirIdx) : 'Workspace',
          badge: meta.badge,
          symbol: meta.symbol,
          tintHex: meta.tintHex
        };
      }),
      commands: cmds.map((c) => ({
        id: c.id,
        title: c.title,
        subtitle: c.subtitle || '',
        shortcut: c.shortcut || '',
        symbol:
          c.id.includes('run')
            ? 'play.fill'
            : c.id.includes('ai')
              ? 'sparkles'
              : c.id.includes('theme')
                ? 'paintpalette.fill'
                : c.id.includes('settings')
                  ? 'gearshape.fill'
                  : c.id.includes('search')
                    ? 'magnifyingglass'
                    : c.id.includes('home')
                      ? 'house.fill'
                      : 'bolt.fill',
        tintHex: currentThemeObj.accentSwatch
      }))
    }).then((res) => {
      nativeSpotlightInFlightRef.current = false;
      setCommandPaletteOpen(false);
      if (!res || res.kind === 'cancel') return;
      if (res.kind === 'file' && res.path) {
        const found = files.find((f) => f.path === res.path);
        if (found) {
          flushLiveContent();
          openFileInActivePane(found);
          setShowHomeScreen(false);
          setMobileTab('editor');
        }
      } else if (res.kind === 'command' && res.id) {
        const target = paletteCommandsRef.current.find((c) => c.id === res.id);
        target?.action();
      }
    });
  }, [commandPaletteOpen, currentThemeObj, files, flushLiveContent, isEn, openFileInActivePane]);

  const renderCommandPalette = (
    <>
      {commandPaletteOpen && !isNativeIpadBridgeAvailable() && (
        <Suspense fallback={null}>
          <CommandPalette
            open={commandPaletteOpen}
            onClose={() => setCommandPaletteOpen(false)}
            files={files}
            onSelectFile={(file) => {
              flushLiveContent();
              openFileInActivePane(file);
              setShowHomeScreen(false);
              setMobileTab('editor');
            }}
            commands={paletteCommands}
          />
        </Suspense>
      )}
      {stlCheatSheetOpen && (
        <Suspense fallback={null}>
          <CppStlCheatSheet
            open={stlCheatSheetOpen}
            onClose={() => setStlCheatSheetOpen(false)}
            onInsertCode={
              activeFile && activeFile.language !== 'asset' ? handleInsertAiCode : undefined
            }
          />
        </Suspense>
      )}
      {dsaArenaOpen && (
        <Suspense fallback={null}>
          <DsaArenaModal
            open={dsaArenaOpen}
            onClose={() => {
              setDsaArenaOpen(false);
              setArenaInitialProblemId(null);
            }}
            onStartProblem={handleStartArenaProblem}
            activeSeason={resolveActiveSeason(visualPrefs.seasonalTheme)}
            activeContest={activeContest}
            examLocked={contestExamLocked}
            initialProblemId={arenaInitialProblemId}
            onStartContest={handleStartContest}
            onResumeContest={() => {
              if (activeContest) {
                setShowHomeScreen(false);
                void handleSelectContestProblem(activeContest.activeIndex);
              }
            }}
          />
        </Suspense>
      )}
      {contestScorecard && (
        <Suspense fallback={null}>
          <ContestScorecardModal
            open={Boolean(contestScorecard)}
            session={contestScorecard}
            onClose={() => setContestScorecard(null)}
            onStartNewContest={() => {
              setContestScorecard(null);
              setArenaInitialProblemId(null);
              setDsaArenaOpen(true);
            }}
            onReviewProblem={(problemId) => {
              setContestScorecard(null);
              setArenaInitialProblemId(problemId);
              setDsaArenaOpen(true);
            }}
          />
        </Suspense>
      )}
      {renderBiometricLockOverlay}
    </>
  );

  /* ===================== UNIFIED TOP-LEVEL SCREEN RENDER (KEEPS OVERLAYS CONTINUOUS) ===================== */
  const activeScreenView = (() => {
  /* ===================== HOME / WELCOME SCREEN (IPAD & IPHONE) ===================== */
  if (showHomeScreen) {
    return (
      <>
        {renderWallpaperBackdrop}
        {showSplash && (
          <SplashScreen
            themeMode={currentThemeObj.mode}
            bgHex={currentThemeObj.canvasBg}
            accentColor={currentThemeObj.accentSwatch}
            activeSeason={resolveActiveSeason(visualPrefs.seasonalTheme)}
            onExitStart={() => {
              setSplashPhase('exiting');
            }}
            onFinish={() => {
              setShowSplash(false);
              setSplashPhase('done');
            }}
          />
        )}

        <HomeScreen
          breakpoint={breakpoint}
          tree={tree}
          files={files}
          workspaces={mode === 'local' ? undefined : workspaces}
          activeWorkspace={activeWorkspace}
          onSwitchWorkspace={handleSwitchWorkspace}
          onCreateWorkspace={handleCreateWorkspace}
          onRenameWorkspace={handleRenameWorkspace}
          onDeleteWorkspace={handleDeleteWorkspace}
          pinnedPaths={pinnedPaths}
          themeSwatch={currentThemeObj.accentSwatch}
          onTogglePin={handleTogglePin}
          onCycleTheme={cycleNextTheme}
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenProjects={() => {
            setShowHomeScreen(false);
            if (breakpoint === 'mobile') {
              setMobileTab(files.length > 0 ? 'editor' : 'files');
            } else {
              setSidebarView('explorer');
            }
          }}
          onOpenGitHub={handleOpenGitHubPanel}
          onOpenGoogleDrive={() => handleOpenGoogleDrive('backup')}
          onOpenDsaArena={() => setDsaArenaOpen(true)}
          dsaModeEnabled={dsaModeEnabled}
          githubPendingCount={githubPendingCount}
          onOpenFile={(file, originRect) => {
            flushLiveContent();
            if (heroNavTimerRef.current) {
              window.clearTimeout(heroNavTimerRef.current);
              heroNavTimerRef.current = null;
            }
            if (heroMorphEnabled && originRect) {
              const langAccent =
                file.language === 'cpp' || file.language === 'c'
                  ? '#38BDF8'
                  : file.language === 'java'
                    ? '#F97316'
                    : file.language === 'csharp'
                      ? '#8B5CF6'
                      : file.language === 'sql'
                        ? '#06B6D4'
                        : file.language === 'typescript'
                          ? '#38BDF8'
                          : file.language === 'python'
                            ? '#10B981'
                            : file.language === 'html'
                              ? '#F97316'
                              : file.language === 'css'
                                ? '#A855F7'
                                : file.language === 'javascript'
                                  ? '#EAB308'
                                  : undefined;
              lastHeroCardRef.current = { rect: originRect, accentTint: langAccent };
              setHeroMorph({
                id: Date.now() + Math.random(),
                direction: 'expand',
                originRect,
                fileName: file.name,
                accentTint: langAccent
              });
              // Let the card expand at 60/120fps first while Home is still up,
              // then mount Editor + Monaco cleanly behind the opaque cover at 230ms.
              heroNavTimerRef.current = window.setTimeout(() => {
                heroNavTimerRef.current = null;
                openFileInActivePane(file);
                setLivePreviewOpen(false);
                setShowHomeScreen(false);
                setMobileTab('editor');
              }, 230);
              return;
            }
            openFileInActivePane(file);
            setLivePreviewOpen(false);
            setShowHomeScreen(false);
            setMobileTab('editor');
          }}
          onRunActive={() => {
            setShowHomeScreen(false);
            setMobileTab('editor');
            if (activeFile) {
              window.setTimeout(() => {
                handleRun();
              }, 80);
            }
          }}
          onQuickStart={handleQuickStartFromHome}
          onCreateProject={handleCreateProjectFromHome}
          onRenameEntry={handleRenameEntry}
          onExportProjectZip={handleExportProjectZip}
          onImportCodeFiles={handleImportCodeFiles}
          onDeleteEntry={handleDeleteEntry}
          onExportBackup={handleExportBackup}
          onImportBackup={handleImportBackup}
          onReplaySplash={() => {
            setSplashPhase('active');
            setShowSplash(true);
          }}
          splashPhase={splashPhase}
          disablePopAnimation={heroMorphEnabled}
          activeSeason={resolveActiveSeason(visualPrefs.seasonalTheme)}
          performanceMode={Boolean(visualPrefs.performanceMode)}
          activeWallpaperPreset={visualPrefs.wallpaperPreset}
          onApplyWallpaperPreset={(preset) =>
            handleUpdateVisualPrefs({ wallpaperPreset: preset })
          }
        />

        {renderCommandPalette}

        {renderGoogleDrivePip}
        {renderPdfPip}

        {(mobileGdriveOpen || isDriveSyncingBg) && (
          <div
            onClick={() => setMobileGdriveOpen(false)}
            style={{
              paddingTop: 'max(28px, env(safe-area-inset-top))'
            }}
            className={
              mobileGdriveOpen
                ? 'fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end ios-backdrop-enter'
                : 'hidden'
            }
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: 'var(--bg-panel)',
                boxShadow: '0 -18px 48px -10px rgba(0, 0, 0, 0.55)'
              }}
              className="w-full h-[84dvh] max-h-[calc(100dvh-42px)] rounded-t-3xl overflow-hidden flex flex-col ios-sheet-enter"
            >
              <Suspense fallback={null}>
                <GoogleDrivePanel
                  {...googleDriveBaseProps}
                  isSheet
                  onClose={() => setMobileGdriveOpen(false)}
                />
              </Suspense>
            </div>
          </div>
        )}

        {settingsOpen && (
          <Suspense fallback={null}>
            <SettingsModal
              open={settingsOpen}
              onClose={() => setSettingsOpen(false)}
              mode={mode}
              onChangeMode={handleSwitchMode}
              editorSettings={editorSettings}
              onUpdateEditor={setEditorSettings}
              compilerSettings={compilerSettings}
              onUpdateCompiler={handleUpdateCompiler}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              uiTheme={uiTheme}
              onChangeUiTheme={handleChangeUiTheme}
              uiDensity={uiDensity}
              onChangeUiDensity={setUiDensity}
              typingSound={typingSound}
              onChangeTypingSound={setTypingSound}
              hapticsEnabled={hapticsEnabled}
              onChangeHapticsEnabled={handleChangeHapticsEnabled}
              onSyncDeviceFiles={handleSyncDeviceFiles}
              isSyncingFiles={isSyncingFiles}
              linkedIosFolder={linkedIosFolder}
              onPickIosFolder={handlePickIosFolder}
              onPushIosFolder={handlePushIosFolder}
              onPullIosFolder={handlePullIosFolder}
              onUnlinkIosFolder={handleUnlinkIosFolder}
              spotlightIndexedCount={spotlightIndexedCount}
              onReindexSpotlight={() => void syncSpotlightIndexNow(true)}
              onPreloadOfflineCpp={handlePreloadOfflineCpp}
              offlineCppState={offlineCppState}
              offlineCppPercent={offlineCppPercent}
              visualPrefs={visualPrefs}
              onUpdateVisualPrefs={handleUpdateVisualPrefs}
              aiSettings={aiSettings}
              onUpdateAiSettings={handleUpdateAiSettings}
              githubSettings={githubSettings}
              onOpenGitHubPanel={handleOpenGitHubPanel}
              onOpenGoogleDrive={handleOpenGoogleDrive}
              hdWallpaperUrl={hdWallpaperUrl}
            />
          </Suspense>
        )}
      </>
    );
  }

  /* ===================== MOBILE VIEW ===================== */
  if (breakpoint === 'mobile') {
    return (
      <>
        {renderWallpaperBackdrop}
        <div
          onTouchStart={handleEdgeTouchStart}
          onTouchEnd={handleEdgeTouchEnd}
          style={{ backgroundColor: 'var(--bg-canvas)' }}
          className={`glass-canvas ${
            isNativeMotionAvailable() || heroMorphEnabled ? '' : 'ios-view-push'
          } w-full h-full flex flex-col overflow-hidden theme-scope relative z-10`}
        >
        <header
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderBottom: '1px solid var(--border-subtle)',
            paddingTop: 'env(safe-area-inset-top)',
            paddingLeft: 'max(12px, env(safe-area-inset-left))',
            paddingRight: 'max(12px, env(safe-area-inset-right))'
          }}
          className="glass-surface w-full shrink-0 relative z-20"
        >
          <SeasonalHeaderGarland season={resolveActiveSeason(visualPrefs.seasonalTheme)} />
          <div className="h-14 flex items-center justify-between gap-2 relative z-10">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => {
                if (heroNavTimerRef.current) {
                  window.clearTimeout(heroNavTimerRef.current);
                  heroNavTimerRef.current = null;
                }
                if (heroMorphEnabled && activeFile) {
                  const vw = window.innerWidth;
                  const vh = window.innerHeight;
                  const saved = lastHeroCardRef.current;
                  setHeroMorph({
                    id: Date.now() + Math.random(),
                    direction: 'collapse',
                    originRect: saved?.rect || {
                      left: Math.round(Math.max(16, vw * 0.08)),
                      top: Math.round(Math.max(120, vh * 0.34)),
                      width: Math.round(vw * 0.44),
                      height: 168
                    },
                    fileName: activeFile.name,
                    accentTint: saved?.accentTint
                  });
                  heroNavTimerRef.current = window.setTimeout(() => {
                    heroNavTimerRef.current = null;
                    setShowHomeScreen(true);
                  }, 24);
                  return;
                }
                setShowHomeScreen(true);
              }}
              style={{ color: 'var(--text-primary)' }}
              className="w-9 h-9 rounded-xl hover:bg-[var(--bg-elevated)] flex items-center justify-center shrink-0 btn-lift"
              title="Về Trang chủ"
            >
              <Home size={18} />
            </button>
            {activeFile && <FileTypeIcon fileName={activeFile.name} size={17} className="shrink-0" />}
            <span className="text-sm font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              {activeFile?.name || 'Code With You'}
            </span>
            {activeFile?.dirty && (
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 shrink-0" />
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isRunning ? (
              <button
                type="button"
                onClick={handleKill}
                className="h-9 px-3.5 rounded-xl bg-rose-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 btn-lift"
              >
                <Square size={11} fill="currentColor" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleRun}
                className="h-9 px-3.5 rounded-xl run-btn font-bold text-xs flex items-center justify-center gap-1.5 btn-lift"
              >
                <Play size={12} fill="currentColor" />
                <span>{isWebLanguage(activeFile?.language) ? 'Live' : 'Run'}</span>
              </button>
            )}

            {aiSettings.showDockButton && (
              <button
                type="button"
                onClick={() => {
                  if (contestExamLocked) {
                    hapticWarning();
                    showToast(
                      pick('Đang trong giờ thi — Trợ lý AI tạm khóa tới khi nộp bài!', 'Contest active — AI is locked until you submit!'),
                      'info'
                    );
                    return;
                  }
                  hapticSelection();
                  setMobileMoreOpen(false);
                  setMobileAiOpen(true);
                }}
                style={{
                  backgroundColor: 'var(--bg-active)',
                  color: 'var(--accent-primary)'
                }}
                className="w-9 h-9 flex items-center justify-center rounded-xl btn-lift"
                title="Trợ lý AI Gemini 4"
              >
                <Sparkles size={16} />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                hapticSelection();
                setMobileMoreOpen(false);
                setMobileAiOpen(false);
                setMobileGitHubOpen(true);
              }}
              style={{
                backgroundColor: githubSettings.token.trim()
                  ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))'
                  : 'var(--bg-elevated)',
                color: githubSettings.token.trim() ? 'var(--accent-primary)' : 'var(--text-primary)'
              }}
              className="relative w-9 h-9 flex items-center justify-center rounded-xl btn-lift"
              title="GitHub Source Control"
            >
              <GitHubLogo size={16} />
              {githubPendingCount > 0 && (
                <span
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: '#FFFFFF',
                    boxShadow: '0 2px 6px -1px var(--accent-glow)'
                  }}
                  className="pointer-events-none absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full text-[9px] font-bold leading-none flex items-center justify-center tabular-nums"
                >
                  {githubPendingCount > 99 ? '99+' : githubPendingCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isNativeIpadBridgeAvailable()) {
                  const actions = [
                    { id: 'spotlight', title: pick('Tìm nhanh Spotlight (⌘P)', 'Spotlight Search (⌘P)') },
                    { id: 'timer', title: pick('Đồng hồ Tập trung (Pomodoro)', 'Focus Timer (Pomodoro)') },
                    { id: 'theme', title: pick(`Studio Giao diện · ${currentThemeObj.name}`, `Theme Studio · ${currentThemeObj.name}`) },
                    { id: 'format', title: pick('Định dạng mã nguồn (Format)', 'Format Document') },
                    ...(activeFile
                      ? [
                          { id: 'island-shelf', title: pick(`Ghim "${activeFile.name}" vào Kệ tạm`, `Pin "${activeFile.name}" to Shelf`) },
                          { id: 'island-drive', title: pick(`Đẩy "${activeFile.name}" lên Google Drive`, `Upload "${activeFile.name}" to Drive`) },
                          { id: 'island-ai', title: pick(`Hỏi Trợ lý AI về "${activeFile.name}"`, `Ask AI about "${activeFile.name}"`) }
                        ]
                      : []),
                    {
                      id: 'line-numbers',
                      title:
                        editorSettings.lineNumbers === 'on'
                          ? pick('Ẩn số dòng (Line Numbers)', 'Hide Line Numbers')
                          : pick('Hiện số dòng (Line Numbers)', 'Show Line Numbers')
                    }
                  ];
                  void presentNativeActionSheet({
                    title: pick('Tiện ích nhanh', 'Quick Tools'),
                    cancelTitle: pick('Hủy', 'Cancel'),
                    actions
                  }).then((res) => {
                    if (!res || res.cancelled || !res.actionId) return;
                    if (res.actionId === 'spotlight') {
                      setCommandPaletteOpen(true);
                    } else if (res.actionId === 'timer') {
                      const t = focusTimerActions.getState();
                      void presentNativeTimerSheet({
                        mode: t.mode,
                        targetMinutes: t.targetMinutes,
                        seconds: t.seconds,
                        running: t.running,
                        finished: t.finished,
                        soundEnabled: t.soundEnabled,
                        isDark: currentThemeObj.mode === 'dark',
                        isEnglish: isEn,
                        accentHex: currentThemeObj.accentSwatch
                      });
                    } else if (res.actionId === 'theme') {
                      void presentNativeThemeSheet({
                        activeThemeId: uiTheme,
                        uiDensity,
                        isFocusMode,
                        isDark: currentThemeObj.mode === 'dark',
                        isEnglish: isEn,
                        themes: UI_THEMES.map((th) => ({
                          id: th.id,
                          name: th.name,
                          mode: th.mode,
                          bgSwatch: th.canvasBg,
                          panelSwatch: th.bgSwatch,
                          accentSwatch: th.accentSwatch
                        }))
                      }).then((pickRes) => {
                        if (!pickRes || pickRes.action === 'cancel') return;
                        if (pickRes.action === 'theme' && pickRes.themeId) {
                          handleChangeUiTheme(pickRes.themeId as UiThemeId);
                        } else if (pickRes.action === 'density' && pickRes.density) {
                          setUiDensity(pickRes.density);
                        } else if (pickRes.action === 'zen') {
                          toggleFocusMode();
                        } else if (pickRes.action === 'settings') {
                          setMobileTab('settings');
                        }
                      });
                    } else if (res.actionId === 'format') {
                      handleFormat();
                    } else if (res.actionId === 'island-shelf' && activeFile) {
                      handleQuickSendFileToIsland(activeFile, 'shelf');
                    } else if (res.actionId === 'island-drive' && activeFile) {
                      handleQuickSendFileToIsland(activeFile, 'drive');
                    } else if (res.actionId === 'island-ai' && activeFile) {
                      handleQuickSendFileToIsland(activeFile, 'ai');
                    } else if (res.actionId === 'line-numbers') {
                      setEditorSettings((s) => ({
                        ...s,
                        lineNumbers: s.lineNumbers === 'on' ? 'off' : 'on'
                      }));
                    }
                  });
                  return;
                }
                setMobileMoreOpen((v) => !v);
              }}
              style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
              className="w-9 h-9 flex items-center justify-center rounded-xl btn-lift"
              title={pick('Tùy chọn khác', 'More options')}
            >
              <MoreHorizontal size={17} />
            </button>
          </div>
          </div>
        </header>

        {mobileMoreOpen && (
          <div className="mx-2.5 mt-2 ide-card p-3 flex flex-col gap-2.5 text-xs ios-popover-enter relative z-30">
            <div className="flex items-center justify-between gap-2">
              <HeaderTimer align="left" />
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  setCommandPaletteOpen(true);
                }}
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                className="h-9 px-3 rounded-xl font-semibold flex items-center gap-1.5 btn-lift"
              >
                <Command size={14} className="text-sky-400" />
                <span>Tìm nhanh</span>
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  handleFormat();
                  setMobileMoreOpen(false);
                }}
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                className="py-2 px-2 rounded-xl btn-lift font-medium flex items-center justify-center gap-1"
              >
                <Wand2 size={12} className="text-sky-400" />
                <span>Format</span>
              </button>
              <button
                type="button"
                onClick={cycleNextTheme}
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                className="py-2 px-2 rounded-xl btn-lift font-medium flex items-center justify-center gap-1"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: currentThemeObj.accentSwatch }}
                />
                <span className="truncate">Theme</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditorSettings((s) => ({ ...s, lineNumbers: s.lineNumbers === 'on' ? 'off' : 'on' }));
                  setMobileMoreOpen(false);
                }}
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                className="py-2 px-2 rounded-xl btn-lift font-medium"
              >
                Dòng: {editorSettings.lineNumbers === 'on' ? 'Bật' : 'Tắt'}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => handleOpenGoogleDrive('backup')}
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                className="py-2 px-2.5 rounded-xl btn-lift font-semibold flex items-center justify-center gap-1.5"
              >
                <GoogleDriveLogo size={13} />
                <span>Google Drive</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileMoreOpen(false);
                  if (activePdfDoc) setMobilePdfOpen(true);
                  else handleOpenGoogleDrive('pdfs');
                }}
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                className="py-2 px-2.5 rounded-xl btn-lift font-semibold flex items-center justify-center gap-1.5"
              >
                <BookOpen size={13} className="text-rose-400" />
                <span>Slide PDF</span>
              </button>
            </div>
          </div>
        )}

        <div
          style={{
            paddingLeft: 'max(8px, env(safe-area-inset-left))',
            paddingRight: 'max(8px, env(safe-area-inset-right))',
            paddingBottom: isKeyboardOpen
              ? 'max(8px, env(safe-area-inset-bottom))'
              : 'calc(78px + max(10px, calc(env(safe-area-inset-bottom) - 10px)))'
          }}
          className="flex-1 min-h-0 flex flex-col pt-2 relative"
        >
          <div
            className={`flex-1 min-h-0 flex flex-col ide-card overflow-hidden ${
              mobileTab === 'editor' ? 'flex tab-content-enter' : 'hidden'
            }`}
          >
            {dsaModeEnabled && activeContest && activeContest.finishedAt === null && (
              <ContestHudBar
                session={activeContest}
                remainingSec={contestRemainingSec}
                activeFilePath={activeFile?.path}
                onSelectProblem={(idx) => void handleSelectContestProblem(idx)}
                onFinishContest={() => handleFinishContest(false)}
                compact
              />
            )}
            {livePreviewOpen ? (
              <Suspense fallback={null}>
                <WebPreviewPane
                  files={liveFiles}
                  activeFile={primaryFile}
                  selectedHtmlPath={previewHtmlPath}
                  revision={liveRevision}
                  onSelectHtmlPath={setPreviewHtmlPath}
                  onImportAssets={handleImportAssets}
                  onConsoleMessage={handlePreviewConsole}
                  onExportSuccess={(name) => showToast(`Đã xuất tệp ${name} độc lập`, 'success')}
                  onClose={() => setLivePreviewOpen(false)}
                />
              </Suspense>
            ) : markdownPreviewOpen && primaryFile?.language === 'markdown' ? (
              <Suspense fallback={null}>
                <MarkdownPreviewPane
                  file={liveFiles.find((f) => f.path === primaryFile.path) || primaryFile}
                  files={liveFiles}
                  onClose={() => setMarkdownPreviewOpen(false)}
                />
              </Suspense>
            ) : (
              <>
                <Suspense
                  fallback={
                    <div
                      className="flex-1 min-h-0 flex items-center justify-center text-xs opacity-55"
                      style={{ backgroundColor: 'var(--bg-editor)', color: 'var(--text-secondary)' }}
                    >
                      {pick('Đang nạp trình soạn thảo...', 'Loading editor...')}
                    </div>
                  }
                >
                  <CodeEditor
                    file={primaryFile}
                    settings={editorSettings}
                    breakpoint="mobile"
                    editorRef={primaryEditorRef}
                    initialCursor={primaryFile ? cursorByPathRef.current[primaryFile.path] || null : null}
                    typingSound={typingSound}
                    onChange={(val) => handleCodeChange(primaryFile, val)}
                    onSave={() => saveFile(primaryFile || undefined, undefined, true)}
                    onRun={handleRun}
                    onCursorChange={(line, column) => {
                      cursorPosActions.set(line, column);
                      if (primaryFile) cursorByPathRef.current[primaryFile.path] = { line, column };
                    }}
                    onSelectionChange={setEditorSelection}
                    onQuickCreateTemplate={handleCreateTemplateFile}
                    onQuickCreateWebProject={handleCreateWebStarterProject}
                  />
                </Suspense>
                {!isNativeIpadBridgeAvailable() && (
                  <MobileCodingToolbar
                    language={mobileToolbarLang}
                    onInsertToken={handleInsertToken}
                    onUndo={handleEditorUndo}
                    onRedo={handleEditorRedo}
                    onMoveCursor={handleMoveCursor}
                  />
                )}
              </>
            )}
          </div>

          {mobileTab === 'files' && (
            <div className="flex-1 min-h-0 ide-card overflow-hidden tab-content-enter explorer-clean">
              <ExplorerSidebar
                tree={tree}
                files={files}
                activeFile={primaryFile}
                onSelectFile={(f) => {
                  flushLiveContent();
                  setPrimaryPath(f.path);
                  setLivePreviewOpen(false);
                  setMobileTab('editor');
                }}
                onCreateFile={handleCreateFile}
                onCreateFolder={handleCreateFolder}
                onRenameEntry={handleRenameEntry}
                onImportCodeFiles={handleImportCodeFiles}
                onDeleteEntry={handleDeleteEntry}
                onRefresh={() => loadWorkspaceForMode(mode)}
                onQuickSendFileToIsland={handleQuickSendFileToIsland}
              />
            </div>
          )}

          {mobileTab === 'terminal' && (
            <div
              className="flex-1 min-h-0 flex flex-col justify-end rounded-2xl overflow-hidden ios-backdrop-enter"
              onClick={() => setMobileTab('editor')}
            >
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  transform: sheetDragY > 0 ? `translate3d(0, ${sheetDragY}px, 0)` : undefined,
                  animation: sheetDragY > 0 || sheetDragStartRef.current !== null ? 'none' : undefined,
                  transition: sheetDragStartRef.current === null ? 'transform 0.3s var(--ease-ios-spring)' : 'none'
                }}
                className="ide-card overflow-hidden ios-sheet-enter"
              >
                <div
                  onPointerDown={handleTerminalSheetDragStart}
                  onPointerMove={handleTerminalSheetDragMove}
                  onPointerUp={() => handleTerminalSheetDragEnd(() => setMobileTab('editor'))}
                  onPointerCancel={() => handleTerminalSheetDragEnd(() => setMobileTab('editor'))}
                  className="pt-2.5 pb-1.5 flex justify-center shrink-0 touch-none cursor-grab active:cursor-grabbing"
                  title="Vuốt xuống để đóng"
                >
                  <span className="w-10 h-1 rounded-full opacity-40" style={{ backgroundColor: 'var(--text-secondary)' }} />
                </div>
                {isActiveFileSql ? (
                  <Suspense fallback={null}>
                    <SqlStudioPane
                      {...sqlStudioBaseProps}
                      onClose={() => setMobileTab('editor')}
                      isSheet
                    />
                  </Suspense>
                ) : (
                  <BottomPanel
                    mode={mode}
                    logs={logs}
                    diagnostics={allDiagnostics}
                    isRunning={isRunning}
                    stdinPreset={stdinPreset}
                    autoEof={autoEof}
                    testCases={activeTestCases}
                    testResults={activeTestResults}
                    isRunningTests={isRunningTests}
                    onChangeTestCases={handleChangeActiveTestCases}
                    onRunAllTests={handleRunAllTests}
                    onRunSingleTest={handleRunSingleTest}
                    onChangeStdinPreset={setStdinPreset}
                    onChangeAutoEof={setAutoEof}
                    onRunWithInput={handleRun}
                    onSendStdin={handleSendStdin}
                    onSendEof={handleSendEof}
                    isWaitingForInput={isWaitingForInput}
                    hideVirtualKeyboard={Boolean(editorSettings.hardwareKeyboardMode)}
                    onKill={handleKill}
                    onClear={() => {
                      setLogs([]);
                      setSqlResult(null);
                    }}
                    onJumpToDiagnostic={(d) => {
                      const found = files.find((f) => f.uri === d.uri);
                      if (found) {
                        flushLiveContent();
                        setPrimaryPath(found.path);
                      }
                      setMobileTab('editor');
                      setTimeout(() => {
                        primaryEditorRef.current?.revealLineInCenter(d.line);
                        primaryEditorRef.current?.setPosition({ lineNumber: d.line, column: d.column });
                      }, 50);
                    }}
                    onClose={() => setMobileTab('editor')}
                    onAskAiError={aiSettings.showDockButton ? handleAskAiAboutError : undefined}
                    isCppOrC={isActiveFileCppOrC}
                    debugLocal={Boolean(compilerSettings.debugLocal)}
                    onToggleDebugLocal={handleToggleDebugLocal}
                    sanitizer={Boolean(compilerSettings.sanitizer)}
                    onToggleSanitizer={handleToggleSanitizer}
                    timeLimitMs={compilerSettings.timeLimitMs || 2000}
                    onChangeTimeLimitMs={handleChangeTimeLimitMs}
                    onOpenStlCheatSheet={dsaModeEnabled ? () => setStlCheatSheetOpen(true) : undefined}
                    onAskAiEdgeTests={
                      aiSettings.showDockButton ? () => handleTriggerAiCoachAction('edge-tests') : undefined
                    }
                    onExplainFailedTest={aiSettings.showDockButton ? handleExplainFailedTest : undefined}
                    isSheet
                  />
                )}
              </div>
            </div>
          )}
        </div>

        {/* MOBILE iOS SHEET CHO TRỢ LÝ AI GEMINI 4 (Giữ sống nền khi AI đang suy nghĩ) */}
        {(mobileAiOpen || isAiRunningBg) && (
          <div
            onClick={() => setMobileAiOpen(false)}
            style={{
              paddingTop: 'max(28px, env(safe-area-inset-top))'
            }}
            className={
              mobileAiOpen
                ? 'fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end ios-backdrop-enter'
                : 'hidden'
            }
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: 'var(--bg-panel)',
                boxShadow: '0 -18px 48px -10px rgba(0, 0, 0, 0.55)'
              }}
              className="w-full h-[84dvh] max-h-[calc(100dvh-42px)] rounded-t-3xl overflow-hidden flex flex-col ios-sheet-enter"
            >
              <Suspense fallback={null}>
                <AiAssistantPane
                  activeFile={activeFile}
                  activeCode={
                    activeFile ? (liveContentMapRef.current[activeFile.path] ?? activeFile.content) : ''
                  }
                  codeSelection={editorSelection}
                  projectKey={activeFile?.path || 'workspace'}
                  logs={logs}
                  diagnostics={allDiagnostics}
                  testCases={activeTestCases}
                  testResults={activeTestResults}
                  workspaceFiles={liveFiles}
                  activeSeason={resolveActiveSeason(visualPrefs.seasonalTheme)}
                  settings={aiSettings}
                  onUpdateSettings={handleUpdateAiSettings}
                  onApplyCodeToFile={handleApplyAiCode}
                  onPreviewAiDiff={handlePreviewAiDiff}
                  onInsertCodeAtCursor={handleInsertAiCode}
                  onOpenDiffViewer={() => {
                    setMobileAiOpen(false);
                    setDiffModalMode('snapshots');
                    setDiffOpen(true);
                  }}
                  onClose={() => setMobileAiOpen(false)}
                  autoPrompt={aiAutoPrompt}
                  onConsumeAutoPrompt={(id) =>
                    setAiAutoPrompt((cur) => (cur?.id === id ? null : cur))
                  }
                  onImportAiTests={handleImportAiTests}
                  onEvaluateCandidateCode={isActiveFileCppOrC ? handleEvaluateCandidateCode : undefined}
                  onApplyVerifiedFix={handleApplyVerifiedFix}
                  isSheet
                />
              </Suspense>
            </div>
          </div>
        )}

        {(mobileGitHubOpen || isGitHubSyncingBg) && (
          <div
            onClick={() => setMobileGitHubOpen(false)}
            style={{
              paddingTop: 'max(28px, env(safe-area-inset-top))'
            }}
            className={
              mobileGitHubOpen
                ? 'fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end ios-backdrop-enter'
                : 'hidden'
            }
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: 'var(--bg-panel)',
                boxShadow: '0 -18px 48px -10px rgba(0, 0, 0, 0.55)'
              }}
              className="w-full h-[84dvh] max-h-[calc(100dvh-42px)] rounded-t-3xl overflow-hidden flex flex-col ios-sheet-enter"
            >
              <Suspense fallback={null}>
                <GitHubPanel
                  files={liveFiles}
                  tree={tree}
                  settings={githubSettings}
                  aiSettings={aiSettings}
                  onUpdateSettings={handleUpdateGitHubSettings}
                  onPullApply={handlePullFromGitHub}
                  onPreviewGitDiff={handlePreviewGitDiff}
                  onNotify={showToast}
                  onClose={() => setMobileGitHubOpen(false)}
                  isSheet
                />
              </Suspense>
            </div>
          </div>
        )}

        {(mobileGdriveOpen || isDriveSyncingBg) && (
          <div
            onClick={() => setMobileGdriveOpen(false)}
            style={{
              paddingTop: 'max(28px, env(safe-area-inset-top))'
            }}
            className={
              mobileGdriveOpen
                ? 'fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end ios-backdrop-enter'
                : 'hidden'
            }
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: 'var(--bg-panel)',
                boxShadow: '0 -18px 48px -10px rgba(0, 0, 0, 0.55)'
              }}
              className="w-full h-[84dvh] max-h-[calc(100dvh-42px)] rounded-t-3xl overflow-hidden flex flex-col ios-sheet-enter"
            >
              <Suspense fallback={null}>
                <GoogleDrivePanel
                  {...googleDriveBaseProps}
                  isSheet
                  onClose={() => setMobileGdriveOpen(false)}
                />
              </Suspense>
            </div>
          </div>
        )}

        {mobilePdfOpen && (
          <div
            onClick={() => setMobilePdfOpen(false)}
            style={{
              paddingTop: 'max(28px, env(safe-area-inset-top))'
            }}
            className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end ios-backdrop-enter"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: 'var(--bg-panel)',
                boxShadow: '0 -18px 48px -10px rgba(0, 0, 0, 0.55)'
              }}
              className="w-full h-[86dvh] max-h-[calc(100dvh-38px)] rounded-t-3xl overflow-hidden flex flex-col ios-sheet-enter"
            >
              <Suspense fallback={null}>
                <PdfSlideViewerPane
                  pdfDoc={activePdfDoc}
                  onOpenDrivePicker={() => handleReturnToDriveFromPdf(false)}
                  onOpenLocalPdf={handleOpenLocalPdf}
                  onClose={() => setMobilePdfOpen(false)}
                  isSheet
                />
              </Suspense>
            </div>
          </div>
        )}

        {mobileTab === 'settings' && (
          <Suspense fallback={null}>
            <SettingsModal
              open={mobileTab === 'settings'}
              onClose={() => setMobileTab('editor')}
              mode={mode}
              onChangeMode={handleSwitchMode}
              editorSettings={editorSettings}
              onUpdateEditor={setEditorSettings}
              compilerSettings={compilerSettings}
              onUpdateCompiler={handleUpdateCompiler}
              onExportBackup={handleExportBackup}
              onImportBackup={handleImportBackup}
              uiTheme={uiTheme}
              onChangeUiTheme={handleChangeUiTheme}
              uiDensity={uiDensity}
              onChangeUiDensity={setUiDensity}
              typingSound={typingSound}
              onChangeTypingSound={setTypingSound}
              hapticsEnabled={hapticsEnabled}
              onChangeHapticsEnabled={handleChangeHapticsEnabled}
              onSyncDeviceFiles={handleSyncDeviceFiles}
              isSyncingFiles={isSyncingFiles}
              linkedIosFolder={linkedIosFolder}
              onPickIosFolder={handlePickIosFolder}
              onPushIosFolder={handlePushIosFolder}
              onPullIosFolder={handlePullIosFolder}
              onUnlinkIosFolder={handleUnlinkIosFolder}
              spotlightIndexedCount={spotlightIndexedCount}
              onReindexSpotlight={() => void syncSpotlightIndexNow(true)}
              onPreloadOfflineCpp={handlePreloadOfflineCpp}
              offlineCppState={offlineCppState}
              offlineCppPercent={offlineCppPercent}
              visualPrefs={visualPrefs}
              onUpdateVisualPrefs={handleUpdateVisualPrefs}
              aiSettings={aiSettings}
              onUpdateAiSettings={handleUpdateAiSettings}
              githubSettings={githubSettings}
              onOpenGitHubPanel={handleOpenGitHubPanel}
              onOpenGoogleDrive={handleOpenGoogleDrive}
              hdWallpaperUrl={hdWallpaperUrl}
              onInsertSnippet={activeFile && activeFile.language !== 'asset' ? handleInsertAiCode : undefined}
            />
          </Suspense>
        )}

        {renderDiffModal}

        {renderCommandPalette}

        {!isKeyboardOpen && (
          <MobileNav
            activeTab={mobileTab}
            onSelectTab={(t) => setMobileTab(t)}
            onGoHome={() => setShowHomeScreen(true)}
            problemCount={allDiagnostics.length}
          />
        )}
        </div>
      </>
    );
  }

  /* ===================== DESKTOP & IPAD TABLET VIEW ===================== */
  const splitDirection =
    splitLayoutOverride === 'vertical'
      ? 'flex-col'
      : splitLayoutOverride === 'horizontal'
        ? 'flex-row'
        : breakpoint === 'tablet' && width < height
          ? 'flex-col'
          : 'flex-row';
  const splitIsVertical = splitDirection === 'flex-col';
  const outerGapClass = zenMode
    ? 'p-4 sm:p-8 gap-0'
    : uiDensity === 'compact'
      ? 'gap-1.5'
      : 'gap-2.5';
  const showRightConsoleDock =
    !consolePipOpen && bottomOpen && consoleDock === 'right' && (breakpoint === 'desktop' || width >= 900);
  const showRightPanel = !zenMode && (ipadRightTool !== null || showRightConsoleDock);
  const projectKey = activeFile?.path || 'workspace';

  return (
    <>
      {renderWallpaperBackdrop}
      <div
        onTouchStart={handleEdgeTouchStart}
        onTouchEnd={handleEdgeTouchEnd}
        onDragEnter={handleWorkspaceDragEnter}
        onDragOver={handleWorkspaceDragOver}
        onDragLeave={handleWorkspaceDragLeave}
        onDrop={handleWorkspaceDrop}
        style={{
          backgroundColor: 'var(--bg-canvas)',
          color: 'var(--text-primary)',
          paddingTop: zenMode ? undefined : 'max(6px, env(safe-area-inset-top))',
          paddingRight: zenMode
            ? undefined
            : uiDensity === 'compact'
              ? 'max(8px, env(safe-area-inset-right))'
              : 'max(12px, env(safe-area-inset-right))',
          paddingBottom: zenMode ? undefined : 'max(6px, calc(env(safe-area-inset-bottom) - 6px))',
          paddingLeft: zenMode
            ? undefined
            : uiDensity === 'compact'
              ? 'max(8px, env(safe-area-inset-left))'
              : 'max(12px, env(safe-area-inset-left))'
        }}
        className={`glass-canvas ${
          isNativeMotionAvailable() || heroMorphEnabled ? '' : 'ios-view-push'
        } w-full h-full flex flex-col ${outerGapClass} overflow-hidden select-none relative z-10`}
      >

      {/* AMBIENT MESH ORBS IN CINEMA ZEN MODE */}
      {zenMode && (
        <div aria-hidden="true" className="fixed inset-0 pointer-events-none overflow-hidden z-0">
          <div
            className="zen-orb-a absolute -top-24 -left-24 w-96 h-96 rounded-full blur-3xl opacity-20"
            style={{ background: 'radial-gradient(circle, var(--accent-primary) 0%, transparent 70%)' }}
          />
          <div
            className="zen-orb-b absolute -bottom-24 -right-24 w-96 h-96 rounded-full blur-3xl opacity-20"
            style={{ background: 'radial-gradient(circle, #10B981 0%, transparent 70%)' }}
          />
        </div>
      )}

      {/* FLOATING GLASS EXIT PILL IN ZEN MODE (hidden when Dynamic Island Live handles Zen) */}
      {zenMode && !dynamicIslandEnabled && (
        <div className="fixed top-3 right-4 z-40 flex items-center gap-1.5 ios-popover-enter">
          <button
            type="button"
            onClick={handleRun}
            className="h-8 px-3 rounded-full run-btn text-xs font-bold flex items-center gap-1.5 shadow-lg btn-lift"
          >
            <Play size={11} fill="currentColor" />
            <span>{isWebLanguage(activeFile?.language) ? 'Go Live' : 'Run'}</span>
          </button>
          <button
            type="button"
            onClick={toggleFocusMode}
            style={{
              backgroundColor: 'var(--bg-panel)',
              color: 'var(--text-primary)',
              border: '1px solid var(--border-subtle)'
            }}
            className="h-8 px-3 rounded-full backdrop-blur-xl text-xs font-semibold flex items-center gap-1.5 shadow-lg btn-lift"
            title={pick('Thoát Zen Mode (Esc)', 'Exit Zen Mode (Esc)')}
          >
            <Minimize2 size={13} style={{ color: 'var(--accent-primary)' }} />
            <span>{pick('Thoát Zen', 'Exit Zen')}</span>
          </button>
        </div>
      )}

      {/* FRAMELESS LIQUID-GLASS TOP CHROME HEADER (GIỐNG ẢNH MẪU) */}
      {!zenMode && (() => {
        const activeSeason = resolveActiveSeason(visualPrefs.seasonalTheme);
        return (
      <header className="vscode-header h-11 px-1 flex items-center justify-between gap-3 shrink-0 relative z-30">
        {/* Subtle Seasonal Garland along top chrome edge */}
        <SeasonalHeaderGarland season={activeSeason} />

        {/* Left: Frameless macOS Red Close Button aligned over Left Pill + separate Split View button */}
        <div className="flex items-center gap-1.5 shrink-0 relative z-10">
          <button
            type="button"
            onClick={() => {
              hapticLight();
              if (heroNavTimerRef.current) {
                window.clearTimeout(heroNavTimerRef.current);
                heroNavTimerRef.current = null;
              }
              if (heroMorphEnabled && activeFile) {
                const vw = window.innerWidth;
                const vh = window.innerHeight;
                const saved = lastHeroCardRef.current;
                setHeroMorph({
                  id: Date.now() + Math.random(),
                  direction: 'collapse',
                  originRect: saved?.rect || {
                    left: Math.round(Math.max(24, vw * 0.12)),
                    top: Math.round(Math.max(120, vh * 0.34)),
                    width: 260,
                    height: 196
                  },
                  fileName: activeFile.name,
                  accentTint: saved?.accentTint
                });
                heroNavTimerRef.current = window.setTimeout(() => {
                  heroNavTimerRef.current = null;
                  setShowHomeScreen(true);
                }, 24);
                return;
              }
              setShowHomeScreen(true);
            }}
            className="group w-11 h-9 rounded-full hover:bg-[var(--bg-panel)] flex items-center justify-center active:scale-90 transition-colors"
            title={pick('Đóng về Trang chủ (Home)', 'Close to Home')}
            aria-label={pick('Đóng về Trang chủ (Home)', 'Close to Home')}
          >
            <span
              style={{
                background: 'radial-gradient(circle at 35% 30%, #FF7E75 0%, #FF5F57 58%, #E0443E 100%)',
                boxShadow:
                  'inset 0 0.75px 0.75px rgba(255, 255, 255, 0.45), 0 0 0 0.5px rgba(178, 34, 24, 0.42), 0 2px 6px -1px rgba(255, 95, 87, 0.45)'
              }}
              className="w-[15px] h-[15px] rounded-full flex items-center justify-center transition-all duration-200 group-hover:scale-110 group-hover:brightness-105 group-active:brightness-90"
            >
              <svg
                viewBox="0 0 10 10"
                width="8.5"
                height="8.5"
                aria-hidden="true"
                className="opacity-80 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 transition-opacity duration-150"
              >
                <path
                  d="M2.5 2.5L7.5 7.5M7.5 2.5L2.5 7.5"
                  stroke="#520502"
                  strokeWidth="1.65"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticLight();
              handleToggleSplit();
            }}
            style={
              splitOpen
                ? {
                    backgroundColor: 'color-mix(in srgb, var(--text-primary) 10%, transparent)',
                    color: 'var(--text-primary)'
                  }
                : undefined
            }
            className={`w-8 h-8 rounded-full flex items-center justify-center active:scale-90 transition-colors ${
              splitOpen
                ? ''
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel)]'
            }`}
            title={pick('Bật / Tắt chia đôi màn hình Split View (⌘\\)', 'Toggle Split View (⌘\\)')}
          >
            <Columns size={15} />
          </button>
        </div>

        {/* Center: Sleek Borderless Tonal Search Pill (Smoothly yields center stage when Dynamic Island appears) */}
        <HeaderSpotlightPill
          occupiedBase={isDynamicIslandOccupied}
          activeSeason={activeSeason}
          activeFilePath={activeFile?.path}
          placeholder={pick('Tìm tệp hoặc lệnh nhanh...', 'Search files or commands...')}
          title={pick('Mở Command Palette & tìm tệp nhanh (⌘P)', 'Open Command Palette & Quick Open (⌘P)')}
          seasonTitle={
            activeSeason === 'christmas'
              ? pick('Chế độ Noel đang bật', 'Christmas mode active')
              : pick('Chế độ Tết đang bật', 'Lunar New Year mode active')
          }
          onOpen={() => setCommandPaletteOpen(true)}
        />

        {/* Right Controls — Harmonized h-9 Apple Sequoia Action Cluster */}
        <div className="flex items-center gap-2 shrink-0 relative z-10">
          <HeaderTimer />

          {/* Unified Borderless Utility Capsule: DSA Arena (when on) · Console · Theme · Settings */}
          <div
            style={{
              backgroundColor: 'var(--bg-panel)',
              boxShadow:
                'var(--shadow-card), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 6%, transparent)'
            }}
            className="liquid-glass-surface vscode-chrome-pill h-9 p-1 rounded-full flex items-center gap-0.5 shrink-0"
          >
            {dsaModeEnabled && (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setDsaArenaOpen(true);
                }}
                style={
                  activeContest
                    ? {
                        backgroundColor: 'rgba(245, 158, 11, 0.16)',
                        color: '#FBBF24'
                      }
                    : undefined
                }
                className={`relative w-7 h-7 rounded-full flex items-center justify-center active:scale-90 transition-all ${
                  activeContest
                    ? ''
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-alt)]'
                }`}
                title={
                  activeContest
                    ? pick('Phòng Luyện DSA (Đang thi thử)', 'DSA Arena (Contest active)')
                    : pick('Mở Phòng Luyện DSA & Thi thử', 'Open DSA Arena & Mock Contest')
                }
              >
                <Trophy size={14} strokeWidth={1.85} />
                {activeContest && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                hapticLight();
                setBottomOpen((v) => !v);
              }}
              style={
                bottomOpen
                  ? {
                      backgroundColor:
                        'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                      color: 'var(--accent-primary)'
                    }
                  : undefined
              }
              className={`w-7 h-7 rounded-full flex items-center justify-center active:scale-90 transition-all ${
                bottomOpen
                  ? ''
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-alt)]'
              }`}
              title={pick('Ẩn / Hiện bảng Console & Tests (⌘J)', 'Toggle Console & Tests (⌘J)')}
            >
              <PanelBottom size={14.5} strokeWidth={1.85} />
            </button>

            <QuickThemePicker
              uiTheme={uiTheme}
              uiDensity={uiDensity}
              isFocusMode={isFocusMode}
              onChangeUiTheme={handleChangeUiTheme}
              onChangeUiDensity={setUiDensity}
              onToggleFocusMode={toggleFocusMode}
              onOpenSettings={() => setSettingsOpen(true)}
              onNotify={(msg) => showToast(msg, 'info')}
            />

            <button
              type="button"
              onClick={() => {
                hapticLight();
                setSettingsOpen(true);
              }}
              className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-panel-alt)] active:scale-90 transition-all"
              title={pick('Cài đặt chi tiết', 'Settings')}
            >
              <Settings size={14.5} strokeWidth={1.85} />
            </button>
          </div>

          {/* Contextual 1-Click Run All Tests Pill (only when active code file has Test Cases) */}
          {!isRunning &&
            activeTestCases.length > 0 &&
            !isWebLanguage(activeFile?.language) && (
              <button
                type="button"
                disabled={isRunningTests}
                onClick={() => {
                  setBottomOpen(true);
                  setRequestedConsoleTab({ tab: 'tests', seq: Date.now() });
                  void handleRunAllTests();
                }}
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  color: 'var(--text-primary)',
                  boxShadow:
                    'var(--shadow-card), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 6%, transparent)'
                }}
                className="vscode-chrome-pill h-9 px-3 rounded-full text-[12px] font-semibold flex items-center gap-1.5 hover:brightness-110 active:scale-95 disabled:opacity-50 transition-all"
                title={pick(
                  `Chạy toàn bộ ${activeTestCases.length} Test Case`,
                  `Run all ${activeTestCases.length} Test Cases`
                )}
              >
                <CheckCheck size={14} className="text-emerald-400 shrink-0" />
                <span className="hidden lg:inline">{pick('Chấm', 'Tests')}</span>
                <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 font-mono text-[10.5px] font-bold leading-none tabular-nums">
                  {activeTestCases.length}
                </span>
              </button>
            )}

          {isRunning ? (
            <button
              type="button"
              onClick={handleKill}
              style={{
                background: 'linear-gradient(135deg, #F43F5E 0%, #E11D48 100%)',
                color: '#FFFFFF',
                boxShadow:
                  '0 10px 24px -8px rgba(244, 63, 94, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.25)'
              }}
              className="vscode-chrome-pill arena-sheen-card h-9 px-4 rounded-full font-bold text-[12.5px] tracking-[-0.01em] flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
            >
              <Square size={10.5} fill="currentColor" />
              <span>Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRun}
              style={
                isWebLanguage(activeFile?.language)
                  ? {
                      background: 'linear-gradient(135deg, #0EA5E9 0%, #2563EB 100%)',
                      color: '#FFFFFF',
                      boxShadow:
                        '0 10px 24px -8px rgba(14, 165, 233, 0.62), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                    }
                  : {
                      background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                      color: '#FFFFFF',
                      boxShadow:
                        '0 10px 24px -8px rgba(16, 185, 129, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.28)'
                    }
              }
              className="vscode-chrome-pill arena-sheen-card h-9 px-4 rounded-full font-bold text-[12.5px] tracking-[-0.01em] flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
              title={
                isWebLanguage(activeFile?.language)
                  ? pick('Mở Live Server xem trước web (⌘Enter)', 'Open Live Server Preview (⌘Enter)')
                  : pick('Biên dịch & chạy mã nguồn (⌘Enter)', 'Compile & Run code (⌘Enter)')
              }
            >
              {isWebLanguage(activeFile?.language) ? (
                <Radio size={12.5} />
              ) : (
                <Play size={11.5} fill="currentColor" />
              )}
              <span>{isWebLanguage(activeFile?.language) ? 'Go Live' : 'Run'}</span>
            </button>
          )}
        </div>
      </header>
        );
      })()}

      {/* MAIN WORKSPACE: LEFT PILL RAIL + ROUNDED EXPLORER + ROUNDED EDITOR + RIGHT PILL RAIL */}
      <div
        className={`flex-1 min-h-0 flex ${
          zenMode
            ? 'max-w-5xl mx-auto w-full relative z-10'
            : uiDensity === 'compact'
              ? 'gap-1.5'
              : 'gap-2.5'
        } relative z-10`}
      >
        {/* SIGNATURE UNIFIED LEFT FLOATING VERTICAL PILL RAIL */}
        {!zenMode && (
          <LeftActivityPill
            sidebarView={sidebarView}
            diffOpen={diffOpen}
            consoleDock={consoleDock}
            bottomOpen={bottomOpen}
            rightTool={ipadRightTool}
            gdriveOpen={gdrivePipOpen}
            pdfOpen={pdfPipOpen}
            showAiTool={aiSettings.showDockButton}
            githubChangeCount={githubPendingCount}
            trackpadOpen={trackpadOpen}
            hardwareKeyboardMode={Boolean(editorSettings.hardwareKeyboardMode)}
            shortcutsHudOpen={shortcutsHudOpen}
            onSelectSidebar={(view) => setSidebarView((prev) => (prev === view ? null : view))}
            onToggleDiff={() => {
              setDiffModalMode('snapshots');
              setDiffOpen((v) => !v);
            }}
            onToggleRightTool={handleToggleRightTool}
            onToggleConsoleDock={handleToggleConsoleDock}
            onToggleTrackpad={() => setTrackpadOpen((v) => !v)}
            onToggleHardwareKeyboardMode={handleToggleHardwareKeyboardMode}
            onOpenShortcutsHud={() => {
              setShortcutsHudHoldMode(false);
              setShortcutsHudOpen(true);
            }}
          />
        )}

        {/* LEFT EXPLORER / SEARCH / OUTLINE FLOATING CARD — LIQUID-GLASS SPRING EXPAND/COLLAPSE */}
        {breakpoint === 'desktop' && !zenMode && (
          <div
            style={{
              width: sidebarView ? `${sidebarWidth}px` : '0px',
              marginRight: sidebarView
                ? '0px'
                : uiDensity === 'compact'
                  ? '-6px'
                  : '-10px',
              transition: isResizingSidebar
                ? 'none'
                : 'width 0.38s cubic-bezier(0.22, 1, 0.36, 1), margin-right 0.38s cubic-bezier(0.22, 1, 0.36, 1)'
            }}
            className={`shrink-0 h-full flex overflow-hidden ${sidebarView ? '' : 'pointer-events-none'}`}
          >
            <aside
              style={{
                width: `${sidebarWidth}px`,
                opacity: sidebarView ? 1 : 0,
                transform: sidebarView
                  ? 'translate3d(0, 0, 0) scale(1)'
                  : 'translate3d(-22px, 0, 0) scale(0.96)',
                filter: sidebarView ? 'blur(0px)' : 'blur(3px)',
                transformOrigin: 'left center',
                transition: isResizingSidebar
                  ? 'none'
                  : 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease, filter 0.26s ease'
              }}
              className="vscode-sidebar-pane shrink-0 h-full ide-card flex flex-col overflow-hidden"
            >
              <div
                key={renderedSidebarView}
                className="flex-1 min-h-0 flex flex-col overflow-hidden sidebar-view-swap"
              >
                {renderedSidebarView !== 'explorer' && (
                  <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
                    <span
                      style={{ color: 'var(--text-primary)' }}
                      className="text-[15px] font-medium tracking-tight"
                    >
                      {renderedSidebarView === 'search' ? 'Search' : 'Outline'}
                    </span>
                  </div>
                )}

                <div
                  className={`flex-1 min-h-0 overflow-hidden theme-scope ${
                    renderedSidebarView === 'explorer' ? 'explorer-clean' : ''
                  }`}
                >
                  {renderedSidebarView === 'explorer' ? (
                    <ExplorerSidebar
                      tree={tree}
                      files={files}
                      activeFile={activeFile}
                      onSelectFile={openFileInActivePane}
                      onCreateFile={handleCreateFile}
                      onCreateFolder={handleCreateFolder}
                      onRenameEntry={handleRenameEntry}
                      onImportCodeFiles={handleImportCodeFiles}
                      onImportAssets={handleImportAssets}
                      onExportBackup={handleExportBackup}
                      onImportBackup={handleImportBackup}
                      onDeleteEntry={handleDeleteEntry}
                      onRefresh={() => loadWorkspaceForMode(mode)}
                      onQuickSendFileToIsland={handleQuickSendFileToIsland}
                    />
                  ) : renderedSidebarView === 'search' ? (
                    <SearchSidebar
                      files={files}
                      onJump={(f, line, col) => {
                        openFileInActivePane(f);
                        setTimeout(() => {
                          activeEditorRef.current?.revealLineInCenter(line);
                          activeEditorRef.current?.setPosition({ lineNumber: line, column: col });
                          activeEditorRef.current?.focus();
                        }, 40);
                      }}
                    />
                  ) : (
                    <OutlinePanel
                      file={activeFile}
                      onJumpToLine={(line) => {
                        activeEditorRef.current?.revealLineInCenter(line);
                        activeEditorRef.current?.setPosition({ lineNumber: line, column: 1 });
                        activeEditorRef.current?.focus();
                      }}
                    />
                  )}
                </div>
              </div>
            </aside>
          </div>
        )}

        {/* RESIZABLE SIDEBAR DIVIDER */}
        {sidebarView && breakpoint === 'desktop' && !zenMode && (
          <div
            onPointerDown={startResizeSidebar}
            title="Kéo trái / phải để chỉnh độ rộng Sidebar"
            className="w-1.5 -mx-1 cursor-col-resize touch-none flex items-center justify-center group shrink-0"
          >
            <span className="w-0.5 h-12 rounded-full bg-transparent group-hover:bg-[var(--accent-primary)] transition-colors" />
          </div>
        )}

        {/* RIGHT COLUMN: EDITOR (+ LIVE SERVER PREVIEW) ON TOP + TERMINAL AT BOTTOM */}
        <div
          className={`flex-1 min-w-0 min-h-0 flex flex-col ${
            uiDensity === 'compact' ? 'gap-1.5' : 'gap-2.5'
          }`}
        >
          {/* EDITOR CARD — BORDERLESS FLOATING PILL TABS + #6 LIVING EDGE FEEDBACK */}
          <main className="liquid-glass-surface relative flex-1 min-w-0 min-h-0 ide-card flex flex-col overflow-hidden">
            {(livingEdgeEnabled || editorEdgePulse?.kind === 'flash') &&
              !visualPrefs.performanceMode &&
              editorEdgePulse && (
                <div
                  key={editorEdgePulse.seq}
                  aria-hidden="true"
                  className={`pointer-events-none absolute inset-0 z-30 rounded-[inherit] overflow-hidden ${
                    editorEdgePulse.kind === 'ac'
                      ? 'editor-edge-ac-overlay'
                      : editorEdgePulse.kind === 'ce'
                        ? 'editor-edge-ce-overlay'
                        : 'editor-code-flash-overlay'
                  }`}
                >
                  {editorEdgePulse.kind === 'ac' && (
                    <span
                      style={{
                        background:
                          'linear-gradient(90deg, transparent 0%, rgba(16, 185, 129, 0.95) 45%, rgba(56, 189, 248, 0.95) 60%, transparent 100%)',
                        boxShadow: '0 0 18px rgba(16, 185, 129, 0.85)'
                      }}
                      className="editor-edge-ac-beam block h-[2.5px] w-[55%]"
                    />
                  )}
                  {editorEdgePulse.kind === 'flash' && (
                    <span
                      style={{
                        background:
                          'linear-gradient(180deg, transparent 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent) 55%, color-mix(in srgb, var(--accent-primary) 34%, transparent) 92%, transparent 100%)'
                      }}
                      className="editor-code-flash-sweep block w-full h-[38%]"
                    />
                  )}
                </div>
              )}
            {dsaModeEnabled && activeContest && activeContest.finishedAt === null && (
              <ContestHudBar
                session={activeContest}
                remainingSec={contestRemainingSec}
                activeFilePath={activeFile?.path}
                onSelectProblem={(idx) => void handleSelectContestProblem(idx)}
                onFinishContest={() => handleFinishContest(false)}
              />
            )}
            <div
              style={{ backgroundColor: 'var(--bg-panel)' }}
              className="vscode-tab-bar h-11 px-2 flex items-center justify-between gap-2 shrink-0"
            >
              <div
                ref={tabListRef}
                className="vscode-tab-list relative flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar"
              >
                {tabPill.visible && (
                  <div
                    aria-hidden="true"
                    style={{
                      position: 'absolute',
                      left: 0,
                      top: '50%',
                      width: `${tabPill.width}px`,
                      height: '32px',
                      transform: `translate3d(${tabPill.left}px, -50%, 0)`,
                      background:
                        'radial-gradient(120px circle at 18% 50%, color-mix(in srgb, var(--accent-primary) 18%, transparent), transparent 72%), var(--bg-panel-alt)',
                      boxShadow:
                        '0 4px 14px -6px rgba(0, 0, 0, 0.35), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
                      transition:
                        'transform 0.36s cubic-bezier(0.32, 1.15, 0.38, 1), width 0.34s cubic-bezier(0.32, 1.12, 0.38, 1), opacity 0.2s ease'
                    }}
                    className="pointer-events-none rounded-[10px] z-0"
                  />
                )}
                {openTabs.map((tab) => {
                  const isActive = activeFile?.path === tab.path;
                  return (
                    <div
                      key={tab.path}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(INTERNAL_WORKSPACE_DRAG_MIME, tab.path);
                        e.dataTransfer.setData('text/plain', tab.name);
                        e.dataTransfer.effectAllowed = 'copy';
                        window.dispatchEvent(
                          new CustomEvent('lci:internal-file-drag', {
                            detail: { active: true, filePath: tab.path, fileName: tab.name }
                          })
                        );
                      }}
                      onDragEnd={() => {
                        window.dispatchEvent(
                          new CustomEvent('lci:internal-file-drag', { detail: { active: false } })
                        );
                      }}
                      ref={(el) => {
                        tabElMapRef.current.set(tab.path, el);
                      }}
                      onClick={() => openFileInActivePane(tab)}
                      title={pick(`${tab.path} — Kéo lên Đảo nổi để đẩy Drive / Hỏi AI / Ghim Kệ tạm`, `${tab.path} — Drag to Dynamic Island for Drive / AI / Shelf`)}
                      style={{
                        backgroundColor: 'transparent',
                        color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)'
                      }}
                      className={`vscode-editor-tab group relative z-10 h-8 px-3 rounded-[10px] text-[12.5px] flex items-center gap-2 cursor-pointer shrink-0 transition-colors ${
                        isActive
                          ? 'vscode-editor-tab-active font-semibold'
                          : 'font-normal opacity-80 hover:opacity-100 hover:bg-[var(--bg-panel-alt)]/55'
                      }`}
                    >
                      <FileTypeIcon fileName={tab.name} size={14} />
                      <span className="truncate max-w-[160px]">{tab.name}</span>
                      {tab.dirty && (
                        <span
                          style={{ backgroundColor: 'var(--accent-primary)' }}
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                        />
                      )}
                      <button
                        onClick={(e) => closeTab(tab.path, e)}
                        className={`p-0.5 rounded-md transition-opacity ${
                          isActive ? 'opacity-65 hover:opacity-100' : 'opacity-0 group-hover:opacity-75 hover:!opacity-100'
                        } hover:bg-[var(--bg-elevated)]`}
                      >
                        <X size={12.5} />
                      </button>
                    </div>
                  );
                })}

                <button
                  onClick={handleQuickNewFile}
                  style={{ color: 'var(--text-secondary)' }}
                  className="w-7 h-7 rounded-lg hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] transition-colors flex items-center justify-center shrink-0 ml-0.5"
                  title="Tạo nhanh tệp mới"
                >
                  <Plus size={14} />
                </button>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <ActiveBreadcrumbSymbolPill
                  file={activeFile}
                  liveRevision={liveRevision}
                  getLiveContent={getLiveFileContentForPath}
                  onOpenOutline={handleOpenOutlineSidebar}
                />

                {primaryFile?.language === 'markdown' && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticSelection();
                      if (mdPreviewPipOpen) {
                        setMdPreviewPipOpen(false);
                        return;
                      }
                      setMarkdownPreviewOpen((prev) => {
                        const next = !prev;
                        if (next) {
                          setSplitOpen(false);
                          setLivePreviewOpen(false);
                        }
                        return next;
                      });
                    }}
                    style={
                      markdownPreviewOpen || mdPreviewPipOpen
                        ? {
                            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                            color: 'var(--accent-primary)'
                          }
                        : { color: 'var(--text-secondary)' }
                    }
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold flex items-center gap-1.5 hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
                    title={pick('Xem trước Markdown song song', 'Toggle Live Markdown Preview')}
                  >
                    <BookOpen size={12.5} />
                    <span>{pick('Xem trước', 'Preview')}</span>
                  </button>
                )}

                {showLiveServerBtn && (
                  <button
                    onClick={handleToggleLiveServer}
                    style={{
                      backgroundColor: livePreviewOpen || webPreviewPipOpen ? 'var(--bg-active)' : 'transparent',
                      color: livePreviewOpen || webPreviewPipOpen ? 'var(--accent-primary)' : 'var(--text-secondary)'
                    }}
                    className="h-7 px-2.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] transition-colors"
                    title="Bật / Tắt Live Server xem trước web theo thời gian thực"
                  >
                    <Radio
                      size={12}
                      className={livePreviewOpen ? 'animate-pulse' : 'text-emerald-500'}
                    />
                    <span>{livePreviewOpen ? 'Port :5500' : 'Go Live'}</span>
                  </button>
                )}

                {activeFile?.language === 'javascript' && eslintFixableCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleEslintAutoFix()}
                    style={{
                      backgroundColor: 'rgba(16, 185, 129, 0.14)',
                      color: '#10B981'
                    }}
                    className="h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                    title={pick(
                      `ESLint tự sửa ${eslintFixableCount} cảnh báo có thể fix tự động`,
                      `ESLint auto-fix ${eslintFixableCount} fixable issue(s)`
                    )}
                  >
                    <Sparkles size={11.5} />
                    <span>Fix ({eslintFixableCount})</span>
                  </button>
                )}

                <button
                  onClick={handleFormat}
                  style={{ color: 'var(--text-secondary)' }}
                  className="h-7 px-2.5 rounded-full text-[11px] font-medium flex items-center gap-1.5 hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
                  title={pick('Định dạng mã nguồn (Shift+Alt+F)', 'Format Document (Shift+Alt+F)')}
                >
                  <Wand2 size={13} />
                  <span className="hidden xl:inline">Format</span>
                </button>

                <button
                  onClick={handleToggleSplit}
                  style={
                    splitOpen
                      ? {
                          backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                          color: 'var(--accent-primary)'
                        }
                      : { color: 'var(--text-secondary)' }
                  }
                  className="h-7 px-2.5 rounded-full text-[11px] font-medium flex items-center gap-1.5 hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
                  title={
                    splitOpen
                      ? pick('Đóng chia đôi màn hình (⌘\\)', 'Close Split Editor (⌘\\)')
                      : pick('Chia đôi màn hình soạn code (⌘\\)', 'Split Editor Side-by-Side (⌘\\)')
                  }
                >
                  <Columns2 size={13} />
                  <span className="hidden xl:inline">{pick('Chia đôi', 'Split')}</span>
                </button>
              </div>
            </div>

            <div
              ref={splitContainerRef}
              className={`flex-1 min-h-0 min-w-0 flex ${splitDirection}`}
            >
              <div
                onClick={() => setActivePane('primary')}
                style={
                  splitMounted
                    ? {
                        flexBasis: splitVisible ? `${splitRatio}%` : '100%',
                        flexGrow: 0,
                        flexShrink: 0,
                        transition: isResizingSplit
                          ? 'none'
                          : 'flex-basis 0.38s cubic-bezier(0.22, 1, 0.36, 1)'
                      }
                    : undefined
                }
                className={`${splitMounted ? '' : 'flex-1'} min-w-0 min-h-0 flex flex-col relative`}
              >
                {splitMounted && (
                  <div
                    style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                    className="h-8 px-2.5 flex items-center justify-between gap-2 text-[11px] shrink-0"
                  >
                    <div className="flex items-center gap-1.5 min-w-0 flex-1">
                      <span
                        className={`w-1.5 h-1.5 rounded-full shrink-0 transition-opacity ${
                          activePane === 'primary' ? 'opacity-100' : 'opacity-25'
                        }`}
                        style={{ backgroundColor: 'var(--accent-primary)' }}
                      />
                      <CustomSelect
                        value={primaryPath || ''}
                        onChange={(val) => {
                          flushLiveContent();
                          setPrimaryPath(val);
                        }}
                        size="xs"
                        variant="ghost"
                        align="left"
                        className="max-w-[88%]"
                        options={files.map((f) => ({ value: f.path, label: f.path }))}
                      />
                    </div>
                    <span
                      style={{
                        backgroundColor:
                          activePane === 'primary'
                            ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))'
                            : 'var(--bg-panel)',
                        color: activePane === 'primary' ? 'var(--accent-primary)' : 'var(--text-secondary)'
                      }}
                      className="px-2 py-0.5 rounded-full text-[9.5px] font-bold shrink-0"
                    >
                      PANE 1
                    </span>
                  </div>
                )}

                <Suspense
                  fallback={
                    <div
                      className="flex-1 min-h-0 flex items-center justify-center text-xs opacity-55"
                      style={{ backgroundColor: 'var(--bg-editor)', color: 'var(--text-secondary)' }}
                    >
                      {pick('Đang nạp trình soạn thảo...', 'Loading editor...')}
                    </div>
                  }
                >
                  <CodeEditor
                    file={primaryFile}
                    settings={editorSettings}
                    breakpoint={breakpoint}
                    editorRef={primaryEditorRef}
                    initialCursor={primaryFile ? cursorByPathRef.current[primaryFile.path] || null : null}
                    typingSound={typingSound}
                    onChange={(val) => handleCodeChange(primaryFile, val)}
                    onSave={() => saveFile(primaryFile || undefined, undefined, true)}
                    onRun={handleRun}
                    onFocusEditor={() => setActivePane('primary')}
                    onCursorChange={(line, column) => {
                      if (primaryFile) cursorByPathRef.current[primaryFile.path] = { line, column };
                      if (activePane === 'primary') cursorPosActions.set(line, column);
                    }}
                    onSelectionChange={(sel) => {
                      if (activePane === 'primary') setEditorSelection(sel);
                    }}
                    onChangeFontSize={(sz) => setEditorSettings((prev) => ({ ...prev, fontSize: sz }))}
                    onQuickCreateTemplate={handleCreateTemplateFile}
                    onQuickCreateWebProject={handleCreateWebStarterProject}
                  />
                </Suspense>
              </div>

              {markdownPreviewOpen && !mdPreviewPipOpen && primaryFile?.language === 'markdown' && !splitOpen && !livePreviewOpen && (
                <div
                  style={{ borderColor: 'color-mix(in srgb, var(--text-primary) 7%, transparent)' }}
                  className="flex-1 min-w-0 min-h-0 flex flex-col border-t md:border-t-0 md:border-l"
                >
                  <Suspense fallback={null}>
                    <MarkdownPreviewPane
                      file={liveFiles.find((f) => f.path === primaryFile.path) || primaryFile}
                      files={liveFiles}
                      onPopOutPip={
                        floatingPipEnabled
                          ? () => {
                              hapticSelection();
                              setMdPreviewPipPath(primaryFile.path);
                              setMarkdownPreviewOpen(false);
                              setMdPreviewPipOpen(true);
                            }
                          : undefined
                      }
                      onClose={() => setMarkdownPreviewOpen(false)}
                    />
                  </Suspense>
                </div>
              )}

              {livePreviewOpen && !webPreviewPipOpen && !splitOpen && (
                <div
                  style={{ borderColor: 'var(--bg-elevated)' }}
                  className="flex-1 min-w-0 min-h-0 flex flex-col border-t md:border-t-0 md:border-l"
                >
                  <Suspense fallback={null}>
                    <WebPreviewPane
                      files={liveFiles}
                      activeFile={primaryFile}
                      selectedHtmlPath={previewHtmlPath}
                      revision={liveRevision}
                      onSelectHtmlPath={setPreviewHtmlPath}
                      onImportAssets={handleImportAssets}
                      onConsoleMessage={handlePreviewConsole}
                      onExportSuccess={(name) => showToast(`Đã xuất tệp ${name} độc lập`, 'success')}
                      onPopOutPip={
                        floatingPipEnabled
                          ? () => {
                              hapticSelection();
                              setLivePreviewOpen(false);
                              setWebPreviewPipOpen(true);
                            }
                          : undefined
                      }
                      onClose={() => setLivePreviewOpen(false)}
                    />
                  </Suspense>
                </div>
              )}

              {splitMounted && (
                <>
                  {/* RESIZABLE BORDERLESS GLOWING SPLIT EDITOR HANDLE */}
                  <div
                    onPointerDown={(e) => startResizeSplit(e, splitIsVertical)}
                    onDoubleClick={() => setSplitRatio(50)}
                    title={pick('Kéo để chỉnh tỷ lệ (Nháy đúp về 50/50)', 'Drag to resize (Double-click for 50/50)')}
                    style={{
                      backgroundColor: isResizingSplit
                        ? 'color-mix(in srgb, var(--accent-primary) 22%, var(--bg-panel-alt))'
                        : 'var(--bg-panel-alt)',
                      opacity: splitVisible ? 1 : 0,
                      width: splitIsVertical ? '100%' : splitVisible ? '8px' : '0px',
                      height: splitIsVertical ? (splitVisible ? '8px' : '0px') : '100%',
                      transition: isResizingSplit
                        ? 'none'
                        : 'width 0.32s cubic-bezier(0.22, 1, 0.36, 1), height 0.32s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease, background-color 0.2s ease'
                    }}
                    className={`${
                      splitIsVertical ? 'cursor-row-resize' : 'cursor-col-resize'
                    } touch-none flex items-center justify-center group shrink-0 hover:bg-[var(--accent-primary)]/20 overflow-hidden`}
                  >
                    <span
                      style={
                        isResizingSplit
                          ? {
                              backgroundColor: 'var(--accent-primary)',
                              boxShadow: '0 0 12px var(--accent-primary)'
                            }
                          : undefined
                      }
                      className={`${
                        splitIsVertical ? 'w-12 h-[3px]' : 'w-[3px] h-12'
                      } rounded-full bg-[var(--text-secondary)]/30 group-hover:bg-[var(--accent-primary)] group-hover:shadow-[0_0_12px_var(--accent-primary)] transition-all`}
                    />
                  </div>

                  <div
                    onClick={() => setActivePane('secondary')}
                    style={{
                      flex: splitVisible ? '1 1 0%' : '0 0 0%',
                      opacity: splitVisible ? 1 : 0,
                      transform: splitVisible
                        ? 'translate3d(0, 0, 0) scale(1)'
                        : splitIsVertical
                          ? 'translate3d(0, 18px, 0) scale(0.97)'
                          : 'translate3d(22px, 0, 0) scale(0.97)',
                      filter: splitVisible ? 'blur(0px)' : 'blur(4px)',
                      pointerEvents: splitVisible ? 'auto' : 'none',
                      transition: isResizingSplit
                        ? 'none'
                        : 'flex 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), filter 0.24s ease'
                    }}
                    className="min-w-0 min-h-0 flex flex-col relative overflow-hidden"
                  >
                    <div
                      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                      className="h-8 px-2.5 flex items-center justify-between gap-1.5 text-[11px] shrink-0"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 transition-opacity ${
                            activePane === 'secondary' ? 'opacity-100' : 'opacity-25'
                          }`}
                          style={{ backgroundColor: '#10B981' }}
                        />
                        <CustomSelect
                          value={secondaryPath || ''}
                          onChange={(val) => {
                            flushLiveContent();
                            setSecondaryPath(val);
                          }}
                          size="xs"
                          variant="ghost"
                          align="left"
                          className="max-w-[88%]"
                          options={files.map((f) => ({ value: f.path, label: f.path }))}
                        />
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleSwapSplitPanes();
                          }}
                          className="w-6 h-6 rounded-full hover:bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                          title={pick('Đổi chỗ 2 khung code', 'Swap Pane 1 & Pane 2')}
                        >
                          <ArrowLeftRight size={11.5} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleSplitDirection();
                          }}
                          className="w-6 h-6 rounded-full hover:bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                          title={
                            splitIsVertical
                              ? pick('Chuyển chia ngang (Trái / Phải)', 'Switch to Side-by-Side')
                              : pick('Chuyển chia dọc (Trên / Dưới)', 'Switch to Top / Bottom')
                          }
                        >
                          {splitIsVertical ? <Columns2 size={11.5} /> : <Rows2 size={11.5} />}
                        </button>
                        <span
                          style={{
                            backgroundColor:
                              activePane === 'secondary'
                                ? 'rgba(16, 185, 129, 0.16)'
                                : 'var(--bg-panel)',
                            color: activePane === 'secondary' ? '#10B981' : 'var(--text-secondary)'
                          }}
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-bold"
                        >
                          PANE 2
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            flushLiveContent();
                            setSplitOpen(false);
                            setActivePane('primary');
                          }}
                          className="w-6 h-6 rounded-full hover:bg-[var(--bg-panel)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                          title={pick('Đóng khung chia đôi', 'Close split pane')}
                        >
                          <X size={12.5} />
                        </button>
                      </div>
                    </div>

                    <Suspense
                      fallback={
                        <div
                          className="flex-1 min-h-0 flex items-center justify-center text-xs opacity-55"
                          style={{ backgroundColor: 'var(--bg-editor)', color: 'var(--text-secondary)' }}
                        >
                          {pick('Đang nạp trình soạn thảo...', 'Loading editor...')}
                        </div>
                      }
                    >
                      <CodeEditor
                        file={secondaryFile}
                        settings={editorSettings}
                        breakpoint={breakpoint}
                        editorRef={secondaryEditorRef}
                        initialCursor={secondaryFile ? cursorByPathRef.current[secondaryFile.path] || null : null}
                        typingSound={typingSound}
                        onChange={(val) => handleCodeChange(secondaryFile, val)}
                        onSave={() => saveFile(secondaryFile || undefined, undefined, true)}
                        onRun={handleRun}
                        onFocusEditor={() => setActivePane('secondary')}
                        onCursorChange={(line, column) => {
                          if (secondaryFile) cursorByPathRef.current[secondaryFile.path] = { line, column };
                          if (activePane === 'secondary') cursorPosActions.set(line, column);
                        }}
                        onSelectionChange={(sel) => {
                          if (activePane === 'secondary') setEditorSelection(sel);
                        }}
                        onChangeFontSize={(sz) => setEditorSettings((prev) => ({ ...prev, fontSize: sz }))}
                        onQuickCreateTemplate={handleCreateTemplateFile}
                        onQuickCreateWebProject={handleCreateWebStarterProject}
                      />
                    </Suspense>
                  </div>
                </>
              )}
            </div>

            {(breakpoint === 'tablet' || isTouchDevice) &&
              isKeyboardOpen &&
              !editorSettings.hardwareKeyboardMode &&
              !isNativeIpadBridgeAvailable() && (
              <div className="theme-scope">
                <MobileCodingToolbar
                  language={mobileToolbarLang}
                  onInsertToken={handleInsertToken}
                  onUndo={handleEditorUndo}
                  onRedo={handleEditorRedo}
                  onMoveCursor={handleMoveCursor}
                />
              </div>
            )}
          </main>

          {/* INVISIBLE HOVER-ONLY RESIZE HANDLE IN GAP BETWEEN EDITOR & CONSOLE */}
          {breakpoint === 'desktop' && !zenMode && !consolePipOpen && bottomOpen && consoleDock === 'bottom' && (
            <div
              onPointerDown={startResizeBottom}
              title="Kéo lên / xuống để chỉnh chiều cao Console"
              className="h-1.5 -my-1 cursor-row-resize touch-none flex items-center justify-center group shrink-0 z-10"
            >
              <span className="w-12 h-0.5 rounded-full bg-transparent group-hover:bg-[var(--accent-primary)] transition-colors" />
            </div>
          )}

          {/* BOTTOM TERMINAL / CONSOLE CARD — 2-WAY LIQUID-GLASS SPRING EXPAND/COLLAPSE */}
          {breakpoint === 'desktop' && !zenMode && (
            <div
              style={{
                height: !consolePipOpen && bottomOpen && consoleDock === 'bottom' ? `${bottomHeight}px` : '0px',
                marginTop:
                  !consolePipOpen && bottomOpen && consoleDock === 'bottom'
                    ? '0px'
                    : uiDensity === 'compact'
                      ? '-6px'
                      : '-10px',
                transition: isResizingBottom
                  ? 'none'
                  : 'height 0.38s cubic-bezier(0.22, 1, 0.36, 1), margin-top 0.38s cubic-bezier(0.22, 1, 0.36, 1)'
              }}
              className={`w-full shrink-0 overflow-hidden ${
                !consolePipOpen && bottomOpen && consoleDock === 'bottom' ? '' : 'pointer-events-none'
              }`}
            >
              <section
                style={{
                  height: `${bottomHeight}px`,
                  opacity: !consolePipOpen && bottomOpen && consoleDock === 'bottom' ? 1 : 0,
                  transform:
                    !consolePipOpen && bottomOpen && consoleDock === 'bottom'
                      ? 'translate3d(0, 0, 0) scale(1)'
                      : 'translate3d(0, 20px, 0) scale(0.96)',
                  filter: !consolePipOpen && bottomOpen && consoleDock === 'bottom' ? 'blur(0px)' : 'blur(3px)',
                  transformOrigin: 'center bottom',
                  transition: isResizingBottom
                    ? 'none'
                    : 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease, filter 0.26s ease'
                }}
                className="liquid-glass-surface vscode-bottom-pane w-full ide-card flex flex-col overflow-hidden relative"
              >
                <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
                  {isActiveFileSql ? (
                    <Suspense fallback={null}>
                      <SqlStudioPane
                        {...sqlStudioBaseProps}
                        onClose={() => setBottomOpen(false)}
                        dockPosition={consoleDock}
                        onToggleDockPosition={handleToggleConsoleDock}
                        onPopOutPip={
                          floatingPipEnabled
                            ? () => {
                                hapticSelection();
                                setConsolePipOpen(true);
                              }
                            : undefined
                        }
                      />
                    </Suspense>
                  ) : (
                    <BottomPanel
                      mode={mode}
                      logs={logs}
                      diagnostics={allDiagnostics}
                      isRunning={isRunning}
                      lastElapsedMs={lastElapsedMs}
                      stdinPreset={stdinPreset}
                      autoEof={autoEof}
                      testCases={activeTestCases}
                      testResults={activeTestResults}
                      isRunningTests={isRunningTests}
                      onChangeTestCases={handleChangeActiveTestCases}
                      onRunAllTests={handleRunAllTests}
                      onRunSingleTest={handleRunSingleTest}
                      onChangeStdinPreset={setStdinPreset}
                      onChangeAutoEof={setAutoEof}
                      onRunWithInput={handleRun}
                      onSendStdin={handleSendStdin}
                      onSendEof={handleSendEof}
                      isWaitingForInput={isWaitingForInput}
                      hideVirtualKeyboard={Boolean(editorSettings.hardwareKeyboardMode)}
                      onKill={handleKill}
                      onClear={() => {
                        setLogs([]);
                        setSqlResult(null);
                        setLastElapsedMs(null);
                      }}
                      onJumpToDiagnostic={(d) => {
                        const found = files.find((f) => f.uri === d.uri);
                        if (found) openFileInActivePane(found);
                        setTimeout(() => {
                          activeEditorRef.current?.revealLineInCenter(d.line);
                          activeEditorRef.current?.setPosition({ lineNumber: d.line, column: d.column });
                          activeEditorRef.current?.focus();
                        }, 40);
                      }}
                      onClose={() => setBottomOpen(false)}
                      dockPosition={consoleDock}
                      onToggleDockPosition={handleToggleConsoleDock}
                      onPopOutPip={
                        floatingPipEnabled
                          ? () => {
                              hapticSelection();
                              setConsolePipOpen(true);
                            }
                          : undefined
                      }
                      requestedTab={requestedConsoleTab}
                      onAskAiError={aiSettings.showDockButton ? handleAskAiAboutError : undefined}
                      isCppOrC={isActiveFileCppOrC}
                      debugLocal={Boolean(compilerSettings.debugLocal)}
                      onToggleDebugLocal={handleToggleDebugLocal}
                      sanitizer={Boolean(compilerSettings.sanitizer)}
                      onToggleSanitizer={handleToggleSanitizer}
                      timeLimitMs={compilerSettings.timeLimitMs || 2000}
                      onChangeTimeLimitMs={handleChangeTimeLimitMs}
                      onOpenStlCheatSheet={dsaModeEnabled ? () => setStlCheatSheetOpen(true) : undefined}
                      onAskAiEdgeTests={
                        aiSettings.showDockButton ? () => handleTriggerAiCoachAction('edge-tests') : undefined
                      }
                      onExplainFailedTest={aiSettings.showDockButton ? handleExplainFailedTest : undefined}
                    />
                  )}
                </div>
              </section>
            </div>
          )}
        </div>

        {/* IPAD PRO RIGHT UTILITY PANEL — 2-WAY LIQUID-GLASS SPRING EXPAND/COLLAPSE */}
        {showRightPanel && (
          <div
            onPointerDown={startResizeRightPanel}
            title="Kéo trái / phải để chỉnh độ rộng khung bên phải"
            className="w-1.5 -mx-1 cursor-col-resize touch-none flex items-center justify-center group shrink-0"
          >
            <span className="w-0.5 h-12 rounded-full bg-transparent group-hover:bg-[var(--accent-primary)] transition-colors" />
          </div>
        )}

        {(!zenMode || hasAnyBgRightTask) && (
          <div
            style={{
              width: showRightPanel
                ? `${Math.min(rightPanelWidth, Math.max(280, width - 320))}px`
                : '0px',
              marginLeft: showRightPanel
                ? '0px'
                : uiDensity === 'compact'
                  ? '-6px'
                  : '-10px',
              transition: isResizingRightPanel
                ? 'none'
                : 'width 0.38s cubic-bezier(0.22, 1, 0.36, 1), margin-left 0.38s cubic-bezier(0.22, 1, 0.36, 1)'
            }}
            className={`${zenMode ? 'hidden' : 'flex'} shrink-0 h-full justify-end overflow-hidden ${
              showRightPanel ? '' : 'pointer-events-none'
            }`}
          >
            <aside
              style={{
                width: `${Math.min(rightPanelWidth, Math.max(280, width - 320))}px`,
                opacity: showRightPanel ? 1 : 0,
                transform: showRightPanel
                  ? 'translate3d(0, 0, 0) scale(1)'
                  : 'translate3d(24px, 0, 0) scale(0.96)',
                filter: showRightPanel ? 'blur(0px)' : 'blur(3px)',
                transformOrigin: 'right center',
                transition: isResizingRightPanel
                  ? 'none'
                  : 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease, filter 0.26s ease'
              }}
              className="liquid-glass-surface vscode-right-pane shrink-0 h-full ide-card flex flex-col overflow-hidden relative"
            >
              {/* Persistent Background-Safe Slots: AI / GitHub / Google Drive stay alive while streaming or syncing */}
              {aiMounted && (renderedRightKind === 'ai' || isAiRunningBg) && (
                <div
                  className={
                    renderedRightKind === 'ai'
                      ? 'flex-1 min-h-0 flex flex-col overflow-hidden right-panel-swap'
                      : 'hidden'
                  }
                >
                  <Suspense fallback={null}>
                    <AiAssistantPane
                      activeFile={activeFile}
                      activeCode={
                        activeFile
                          ? (liveContentMapRef.current[activeFile.path] ?? activeFile.content)
                          : ''
                      }
                      codeSelection={editorSelection}
                      projectKey={projectKey}
                      logs={logs}
                      diagnostics={allDiagnostics}
                      testCases={activeTestCases}
                      testResults={activeTestResults}
                      workspaceFiles={liveFiles}
                      activeSeason={resolveActiveSeason(visualPrefs.seasonalTheme)}
                      settings={aiSettings}
                      onUpdateSettings={handleUpdateAiSettings}
                      onApplyCodeToFile={handleApplyAiCode}
                      onPreviewAiDiff={handlePreviewAiDiff}
                      onInsertCodeAtCursor={handleInsertAiCode}
                      onOpenDiffViewer={() => {
                        setDiffModalMode('snapshots');
                        setDiffOpen(true);
                      }}
                      onClose={() => setIpadRightTool(null)}
                      autoPrompt={aiAutoPrompt}
                      onConsumeAutoPrompt={(id) =>
                        setAiAutoPrompt((cur) => (cur?.id === id ? null : cur))
                      }
                      onImportAiTests={handleImportAiTests}
                      onEvaluateCandidateCode={isActiveFileCppOrC ? handleEvaluateCandidateCode : undefined}
                      onApplyVerifiedFix={handleApplyVerifiedFix}
                    />
                  </Suspense>
                </div>
              )}

              {githubMounted && (renderedRightKind === 'github' || isGitHubSyncingBg) && (
                <div
                  className={
                    renderedRightKind === 'github'
                      ? 'flex-1 min-h-0 flex flex-col overflow-hidden right-panel-swap'
                      : 'hidden'
                  }
                >
                  <Suspense fallback={null}>
                    <GitHubPanel
                      files={liveFiles}
                      tree={tree}
                      settings={githubSettings}
                      aiSettings={aiSettings}
                      onUpdateSettings={handleUpdateGitHubSettings}
                      onPullApply={handlePullFromGitHub}
                      onPreviewGitDiff={handlePreviewGitDiff}
                      onNotify={showToast}
                      onClose={() => setIpadRightTool(null)}
                    />
                  </Suspense>
                </div>
              )}

              {gdriveMounted && !gdrivePipOpen && (renderedRightKind === 'gdrive' || isDriveSyncingBg) && (
                <div
                  className={
                    renderedRightKind === 'gdrive'
                      ? 'flex-1 min-h-0 flex flex-col overflow-hidden right-panel-swap'
                      : 'hidden'
                  }
                >
                  <Suspense fallback={null}>
                    <GoogleDrivePanel
                      {...googleDriveBaseProps}
                      onPopOutPip={
                        floatingPipEnabled
                          ? () => {
                              hapticSelection();
                              setIpadRightTool(null);
                              setGdrivePipOpen(true);
                            }
                          : undefined
                      }
                      onClose={() => setIpadRightTool(null)}
                    />
                  </Suspense>
                </div>
              )}

              {renderedRightKind !== 'ai' &&
                renderedRightKind !== 'github' &&
                renderedRightKind !== 'gdrive' && (
                  <div
                    key={renderedRightKind}
                    className="flex-1 min-h-0 flex flex-col overflow-hidden right-panel-swap"
                  >
                    {renderedRightKind === 'scratchpad' ? (
                      scratchpadMounted ? (
                        <Suspense fallback={null}>
                          <PencilScratchpad
                            projectKey={projectKey}
                            onClose={() => setIpadRightTool(null)}
                            onExportToast={(msg) => showToast(msg, 'success')}
                            onAskAiWithSketch={
                              aiSettings.showDockButton ? handleSendScratchpadToAi : undefined
                            }
                          />
                        </Suspense>
                      ) : null
                    ) : renderedRightKind === 'notes' ? (
                      notesMounted ? (
                        <Suspense fallback={null}>
                          <ProblemNotesPane
                            projectKey={projectKey}
                            onSendSampleToTests={handleSendSampleToTests}
                            onClose={() => setIpadRightTool(null)}
                            autoScanTrigger={ocrAutoScanTrigger}
                          />
                        </Suspense>
                      ) : null
                    ) : renderedRightKind === 'pdf' ? (
                  pdfMounted && !pdfPipOpen ? (
                    <Suspense fallback={null}>
                      <PdfSlideViewerPane
                        pdfDoc={activePdfDoc}
                        onOpenDrivePicker={() => handleReturnToDriveFromPdf(false)}
                        onOpenLocalPdf={handleOpenLocalPdf}
                        onPopOutPip={
                          floatingPipEnabled
                            ? () => {
                                hapticSelection();
                                setIpadRightTool(null);
                                setPdfPipOpen(true);
                              }
                            : undefined
                        }
                        onClose={() => setIpadRightTool(null)}
                      />
                    </Suspense>
                  ) : null
                ) : isActiveFileSql ? (
                  <Suspense fallback={null}>
                    <SqlStudioPane
                      {...sqlStudioBaseProps}
                      onClose={() => setBottomOpen(false)}
                      dockPosition={consoleDock}
                      onToggleDockPosition={handleToggleConsoleDock}
                      onPopOutPip={
                        floatingPipEnabled
                          ? () => {
                              hapticSelection();
                              setConsolePipOpen(true);
                            }
                          : undefined
                      }
                    />
                  </Suspense>
                ) : (
                  <BottomPanel
                    mode={mode}
                    logs={logs}
                    diagnostics={allDiagnostics}
                    isRunning={isRunning}
                    lastElapsedMs={lastElapsedMs}
                    stdinPreset={stdinPreset}
                    autoEof={autoEof}
                    testCases={activeTestCases}
                    testResults={activeTestResults}
                    isRunningTests={isRunningTests}
                    onChangeTestCases={handleChangeActiveTestCases}
                    onRunAllTests={handleRunAllTests}
                    onRunSingleTest={handleRunSingleTest}
                    onChangeStdinPreset={setStdinPreset}
                    onChangeAutoEof={setAutoEof}
                    onRunWithInput={handleRun}
                    onSendStdin={handleSendStdin}
                    onSendEof={handleSendEof}
                    isWaitingForInput={isWaitingForInput}
                    hideVirtualKeyboard={Boolean(editorSettings.hardwareKeyboardMode)}
                    onKill={handleKill}
                    onClear={() => {
                      setLogs([]);
                      setSqlResult(null);
                      setLastElapsedMs(null);
                    }}
                    onJumpToDiagnostic={(d) => {
                      const found = files.find((f) => f.uri === d.uri);
                      if (found) openFileInActivePane(found);
                      setTimeout(() => {
                        activeEditorRef.current?.revealLineInCenter(d.line);
                        activeEditorRef.current?.setPosition({ lineNumber: d.line, column: d.column });
                        activeEditorRef.current?.focus();
                      }, 40);
                    }}
                    onClose={() => setBottomOpen(false)}
                    dockPosition={consoleDock}
                    onToggleDockPosition={handleToggleConsoleDock}
                    onPopOutPip={
                      floatingPipEnabled
                        ? () => {
                            hapticSelection();
                            setConsolePipOpen(true);
                          }
                        : undefined
                    }
                    requestedTab={requestedConsoleTab}
                    onAskAiError={aiSettings.showDockButton ? handleAskAiAboutError : undefined}
                    isCppOrC={isActiveFileCppOrC}
                    debugLocal={Boolean(compilerSettings.debugLocal)}
                    onToggleDebugLocal={handleToggleDebugLocal}
                    sanitizer={Boolean(compilerSettings.sanitizer)}
                    onToggleSanitizer={handleToggleSanitizer}
                    timeLimitMs={compilerSettings.timeLimitMs || 2000}
                    onChangeTimeLimitMs={handleChangeTimeLimitMs}
                    onOpenStlCheatSheet={dsaModeEnabled ? () => setStlCheatSheetOpen(true) : undefined}
                    onAskAiEdgeTests={
                      aiSettings.showDockButton ? () => handleTriggerAiCoachAction('edge-tests') : undefined
                    }
                    onExplainFailedTest={aiSettings.showDockButton ? handleExplainFailedTest : undefined}
                  />
                )}
              </div>
              )}
            </aside>
          </div>
        )}
      </div>

      {/* QUIET FRAMELESS STATUS BAR */}
      {!zenMode && (
        <div className="shrink-0 relative z-10 rounded-xl overflow-hidden opacity-90">
          <StatusBar
            mode={mode}
            onToggleMode={() => handleSwitchMode(mode === 'local' ? 'standalone' : 'local')}
            activeFile={activeFile}
            editorSettings={editorSettings}
            compilerSettings={compilerSettings}
            lspStatus={lspStatus}
            errorCount={allDiagnostics.filter((d) => d.severity === 'error').length}
            lastSavedAt={lastSavedAt}
            isDirty={Boolean(activeFile?.dirty)}
            onChangeCompiler={handleUpdateCompiler}
            onOpenShortcutsHud={() => {
              setShortcutsHudHoldMode(false);
              setShortcutsHudOpen(true);
            }}
          />
        </div>
      )}

      {/* TABLET OVERLAY DRAWER — ĐẶT NGOÀI STACKING CONTEXT (z-50 + SAFE AREA CHỐNG ĐÈ HEADER/NOTCH) */}
      {tabletDrawerMounted && breakpoint === 'tablet' && (
        <div
          style={{
            opacity: tabletDrawerVisible ? 1 : 0,
            transition: 'opacity 0.28s var(--ease-ios-out)',
            paddingTop: 'max(12px, env(safe-area-inset-top))',
            paddingRight: 'max(12px, env(safe-area-inset-right))',
            paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
            paddingLeft: 'max(12px, env(safe-area-inset-left))'
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex"
          onClick={() => setSidebarView(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              opacity: tabletDrawerVisible ? 1 : 0,
              transform: tabletDrawerVisible
                ? 'translate3d(0, 0, 0) scale(1)'
                : 'translate3d(-104%, 0, 0) scale(0.96)',
              filter: tabletDrawerVisible ? 'blur(0px)' : 'blur(3px)',
              transition:
                'transform 0.38s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease, filter 0.26s ease'
            }}
            className="h-full w-80 max-w-[85vw] ide-card flex flex-col overflow-hidden"
          >
            <div
              key={renderedSidebarView}
              className="flex-1 min-h-0 flex flex-col overflow-hidden sidebar-view-swap"
            >
              {renderedSidebarView !== 'explorer' && (
                <div className="px-4 pt-4 pb-2 flex items-center justify-between shrink-0">
                  <span
                    style={{ color: 'var(--text-primary)' }}
                    className="text-[15px] font-semibold tracking-tight"
                  >
                    {renderedSidebarView === 'search' ? 'Search' : 'Outline'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setSidebarView(null)}
                    style={{ color: 'var(--text-secondary)' }}
                    className="w-7 h-7 rounded-lg hover:bg-[var(--bg-elevated)] flex items-center justify-center"
                    title="Đóng"
                  >
                    <X size={15} />
                  </button>
                </div>
              )}

              <div
                className={`flex-1 min-h-0 overflow-hidden theme-scope ${
                  renderedSidebarView === 'explorer' ? 'explorer-clean' : ''
                }`}
              >
                {renderedSidebarView === 'explorer' ? (
                  <ExplorerSidebar
                    tree={tree}
                    files={files}
                    activeFile={activeFile}
                    onSelectFile={(f) => {
                      openFileInActivePane(f);
                      setSidebarView(null);
                    }}
                    onCreateFile={handleCreateFile}
                    onCreateFolder={handleCreateFolder}
                    onRenameEntry={handleRenameEntry}
                    onImportCodeFiles={handleImportCodeFiles}
                    onImportAssets={handleImportAssets}
                    onExportBackup={handleExportBackup}
                    onImportBackup={handleImportBackup}
                    onDeleteEntry={handleDeleteEntry}
                    onRefresh={() => loadWorkspaceForMode(mode)}
                    onCloseMobile={() => setSidebarView(null)}
                    onQuickSendFileToIsland={handleQuickSendFileToIsland}
                    isOverlay
                  />
                ) : renderedSidebarView === 'search' ? (
                  <SearchSidebar
                    files={files}
                    onJump={(f, line, col) => {
                      openFileInActivePane(f);
                      setSidebarView(null);
                      setTimeout(() => {
                        activeEditorRef.current?.revealLineInCenter(line);
                        activeEditorRef.current?.setPosition({ lineNumber: line, column: col });
                        activeEditorRef.current?.focus();
                      }, 40);
                    }}
                  />
                ) : (
                  <OutlinePanel
                    file={activeFile}
                    onJumpToLine={(line) => {
                      setSidebarView(null);
                      setTimeout(() => {
                        activeEditorRef.current?.revealLineInCenter(line);
                        activeEditorRef.current?.setPosition({ lineNumber: line, column: 1 });
                        activeEditorRef.current?.focus();
                      }, 40);
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TABLET CONSOLE SHEET — ĐẶT NGOÀI STACKING CONTEXT (z-50 + SAFE AREA KHÔNG BỊ STATUS BAR & NOTCH CHE) */}
      {bottomOpen && breakpoint === 'tablet' && !showRightConsoleDock && (
        <div
          style={{
            paddingTop: 'max(12px, env(safe-area-inset-top))',
            paddingRight: 'max(12px, env(safe-area-inset-right))',
            paddingBottom: 'max(12px, env(safe-area-inset-bottom))',
            paddingLeft: 'max(12px, env(safe-area-inset-left))'
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex flex-col justify-end ios-backdrop-enter"
          onClick={() => setBottomOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              transform: sheetDragY > 0 ? `translate3d(0, ${sheetDragY}px, 0)` : undefined,
              animation: sheetDragY > 0 || sheetDragStartRef.current !== null ? 'none' : undefined,
              transition: sheetDragStartRef.current === null ? 'transform 0.3s var(--ease-ios-spring)' : 'none'
            }}
            className="w-full max-h-full ide-card overflow-hidden theme-scope ios-sheet-enter flex flex-col"
          >
            <div
              onPointerDown={handleTerminalSheetDragStart}
              onPointerMove={handleTerminalSheetDragMove}
              onPointerUp={() => handleTerminalSheetDragEnd(() => setBottomOpen(false))}
              onPointerCancel={() => handleTerminalSheetDragEnd(() => setBottomOpen(false))}
              className="pt-2.5 pb-1.5 flex justify-center shrink-0 touch-none cursor-grab active:cursor-grabbing"
              title="Vuốt xuống để đóng"
            >
              <span className="w-10 h-1 rounded-full opacity-40" style={{ backgroundColor: 'var(--text-secondary)' }} />
            </div>
            {isActiveFileSql ? (
              <Suspense fallback={null}>
                <SqlStudioPane
                  {...sqlStudioBaseProps}
                  onClose={() => setBottomOpen(false)}
                  isSheet
                />
              </Suspense>
            ) : (
              <BottomPanel
                mode={mode}
                logs={logs}
                diagnostics={allDiagnostics}
                isRunning={isRunning}
                stdinPreset={stdinPreset}
                autoEof={autoEof}
                testCases={activeTestCases}
                testResults={activeTestResults}
                isRunningTests={isRunningTests}
                onChangeTestCases={handleChangeActiveTestCases}
                onRunAllTests={handleRunAllTests}
                onRunSingleTest={handleRunSingleTest}
                onChangeStdinPreset={setStdinPreset}
                onChangeAutoEof={setAutoEof}
                onRunWithInput={handleRun}
                onSendStdin={handleSendStdin}
                onSendEof={handleSendEof}
                isWaitingForInput={isWaitingForInput}
                hideVirtualKeyboard={Boolean(editorSettings.hardwareKeyboardMode)}
                onKill={handleKill}
                onClear={() => {
                  setLogs([]);
                  setSqlResult(null);
                }}
                onJumpToDiagnostic={(d) => {
                  setBottomOpen(false);
                  const found = files.find((f) => f.uri === d.uri);
                  if (found) openFileInActivePane(found);
                  setTimeout(() => {
                    activeEditorRef.current?.revealLineInCenter(d.line);
                    activeEditorRef.current?.setPosition({ lineNumber: d.line, column: d.column });
                  }, 40);
                }}
                onClose={() => setBottomOpen(false)}
                requestedTab={requestedConsoleTab}
                isCppOrC={isActiveFileCppOrC}
                debugLocal={Boolean(compilerSettings.debugLocal)}
                onToggleDebugLocal={handleToggleDebugLocal}
                sanitizer={Boolean(compilerSettings.sanitizer)}
                onToggleSanitizer={handleToggleSanitizer}
                timeLimitMs={compilerSettings.timeLimitMs || 2000}
                onChangeTimeLimitMs={handleChangeTimeLimitMs}
                onOpenStlCheatSheet={dsaModeEnabled ? () => setStlCheatSheetOpen(true) : undefined}
                onAskAiEdgeTests={
                  aiSettings.showDockButton ? () => handleTriggerAiCoachAction('edge-tests') : undefined
                }
                onExplainFailedTest={aiSettings.showDockButton ? handleExplainFailedTest : undefined}
                isSheet
              />
            )}
          </div>
        </div>
      )}

      {/* IPAD VIRTUAL TRACKPAD OVERLAY */}
      {trackpadMounted && (
        <Suspense fallback={null}>
          <VirtualTrackpad
            open={trackpadOpen}
            onMoveCursor={handleTrackpadMove}
            onSelectLine={handleTrackpadSelectLine}
            onSelectBlock={handleTrackpadSelectBlock}
            onJumpLineEdge={handleTrackpadJumpEdge}
            onClose={() => setTrackpadOpen(false)}
          />
        </Suspense>
      )}

      {/* SIDE-BY-SIDE DIFF & LOCAL SNAPSHOTS MODAL */}
      {renderDiffModal}

      {/* GOOGLE DRIVE & PDF STAGE MANAGER FLOATING PIP WINDOWS */}
      {renderGoogleDrivePip}
      {renderPdfPip}

      {/* WEB PREVIEW & MARKDOWN PREVIEW FLOATING PIP WINDOWS */}
      {floatingPipEnabled && webPreviewPipOpen && !showHomeScreen && (
        <FloatingPipWindow
          title={pick('Web Preview (PiP)', 'Web Preview (PiP)')}
          icon={<Globe size={13} />}
          accentColor="#10B981"
          initialWidth={620}
          initialHeight={520}
          initialPosition="center"
          dockIcon="right"
          zIndex={105}
          storageKey="web-preview"
          onDockBack={() => {
            setWebPreviewPipOpen(false);
            setSplitOpen(false);
            setLivePreviewOpen(true);
          }}
          onClose={() => setWebPreviewPipOpen(false)}
        >
          <Suspense fallback={null}>
            <WebPreviewPane
              files={liveFiles}
              activeFile={primaryFile}
              selectedHtmlPath={previewHtmlPath}
              revision={liveRevision}
              onSelectHtmlPath={setPreviewHtmlPath}
              onImportAssets={handleImportAssets}
              onConsoleMessage={handlePreviewConsole}
              onExportSuccess={(name) => showToast(`Đã xuất tệp ${name} độc lập`, 'success')}
              onClose={() => setWebPreviewPipOpen(false)}
              isPip
            />
          </Suspense>
        </FloatingPipWindow>
      )}

      {floatingPipEnabled && mdPreviewPipOpen && !showHomeScreen && (() => {
        const mdFile =
          (mdPreviewPipPath ? liveFiles.find((f) => f.path === mdPreviewPipPath) : undefined) ||
          (primaryFile?.language === 'markdown'
            ? liveFiles.find((f) => f.path === primaryFile.path) || primaryFile
            : undefined);
        if (!mdFile) return null;
        return (
          <FloatingPipWindow
            title={`${mdFile.name} (PiP)`}
            icon={<BookOpen size={13} />}
            initialWidth={560}
            initialHeight={560}
            initialPosition="center"
            dockIcon="right"
            zIndex={105}
            storageKey="md-preview"
            onDockBack={() => {
              setMdPreviewPipOpen(false);
              setSplitOpen(false);
              setLivePreviewOpen(false);
              if (primaryFile?.path !== mdFile.path) {
                openFileInActivePane(mdFile);
              }
              setMarkdownPreviewOpen(true);
            }}
            onClose={() => setMdPreviewPipOpen(false)}
          >
            <Suspense fallback={null}>
              <MarkdownPreviewPane
                file={mdFile}
                files={liveFiles}
                onClose={() => setMdPreviewPipOpen(false)}
                isPip
              />
            </Suspense>
          </FloatingPipWindow>
        );
      })()}

      {/* MAGIC KEYBOARD HOLD-⌘ SHORTCUTS HUD */}
      {shortcutsHudMounted && (
        <Suspense fallback={null}>
          <KeyboardShortcutsHud
            open={shortcutsHudOpen}
            isHoldMode={shortcutsHudHoldMode}
            onClose={() => {
              setShortcutsHudOpen(false);
              setShortcutsHudHoldMode(false);
            }}
          />
        </Suspense>
      )}

      {/* IPADOS SPLIT VIEW DRAG & DROP OVERLAY */}
      <DropZoneOverlay />

      {settingsOpen && (
        <Suspense fallback={null}>
          <SettingsModal
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            mode={mode}
            onChangeMode={handleSwitchMode}
            editorSettings={editorSettings}
            onUpdateEditor={setEditorSettings}
            compilerSettings={compilerSettings}
            onUpdateCompiler={handleUpdateCompiler}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            uiTheme={uiTheme}
            onChangeUiTheme={handleChangeUiTheme}
            uiDensity={uiDensity}
            onChangeUiDensity={setUiDensity}
            typingSound={typingSound}
            onChangeTypingSound={setTypingSound}
            hapticsEnabled={hapticsEnabled}
            onChangeHapticsEnabled={handleChangeHapticsEnabled}
            onSyncDeviceFiles={handleSyncDeviceFiles}
            isSyncingFiles={isSyncingFiles}
            linkedIosFolder={linkedIosFolder}
            onPickIosFolder={handlePickIosFolder}
            onPushIosFolder={handlePushIosFolder}
            onPullIosFolder={handlePullIosFolder}
            onUnlinkIosFolder={handleUnlinkIosFolder}
            spotlightIndexedCount={spotlightIndexedCount}
            onReindexSpotlight={() => void syncSpotlightIndexNow(true)}
            onPreloadOfflineCpp={handlePreloadOfflineCpp}
            offlineCppState={offlineCppState}
            offlineCppPercent={offlineCppPercent}
            visualPrefs={visualPrefs}
            onUpdateVisualPrefs={handleUpdateVisualPrefs}
            aiSettings={aiSettings}
            onUpdateAiSettings={handleUpdateAiSettings}
            githubSettings={githubSettings}
            onOpenGitHubPanel={handleOpenGitHubPanel}
            onOpenGoogleDrive={handleOpenGoogleDrive}
            hdWallpaperUrl={hdWallpaperUrl}
            onInsertSnippet={activeFile && activeFile.language !== 'asset' ? handleInsertAiCode : undefined}
          />
        </Suspense>
      )}

      {renderCommandPalette}

      {/* #5 STAGE MANAGER FLOATING PIP CONSOLE WINDOW (MAGNETIC CORNER SNAP) */}
      {floatingPipEnabled && consolePipOpen && !showHomeScreen && (
        <FloatingPipWindow
          title={isActiveFileSql ? 'SQL Studio (PiP)' : pick('Console & Tests (PiP)', 'Console & Tests (PiP)')}
          icon={isActiveFileSql ? <Database size={13} /> : <Terminal size={13} />}
          zIndex={105}
          storageKey="console"
          onDockBack={() => {
            setConsolePipOpen(false);
            setBottomOpen(true);
          }}
          onClose={() => {
            setConsolePipOpen(false);
            setBottomOpen(false);
          }}
        >
          {isActiveFileSql ? (
            <Suspense fallback={null}>
              <SqlStudioPane {...sqlStudioBaseProps} />
            </Suspense>
          ) : (
            <BottomPanel
              mode={mode}
              logs={logs}
              diagnostics={allDiagnostics}
              isRunning={isRunning}
              lastElapsedMs={lastElapsedMs}
              stdinPreset={stdinPreset}
              autoEof={autoEof}
              testCases={activeTestCases}
              testResults={activeTestResults}
              isRunningTests={isRunningTests}
              onChangeTestCases={handleChangeActiveTestCases}
              onRunAllTests={handleRunAllTests}
              onRunSingleTest={handleRunSingleTest}
              onChangeStdinPreset={setStdinPreset}
              onChangeAutoEof={setAutoEof}
              onRunWithInput={handleRun}
              onSendStdin={handleSendStdin}
              onSendEof={handleSendEof}
              isWaitingForInput={isWaitingForInput}
              hideVirtualKeyboard={Boolean(editorSettings.hardwareKeyboardMode)}
              onKill={handleKill}
              onClear={() => {
                setLogs([]);
                setSqlResult(null);
                setLastElapsedMs(null);
              }}
              onJumpToDiagnostic={(d) => {
                const found = files.find((f) => f.uri === d.uri);
                if (found) openFileInActivePane(found);
                setTimeout(() => {
                  activeEditorRef.current?.revealLineInCenter(d.line);
                  activeEditorRef.current?.setPosition({ lineNumber: d.line, column: d.column });
                  activeEditorRef.current?.focus();
                }, 40);
              }}
              requestedTab={requestedConsoleTab}
              onAskAiError={aiSettings.showDockButton ? handleAskAiAboutError : undefined}
              isCppOrC={isActiveFileCppOrC}
              debugLocal={Boolean(compilerSettings.debugLocal)}
              onToggleDebugLocal={handleToggleDebugLocal}
              sanitizer={Boolean(compilerSettings.sanitizer)}
              onToggleSanitizer={handleToggleSanitizer}
              timeLimitMs={compilerSettings.timeLimitMs || 2000}
              onChangeTimeLimitMs={handleChangeTimeLimitMs}
              onOpenStlCheatSheet={dsaModeEnabled ? () => setStlCheatSheetOpen(true) : undefined}
              onAskAiEdgeTests={
                aiSettings.showDockButton ? () => handleTriggerAiCoachAction('edge-tests') : undefined
              }
              onExplainFailedTest={aiSettings.showDockButton ? handleExplainFailedTest : undefined}
            />
          )}
        </FloatingPipWindow>
      )}
      </div>
    </>
  );
  })();

  return (
    <>
      {activeScreenView}
      {renderFeedbackIsland(breakpoint === 'mobile')}
      <HeroMorphOverlay morph={heroMorph} onDone={handleHeroMorphDone} />
    </>
  );
}