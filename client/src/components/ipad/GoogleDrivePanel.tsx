import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  CloudUpload,
  CloudDownload,
  RefreshCw,
  Folder,
  FileText,
  Database,
  Image as ImageIcon,
  FileCode2,
  Search,
  Check,
  Copy,
  Trash2,
  LogOut,
  KeyRound,
  ClipboardPaste,
  ChevronRight,
  ArrowLeft,
  HardDrive,
  History,
  BookOpen,
  Upload,
  ExternalLink,
  AlertCircle,
  AlertTriangle,
  Users,
  Star,
  FileArchive,
  Send,
  FileSpreadsheet,
  Presentation,
  Clock,
  PictureInPicture2,
  SlidersHorizontal,
  FolderPlus,
  MoreHorizontal,
  Pencil,
  Download,
  Tag,
  Eye
} from 'lucide-react';
import { GoogleDriveLogo } from '../GoogleDriveLogo';
import {
  AppDriveFolderTree,
  DriveBrowseSource,
  DriveFileCategory,
  DriveFileItem,
  DriveProgressCallback,
  GOOGLE_DOC_MIME,
  GOOGLE_SHEETS_MIME,
  GOOGLE_SLIDES_MIME,
  GoogleDriveConfig,
  GoogleDriveSession,
  addRecentDrivePdf,
  createCompactImageThumbnailUrl,
  createDriveFolder,
  downloadDriveFileBlob,
  ensureAppDriveFolders,
  exportDriveFileBlob,
  formatDriveBytes,
  getEnvGoogleClientId,
  getGoogleWorkspaceExportInfo,
  isAbortError,
  isDriveAuthError,
  listDriveFiles,
  loadGoogleDriveConfig,
  loadGoogleDriveSession,
  renameDriveFile,
  saveGoogleDriveConfig,
  saveGoogleDriveSession,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  toggleDriveFileStar,
  trashDriveFile,
  uploadToGoogleDrive
} from '../../services/googleDriveSync';
import {
  compressBackupJson,
  decompressBackupBlob,
  exportAllWorkspacesBundle,
  importAllWorkspacesBundle
} from '../../services/indexedDbWorkspace';
import { loadHdWallpaperBlob } from '../../utils/wallpaperVault';
import {
  CachedPdfMeta,
  clearPdfCache,
  getCachedPdfRecord,
  listCachedPdfMetas,
  removeCachedPdf,
  saveCachedPdfBlob
} from '../../utils/pdfCacheVault';
import { buildZipBlob } from '../../utils/zipExporter';
import { WorkspaceFile } from '../../types/ide';
import { useI18n } from '../../utils/i18n';
import { islandLiveActions } from '../../utils/islandLiveStore';
import { hapticLight } from '../../utils/iosNative';
import {
  isNativeIpadBridgeAvailable,
  openBlobInNativeQuickLook
} from '../../utils/nativeIpadBridge';

export type DrivePanelTab = 'backup' | 'files' | 'pdfs' | 'wallpapers';

interface GoogleDrivePanelProps {
  activeFile: WorkspaceFile | null;
  getActiveFileLiveContent?: () => string | null;
  onFlushBeforeBackup?: () => Promise<void>;
  workspaceFiles?: Array<{ path: string; content: string }>;
  workspaceName?: string;
  initialTab?: DrivePanelTab;
  onImportWorkspaceFile: (fileName: string, content: string, isBinaryDataUrl?: boolean) => Promise<void>;
  onOpenSqliteFromDrive: (bytes: Uint8Array, fileName: string) => Promise<void>;
  onOpenPdfFromDrive: (
    blob: Blob,
    fileName: string,
    size?: number,
    meta?: { id?: string; fromCache?: boolean }
  ) => void;
  onApplyHdWallpaper: (blob: Blob, fileName: string) => Promise<void>;
  onBackupRestored: () => Promise<void>;
  onNotify: (msg: string, tone?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
  onPopOutPip?: () => void;
  activePdfName?: string | null;
  onResumeActivePdf?: () => void;
  isPip?: boolean;
  isSheet?: boolean;
}

interface TransferState {
  label: string;
  loaded?: number;
  total?: number;
  percent?: number;
  cancellable?: boolean;
}

type DriveSortBy = 'modified' | 'name' | 'size';

function sanitizeBackupLabel(raw: string): string {
  return raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '')
    .replace(/\s+/g, '_')
    .slice(0, 40)
    .replace(/^_+|_+$/g, '');
}

function parseBackupDisplay(name: string): { title: string; subtitle?: string } {
  const withoutExt = name.replace(/\.json(?:\.gz)?$/i, '');
  const tagged = withoutExt.match(/^CodeWithYou_v\d+_(\d{4}-\d{2}-\d{2}_\d{2}-\d{2}(?:-\d{2})?)__(.+)$/);
  if (tagged) {
    return { title: tagged[2].replace(/_/g, ' '), subtitle: tagged[1].replace(/_/g, ' ') };
  }
  const safety = withoutExt.match(/^_Safety_BeforeRestore_(.+)$/);
  if (safety) {
    return { title: `Safety · ${safety[1].replace(/_/g, ' ')}` };
  }
  return { title: name };
}

function formatDriveWriteError(err: unknown, fallback: string): string {
  const msg = err instanceof Error ? err.message : '';
  if (/\b(403|404)\b/.test(msg)) {
    return 'Google Drive chỉ cho phép sửa/xóa tệp do Code With You tạo (quyền drive.file).';
  }
  return msg || fallback;
}

const FOLDER_MIME = 'application/vnd.google-apps.folder';
const LARGE_SQLITE_WARN_BYTES = 100 * 1024 * 1024;
const THUMB_FALLBACK_MAX_BYTES = 6 * 1024 * 1024;
const BACKUP_REMINDER_MS = 24 * 60 * 60 * 1000;
const HAIRLINE_COLOR = 'color-mix(in srgb, var(--text-primary) 6%, transparent)';

/** 2-way elastic spring reveal drawer matching GitHubPanel & Settings morph physics */
const DriveSpringDrawer: React.FC<{
  open: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ open, className = '', children }) => {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);
  const [height, setHeight] = useState<number>(0);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const unmountRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      if (unmountRef.current) {
        window.clearTimeout(unmountRef.current);
        unmountRef.current = null;
      }
      setMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (innerRef.current && innerRef.current.scrollHeight > 0) {
          setHeight(innerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => setExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (mounted) {
      if (innerRef.current && innerRef.current.scrollHeight > 0) {
        setHeight(innerRef.current.scrollHeight);
      }
      const raf = window.requestAnimationFrame(() => setExpanded(false));
      unmountRef.current = window.setTimeout(() => {
        unmountRef.current = null;
        setMounted(false);
      }, 300);
      return () => {
        window.cancelAnimationFrame(raf);
        if (unmountRef.current) {
          window.clearTimeout(unmountRef.current);
          unmountRef.current = null;
        }
      };
    }
  }, [open, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      if (el.scrollHeight > 0) setHeight(el.scrollHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);

  if (!mounted) return null;

  return (
    <div
      style={{
        height: expanded ? `${height}px` : '0px',
        opacity: expanded ? 1 : 0,
        overflow: 'hidden',
        transition: expanded
          ? 'height 0.38s cubic-bezier(0.32, 1.14, 0.38, 1), opacity 0.22s ease'
          : 'height 0.26s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.16s ease'
      }}
      className={`shrink-0 ${className}`}
    >
      <div
        ref={innerRef}
        style={{
          transform: expanded ? 'scale(1) translate3d(0, 0, 0)' : 'scale(0.95) translate3d(0, -6px, 0)',
          filter: expanded ? 'blur(0px)' : 'blur(4px)',
          transformOrigin: 'top center',
          transition: expanded
            ? 'transform 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.02s, filter 0.22s ease 0.02s'
            : 'transform 0.2s cubic-bezier(0.32, 0.72, 0, 1), filter 0.14s ease'
        }}
      >
        {children}
      </div>
    </div>
  );
};

const DriveSwitch: React.FC<{ checked: boolean }> = ({ checked }) => (
  <span
    style={{
      backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-elevated)'
    }}
    className="w-[38px] h-[22px] rounded-full p-[2.5px] flex items-center transition-colors duration-200 shrink-0"
  >
    <span
      className={`w-[17px] h-[17px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
        checked ? 'translate-x-[16px]' : 'translate-x-0'
      }`}
    />
  </span>
);

function useDriveMorphPopover(open: boolean, initialHeight: number) {
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [morphPulse, setMorphPulse] = useState(false);
  const [contentHeight, setContentHeight] = useState(initialHeight);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const triggerPulse = () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      setMorphPulse(true);
      pulseTimerRef.current = window.setTimeout(() => setMorphPulse(false), 380);
    };

    if (open) {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
      setMounted(true);
      triggerPulse();
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (innerRef.current && innerRef.current.scrollHeight > 40) {
          setContentHeight(innerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => setExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (mounted) {
      triggerPulse();
      setExpanded(false);
      unmountTimerRef.current = window.setTimeout(() => {
        unmountTimerRef.current = null;
        setMounted(false);
      }, 320);
    }

    return () => {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
    };
  }, [open, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const el = innerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      if (el.scrollHeight > 40) setContentHeight(el.scrollHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  return { mounted, expanded, morphPulse, contentHeight, innerRef };
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function formatShortDate(isoOrTs?: string | number): string {
  if (!isoOrTs) return '';
  const d = new Date(isoOrTs);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function makeTimestamp(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}-${pad(now.getMinutes())}`;
}

function appendExtIfMissing(name: string, ext: string): string {
  return name.toLowerCase().endsWith(ext.toLowerCase()) ? name : `${name}${ext}`;
}

/**
 * Private-safe Drive image thumbnail: tries `thumbnailLink` first, falls back to authenticated
 * `alt=media` downscaled to 320px for images <= 6 MB, and otherwise displays a clean placeholder.
 */
const DriveWallpaperThumb: React.FC<{ item: DriveFileItem; accessToken: string }> = React.memo(
  ({ item, accessToken }) => {
    const [mode, setMode] = useState<'link' | 'fallback' | 'placeholder'>(() =>
      item.thumbnailLink ? 'link' : 'fallback'
    );
    const [fallbackUrl, setFallbackUrl] = useState<string>('');

    useEffect(() => {
      if (mode !== 'fallback') return;
      if (item.size !== undefined && item.size > THUMB_FALLBACK_MAX_BYTES) {
        setMode('placeholder');
        return;
      }
      const ac = new AbortController();
      let createdUrl = '';
      let cancelled = false;
      void (async () => {
        try {
          const blob = await downloadDriveFileBlob(accessToken, item.id, { signal: ac.signal });
          if (cancelled) return;
          createdUrl = await createCompactImageThumbnailUrl(blob, 320);
          if (cancelled) {
            if (createdUrl) URL.revokeObjectURL(createdUrl);
            return;
          }
          if (createdUrl) {
            setFallbackUrl(createdUrl);
          } else {
            setMode('placeholder');
          }
        } catch {
          if (!cancelled) setMode('placeholder');
        }
      })();
      return () => {
        cancelled = true;
        ac.abort();
        if (createdUrl) URL.revokeObjectURL(createdUrl);
      };
    }, [mode, accessToken, item.id, item.size]);

    if (mode === 'link' && item.thumbnailLink) {
      return (
        <img
          src={item.thumbnailLink}
          alt={item.name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setMode('fallback')}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      );
    }
    if (mode === 'fallback' && fallbackUrl) {
      return (
        <img
          src={fallbackUrl}
          alt={item.name}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      );
    }
    return <ImageIcon size={22} className="opacity-30" />;
  }
);

export const GoogleDrivePanel: React.FC<GoogleDrivePanelProps> = ({
  activeFile,
  getActiveFileLiveContent,
  onFlushBeforeBackup,
  workspaceFiles,
  workspaceName,
  initialTab = 'backup',
  onImportWorkspaceFile,
  onOpenSqliteFromDrive,
  onOpenPdfFromDrive,
  onApplyHdWallpaper,
  onBackupRestored,
  onNotify,
  onClose,
  onPopOutPip,
  activePdfName,
  onResumeActivePdf,
  isPip = false,
  isSheet = false
}) => {
  const { pick } = useI18n();
  const hasEnvClientId = Boolean(getEnvGoogleClientId());

  const [config, setConfig] = useState<GoogleDriveConfig>(() => loadGoogleDriveConfig());
  const [session, setSession] = useState<GoogleDriveSession | null>(() => loadGoogleDriveSession());
  const [activeTab, setActiveTab] = useState<DrivePanelTab>(initialTab);
  const [setupOpen, setSetupOpen] = useState<boolean>(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [draftClientId, setDraftClientId] = useState<string>(() => loadGoogleDriveConfig().clientId);
  const [draftReadWhole, setDraftReadWhole] = useState<boolean>(
    () => loadGoogleDriveConfig().readWholeDrive
  );
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  const [transfer, setTransfer] = useState<TransferState | null>(null);
  const [loadingTab, setLoadingTab] = useState<DrivePanelTab | null>(null);
  const [isDragOverPanel, setIsDragOverPanel] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authExpiredBanner, setAuthExpiredBanner] = useState(false);
  const [minutesLeft, setMinutesLeft] = useState<number | null>(null);
  const [folders, setFolders] = useState<AppDriveFolderTree | null>(null);

  // Confirmations
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [confirmTrashKey, setConfirmTrashKey] = useState<string | null>(null);
  const [confirmLargeSqlite, setConfirmLargeSqlite] = useState<DriveFileItem | null>(null);

  // Tab 1: Backups & Snapshots
  const [backupFiles, setBackupFiles] = useState<DriveFileItem[]>([]);
  const [backupsNextToken, setBackupsNextToken] = useState<string | undefined>(undefined);
  const [snapshotFiles, setSnapshotFiles] = useState<DriveFileItem[]>([]);
  const [backupLabelOpen, setBackupLabelOpen] = useState(false);
  const [backupLabelDraft, setBackupLabelDraft] = useState('');

  // Tab 2: Drive File Browser
  const [browseSource, setBrowseSource] = useState<DriveBrowseSource>('my-drive');
  const [folderStack, setFolderStack] = useState<Array<{ id: string; name: string }>>([
    { id: 'root', name: 'My Drive' }
  ]);
  const [fileCategory, setFileCategory] = useState<DriveFileCategory>('all');
  const [fileSortBy, setFileSortBy] = useState<DriveSortBy>('modified');
  const [fileSearch, setFileSearch] = useState('');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderDraft, setNewFolderDraft] = useState('');
  const [renamingItem, setRenamingItem] = useState<DriveFileItem | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [itemMenuState, setItemMenuState] = useState<{
    item: DriveFileItem;
    top: number;
    left: number;
    openUp: boolean;
  } | null>(null);
  const [itemMenuConfirmTrash, setItemMenuConfirmTrash] = useState(false);
  const itemMenuRef = useRef<HTMLDivElement | null>(null);
  const lastItemMenuRef = useRef<typeof itemMenuState>(null);
  if (itemMenuState) lastItemMenuRef.current = itemMenuState;
  const itemMenuPopover = useDriveMorphPopover(Boolean(itemMenuState), 216);
  const [driveFiles, setDriveFiles] = useState<DriveFileItem[]>([]);
  const [filesNextToken, setFilesNextToken] = useState<string | undefined>(undefined);

  // Tab 3: PDFs & Offline Cache
  const [pdfSearch, setPdfSearch] = useState('');
  const [pdfFiles, setPdfFiles] = useState<DriveFileItem[]>([]);
  const [pdfsNextToken, setPdfsNextToken] = useState<string | undefined>(undefined);
  const [cachedPdfs, setCachedPdfs] = useState<CachedPdfMeta[]>([]);

  // Tab 4: 4K Wallpapers
  const [wallpaperScope, setWallpaperScope] = useState<'app' | 'all'>('app');
  const [wallpaperFiles, setWallpaperFiles] = useState<DriveFileItem[]>([]);
  const [wallpapersNextToken, setWallpapersNextToken] = useState<string | undefined>(undefined);

  const uploadDatasetInputRef = useRef<HTMLInputElement | null>(null);
  const uploadWallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const localPdfInputRef = useRef<HTMLInputElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);
  const listAbortRef = useRef<AbortController | null>(null);
  const fileSearchInitRef = useRef(false);
  const pdfSearchInitRef = useRef(false);

  // Elastic sliding tab pill & container-aware responsive layout
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [layoutTier, setLayoutTier] = useState<'narrow' | 'wide' | 'xwide'>('narrow');
  const [filterMenuOpen, setFilterMenuOpen] = useState(false);
  const filterRootRef = useRef<HTMLDivElement | null>(null);
  const filterPopover = useDriveMorphPopover(filterMenuOpen && activeTab === 'files', 228);
  const tabTrackRef = useRef<HTMLDivElement | null>(null);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tabPill, setTabPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false
  });

  const isWide = layoutTier !== 'narrow';
  const inlineTabs = Boolean(session) && (isPip ? layoutTier !== 'narrow' : layoutTier === 'xwide');
  const isBusy = Boolean(transfer);
  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const reloadCachedPdfs = useCallback(async () => {
    const list = await listCachedPdfMetas();
    setCachedPdfs(list);
  }, []);

  useEffect(() => {
    void reloadCachedPdfs();
  }, [reloadCachedPdfs]);

  useEffect(() => {
    return () => {
      activeAbortRef.current?.abort();
      listAbortRef.current?.abort();
    };
  }, []);

  // Track OAuth session remaining time
  useEffect(() => {
    if (!session) {
      setMinutesLeft(null);
      return;
    }
    const update = () => {
      const diffMs = session.expiresAt - Date.now();
      if (diffMs <= 60_000) {
        setMinutesLeft(0);
        setAuthExpiredBanner(true);
      } else {
        setMinutesLeft(Math.ceil(diffMs / 60_000));
      }
    };
    update();
    const id = window.setInterval(update, 30_000);
    return () => window.clearInterval(id);
  }, [session]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      const next: 'narrow' | 'wide' | 'xwide' = w >= 760 ? 'xwide' : w >= 580 ? 'wide' : 'narrow';
      setLayoutTier((prev) => (prev === next ? prev : next));
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (!filterMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (filterRootRef.current && !filterRootRef.current.contains(e.target as Node)) {
        setFilterMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [filterMenuOpen]);

  useEffect(() => {
    setFilterMenuOpen(false);
    setItemMenuState(null);
    setItemMenuConfirmTrash(false);
  }, [activeTab]);

  useEffect(() => {
    if (!itemMenuState) return;
    const close = () => {
      setItemMenuState(null);
      setItemMenuConfirmTrash(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (itemMenuRef.current && !itemMenuRef.current.contains(e.target as Node)) {
        close();
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', close);
    };
  }, [itemMenuState]);

  useLayoutEffect(() => {
    if (!session) return;
    const measure = () => {
      const btn = tabBtnRefs.current[activeTab];
      if (!btn) return;
      const nextLeft = btn.offsetLeft;
      const nextWidth = btn.offsetWidth;
      setTabPill((prev) =>
        prev.ready && prev.left === nextLeft && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth, ready: true }
      );
    };
    measure();
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    const trackEl = tabTrackRef.current;
    const ro = trackEl && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (ro && trackEl) ro.observe(trackEl);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [activeTab, session, isPip, layoutTier]);

  const handleApiError = useCallback(
    (err: unknown, fallback: string) => {
      if (isAbortError(err)) {
        islandLiveActions.clearSyncIfSyncing('drive');
        onNotify(pick('Đã hủy thao tác Google Drive', 'Cancelled Drive transfer'), 'info');
        return;
      }
      if (isDriveAuthError(err)) {
        setAuthExpiredBanner(true);
        setSession(null);
        const expiredMsg = pick(
          'Phiên đăng nhập Google Drive đã hết hạn (sau 1 giờ). Bấm "Kết nối lại" để tiếp tục.',
          'Google Drive session expired. Click "Reconnect" to continue.'
        );
        setErrorMsg(expiredMsg);
        islandLiveActions.failSync('drive', pick('Phiên Google Drive đã hết hạn', 'Drive session expired'));
        return;
      }
      const msg = err instanceof Error && err.message ? err.message : fallback;
      setErrorMsg(msg);
      islandLiveActions.failSync('drive', msg);
    },
    [onNotify, pick]
  );

  const startTransfer = useCallback(
    (label: string, cancellable = true): { signal: AbortSignal; onProgress: DriveProgressCallback } => {
      activeAbortRef.current?.abort();
      const ac = new AbortController();
      activeAbortRef.current = ac;
      setErrorMsg(null);
      setTransfer({ label, cancellable });
      islandLiveActions.startSync({
        provider: 'drive',
        label,
        percent: null,
        onCancel: cancellable ? () => ac.abort() : undefined
      });
      const onProgress: DriveProgressCallback = (loaded, total, percent) => {
        setTransfer({ label, loaded, total, percent, cancellable });
        islandLiveActions.updateSync({
          label,
          percent: typeof percent === 'number' ? percent : null
        });
      };
      return { signal: ac.signal, onProgress };
    },
    []
  );

  const endTransfer = useCallback((doneLabel?: string) => {
    activeAbortRef.current = null;
    setTransfer(null);
    if (doneLabel) {
      islandLiveActions.finishSync({ provider: 'drive', label: doneLabel });
    } else {
      islandLiveActions.clearSyncIfSyncing('drive');
    }
  }, []);

  const cancelActiveTransfer = useCallback(() => {
    activeAbortRef.current?.abort();
  }, []);

  const ensureReadyFolders = useCallback(async (tok: string): Promise<AppDriveFolderTree> => {
    const tree = await ensureAppDriveFolders(tok);
    setFolders(tree);
    return tree;
  }, []);

  /* ==================== TAB FETCHERS ==================== */

  const refreshBackupsTab = useCallback(
    async (tok: string, appendToken?: string) => {
      setErrorMsg(null);
      if (!appendToken) {
        setLoadingTab('backup');
      }
      try {
        const tree = await ensureReadyFolders(tok);
        if (appendToken) {
          const more = await listDriveFiles(tok, {
            folderId: tree.backupsId,
            pageSize: 25,
            pageToken: appendToken
          });
          setBackupFiles((prev) => [...prev, ...more.files.filter((f) => f.mimeType !== FOLDER_MIME)]);
          setBackupsNextToken(more.nextPageToken);
        } else {
          const [bks, snaps] = await Promise.all([
            listDriveFiles(tok, { folderId: tree.backupsId, pageSize: 25 }),
            listDriveFiles(tok, { folderId: tree.snapshotsId, pageSize: 25 })
          ]);
          setBackupFiles(bks.files.filter((f) => f.mimeType !== FOLDER_MIME));
          setBackupsNextToken(bks.nextPageToken);
          setSnapshotFiles(snaps.files.filter((f) => f.mimeType !== FOLDER_MIME));
        }
      } catch (err) {
        handleApiError(err, 'Lỗi tải danh sách Google Drive');
      } finally {
        setLoadingTab((cur) => (cur === 'backup' ? null : cur));
      }
    },
    [ensureReadyFolders, handleApiError]
  );

  const refreshFilesTab = useCallback(
    async (
      tok: string,
      opts?: {
        folderId?: string;
        source?: DriveBrowseSource;
        category?: DriveFileCategory;
        query?: string;
        pageToken?: string;
      }
    ) => {
      listAbortRef.current?.abort();
      const ac = new AbortController();
      listAbortRef.current = ac;
      setErrorMsg(null);
      const isAppend = Boolean(opts?.pageToken);
      if (!isAppend) {
        setLoadingTab('files');
      }
      try {
        const src = opts?.source ?? browseSource;
        const targetFolder = opts?.folderId ?? folderStack[folderStack.length - 1]?.id ?? 'root';
        const cat = opts?.category ?? fileCategory;
        const q = opts?.query ?? fileSearch;
        const res = await listDriveFiles(tok, {
          source: src,
          folderId: q.trim() ? undefined : targetFolder,
          category: cat,
          searchQuery: q,
          pageSize: 50,
          pageToken: opts?.pageToken,
          signal: ac.signal
        });
        setDriveFiles((prev) => (isAppend ? [...prev, ...res.files] : res.files));
        setFilesNextToken(res.nextPageToken);
      } catch (err) {
        if (!isAbortError(err)) handleApiError(err, 'Không thể liệt kê tệp trên Drive');
      } finally {
        if (listAbortRef.current === ac) {
          listAbortRef.current = null;
          setLoadingTab((cur) => (cur === 'files' ? null : cur));
        }
      }
    },
    [browseSource, folderStack, fileCategory, fileSearch, handleApiError]
  );

  const refreshPdfsTab = useCallback(
    async (tok: string, q?: string, pageToken?: string) => {
      listAbortRef.current?.abort();
      const ac = new AbortController();
      listAbortRef.current = ac;
      setErrorMsg(null);
      const isAppend = Boolean(pageToken);
      if (!isAppend) {
        setLoadingTab('pdfs');
      }
      try {
        const res = await listDriveFiles(tok, {
          category: 'pdf',
          searchQuery: q ?? pdfSearch,
          pageSize: 40,
          pageToken,
          signal: ac.signal
        });
        setPdfFiles((prev) => (isAppend ? [...prev, ...res.files] : res.files));
        setPdfsNextToken(res.nextPageToken);
      } catch (err) {
        if (!isAbortError(err)) handleApiError(err, 'Không thể tải danh sách PDF');
      } finally {
        if (listAbortRef.current === ac) {
          listAbortRef.current = null;
          setLoadingTab((cur) => (cur === 'pdfs' ? null : cur));
        }
      }
    },
    [pdfSearch, handleApiError]
  );

  const refreshWallpapersTab = useCallback(
    async (tok: string, scope?: 'app' | 'all', pageToken?: string) => {
      setErrorMsg(null);
      const isAppend = Boolean(pageToken);
      if (!isAppend) {
        setLoadingTab('wallpapers');
      }
      try {
        const tree = await ensureReadyFolders(tok);
        const effScope = scope ?? wallpaperScope;
        const res = await listDriveFiles(tok, {
          folderId: effScope === 'app' ? tree.wallpapersId : undefined,
          category: 'image',
          pageSize: 30,
          pageToken
        });
        const imgs = res.files.filter((f) => f.mimeType !== FOLDER_MIME);
        setWallpaperFiles((prev) => (isAppend ? [...prev, ...imgs] : imgs));
        setWallpapersNextToken(res.nextPageToken);
      } catch (err) {
        handleApiError(err, 'Không thể tải danh sách ảnh nền');
      } finally {
        setLoadingTab((cur) => (cur === 'wallpapers' ? null : cur));
      }
    },
    [ensureReadyFolders, wallpaperScope, handleApiError]
  );

  // Auto-load active tab when signed in
  useEffect(() => {
    if (!session) return;
    if (activeTab === 'backup') {
      void refreshBackupsTab(session.accessToken);
    } else if (activeTab === 'files') {
      void refreshFilesTab(session.accessToken);
    } else if (activeTab === 'pdfs') {
      void refreshPdfsTab(session.accessToken);
    } else if (activeTab === 'wallpapers') {
      void refreshWallpapersTab(session.accessToken);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.accessToken, activeTab]);

  // Debounced live search on Files tab
  useEffect(() => {
    if (!fileSearchInitRef.current) {
      fileSearchInitRef.current = true;
      return;
    }
    if (!session || activeTab !== 'files') return;
    const t = window.setTimeout(() => {
      void refreshFilesTab(session.accessToken, { query: fileSearch });
    }, 360);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileSearch]);

  // Debounced live search on PDFs tab
  useEffect(() => {
    if (!pdfSearchInitRef.current) {
      pdfSearchInitRef.current = true;
      return;
    }
    if (!session || activeTab !== 'pdfs') return;
    const t = window.setTimeout(() => {
      void refreshPdfsTab(session.accessToken, pdfSearch);
    }, 360);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfSearch]);

  /* ==================== AUTH ==================== */

  const handleSignIn = async (forcePrompt = false, hintEmail?: string) => {
    setErrorMsg(null);
    setTransfer({ label: pick('Đang kết nối Google Drive...', 'Connecting to Google Drive...'), cancellable: false });
    try {
      const { session: nextSession, config: nextConfig } = await signInWithGoogleDrive(
        draftClientId || config.clientId,
        draftReadWhole,
        forcePrompt,
        hintEmail
      );
      setSession(nextSession);
      setConfig(nextConfig);
      setAuthExpiredBanner(false);
      setSetupOpen(false);
      onNotify(
        pick(
          `Đã kết nối Google Drive (${nextConfig.userEmail || 'Thành công'})`,
          `Connected Google Drive (${nextConfig.userEmail || 'Success'})`
        ),
        'success'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đăng nhập Google Drive thất bại.');
    } finally {
      setTransfer(null);
    }
  };

  const handleSignOut = () => {
    activeAbortRef.current?.abort();
    signOutGoogleDrive();
    setSession(null);
    setFolders(null);
    setAuthExpiredBanner(false);
    setSetupOpen(false);
    onNotify(pick('Đã ngắt kết nối Google Drive', 'Signed out of Google Drive'), 'info');
  };

  /* ==================== ACTION 1: FULL IDE BACKUP, SNAPSHOT & ZIP ==================== */

  const packCurrentIdeBackup = useCallback(async () => {
    await onFlushBeforeBackup?.();
    const bundle = await exportAllWorkspacesBundle();
    const packed = await compressBackupJson(JSON.stringify(bundle));
    return { bundle, packed };
  }, [onFlushBeforeBackup]);

  const handleCreateFullBackup = async () => {
    if (!session) return;
    const { signal, onProgress } = startTransfer(
      pick('Đang nén & tải bản sao lưu lên Drive...', 'Compressing & uploading full IDE backup...')
    );
    try {
      const tree = await ensureReadyFolders(session.accessToken);
      const { bundle, packed } = await packCurrentIdeBackup();
      const labelSlug = sanitizeBackupLabel(backupLabelDraft);
      const fileName = `CodeWithYou_v3_${makeTimestamp()}${labelSlug ? `__${labelSlug}` : ''}${packed.ext}`;
      await uploadToGoogleDrive(session.accessToken, {
        name: fileName,
        mimeType: packed.mimeType,
        body: packed.blob,
        parentId: tree.backupsId,
        onProgress,
        signal
      });
      const updatedCfg = saveGoogleDriveConfig({ lastBackupAt: Date.now() });
      setConfig(updatedCfg);
      setBackupLabelDraft('');
      setBackupLabelOpen(false);

      // Auto-prune oldest non-starred backups if user set a retention limit
      let prunedCount = 0;
      const keepLimit = updatedCfg.maxBackupsToKeep || 0;
      if (keepLimit > 0) {
        try {
          const allBks = await listDriveFiles(session.accessToken, { folderId: tree.backupsId, pageSize: 100 });
          const candidates = allBks.files.filter((f) => f.mimeType !== FOLDER_MIME && !f.starred);
          const toTrash = candidates.slice(keepLimit, keepLimit + 20);
          for (const old of toTrash) {
            try {
              await trashDriveFile(session.accessToken, old.id);
              prunedCount++;
            } catch {
              // ignore individual prune errors
            }
          }
        } catch {
          // ignore prune scan failure
        }
      }

      const sizeNote = packed.compressed
        ? `${formatDriveBytes(packed.blob.size)} gzip (gốc ${formatDriveBytes(packed.rawBytes)})`
        : formatDriveBytes(packed.blob.size);
      const pruneNote = prunedCount > 0 ? pick(` · Đã dọn ${prunedCount} bản cũ`, ` · Pruned ${prunedCount} old`) : '';
      const backupDoneLabel = pick(
        `Đã sao lưu ${bundle.profiles.length} Workspace lên Drive`,
        `Backed up ${bundle.profiles.length} workspace(s) to Drive`
      );
      onNotify(
        pick(
          `Đã sao lưu ${bundle.profiles.length} Workspace · ${sizeNote}${pruneNote}`,
          `Backed up ${bundle.profiles.length} workspaces · ${sizeNote}${pruneNote}`
        ),
        'success'
      );
      endTransfer(backupDoneLabel);
      await refreshBackupsTab(session.accessToken);
    } catch (err) {
      endTransfer();
      handleApiError(err, 'Sao lưu thất bại');
    }
  };

  const handleRestoreBackup = async (item: DriveFileItem) => {
    if (!session) return;
    const { signal, onProgress } = startTransfer(
      config.autoSafetyBackup
        ? pick('Đang tạo bản sao an toàn trước khi khôi phục...', 'Saving safety backup before restore...')
        : pick(`Đang tải ${item.name}...`, `Downloading ${item.name}...`)
    );
    try {
      const tree = await ensureReadyFolders(session.accessToken);
      if (config.autoSafetyBackup) {
        const { packed } = await packCurrentIdeBackup();
        await uploadToGoogleDrive(session.accessToken, {
          name: `_Safety_BeforeRestore_${makeTimestamp()}${packed.ext}`,
          mimeType: packed.mimeType,
          body: packed.blob,
          parentId: tree.backupsId,
          signal
        });
      }

      const extractLbl = pick(`Đang tải & giải nén ${item.name}...`, `Downloading & extracting ${item.name}...`);
      setTransfer({
        label: extractLbl,
        cancellable: true
      });
      islandLiveActions.updateSync({ label: extractLbl, percent: null });
      const blob = await downloadDriveFileBlob(session.accessToken, item.id, {
        expectedSize: item.size,
        onProgress,
        signal
      });
      const jsonText = await decompressBackupBlob(blob, item.name);
      const summary = await importAllWorkspacesBundle(jsonText);
      setConfirmRestoreId(null);
      await onBackupRestored();
      const restoreDoneLbl = pick(
        `Đã khôi phục ${summary.workspaceCount} Workspace (${summary.fileCount} tệp)`,
        `Restored ${summary.workspaceCount} workspaces (${summary.fileCount} files)`
      );
      onNotify(restoreDoneLbl, 'success');
      endTransfer(restoreDoneLbl);
      if (config.autoSafetyBackup) {
        await refreshBackupsTab(session.accessToken);
      }
    } catch (err) {
      endTransfer();
      handleApiError(err, 'Không thể khôi phục bản sao lưu');
    }
  };

  const handleUploadActiveFileSnapshot = async () => {
    if (!session || !activeFile) return;
    const { signal, onProgress } = startTransfer(
      pick(`Đang lưu snapshot ${activeFile.name}...`, `Saving snapshot of ${activeFile.name}...`)
    );
    try {
      const tree = await ensureReadyFolders(session.accessToken);
      const liveText = getActiveFileLiveContent?.() ?? activeFile.content;
      const stamp = makeTimestamp().replace(/-/g, '');
      const snapName = `${stamp}__${activeFile.name}`;
      await uploadToGoogleDrive(session.accessToken, {
        name: snapName,
        mimeType: 'text/plain',
        body: liveText,
        parentId: tree.snapshotsId,
        onProgress,
        signal
      });
      const snapDoneLbl = pick(
        `Đã lưu snapshot ${activeFile.name} lên Drive`,
        `Saved ${activeFile.name} snapshot to Drive`
      );
      onNotify(snapDoneLbl, 'success');
      endTransfer(snapDoneLbl);
      await refreshBackupsTab(session.accessToken);
    } catch (err) {
      endTransfer();
      handleApiError(err, 'Lưu snapshot thất bại');
    }
  };

  const handleUploadWorkspaceZip = async () => {
    if (!session || !workspaceFiles || workspaceFiles.length === 0) return;
    const { signal, onProgress } = startTransfer(
      pick('Đang đóng gói ZIP & tải lên Drive...', 'Packing ZIP & uploading to Drive...')
    );
    try {
      await onFlushBeforeBackup?.();
      const tree = await ensureReadyFolders(session.accessToken);
      const zipBlob = buildZipBlob(workspaceFiles);
      const safeWs = (workspaceName || 'workspace').replace(/[^\w.-]+/g, '_');
      const zipName = `${safeWs}_${makeTimestamp()}.zip`;
      await uploadToGoogleDrive(session.accessToken, {
        name: zipName,
        mimeType: 'application/zip',
        body: zipBlob,
        parentId: tree.projectsId,
        onProgress,
        signal
      });
      const zipDoneLbl = pick(`Đã lưu ${zipName} lên Drive`, `Saved ${zipName} to Drive`);
      onNotify(
        pick(
          `Đã lưu ${zipName} (${formatDriveBytes(zipBlob.size)}) vào Projects/`,
          `Saved ${zipName} (${formatDriveBytes(zipBlob.size)}) to Projects/`
        ),
        'success'
      );
      islandLiveActions.finishSync({ provider: 'drive', label: zipDoneLbl });
    } catch (err) {
      handleApiError(err, 'Không thể tải ZIP dự án lên Drive');
    } finally {
      endTransfer();
    }
  };

  const handleTrashDriveItem = async (item: DriveFileItem, reload: () => Promise<void>) => {
    if (!session) return;
    setConfirmTrashKey(null);
    setTransfer({ label: pick(`Đang chuyển ${item.name} vào Thùng rác...`, `Moving ${item.name} to Trash...`), cancellable: false });
    try {
      await trashDriveFile(session.accessToken, item.id);
      onNotify(
        pick(`Đã chuyển ${item.name} vào Thùng rác Drive`, `Moved ${item.name} to Drive Trash`),
        'info'
      );
      setTransfer(null);
      await reload();
    } catch (err) {
      setTransfer(null);
      handleApiError(err, formatDriveWriteError(err, 'Chỉ có thể xóa các tệp do Code With You tạo trên Drive.'));
    }
  };

  const handleToggleStarItem = async (item: DriveFileItem, inBackups = false) => {
    if (!session) return;
    const nextStarred = !item.starred;
    setItemMenuState(null);
    setItemMenuConfirmTrash(false);
    try {
      await toggleDriveFileStar(session.accessToken, item.id, nextStarred);
      if (inBackups) {
        setBackupFiles((prev) => prev.map((f) => (f.id === item.id ? { ...f, starred: nextStarred } : f)));
      } else {
        setDriveFiles((prev) =>
          browseSource === 'starred' && !nextStarred
            ? prev.filter((f) => f.id !== item.id)
            : prev.map((f) => (f.id === item.id ? { ...f, starred: nextStarred } : f))
        );
      }
      onNotify(
        nextStarred
          ? pick(`Đã gắn sao ${item.name}`, `Starred ${item.name}`)
          : pick(`Đã bỏ sao ${item.name}`, `Unstarred ${item.name}`),
        'info'
      );
    } catch (err) {
      if (isDriveAuthError(err)) {
        handleApiError(err, 'Phiên đăng nhập hết hạn');
      } else {
        setErrorMsg(formatDriveWriteError(err, 'Không thể cập nhật dấu sao.'));
      }
    }
  };

  const handleCreateNewFolder = async () => {
    if (!session) return;
    const clean = newFolderDraft.trim();
    if (!clean) return;
    setTransfer({ label: pick(`Đang tạo thư mục ${clean}...`, `Creating folder ${clean}...`), cancellable: false });
    try {
      const tree = await ensureReadyFolders(session.accessToken);
      const curId = folderStack[folderStack.length - 1]?.id ?? 'root';
      const inAppTree = folderStack.some((c) => c.id === tree.rootId);
      const targetParent = curId === 'root' || inAppTree ? curId : tree.rootId;
      await createDriveFolder(session.accessToken, clean, targetParent);
      setNewFolderDraft('');
      setNewFolderOpen(false);
      onNotify(
        targetParent === tree.rootId && !inAppTree && curId !== 'root'
          ? pick(`Đã tạo "${clean}" trong CodeWithYou-IDE`, `Created "${clean}" inside CodeWithYou-IDE`)
          : pick(`Đã tạo thư mục "${clean}"`, `Created folder "${clean}"`),
        'success'
      );
      setTransfer(null);
      if (targetParent !== curId) {
        setFolderStack([
          { id: 'root', name: 'My Drive' },
          { id: tree.rootId, name: 'CodeWithYou-IDE' }
        ]);
      }
      await refreshFilesTab(session.accessToken, { folderId: targetParent });
    } catch (err) {
      setTransfer(null);
      setErrorMsg(formatDriveWriteError(err, 'Không thể tạo thư mục mới.'));
    }
  };

  const handleRenameDriveItem = async () => {
    if (!session || !renamingItem) return;
    const clean = renameDraft.trim();
    if (!clean || clean === renamingItem.name) {
      setRenamingItem(null);
      return;
    }
    setTransfer({ label: pick(`Đang đổi tên...`, `Renaming...`), cancellable: false });
    try {
      const updated = await renameDriveFile(session.accessToken, renamingItem.id, clean);
      setDriveFiles((prev) => prev.map((f) => (f.id === updated.id ? { ...f, name: updated.name } : f)));
      onNotify(pick(`Đã đổi tên thành "${updated.name}"`, `Renamed to "${updated.name}"`), 'success');
      setRenamingItem(null);
      setRenameDraft('');
      setTransfer(null);
    } catch (err) {
      setTransfer(null);
      setErrorMsg(formatDriveWriteError(err, 'Không thể đổi tên tệp này.'));
    }
  };

  const handleOpenDriveItemQuickLook = async (item: DriveFileItem) => {
    if (!session || !isNativeIpadBridgeAvailable()) return;
    setItemMenuState(null);
    setItemMenuConfirmTrash(false);
    const exportInfo = getGoogleWorkspaceExportInfo(item.mimeType);
    const outName = exportInfo ? appendExtIfMissing(item.name, exportInfo.ext) : item.name;
    const { signal, onProgress } = startTransfer(
      `${pick('Đang mở QuickLook', 'Opening QuickLook')} ${outName}...`
    );
    try {
      const blob = exportInfo
        ? await exportDriveFileBlob(session.accessToken, item.id, exportInfo.exportMime, {
            onProgress,
            signal
          })
        : await downloadDriveFileBlob(session.accessToken, item.id, {
            expectedSize: item.size,
            onProgress,
            signal
          });
      endTransfer();
      const opened = await openBlobInNativeQuickLook(outName, blob);
      if (!opened) {
        onNotify(pick('Không thể mở tệp bằng Apple QuickLook', 'Could not open in QuickLook'), 'error');
      }
    } catch (err) {
      endTransfer();
      if (!isAbortError(err)) handleApiError(err, `Không thể mở ${outName}`);
    }
  };

  const handleDownloadDriveItemToDevice = async (item: DriveFileItem) => {
    if (!session) return;
    setItemMenuState(null);
    setItemMenuConfirmTrash(false);
    const exportInfo = getGoogleWorkspaceExportInfo(item.mimeType);
    const outName = exportInfo ? appendExtIfMissing(item.name, exportInfo.ext) : item.name;
    const { signal, onProgress } = startTransfer(`${pick('Đang tải về', 'Downloading')} ${outName}...`);
    try {
      const blob = exportInfo
        ? await exportDriveFileBlob(session.accessToken, item.id, exportInfo.exportMime, { onProgress, signal })
        : await downloadDriveFileBlob(session.accessToken, item.id, {
            expectedSize: item.size,
            onProgress,
            signal
          });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outName;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      endTransfer();
      onNotify(pick(`Đã tải ${outName}`, `Downloaded ${outName}`), 'success');
    } catch (err) {
      endTransfer();
      if (!isAbortError(err)) handleApiError(err, `Không thể tải ${outName}`);
    }
  };

  const openItemContextMenu = (e: React.MouseEvent<HTMLButtonElement>, item: DriveFileItem) => {
    e.stopPropagation();
    hapticLight();
    if (itemMenuState?.item.id === item.id) {
      setItemMenuState(null);
      setItemMenuConfirmTrash(false);
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    const menuW = 210;
    const hasNativeQl = item.mimeType !== FOLDER_MIME && isNativeIpadBridgeAvailable();
    const estH = item.mimeType === FOLDER_MIME ? 196 : hasNativeQl ? 276 : 234;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const openUp = rect.bottom + estH + 16 > vh && rect.top - estH - 12 > 8;
    const left = Math.max(10, Math.min(vw - menuW - 10, rect.right - menuW));
    const top = openUp ? Math.max(10, rect.top - estH - 6) : Math.min(vh - estH - 10, rect.bottom + 6);
    setItemMenuConfirmTrash(false);
    setItemMenuState({ item, top, left, openUp });
  };

  /* ==================== ACTION 2 & 3: FILES / SQLITE / PDF / EXPORT ==================== */

  const handleUploadDatasetToDrive = async (fileList: FileList | File[]) => {
    if (!session) return;
    const filesArr = Array.from(fileList);
    if (filesArr.length === 0) return;
    try {
      const tree = await ensureReadyFolders(session.accessToken);
      const curId = folderStack[folderStack.length - 1]?.id;
      const inAppTree = folderStack.some((c) => c.id === tree.rootId);
      const targetParent = curId && inAppTree ? curId : tree.datasetsId;

      for (let i = 0; i < filesArr.length; i++) {
        const f = filesArr[i];
        const prefix = filesArr.length > 1 ? `[${i + 1}/${filesArr.length}] ` : '';
        const { signal, onProgress } = startTransfer(`${prefix}${pick('Đang tải lên', 'Uploading')} ${f.name}...`);
        await uploadToGoogleDrive(session.accessToken, {
          name: f.name,
          mimeType: f.type || 'application/octet-stream',
          body: f,
          parentId: targetParent,
          onProgress,
          signal
        });
      }
      onNotify(
        pick(`Đã tải ${filesArr.length} tệp lên Google Drive`, `Uploaded ${filesArr.length} files to Drive`),
        'success'
      );
      endTransfer();
      if (activeTab === 'files') {
        await refreshFilesTab(session.accessToken, { folderId: targetParent });
      }
    } catch (err) {
      endTransfer();
      handleApiError(err, 'Tải tệp lên Drive thất bại');
    }
  };

  const handlePushActiveFileToDrive = async () => {
    if (!session || !activeFile) return;
    const { signal, onProgress } = startTransfer(
      pick(`Đang đẩy ${activeFile.name} lên Drive...`, `Uploading ${activeFile.name}...`)
    );
    try {
      const tree = await ensureReadyFolders(session.accessToken);
      const curId = folderStack[folderStack.length - 1]?.id;
      const targetParent =
        curId === tree.rootId || curId === tree.datasetsId || curId === tree.projectsId
          ? curId
          : tree.datasetsId;
      const liveText = getActiveFileLiveContent?.() ?? activeFile.content;
      await uploadToGoogleDrive(session.accessToken, {
        name: activeFile.name,
        mimeType: 'text/plain; charset=utf-8',
        body: liveText,
        parentId: targetParent,
        onProgress,
        signal
      });
      onNotify(
        pick(`Đã đẩy ${activeFile.name} lên Google Drive`, `Uploaded ${activeFile.name} to Drive`),
        'success'
      );
      endTransfer();
      await refreshFilesTab(session.accessToken, { folderId: targetParent });
    } catch (err) {
      endTransfer();
      handleApiError(err, `Không thể đẩy ${activeFile.name} lên Drive`);
    }
  };

  const handleOpenCachedPdf = async (meta: CachedPdfMeta) => {
    const rec = await getCachedPdfRecord(meta.id);
    if (!rec) {
      onNotify(pick('Bản lưu đệm không còn tồn tại', 'Cached PDF not found'), 'error');
      void reloadCachedPdfs();
      return;
    }
    onOpenPdfFromDrive(rec.blob, rec.meta.name, rec.blob.size, { id: rec.meta.id, fromCache: true });
    void reloadCachedPdfs();
  };

  const handlePullDriveFile = async (
    item: DriveFileItem,
    mode: 'workspace' | 'sqlite' | 'pdf' | 'wallpaper',
    bypassSizeWarn = false
  ) => {
    // 1. Check offline PDF cache BEFORE requiring network/session!
    const exportInfo = getGoogleWorkspaceExportInfo(item.mimeType);
    const displayName = exportInfo ? appendExtIfMissing(item.name, exportInfo.ext) : item.name;

    if (mode === 'pdf') {
      const cached = await getCachedPdfRecord(item.id, item.modifiedTime);
      if (cached) {
        const updated = addRecentDrivePdf({
          id: item.id,
          name: displayName,
          size: cached.blob.size,
          modifiedTime: item.modifiedTime,
          mimeType: item.mimeType
        });
        setConfig(updated);
        onOpenPdfFromDrive(cached.blob, displayName, cached.blob.size, {
          id: item.id,
          fromCache: true
        });
        onNotify(pick(`Đã mở ${displayName} (từ cache offline)`, `Opened ${displayName} (offline cache)`), 'info');
        void reloadCachedPdfs();
        return;
      }
    }

    if (!session) {
      setErrorMsg(pick('Hãy đăng nhập Google Drive để tải tệp này.', 'Sign in to download this file.'));
      return;
    }

    if (mode === 'sqlite' && !bypassSizeWarn && item.size && item.size > LARGE_SQLITE_WARN_BYTES) {
      setConfirmLargeSqlite(item);
      return;
    }

    const { signal, onProgress } = startTransfer(
      exportInfo
        ? pick(`Đang xuất ${exportInfo.label} → ${exportInfo.ext.toUpperCase()}...`, `Exporting ${exportInfo.label}...`)
        : pick(`Đang tải ${item.name}...`, `Downloading ${item.name}...`)
    );

    try {
      const blob = exportInfo
        ? await exportDriveFileBlob(session.accessToken, item.id, exportInfo.exportMime, {
            onProgress,
            signal
          })
        : await downloadDriveFileBlob(session.accessToken, item.id, {
            expectedSize: item.size,
            onProgress,
            signal,
            mimeOverride: mode === 'pdf' ? 'application/pdf' : undefined
          });

      if (mode === 'sqlite') {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        await onOpenSqliteFromDrive(bytes, item.name);
        return;
      }
      if (mode === 'pdf') {
        const updated = addRecentDrivePdf({
          id: item.id,
          name: displayName,
          size: blob.size,
          modifiedTime: item.modifiedTime,
          mimeType: item.mimeType
        });
        setConfig(updated);
        void saveCachedPdfBlob({
          id: item.id,
          name: displayName,
          blob,
          modifiedTime: item.modifiedTime
        }).then(() => reloadCachedPdfs());
        onOpenPdfFromDrive(blob, displayName, blob.size, { id: item.id, fromCache: false });
        return;
      }
      if (mode === 'wallpaper') {
        await onApplyHdWallpaper(blob, item.name);
        return;
      }

      // Import into workspace (text or binary asset dataURL)
      const isBinary =
        !exportInfo &&
        (item.mimeType.startsWith('image/') ||
          /\.(?:png|jpe?g|gif|webp|ico|svg|woff2?|ttf|otf)$/i.test(item.name));
      if (isBinary) {
        const dataUrl = await blobToDataUrl(blob);
        await onImportWorkspaceFile(displayName, dataUrl, true);
      } else {
        const text = await blob.text();
        const cleanName = displayName.replace(/^\d{8}_\d{4}__/, '');
        await onImportWorkspaceFile(cleanName, text, false);
      }
    } catch (err) {
      handleApiError(err, `Không thể tải ${item.name}`);
    } finally {
      endTransfer();
    }
  };

  /* ==================== ACTION 4: 4K WALLPAPERS ==================== */

  const handleUpload4kWallpaper = async (file: File, applyImmediately = true) => {
    if (!session) return;
    const { signal, onProgress } = startTransfer(
      pick(`Đang tải ảnh 4K "${file.name}" lên Drive...`, `Uploading 4K wallpaper...`)
    );
    try {
      const tree = await ensureReadyFolders(session.accessToken);
      await uploadToGoogleDrive(session.accessToken, {
        name: file.name,
        mimeType: file.type || 'image/jpeg',
        body: file,
        parentId: tree.wallpapersId,
        onProgress,
        signal
      });
      if (applyImmediately) {
        await onApplyHdWallpaper(file, file.name);
      } else {
        onNotify(pick(`Đã lưu ${file.name} lên Drive Wallpapers`, `Saved ${file.name} to Drive`), 'success');
      }
      endTransfer();
      await refreshWallpapersTab(session.accessToken, 'app');
    } catch (err) {
      endTransfer();
      handleApiError(err, 'Tải hình nền lên Drive thất bại');
    }
  };

  const handleSyncCurrentHdWallpaperUp = async () => {
    if (!session) return;
    try {
      const hd = await loadHdWallpaperBlob();
      if (!hd) {
        onNotify(
          pick('Chưa có hình nền 4K lưu trong máy — hãy chọn ảnh mới để tải lên.', 'No local 4K wallpaper stored yet.'),
          'info'
        );
        return;
      }
      const { signal, onProgress } = startTransfer(
        pick('Đang đẩy hình nền 4K hiện tại lên Drive...', 'Syncing current 4K wallpaper to Drive...')
      );
      const tree = await ensureReadyFolders(session.accessToken);
      await uploadToGoogleDrive(session.accessToken, {
        name: hd.name || `wallpaper_4k_${Date.now()}.jpg`,
        mimeType: hd.blob.type || 'image/jpeg',
        body: hd.blob,
        parentId: tree.wallpapersId,
        onProgress,
        signal
      });
      onNotify(pick('Đã lưu hình nền 4K lên Google Drive!', 'Synced 4K wallpaper to Google Drive!'), 'success');
      endTransfer();
      await refreshWallpapersTab(session.accessToken, 'app');
    } catch (err) {
      endTransfer();
      handleApiError(err, 'Đồng bộ hình nền thất bại');
    }
  };

  const switchBrowseSource = (nextSource: DriveBrowseSource, appFolder?: { id: string; name: string }) => {
    if (!session) return;
    setBrowseSource(nextSource);
    setFileCategory('all');
    setFileSearch('');
    const nextStack = appFolder
      ? [
          { id: 'root', name: 'My Drive' },
          { id: appFolder.id, name: appFolder.name }
        ]
      : [
          {
            id: 'root',
            name:
              nextSource === 'shared'
                ? pick('Được chia sẻ', 'Shared')
                : nextSource === 'starred'
                  ? pick('Gắn sao', 'Starred')
                  : 'My Drive'
          }
        ];
    setFolderStack(nextStack);
    void refreshFilesTab(session.accessToken, {
      source: nextSource,
      folderId: nextStack[nextStack.length - 1].id,
      category: 'all',
      query: ''
    });
  };

  const quotaRatio =
    config.quotaUsedBytes && config.quotaLimitBytes && config.quotaLimitBytes > 0
      ? Math.min(100, (config.quotaUsedBytes / config.quotaLimitBytes) * 100)
      : null;

  const backupStale =
    Boolean(session) && (!config.lastBackupAt || Date.now() - config.lastBackupAt > BACKUP_REMINDER_MS);

  const totalCachedPdfBytes = cachedPdfs.reduce((s, p) => s + (p.size || 0), 0);
  const canSignIn = Boolean(draftClientId.trim()) && !isBusy;

  const handlePasteClientId = async () => {
    try {
      const txt = (await navigator.clipboard.readText()).trim();
      if (txt) {
        setDraftClientId(txt);
        saveGoogleDriveConfig({ clientId: txt });
        onNotify(pick('Đã dán OAuth Client ID', 'Pasted OAuth Client ID'), 'info');
      }
    } catch {
      onNotify(pick('Trình duyệt không cho đọc clipboard — hãy dán bằng Ctrl/⌘+V', 'Use Ctrl/⌘+V to paste'), 'info');
    }
  };

  const handleBentoCardClick = (targetTab: DrivePanelTab) => {
    hapticLight();
    if (targetTab === 'pdfs') {
      localPdfInputRef.current?.click();
      return;
    }
    setActiveTab(targetTab);
    if (draftClientId.trim()) {
      void handleSignIn(false, config.userEmail);
    } else {
      setSetupOpen(true);
    }
  };

  const renderClientIdInput = () => (
    <div
      style={{ backgroundColor: 'var(--bg-panel)' }}
      className="flex-1 min-w-0 h-9 pl-3 pr-1.5 rounded-full flex items-center gap-1.5"
    >
      <input
        type="text"
        value={draftClientId}
        onChange={(e) => {
          setDraftClientId(e.target.value);
          saveGoogleDriveConfig({ clientId: e.target.value.trim() });
        }}
        placeholder="xxxx.apps.googleusercontent.com"
        style={{ color: 'var(--text-primary)' }}
        className="flex-1 min-w-0 bg-transparent font-mono text-[11.5px] outline-none select-text placeholder:opacity-40"
      />
      {draftClientId.trim() ? (
        <button
          type="button"
          onClick={() => {
            setDraftClientId('');
            saveGoogleDriveConfig({ clientId: '' });
          }}
          style={{ color: 'var(--text-secondary)' }}
          className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
          title={pick('Xóa', 'Clear')}
        >
          <X size={12} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handlePasteClientId()}
          style={{ color: 'var(--text-secondary)' }}
          className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] shrink-0 transition-colors"
          title={pick('Dán từ bộ nhớ tạm', 'Paste from clipboard')}
        >
          <ClipboardPaste size={12} />
        </button>
      )}
    </div>
  );

  const renderSetupGuide = () => (
    <DriveSpringDrawer open={guideOpen}>
      <div
        style={{ borderTop: `1px solid ${HAIRLINE_COLOR}`, color: 'var(--text-secondary)' }}
        className="px-3.5 py-3 space-y-2 text-[11px] leading-relaxed"
      >
        {[
          <>
            {pick('Mở', 'Open')}{' '}
            <a
              href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent-primary)' }}
              className="font-semibold hover:underline inline-flex items-center gap-0.5"
            >
              <span>Cloud Console</span>
              <ExternalLink size={9.5} />
            </a>{' '}
            → {pick('tạo Project và bật', 'create a Project and enable')}{' '}
            <span style={{ color: 'var(--text-primary)' }} className="font-semibold">Google Drive API</span>.
          </>,
          <>
            {pick('Vào', 'Go to')}{' '}
            <span style={{ color: 'var(--text-primary)' }} className="font-semibold">Auth Platform → Audience</span>{' '}
            → {pick('chọn External và thêm Gmail của bạn vào Test users.', 'choose External and add your Gmail as a Test user.')}
          </>,
          <>
            {pick('Vào', 'Go to')}{' '}
            <span style={{ color: 'var(--text-primary)' }} className="font-semibold">Clients → Web application</span>
            {pick(', thêm Origin:', ', add Origin:')}
          </>
        ].map((body, idx) => (
          <div key={idx} className="flex items-start gap-2">
            <span
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                color: 'var(--accent-primary)'
              }}
              className="w-[18px] h-[18px] rounded-full text-[9.5px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
            >
              {idx + 1}
            </span>
            <div className="min-w-0 flex-1">{body}</div>
          </div>
        ))}
        {currentOrigin && (
          <div
            style={{ backgroundColor: 'var(--bg-panel)' }}
            className="ml-[26px] pl-2.5 pr-1.5 py-1 rounded-[11px] flex items-center justify-between gap-2"
          >
            <code className="text-[10px] font-mono truncate select-text" style={{ color: 'var(--text-primary)' }}>
              {currentOrigin}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(currentOrigin);
                setCopiedOrigin(true);
                window.setTimeout(() => setCopiedOrigin(false), 1500);
              }}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
              className="h-6 px-2 rounded-full text-[10px] font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 transition-transform"
            >
              {copiedOrigin ? <Check size={10} className="text-emerald-400" /> : <Copy size={10} />}
              <span>{copiedOrigin ? pick('Đã chép', 'Copied') : 'Copy'}</span>
            </button>
          </div>
        )}
        <div className="flex items-start gap-2">
          <span
            style={{
              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
              color: 'var(--accent-primary)'
            }}
            className="w-[18px] h-[18px] rounded-full text-[9.5px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
          >
            4
          </span>
          <div className="min-w-0 flex-1">
            {pick('Dán mã Client ID vào ô trên (hoặc đặt', 'Paste the Client ID above (or set')}{' '}
            <code className="text-[10px] font-mono">VITE_GOOGLE_CLIENT_ID</code>
            {pick(' trên Netlify).', ' on Netlify).')}
          </div>
        </div>
      </div>
    </DriveSpringDrawer>
  );

  const quotaSummary =
    config.quotaLimitBytes && config.quotaLimitBytes > 0
      ? `${formatDriveBytes(config.quotaUsedBytes)} / ${formatDriveBytes(config.quotaLimitBytes)}`
      : '';

  const renderTabSwitcher = (compactInline: boolean) => (
    <div
      ref={tabTrackRef}
      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
      className={`relative inline-flex items-center p-[3px] rounded-full ${
        compactInline ? 'w-fit' : 'min-w-full'
      }`}
    >
      {tabPill.ready && tabPill.width > 0 && (
        <div
          aria-hidden="true"
          style={{
            backgroundColor: 'var(--bg-panel)',
            boxShadow:
              '0 4px 12px -4px rgba(0, 0, 0, 0.42), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 8%, transparent)',
            transform: `translate3d(${tabPill.left}px, 0, 0)`,
            width: tabPill.width,
            transition:
              'transform 0.32s cubic-bezier(0.32, 1.18, 0.38, 1), width 0.28s cubic-bezier(0.22, 1, 0.36, 1)'
          }}
          className="pointer-events-none absolute left-0 top-[3px] bottom-[3px] rounded-full z-0"
        />
      )}
      {(
        [
          { id: 'backup', label: 'Backup', icon: <History size={11.5} />, dot: backupStale },
          { id: 'files', label: pick('Tệp', 'Files'), icon: <Folder size={11.5} /> },
          { id: 'pdfs', label: 'PDF', icon: <BookOpen size={11.5} /> },
          { id: 'wallpapers', label: pick('Nền 4K', '4K'), icon: <ImageIcon size={11.5} /> }
        ] as Array<{ id: DrivePanelTab; label: string; icon: React.ReactNode; dot?: boolean }>
      ).map((t) => {
        const active = activeTab === t.id;
        return (
          <button
            key={t.id}
            ref={(el) => {
              tabBtnRefs.current[t.id] = el;
            }}
            type="button"
            onClick={() => setActiveTab(t.id)}
            style={{ color: active ? 'var(--text-primary)' : 'var(--text-secondary)' }}
            className={`relative z-10 h-7 rounded-full flex items-center justify-center gap-1.5 text-[11.5px] whitespace-nowrap transition-colors ${
              compactInline ? 'px-3.5' : 'flex-1 px-2'
            } ${active ? 'font-bold' : 'font-medium opacity-70 hover:opacity-100'}`}
          >
            {t.icon}
            <span>{t.label}</span>
            {t.dot && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                title={pick('Hơn 24 giờ chưa sao lưu', 'Last backup > 24h ago')}
              />
            )}
          </button>
        );
      })}
    </div>
  );

  const fileCategoryOptions: Array<{
    id: DriveFileCategory;
    label: string;
    icon: React.ReactNode;
    bg: string;
    color: string;
  }> = [
    {
      id: 'all',
      label: pick('Tất cả', 'All'),
      icon: <Folder size={12.5} />,
      bg: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
      color: 'var(--accent-primary)'
    },
    {
      id: 'dataset',
      label: 'SQLite · CSV',
      icon: <Database size={12.5} />,
      bg: 'rgba(6, 182, 212, 0.16)',
      color: '#22D3EE'
    },
    {
      id: 'pdf',
      label: 'PDF · Slide',
      icon: <FileText size={12.5} />,
      bg: 'rgba(244, 63, 94, 0.16)',
      color: '#FB7185'
    },
    {
      id: 'code',
      label: 'Code',
      icon: <FileCode2 size={12.5} />,
      bg: 'rgba(56, 189, 248, 0.16)',
      color: '#38BDF8'
    },
    {
      id: 'image',
      label: pick('Ảnh', 'Images'),
      icon: <ImageIcon size={12.5} />,
      bg: 'rgba(16, 185, 129, 0.16)',
      color: '#34D399'
    }
  ];
  const activeCategoryMeta = fileCategoryOptions.find((c) => c.id === fileCategory) || fileCategoryOptions[0];
  const padX = isWide ? 'px-5' : 'px-3.5';

  const canDropFiles = Boolean((session && activeTab === 'files') || activeTab === 'pdfs' || !session);

  return (
    <div
      ref={rootRef}
      onDragOver={(e) => {
        if (!canDropFiles) return;
        if (!e.dataTransfer.types.includes('Files')) return;
        e.preventDefault();
        if (!isDragOverPanel) setIsDragOverPanel(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setIsDragOverPanel(false);
        }
      }}
      onDrop={(e) => {
        if (!canDropFiles) return;
        e.preventDefault();
        e.stopPropagation();
        setIsDragOverPanel(false);
        const dropped = e.dataTransfer.files;
        if (!dropped || dropped.length === 0) return;
        if (session && activeTab === 'files') {
          void handleUploadDatasetToDrive(dropped);
          return;
        }
        const pdf = Array.from(dropped).find(
          (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
        );
        if (pdf) {
          onOpenPdfFromDrive(pdf, pdf.name, pdf.size);
        } else {
          onNotify(pick('Chuyển sang tab Tệp để thả & tải tệp bất kỳ lên Drive.', 'Switch to Files tab to drop & upload files.'), 'info');
        }
      }}
      style={{
        background: isPip
          ? 'transparent'
          : 'radial-gradient(360px circle at 88% 2%, color-mix(in srgb, var(--accent-primary) 12%, transparent), transparent 68%), var(--bg-panel)',
        color: 'var(--text-primary)'
      }}
      className={`h-full flex flex-col overflow-hidden relative select-none ${
        isSheet ? 'rounded-t-[28px]' : ''
      }`}
    >
      {/* Hidden local PDF input shared by signed-out & PDFs tab */}
      <input
        ref={localPdfInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onOpenPdfFromDrive(f, f.name, f.size);
          e.target.value = '';
        }}
      />

      {isSheet && (
        <div className="pt-2 pb-0.5 flex justify-center shrink-0">
          <span
            style={{ backgroundColor: 'color-mix(in srgb, var(--text-primary) 20%, transparent)' }}
            className="w-9 h-1 rounded-full"
          />
        </div>
      )}

      {/* ==================== BORDERLESS SCULPTED HEADER (OR UNIFIED WIDE PIP BAR) ==================== */}
      <div
        className={`${padX} shrink-0 ${
          inlineTabs
            ? `grid grid-cols-[1fr_auto_1fr] items-center gap-3 ${isPip ? 'pt-3 pb-2.5' : 'pt-3.5 pb-3'}`
            : `flex items-center justify-between gap-2 ${isPip ? 'pt-2.5 pb-2' : isSheet ? 'pt-2 pb-2' : 'pt-3 pb-2'}`
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {!isPip && (
            <>
              <div
                style={{
                  background:
                    'radial-gradient(28px circle at 30% 25%, color-mix(in srgb, var(--accent-primary) 20%, transparent), transparent 75%), var(--bg-panel-alt)'
                }}
                className="w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0"
              >
                <GoogleDriveLogo size={16} />
              </div>
              <span className="text-[13.5px] font-bold tracking-tight truncate shrink-0">Google Drive</span>
            </>
          )}
          <div className="flex items-center gap-1.5 min-w-0">
            {session && config.userEmail ? (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setSetupOpen((v) => !v);
                }}
                style={{
                  backgroundColor: setupOpen
                    ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                    : 'var(--bg-panel-alt)',
                  color: setupOpen ? 'var(--accent-primary)' : 'var(--text-secondary)'
                }}
                className={`h-7 pl-1.5 pr-2.5 rounded-full text-[11px] font-medium truncate flex items-center gap-1.5 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-[0.98] transition-all ${
                  isPip && isWide ? 'max-w-[260px]' : inlineTabs ? 'max-w-[155px]' : 'max-w-[175px]'
                }`}
                title={quotaSummary ? `${config.userEmail} · ${quotaSummary}` : config.userEmail}
              >
                {config.userPhoto && (
                  <img
                    src={config.userPhoto}
                    alt={config.userEmail}
                    referrerPolicy="no-referrer"
                    className="w-4 h-4 rounded-full object-cover shrink-0"
                  />
                )}
                <span className="truncate">{config.userEmail}</span>
              </button>
            ) : isPip ? (
              <span
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                className="h-6 px-2.5 rounded-full text-[10px] font-semibold inline-flex items-center gap-1.5"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                <span>{pick('Chưa kết nối', 'Not connected')}</span>
              </span>
            ) : null}
            {session && minutesLeft !== null && minutesLeft <= 6 && minutesLeft > 0 && (
              <button
                type="button"
                onClick={() => void handleSignIn(false, config.userEmail)}
                style={{ backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#FBBF24' }}
                className="h-5 px-1.5 rounded-full text-[9px] font-bold inline-flex items-center gap-0.5 shrink-0 hover:brightness-110"
                title={pick('Gia hạn phiên Google Drive ngay', 'Renew Google Drive session')}
              >
                <Clock size={8.5} />
                <span>{minutesLeft}m</span>
              </button>
            )}
          </div>
        </div>

        {inlineTabs && <div className="flex justify-center">{renderTabSwitcher(true)}</div>}

        <div className={`flex items-center gap-1.5 shrink-0 ${inlineTabs ? 'justify-end' : ''}`}>
          {activePdfName && onResumeActivePdf && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                onResumeActivePdf();
              }}
              style={{
                backgroundColor: 'rgba(244, 63, 94, 0.16)',
                color: '#FB7185'
              }}
              className={`h-7 rounded-full inline-flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all ${
                isWide ? 'px-2.5 text-[11px] font-semibold max-w-[170px]' : 'w-7'
              }`}
              title={pick(`Tiếp tục đọc ${activePdfName}`, `Resume reading ${activePdfName}`)}
            >
              <BookOpen size={12.5} className="shrink-0" />
              {isWide && <span className="truncate">{activePdfName.replace(/\.pdf$/i, '')}</span>}
            </button>
          )}
          {session && (
            <a
              href="https://drive.google.com"
              target="_blank"
              rel="noreferrer"
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
              title={pick('Mở Google Drive trên web', 'Open Google Drive on web')}
            >
              <ExternalLink size={12.5} />
            </a>
          )}
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setSetupOpen((v) => !v);
            }}
            style={{
              backgroundColor: setupOpen
                ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))'
                : 'var(--bg-panel-alt)',
              color: setupOpen ? 'var(--accent-primary)' : 'var(--text-secondary)'
            }}
            className="relative w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
            title={
              session
                ? pick('Quản lý OAuth & Tài khoản (đã kết nối)', 'Manage OAuth & Account (connected)')
                : pick('Nhập OAuth Client ID', 'Enter OAuth Client ID')
            }
          >
            <KeyRound size={12.5} />
            <span
              className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                session ? 'bg-emerald-500' : 'bg-amber-400 animate-pulse'
              }`}
            />
          </button>
          {!isPip && onPopOutPip && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                onPopOutPip();
              }}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
              title={pick('Tách thành cửa sổ nổi (PiP)', 'Pop out as floating window (PiP)')}
            >
              <PictureInPicture2 size={12.5} />
            </button>
          )}
          {!isPip && (
            <button
              type="button"
              onClick={onClose}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all"
              title={pick('Đóng bảng Google Drive', 'Close Google Drive panel')}
            >
              <X size={13.5} />
            </button>
          )}
        </div>
      </div>

      {/* ==================== INLINE OAUTH DRAWER (2-WAY SPRING MORPH) ==================== */}
      <DriveSpringDrawer open={setupOpen}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (canSignIn) void handleSignIn(Boolean(session), config.userEmail);
          }}
          style={{
            background:
              'radial-gradient(200px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), var(--bg-panel-alt)',
            border: '1px solid color-mix(in srgb, var(--text-primary) 9%, transparent)',
            boxShadow: '0 16px 36px -18px rgba(0, 0, 0, 0.55)'
          }}
          className={`liquid-glass-surface mb-3 rounded-[22px] overflow-hidden ${
            isWide ? 'max-w-[440px] ml-auto mr-5' : 'mx-3.5'
          }`}
        >
          <div className="p-3.5 space-y-2.5">
          {session && quotaSummary && (
            <div
              style={{ backgroundColor: 'var(--bg-panel)' }}
              className="px-3 py-2 rounded-[14px] space-y-1.5"
            >
              <div className="flex items-center justify-between text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
                <span className="font-mono">{quotaSummary}</span>
                {quotaRatio !== null && (
                  <span className="font-mono font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                    {quotaRatio < 1 ? '<1%' : `${quotaRatio.toFixed(1)}%`}
                  </span>
                )}
              </div>
              <div style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="h-1 rounded-full overflow-hidden">
                <div
                  style={{
                    width: `${Math.max(2, quotaRatio ?? 2)}%`,
                    backgroundColor: 'var(--accent-primary)'
                  }}
                  className="h-full rounded-full"
                />
              </div>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-bold flex items-center gap-1.5">
              <KeyRound size={12.5} style={{ color: 'var(--accent-primary)' }} />
              <span>Google OAuth Client ID</span>
              {hasEnvClientId && (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                  title={pick('Đã cấu hình từ biến môi trường', 'Configured via env')}
                />
              )}
            </span>
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              style={{ color: 'var(--accent-primary)' }}
              className="text-[11px] font-semibold hover:underline inline-flex items-center gap-0.5"
            >
              <span>{pick('Hướng dẫn', 'Guide')}</span>
              <ChevronRight
                size={11}
                className={`transition-transform duration-200 ${guideOpen ? 'rotate-90' : ''}`}
              />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            {renderClientIdInput()}
            <button
              type="submit"
              disabled={!canSignIn}
              style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
              className="h-9 px-3.5 rounded-full text-xs font-bold shrink-0 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 flex items-center gap-1"
            >
              {isBusy ? <RefreshCw size={12} className="animate-spin" /> : <Check size={12.5} />}
              <span>{session ? pick('Cập nhật', 'Update') : pick('Kết nối', 'Connect')}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => {
                const next = !draftReadWhole;
                setDraftReadWhole(next);
                saveGoogleDriveConfig({ readWholeDrive: next });
              }}
              title={pick(
                'Bật: đọc thêm PDF, Dataset & ảnh có sẵn trên Drive (drive.readonly). Tắt: chỉ dùng thư mục CodeWithYou-IDE.',
                'On: read existing PDFs, datasets & images (drive.readonly). Off: CodeWithYou-IDE folder only.'
              )}
              className="inline-flex items-center gap-2 text-left min-w-0"
            >
              <DriveSwitch checked={draftReadWhole} />
              <span className="text-[11px] font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                {pick('Đọc toàn bộ Drive', 'Read full Drive')}
              </span>
            </button>

            {session && (
              <button
                type="button"
                onClick={handleSignOut}
                className="text-[10.5px] font-semibold text-rose-400 hover:text-rose-300 shrink-0 inline-flex items-center gap-1"
              >
                <LogOut size={11} />
                <span>{pick('Đăng xuất', 'Sign out')}</span>
              </button>
            )}
          </div>
          </div>

          {renderSetupGuide()}
        </form>
      </DriveSpringDrawer>

      {/* ==================== TRANSFER PROGRESS / WARNING / ERROR ==================== */}
      <DriveSpringDrawer open={Boolean(transfer || errorMsg || confirmLargeSqlite)}>
        <div className={`${padX} pb-2 space-y-1.5`}>
          {transfer && (
            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))',
                color: 'var(--accent-primary)'
              }}
              className="px-3 py-2 rounded-2xl text-[11px] space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0 font-semibold">
                  <RefreshCw size={11.5} className="animate-spin shrink-0" />
                  <span className="truncate">{transfer.label}</span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {transfer.percent !== undefined && (
                    <span className="font-mono text-[10px] font-bold tabular-nums">{transfer.percent}%</span>
                  )}
                  {transfer.loaded !== undefined && transfer.percent === undefined && (
                    <span className="font-mono text-[10px] tabular-nums">{formatDriveBytes(transfer.loaded)}</span>
                  )}
                  {transfer.cancellable && (
                    <button
                      type="button"
                      onClick={cancelActiveTransfer}
                      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                      className="h-5 px-2 rounded-full text-[9.5px] font-bold hover:text-rose-400 transition-colors"
                    >
                      {pick('Hủy', 'Cancel')}
                    </button>
                  )}
                </div>
              </div>
              {transfer.percent !== undefined && (
                <div
                  style={{ backgroundColor: 'color-mix(in srgb, var(--text-primary) 10%, transparent)' }}
                  className="h-1 rounded-full overflow-hidden"
                >
                  <div
                    style={{
                      width: `${Math.max(3, Math.min(100, transfer.percent))}%`,
                      backgroundColor: 'var(--accent-primary)',
                      transition: 'width 120ms linear'
                    }}
                    className="h-full rounded-full"
                  />
                </div>
              )}
            </div>
          )}

          {confirmLargeSqlite && (
            <div
              style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)', color: 'var(--text-primary)' }}
              className="px-3 py-2.5 rounded-2xl text-[11px] space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5 text-amber-400" />
                <div className="leading-snug">
                  <b>{confirmLargeSqlite.name}</b> ({formatDriveBytes(confirmLargeSqlite.size)}){' '}
                  {pick('khá lớn — có thể tốn nhiều RAM trên iPad.', 'is large — may use significant RAM on iPad.')}
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmLargeSqlite(null)}
                  style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                  className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold"
                >
                  {pick('Hủy', 'Cancel')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = confirmLargeSqlite;
                    setConfirmLargeSqlite(null);
                    void handlePullDriveFile(target, 'sqlite', true);
                  }}
                  className="h-6 px-2.5 rounded-full bg-amber-400 text-slate-950 text-[10.5px] font-bold"
                >
                  {pick('Vẫn mở', 'Open')}
                </button>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="px-3 py-2 rounded-2xl bg-rose-500/15 text-rose-300 text-[11px] flex items-start justify-between gap-2">
              <div className="flex items-start gap-1.5 min-w-0">
                <AlertCircle size={13} className="shrink-0 mt-0.5 text-rose-400" />
                <span className="break-words leading-snug">{errorMsg}</span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {authExpiredBanner && (draftClientId || config.clientId) && (
                  <button
                    type="button"
                    onClick={() => void handleSignIn(false, config.userEmail)}
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                    className="h-5 px-2 rounded-full text-[9.5px] font-bold hover:brightness-110"
                  >
                    {pick('Kết nối lại', 'Reconnect')}
                  </button>
                )}
                <button type="button" onClick={() => setErrorMsg(null)} className="hover:text-white">
                  <X size={12} />
                </button>
              </div>
            </div>
          )}
        </div>
      </DriveSpringDrawer>

      {/* ==================== MAIN CONTENT ==================== */}
      {!session ? (
        /* HOMESCREEN × AI-ASSISTANT MATCHED BORDERLESS BENTO WELCOME */
        <div
          style={{
            WebkitMaskImage:
              'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.7) 8px, black 16px, black 100%)',
            maskImage:
              'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.7) 8px, black 16px, black 100%)'
          }}
          className="relative z-10 flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 pt-3 pb-4"
        >
          <div className="min-h-full flex flex-col justify-center gap-5 py-3 max-w-[430px] mx-auto w-full">
            {/* Hero */}
            <div className="text-center space-y-2.5 px-2 arena-stage-enter">
              <div
                style={{
                  background:
                    'radial-gradient(64px circle at 30% 20%, color-mix(in srgb, var(--accent-primary) 26%, transparent), transparent 72%), var(--bg-panel-alt)',
                  boxShadow: '0 14px 32px -14px rgba(0, 0, 0, 0.5)'
                }}
                className="hero-icon-float w-14 h-14 rounded-[20px] flex items-center justify-center mx-auto"
              >
                <GoogleDriveLogo size={26} />
              </div>

              <div className="space-y-1">
                <h3
                  className="text-[17px] font-bold tracking-[-0.02em]"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {pick('Kho lưu trữ Google Drive', 'Google Drive Storage')}
                </h3>
                <p className="text-[11.5px] opacity-70" style={{ color: 'var(--text-secondary)' }}>
                  {pick(
                    'Đồng bộ sao lưu, mở Dataset & đọc Slide trực tiếp',
                    'Back up workspaces, open datasets & read slides directly'
                  )}
                </p>
              </div>

              {/* Compact Missing-ID Pill or Direct Connect CTA (Matches AiAssistantPane & GitHubPanel) */}
              {!setupOpen &&
                (draftClientId.trim() ? (
                  <div className="pt-1 flex justify-center">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSignIn(false, config.userEmail)}
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: '#FFFFFF',
                        boxShadow: '0 10px 24px -10px var(--accent-glow)'
                      }}
                      className="arena-sheen-card h-9 px-4 rounded-full text-xs font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden disabled:opacity-50"
                    >
                      <GoogleDriveLogo size={13.5} />
                      <span className="truncate max-w-[240px]">
                        {config.userEmail
                          ? pick(`Đăng nhập · ${config.userEmail}`, `Sign in · ${config.userEmail}`)
                          : pick('Đăng nhập Google Drive', 'Sign in with Google Drive')}
                      </span>
                    </button>
                  </div>
                ) : (
                  <div
                    style={{
                      backgroundColor: 'var(--bg-panel-alt)',
                      boxShadow: '0 10px 26px -14px rgba(0, 0, 0, 0.4)'
                    }}
                    className="mt-2 p-2.5 px-3.5 rounded-2xl flex items-center justify-between gap-2.5 text-left"
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      <KeyRound size={13.5} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
                      <span className="text-[11.5px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                        {pick('Nhập OAuth Client ID để kết nối Drive', 'Add OAuth Client ID to connect Drive')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setSetupOpen(true);
                      }}
                      style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                      className="h-7 px-3 rounded-full text-[11px] font-semibold shrink-0 hover:brightness-110 active:scale-95 transition-all"
                    >
                      {pick('Nhập ID', 'Add ID')}
                    </button>
                  </div>
                ))}
            </div>

            {/* 2×2 Borderless HomeScreen-Matched Bento Cards (Matches AiAssistantPane) */}
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  {
                    id: 'backup' as DrivePanelTab,
                    title: pick('Sao lưu IDE', 'IDE Backup'),
                    subtitle: pick('Time Machine nén Gzip', 'Gzip Time Machine'),
                    accent: '#10B981',
                    icon: <CloudUpload size={16} />
                  },
                  {
                    id: 'files' as DrivePanelTab,
                    title: pick('Dataset & SQL', 'Datasets & SQL'),
                    subtitle: pick('Mở .db vào SQL Studio', 'Open .db in SQL Studio'),
                    accent: '#06B6D4',
                    icon: <Database size={16} />
                  },
                  {
                    id: 'pdfs' as DrivePanelTab,
                    title: pick('Slide PDF', 'PDF Slides'),
                    subtitle:
                      cachedPdfs.length > 0
                        ? pick(`${cachedPdfs.length} tệp đã lưu offline`, `${cachedPdfs.length} cached offline`)
                        : pick('Mở từ máy · Offline', 'Open local · Offline'),
                    accent: '#F43F5E',
                    icon: <BookOpen size={16} />
                  },
                  {
                    id: 'wallpapers' as DrivePanelTab,
                    title: pick('Hình nền 4K', '4K Wallpapers'),
                    subtitle: pick('Ảnh gốc không giới hạn', 'Unlimited originals'),
                    accent: '#8B5CF6',
                    icon: <ImageIcon size={16} />
                  }
                ]
              ).map((card, idx) => (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => handleBentoCardClick(card.id)}
                  style={{
                    background: `radial-gradient(140px circle at 12% 12%, color-mix(in srgb, ${card.accent} 18%, transparent), transparent 72%), var(--bg-panel-alt)`,
                    boxShadow: '0 12px 28px -16px rgba(0, 0, 0, 0.45)',
                    animationDelay: `${idx * 45}ms`
                  }}
                  className="arena-card-rise arena-sheen-card group relative rounded-[20px] p-3.5 text-left overflow-hidden flex flex-col justify-between gap-3 hover:-translate-y-1 active:scale-[0.98] transition-all duration-300"
                >
                  <div
                    style={{
                      backgroundColor: `color-mix(in srgb, ${card.accent} 16%, var(--bg-panel))`,
                      color: card.accent
                    }}
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-300"
                  >
                    {card.icon}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div
                      className="text-[12.5px] font-bold leading-snug tracking-tight truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {card.title}
                    </div>
                    <div
                      className="text-[10.5px] leading-snug opacity-65 line-clamp-2"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {card.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {/* Offline Cached PDFs (Only when cached) */}
            {cachedPdfs.length > 0 && (
              <div
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  boxShadow: '0 10px 26px -16px rgba(0, 0, 0, 0.4)'
                }}
                className="rounded-[20px] overflow-hidden"
              >
                {cachedPdfs.slice(0, 4).map((cp, idx) => (
                  <React.Fragment key={cp.id}>
                    {idx > 0 && <div className="mx-3 h-px" style={{ backgroundColor: HAIRLINE_COLOR }} />}
                    <button
                      type="button"
                      onClick={() => void handleOpenCachedPdf(cp)}
                      className="w-full px-3 py-2 flex items-center justify-between gap-2.5 text-left hover:bg-[var(--bg-panel)] transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <FileText size={13} className="text-rose-400 shrink-0" />
                        <span className="text-[11.5px] font-medium truncate">{cp.name}</span>
                      </div>
                      <span className="text-[10px] font-mono opacity-60 shrink-0" style={{ color: 'var(--text-secondary)' }}>
                        {formatDriveBytes(cp.size)}
                      </span>
                    </button>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ==================== CONNECTED WORKSPACE ==================== */
        <>
          {/* Elastic 4-Tab Switcher (Stacked only on narrow widths; inline in header when wide) */}
          {!inlineTabs && (
            <div className={`${padX} pb-2.5 shrink-0`}>
              <div className="overflow-x-auto no-scrollbar">{renderTabSwitcher(false)}</div>
            </div>
          )}

          <div
            style={{
              WebkitMaskImage:
                'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.72) 8px, black 16px, black 100%)',
              maskImage:
                'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.72) 8px, black 16px, black 100%)'
            }}
            className={`flex-1 min-h-0 overflow-y-auto no-scrollbar ${padX} pt-2 pb-6`}
          >
            {activeTab === 'backup' ? (
              /* ==================== TAB 1: BACKUP ==================== */
              <div className={`space-y-4 ${isWide ? 'max-w-[760px] mx-auto w-full' : ''}`}>
                <div
                  style={{
                    background:
                      'radial-gradient(280px circle at 0% 0%, color-mix(in srgb, var(--accent-primary) 13%, transparent), transparent 72%), var(--bg-panel-alt)',
                    boxShadow: '0 14px 34px -20px rgba(0, 0, 0, 0.45)'
                  }}
                  className="rounded-[24px] overflow-hidden"
                >
                  <div className={`p-4 flex gap-3 ${isWide ? 'items-center justify-between' : 'flex-col'}`}>
                    <div className="flex items-center justify-between gap-2 min-w-0">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                            color: 'var(--accent-primary)'
                          }}
                          className="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0"
                        >
                          <History size={18} />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[14px] font-bold flex items-center gap-2">
                            <span>Time Machine</span>
                            <span
                              style={{
                                backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                                color: 'var(--accent-primary)'
                              }}
                              className="px-1.5 py-0.5 rounded-full text-[9px] font-mono font-bold leading-none"
                            >
                              GZIP
                            </span>
                          </div>
                          <div className="text-[11px] opacity-70 truncate mt-0.5 flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                            <span>
                              {config.lastBackupAt
                                ? formatShortDate(config.lastBackupAt)
                                : pick('Chưa sao lưu lần nào', 'No backup yet')}
                            </span>
                            {backupStale && config.lastBackupAt && (
                              <span className="text-amber-400 font-semibold">· {pick('Hơn 24 giờ', '> 24h')}</span>
                            )}
                          </div>
                        </div>
                      </div>
                      {!isWide && (
                        <button
                          type="button"
                          onClick={() => void refreshBackupsTab(session.accessToken)}
                          style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-90 transition-all shrink-0"
                          title={pick('Làm mới', 'Refresh')}
                        >
                          <RefreshCw size={12.5} />
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          setBackupLabelOpen((v) => !v);
                        }}
                        style={{
                          backgroundColor:
                            backupLabelOpen || backupLabelDraft.trim()
                              ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))'
                              : 'var(--bg-panel)',
                          color:
                            backupLabelOpen || backupLabelDraft.trim()
                              ? 'var(--accent-primary)'
                              : 'var(--text-secondary)'
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-90 transition-all shrink-0"
                        title={pick('Đặt nhãn cho bản sao lưu', 'Add label to backup')}
                      >
                        <Tag size={13} />
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleCreateFullBackup()}
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: '#FFFFFF',
                          boxShadow: '0 8px 22px -10px var(--accent-glow)'
                        }}
                        className={`arena-sheen-card h-9 px-4 rounded-full text-[12px] font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 overflow-hidden ${
                          isWide ? '' : 'flex-1'
                        }`}
                      >
                        <CloudUpload size={13.5} />
                        <span>{pick('Sao lưu ngay', 'Backup Now')}</span>
                      </button>

                      {activeFile && activeFile.language !== 'asset' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUploadActiveFileSnapshot()}
                          style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                          className="h-9 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0 disabled:opacity-50"
                          title={pick(`Lưu snapshot ${activeFile.name}`, `Save ${activeFile.name} snapshot`)}
                        >
                          <History size={12.5} />
                          <span>Snapshot</span>
                        </button>
                      )}

                      {workspaceFiles && workspaceFiles.length > 0 && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleUploadWorkspaceZip()}
                          style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                          className="h-9 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0 disabled:opacity-50"
                          title={pick('Tải ZIP Workspace lên Projects/', 'Upload workspace ZIP')}
                        >
                          <FileArchive size={12.5} />
                          <span>ZIP</span>
                        </button>
                      )}

                      {isWide && (
                        <button
                          type="button"
                          onClick={() => void refreshBackupsTab(session.accessToken)}
                          style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                          className="w-9 h-9 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-90 transition-all shrink-0"
                          title={pick('Làm mới', 'Refresh')}
                        >
                          <RefreshCw size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <DriveSpringDrawer open={backupLabelOpen}>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!isBusy) void handleCreateFullBackup();
                      }}
                      className="px-4 pb-3 flex items-center gap-2"
                    >
                      <div
                        style={{ backgroundColor: 'var(--bg-panel)' }}
                        className="flex-1 h-9 px-3 rounded-full flex items-center gap-2 min-w-0"
                      >
                        <Tag size={12} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
                        <input
                          value={backupLabelDraft}
                          onChange={(e) => setBackupLabelDraft(e.target.value)}
                          maxLength={40}
                          placeholder={pick('Nhãn ngắn (vd: Xong Lab 4 CSDL)...', 'Short label (e.g. Lab 4 done)...')}
                          style={{ color: 'var(--text-primary)' }}
                          className="flex-1 min-w-0 bg-transparent text-[11.5px] outline-none placeholder:opacity-45 select-text"
                        />
                        {backupLabelDraft && (
                          <button
                            type="button"
                            onClick={() => setBackupLabelDraft('')}
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <X size={11} />
                          </button>
                        )}
                      </div>
                    </form>
                  </DriveSpringDrawer>

                  <div className="mx-4 h-px" style={{ backgroundColor: HAIRLINE_COLOR }} />

                  <button
                    type="button"
                    onClick={() => {
                      const next = !config.autoSafetyBackup;
                      setConfig(saveGoogleDriveConfig({ autoSafetyBackup: next }));
                    }}
                    className="w-full px-4 py-2.5 flex items-center justify-between gap-2 text-left"
                  >
                    <span className="text-[11.5px] font-medium truncate" style={{ color: 'var(--text-secondary)' }}>
                      {pick('Tự sao lưu trước khi khôi phục', 'Auto backup before restore')}
                    </span>
                    <DriveSwitch checked={config.autoSafetyBackup} />
                  </button>

                  <div className="mx-4 h-px" style={{ backgroundColor: HAIRLINE_COLOR }} />

                  <div className="px-4 py-2.5 flex items-center justify-between gap-3">
                    <span
                      className="text-[11.5px] font-medium truncate"
                      style={{ color: 'var(--text-secondary)' }}
                      title={pick('Tự chuyển bản cũ vào Thùng rác (giữ nguyên bản gắn sao)', 'Auto-trash oldest non-starred backups')}
                    >
                      {pick('Tự dọn bản cũ (giữ tối đa)', 'Auto-prune (keep latest)')}
                    </span>
                    <div
                      style={{ backgroundColor: 'var(--bg-panel)' }}
                      className="inline-flex items-center p-[2px] rounded-full shrink-0"
                    >
                      {(
                        [
                          { val: 0, label: pick('Tất cả', 'All') },
                          { val: 10, label: '10' },
                          { val: 20, label: '20' }
                        ] as const
                      ).map((opt) => {
                        const active = (config.maxBackupsToKeep || 0) === opt.val;
                        return (
                          <button
                            key={opt.val}
                            type="button"
                            onClick={() => {
                              hapticLight();
                              setConfig(saveGoogleDriveConfig({ maxBackupsToKeep: opt.val }));
                            }}
                            style={{
                              backgroundColor: active
                                ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))'
                                : 'transparent',
                              color: active ? 'var(--accent-primary)' : 'var(--text-secondary)'
                            }}
                            className={`h-6 px-2.5 rounded-full text-[10.5px] transition-colors ${
                              active ? 'font-bold' : 'font-medium opacity-70 hover:opacity-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Borderless Backup History (HomeScreen-matched) */}
                <div className="space-y-2">
                  <div className="px-1 flex items-center justify-between text-[11.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <span>{pick(`Bản sao lưu (${backupFiles.length})`, `Backups (${backupFiles.length})`)}</span>
                  </div>

                  {loadingTab === 'backup' && backupFiles.length === 0 ? (
                    <div style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="rounded-[22px] p-2 space-y-1.5">
                      {[0, 1, 2].map((i) => (
                        <div key={i} className="px-3 py-2.5 flex items-center justify-between gap-3 animate-pulse">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div style={{ backgroundColor: 'var(--bg-panel)' }} className="w-8 h-8 rounded-[10px] shrink-0" />
                            <div className="space-y-1.5 flex-1">
                              <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-3 w-44 max-w-[70%] rounded-full" />
                              <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-2.5 w-24 rounded-full opacity-60" />
                            </div>
                          </div>
                          <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-7 w-20 rounded-full shrink-0" />
                        </div>
                      ))}
                    </div>
                  ) : backupFiles.length === 0 ? (
                    <div
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="rounded-[22px] py-10 px-4 text-center text-[12px] opacity-65"
                    >
                      {pick('Chưa có bản sao lưu nào.', 'No backups yet.')}
                    </div>
                  ) : (
                    <div style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="rounded-[22px] p-1.5 space-y-0.5">
                      {backupFiles.map((item) => {
                        const confirmingRestore = confirmRestoreId === item.id;
                        const confirmingTrash = confirmTrashKey === `bk:${item.id}`;
                        const isSafety = item.name.startsWith('_Safety_');
                        const parsed = parseBackupDisplay(item.name);
                        return (
                          <div
                            key={item.id}
                            className="px-3 py-2.5 rounded-[15px] flex items-center justify-between gap-3 hover:bg-[var(--bg-panel)] transition-colors"
                          >
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span
                                style={{
                                  backgroundColor: isSafety
                                    ? 'rgba(245, 158, 11, 0.14)'
                                    : 'color-mix(in srgb, var(--accent-primary) 14%, transparent)',
                                  color: isSafety ? '#FBBF24' : 'var(--accent-primary)'
                                }}
                                className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
                              >
                                <FileArchive size={14} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="text-[12.5px] font-semibold truncate" title={item.name}>
                                    {parsed.title}
                                  </span>
                                  {isSafety && (
                                    <span
                                      style={{ backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#FBBF24' }}
                                      className="px-1.5 py-0.5 rounded-full text-[8.5px] font-bold leading-none shrink-0"
                                    >
                                      Auto
                                    </span>
                                  )}
                                </div>
                                {!isWide && (
                                  <div className="text-[10.5px] opacity-60 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                    {formatShortDate(item.modifiedTime)}
                                    {item.size !== undefined ? ` · ${formatDriveBytes(item.size)}` : ''}
                                  </div>
                                )}
                              </div>
                            </div>

                            {isWide && !confirmingRestore && !confirmingTrash && (
                              <span className="text-[11px] font-mono opacity-55 shrink-0" style={{ color: 'var(--text-secondary)' }}>
                                {formatShortDate(item.modifiedTime)}
                                {item.size !== undefined ? ` · ${formatDriveBytes(item.size)}` : ''}
                              </span>
                            )}

                            <div className="flex items-center gap-1.5 shrink-0">
                              {confirmingRestore ? (
                                <>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => void handleRestoreBackup(item)}
                                    className="h-7 px-3 rounded-full bg-amber-400 text-slate-950 text-[10.5px] font-bold"
                                  >
                                    {pick('Xác nhận', 'Confirm')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmRestoreId(null)}
                                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                    className="h-7 px-2.5 rounded-full text-[10.5px]"
                                  >
                                    {pick('Hủy', 'No')}
                                  </button>
                                </>
                              ) : confirmingTrash ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleTrashDriveItem(item, () => refreshBackupsTab(session.accessToken))
                                    }
                                    className="h-7 px-3 rounded-full bg-rose-500 text-white text-[10.5px] font-bold"
                                  >
                                    {pick('Xóa', 'Trash')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmTrashKey(null)}
                                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                    className="h-7 px-2.5 rounded-full text-[10.5px]"
                                  >
                                    {pick('Hủy', 'No')}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handleToggleStarItem(item, true)}
                                    style={{
                                      backgroundColor: item.starred ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-panel)',
                                      color: item.starred ? '#FBBF24' : 'var(--text-secondary)'
                                    }}
                                    className="w-7 h-7 rounded-full flex items-center justify-center hover:text-amber-400 active:scale-90 transition-all"
                                    title={
                                      item.starred
                                        ? pick('Bỏ sao (cho phép tự dọn)', 'Unstar (allow auto-prune)')
                                        : pick('Gắn sao giữ lại (không tự dọn)', 'Star to keep forever')
                                    }
                                  >
                                    <Star size={11} className={item.starred ? 'fill-current' : ''} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmTrashKey(null);
                                      setConfirmRestoreId(item.id);
                                    }}
                                    style={{
                                      backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                                      color: 'var(--accent-primary)'
                                    }}
                                    className="h-7 px-3 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                                  >
                                    <CloudDownload size={11} />
                                    <span>{pick('Khôi phục', 'Restore')}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setConfirmRestoreId(null);
                                      setConfirmTrashKey(`bk:${item.id}`);
                                    }}
                                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                    className="w-7 h-7 rounded-full flex items-center justify-center hover:text-rose-400 active:scale-90 transition-all"
                                    title={pick('Chuyển vào Thùng rác', 'Move to Trash')}
                                  >
                                    <Trash2 size={11} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                  {backupsNextToken && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void refreshBackupsTab(session.accessToken, backupsNextToken)}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="w-full h-8 rounded-full text-[11.5px] font-semibold hover:text-[var(--text-primary)]"
                    >
                      {pick('Tải thêm', 'Load more')}
                    </button>
                  )}
                </div>

                {/* Snapshots */}
                {snapshotFiles.length > 0 && (
                  <div className="space-y-2">
                    <div className="px-1 text-[11.5px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                      Snapshots ({snapshotFiles.length})
                    </div>
                    <div style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="rounded-[22px] p-1.5 space-y-0.5">
                      {snapshotFiles.slice(0, 15).map((snap) => {
                        const confirmingTrash = confirmTrashKey === `sn:${snap.id}`;
                        return (
                          <div
                            key={snap.id}
                            className="px-3 py-2 rounded-[14px] flex items-center justify-between gap-3 hover:bg-[var(--bg-panel)] transition-colors"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="text-[12px] font-mono font-medium truncate">{snap.name}</div>
                              {!isWide && (
                                <div className="text-[10px] opacity-60 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                  {formatShortDate(snap.modifiedTime)} · {formatDriveBytes(snap.size)}
                                </div>
                              )}
                            </div>
                            {isWide && !confirmingTrash && (
                              <span className="text-[10.5px] font-mono opacity-55 shrink-0" style={{ color: 'var(--text-secondary)' }}>
                                {formatShortDate(snap.modifiedTime)} · {formatDriveBytes(snap.size)}
                              </span>
                            )}
                            <div className="flex items-center gap-1.5 shrink-0">
                              {confirmingTrash ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleTrashDriveItem(snap, () => refreshBackupsTab(session.accessToken))
                                    }
                                    className="h-7 px-2.5 rounded-full bg-rose-500 text-white text-[10.5px] font-bold"
                                  >
                                    {pick('Xóa', 'Trash')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmTrashKey(null)}
                                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                    className="h-7 px-2 rounded-full text-[10.5px]"
                                  >
                                    {pick('Hủy', 'No')}
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => void handlePullDriveFile(snap, 'workspace')}
                                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--accent-primary)' }}
                                    className="h-7 px-3 rounded-full text-[10.5px] font-semibold hover:brightness-110"
                                  >
                                    {pick('Nạp', 'Pull')}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmTrashKey(`sn:${snap.id}`)}
                                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                    className="w-7 h-7 rounded-full flex items-center justify-center hover:text-rose-400"
                                    title={pick('Chuyển vào Thùng rác', 'Move to Trash')}
                                  >
                                    <Trash2 size={10.5} />
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            ) : activeTab === 'files' ? (() => {
              /* ==================== TAB 2: FILES (FINDER × HOMESCREEN BENTO) ==================== */
              const sortItems = (list: DriveFileItem[]) => {
                const copy = [...list];
                if (fileSortBy === 'name') {
                  copy.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
                } else if (fileSortBy === 'size') {
                  copy.sort((a, b) => (b.size || 0) - (a.size || 0));
                } else {
                  copy.sort((a, b) => (b.modifiedTime || '').localeCompare(a.modifiedTime || ''));
                }
                return copy;
              };
              const folderItems = sortItems(driveFiles.filter((f) => f.mimeType === FOLDER_MIME));
              const regularFiles = sortItems(driveFiles.filter((f) => f.mimeType !== FOLDER_MIME));
              const inSubfolder = folderStack.length > 1 && fileCategory === 'all' && !fileSearch.trim();
              const isInsideAppFolder = Boolean(
                folders && browseSource === 'my-drive' && folderStack.some((c) => c.id === folders.rootId)
              );
              const isLoadingFiles = loadingTab === 'files';

              return (
                <div className="space-y-4">
                  {/* Single Unified Toolbar: Search + Morph Category Filter + Upload */}
                  <div className="relative z-30 flex items-center gap-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void refreshFilesTab(session.accessToken, { query: fileSearch });
                      }}
                      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                      className="flex-1 min-w-0 h-9 px-3.5 rounded-full flex items-center gap-2"
                    >
                      <Search size={13.5} style={{ color: 'var(--text-secondary)' }} className="shrink-0 opacity-60" />
                      <input
                        value={fileSearch}
                        onChange={(e) => setFileSearch(e.target.value)}
                        placeholder={pick('Tìm tệp trên Drive...', 'Search Drive...')}
                        style={{ color: 'var(--text-primary)' }}
                        className="flex-1 min-w-0 bg-transparent text-[12px] outline-none placeholder:opacity-45 select-text"
                      />
                      {fileSearch && (
                        <button
                          type="button"
                          onClick={() => setFileSearch('')}
                          style={{ color: 'var(--text-secondary)' }}
                          className="w-5 h-5 rounded-full flex items-center justify-center hover:text-[var(--text-primary)]"
                        >
                          <X size={11.5} />
                        </button>
                      )}
                    </form>

                    {/* Elastic Morph Category Filter Popover */}
                    <div ref={filterRootRef} className="relative shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          setFilterMenuOpen((v) => !v);
                        }}
                        style={{
                          backgroundColor:
                            filterMenuOpen || fileCategory !== 'all'
                              ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                              : 'var(--bg-panel-alt)',
                          color:
                            filterMenuOpen || fileCategory !== 'all'
                              ? 'var(--accent-primary)'
                              : 'var(--text-secondary)',
                          transform: filterPopover.morphPulse ? 'scale(0.92)' : 'scale(1)',
                          transition:
                            'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease, color 0.2s ease'
                        }}
                        className={`relative z-10 h-9 rounded-full inline-flex items-center justify-center gap-1.5 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 ${
                          fileCategory !== 'all' || isWide ? 'px-3 text-[11.5px] font-semibold' : 'w-9'
                        }`}
                        title={pick('Lọc theo loại tệp', 'Filter by file type')}
                      >
                        <SlidersHorizontal size={13} />
                        {(fileCategory !== 'all' || isWide) && (
                          <span className="truncate max-w-[92px]">
                            {fileCategory !== 'all' ? activeCategoryMeta.label : pick('Lọc', 'Filter')}
                          </span>
                        )}
                      </button>

                      {filterPopover.mounted && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            position: 'absolute',
                            right: '0px',
                            top: filterPopover.expanded ? '44px' : '0px',
                            width: filterPopover.expanded ? '204px' : '36px',
                            height: filterPopover.expanded ? `${Math.max(180, filterPopover.contentHeight)}px` : '36px',
                            borderRadius: filterPopover.expanded ? '22px' : '18px',
                            opacity: filterPopover.expanded ? 1 : 0,
                            pointerEvents: filterPopover.expanded ? 'auto' : 'none',
                            background:
                              'radial-gradient(220px circle at 85% 0%, color-mix(in srgb, var(--accent-primary) 19%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
                            backdropFilter: 'blur(36px) saturate(195%)',
                            WebkitBackdropFilter: 'blur(36px) saturate(195%)',
                            border: filterPopover.morphPulse
                              ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                              : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
                            boxShadow: filterPopover.morphPulse
                              ? '0 26px 68px -12px rgba(0, 0, 0, 0.74), 0 0 26px -8px color-mix(in srgb, var(--accent-primary) 40%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
                              : '0 26px 66px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
                            overflow: 'hidden',
                            transition: filterPopover.expanded
                              ? [
                                  'top 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                                  'width 0.4s cubic-bezier(0.32, 1.16, 0.38, 1)',
                                  'height 0.4s cubic-bezier(0.32, 1.12, 0.38, 1)',
                                  'border-radius 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
                                  'opacity 0.16s ease',
                                  'box-shadow 0.3s ease',
                                  'border-color 0.3s ease'
                                ].join(', ')
                              : [
                                  'top 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                                  'width 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                                  'height 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                                  'border-radius 0.26s cubic-bezier(0.32, 0.72, 0, 1)',
                                  'opacity 0.16s ease 0.09s',
                                  'box-shadow 0.22s ease',
                                  'border-color 0.22s ease'
                                ].join(', ')
                          }}
                          className="liquid-glass-surface absolute z-50"
                        >
                          <div
                            ref={filterPopover.innerRef}
                            style={{
                              width: '204px',
                              opacity: filterPopover.expanded ? 1 : 0,
                              transform: filterPopover.expanded
                                ? 'scale(1) translate3d(0, 0, 0)'
                                : 'scale(0.88) translate3d(0, -10px, 0)',
                              filter: filterPopover.expanded ? 'blur(0px)' : 'blur(6px)',
                              transformOrigin: 'top right',
                              transition: filterPopover.expanded
                                ? 'opacity 0.22s ease 0.05s, transform 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.02s, filter 0.22s ease 0.04s'
                                : 'opacity 0.12s ease, transform 0.22s cubic-bezier(0.32, 0.72, 0, 1), filter 0.14s ease'
                            }}
                            className="p-1.5 space-y-0.5"
                          >
                            {fileCategoryOptions.map((cat) => {
                              const selected = fileCategory === cat.id;
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  onClick={() => {
                                    hapticLight();
                                    setFileCategory(cat.id);
                                    setFilterMenuOpen(false);
                                    void refreshFilesTab(session.accessToken, { category: cat.id });
                                  }}
                                  style={{
                                    backgroundColor: selected ? 'var(--bg-panel-alt)' : 'transparent',
                                    color: 'var(--text-primary)'
                                  }}
                                  className="w-full px-2 py-1.5 rounded-[12px] text-[12px] font-semibold flex items-center justify-between gap-2 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                                >
                                  <span className="inline-flex items-center gap-2 min-w-0">
                                    <span
                                      style={{ backgroundColor: cat.bg, color: cat.color }}
                                      className="w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0"
                                    >
                                      {cat.icon}
                                    </span>
                                    <span className="truncate">{cat.label}</span>
                                  </span>
                                  {selected && (
                                    <Check size={13} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
                                  )}
                                </button>
                              );
                            })}

                            <div className="my-1.5 mx-2 h-px" style={{ backgroundColor: HAIRLINE_COLOR }} />

                            <div className="px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.06em] opacity-50">
                              {pick('Sắp xếp', 'Sort by')}
                            </div>
                            {(
                              [
                                { id: 'modified', label: pick('Mới sửa', 'Modified') },
                                { id: 'name', label: pick('Tên A–Z', 'Name A–Z') },
                                { id: 'size', label: pick('Dung lượng', 'Size') }
                              ] as Array<{ id: DriveSortBy; label: string }>
                            ).map((so) => {
                              const selected = fileSortBy === so.id;
                              return (
                                <button
                                  key={so.id}
                                  type="button"
                                  onClick={() => {
                                    hapticLight();
                                    setFileSortBy(so.id);
                                    setFilterMenuOpen(false);
                                  }}
                                  style={{
                                    backgroundColor: selected ? 'var(--bg-panel-alt)' : 'transparent',
                                    color: 'var(--text-primary)'
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-[11px] text-[11.5px] font-semibold flex items-center justify-between gap-2 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                                >
                                  <span>{so.label}</span>
                                  {selected && (
                                    <Check size={12.5} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>

                    {browseSource === 'my-drive' && !fileSearch.trim() && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          hapticLight();
                          setRenamingItem(null);
                          setNewFolderOpen((v) => !v);
                        }}
                        style={{
                          backgroundColor: newFolderOpen
                            ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                            : 'var(--bg-panel-alt)',
                          color: newFolderOpen ? 'var(--accent-primary)' : 'var(--text-secondary)'
                        }}
                        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
                        title={pick('Tạo thư mục mới', 'New folder')}
                      >
                        <FolderPlus size={13.5} />
                      </button>
                    )}

                    <input
                      ref={uploadDatasetInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        if (e.target.files && e.target.files.length > 0) {
                          void handleUploadDatasetToDrive(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />
                    {activeFile && activeFile.language !== 'asset' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handlePushActiveFileToDrive()}
                        style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                        className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
                        title={pick(`Đẩy ${activeFile.name} lên Drive`, `Push ${activeFile.name} to Drive`)}
                      >
                        <Send size={12.5} />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => uploadDatasetInputRef.current?.click()}
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                        color: 'var(--accent-primary)'
                      }}
                      className="h-9 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 shrink-0 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
                    >
                      <Upload size={12.5} />
                      <span>{pick('Tải lên', 'Upload')}</span>
                    </button>
                  </div>

                  {/* Inline Create Folder / Rename Spring Drawer */}
                  <DriveSpringDrawer open={newFolderOpen || Boolean(renamingItem)}>
                    {newFolderOpen ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleCreateNewFolder();
                        }}
                        style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                        className="p-2 rounded-[18px] flex items-center gap-2"
                      >
                        <span
                          style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)' }}
                          className="w-8 h-8 rounded-[10px] text-amber-400 flex items-center justify-center shrink-0 ml-0.5"
                        >
                          <FolderPlus size={14} />
                        </span>
                        <input
                          autoFocus
                          value={newFolderDraft}
                          onChange={(e) => setNewFolderDraft(e.target.value)}
                          placeholder={pick('Tên thư mục mới...', 'New folder name...')}
                          style={{ color: 'var(--text-primary)' }}
                          className="flex-1 min-w-0 bg-transparent text-[12px] outline-none placeholder:opacity-45 select-text"
                        />
                        <button
                          type="submit"
                          disabled={!newFolderDraft.trim() || isBusy}
                          style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                          className="h-7 px-3 rounded-full text-[11px] font-bold hover:brightness-110 active:scale-95 disabled:opacity-50 shrink-0"
                        >
                          {pick('Tạo', 'Create')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNewFolderOpen(false);
                            setNewFolderDraft('');
                          }}
                          style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 hover:text-[var(--text-primary)]"
                        >
                          <X size={12} />
                        </button>
                      </form>
                    ) : renamingItem ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void handleRenameDriveItem();
                        }}
                        style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                        className="p-2 rounded-[18px] flex items-center gap-2"
                      >
                        <span
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                            color: 'var(--accent-primary)'
                          }}
                          className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0 ml-0.5"
                        >
                          <Pencil size={13.5} />
                        </span>
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          style={{ color: 'var(--text-primary)' }}
                          className="flex-1 min-w-0 bg-transparent text-[12px] outline-none select-text"
                        />
                        <button
                          type="submit"
                          disabled={!renameDraft.trim() || isBusy}
                          style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                          className="h-7 px-3 rounded-full text-[11px] font-bold hover:brightness-110 active:scale-95 disabled:opacity-50 shrink-0"
                        >
                          {pick('Lưu', 'Save')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingItem(null);
                            setRenameDraft('');
                          }}
                          style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 hover:text-[var(--text-primary)]"
                        >
                          <X size={12} />
                        </button>
                      </form>
                    ) : null}
                  </DriveSpringDrawer>

                  {/* Single Quiet Source / Breadcrumb Row */}
                  <div className="flex items-center justify-between gap-3">
                    {inSubfolder ? (
                      <div className="flex items-center gap-1.5 text-[12px] overflow-x-auto no-scrollbar min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            const next = folderStack.slice(0, -1);
                            setFolderStack(next);
                            void refreshFilesTab(session.accessToken, { folderId: next[next.length - 1].id });
                          }}
                          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                          className="w-7 h-7 rounded-full flex items-center justify-center shrink-0 hover:brightness-110 active:scale-90 transition-all mr-0.5"
                          title={pick('Quay lại', 'Back')}
                        >
                          <ArrowLeft size={13} />
                        </button>
                        {folderStack.map((crumb, idx) => (
                          <React.Fragment key={`${crumb.id}-${idx}`}>
                            {idx > 0 && <ChevronRight size={12} className="opacity-35 shrink-0" />}
                            <button
                              type="button"
                              onClick={() => {
                                const next = folderStack.slice(0, idx + 1);
                                setFolderStack(next);
                                void refreshFilesTab(session.accessToken, { folderId: crumb.id });
                              }}
                              style={{
                                color: idx === folderStack.length - 1 ? 'var(--text-primary)' : 'var(--text-secondary)'
                              }}
                              className={`truncate max-w-[160px] hover:underline ${
                                idx === folderStack.length - 1 ? 'font-bold' : 'font-medium opacity-75'
                              }`}
                            >
                              {crumb.name}
                            </button>
                          </React.Fragment>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
                        {(
                          [
                            { id: 'my-drive', label: 'My Drive', icon: <HardDrive size={11.5} /> },
                            { id: 'shared', label: pick('Chia sẻ', 'Shared'), icon: <Users size={11.5} /> },
                            { id: 'starred', label: pick('Gắn sao', 'Starred'), icon: <Star size={11.5} /> }
                          ] as Array<{ id: DriveBrowseSource; label: string; icon: React.ReactNode }>
                        ).map((s) => {
                          const active = browseSource === s.id && !isInsideAppFolder;
                          return (
                            <button
                              key={s.id}
                              type="button"
                              onClick={() => switchBrowseSource(s.id)}
                              style={{
                                backgroundColor: active ? 'var(--bg-panel-alt)' : 'transparent',
                                color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                              }}
                              className={`h-7 px-3 rounded-full text-[11.5px] inline-flex items-center gap-1.5 shrink-0 transition-all ${
                                active ? 'font-semibold' : 'font-medium opacity-65 hover:opacity-100'
                              }`}
                            >
                              <span style={{ color: active ? 'var(--accent-primary)' : 'inherit' }}>{s.icon}</span>
                              <span>{s.label}</span>
                            </button>
                          );
                        })}
                        {folders && (
                          <button
                            type="button"
                            onClick={() => switchBrowseSource('my-drive', { id: folders.rootId, name: 'CodeWithYou-IDE' })}
                            style={{
                              backgroundColor: isInsideAppFolder ? 'var(--bg-panel-alt)' : 'transparent',
                              color: isInsideAppFolder ? 'var(--text-primary)' : 'var(--text-secondary)'
                            }}
                            className={`h-7 px-3 rounded-full text-[11.5px] inline-flex items-center gap-1.5 shrink-0 transition-all ${
                              isInsideAppFolder ? 'font-semibold' : 'font-medium opacity-65 hover:opacity-100'
                            }`}
                          >
                            <Folder size={11.5} className="text-amber-400" />
                            <span>App</span>
                          </button>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-2 shrink-0">
                      {fileCategory !== 'all' && (
                        <button
                          type="button"
                          onClick={() => {
                            setFileCategory('all');
                            void refreshFilesTab(session.accessToken, { category: 'all' });
                          }}
                          style={{ color: 'var(--text-secondary)' }}
                          className="text-[11px] font-medium opacity-70 hover:opacity-100 inline-flex items-center gap-1"
                        >
                          <span>{pick('Bỏ lọc', 'Reset')}</span>
                          <X size={10.5} />
                        </button>
                      )}
                      {driveFiles.length > 0 && !isLoadingFiles && (
                        <span className="text-[11px] opacity-45 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {pick(`${driveFiles.length} mục`, `${driveFiles.length} items`)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => void refreshFilesTab(session.accessToken)}
                        style={{ color: 'var(--text-secondary)' }}
                        className="w-6 h-6 rounded-full flex items-center justify-center opacity-55 hover:opacity-100 hover:bg-[var(--bg-panel-alt)] transition-all"
                        title={pick('Làm mới', 'Refresh')}
                      >
                        <RefreshCw size={11.5} className={isLoadingFiles ? 'animate-spin' : ''} />
                      </button>
                    </div>
                  </div>

                  {/* Folders Grid + Borderless Files List */}
                  {isLoadingFiles && driveFiles.length === 0 ? (
                    <div className="space-y-4 animate-pulse">
                      <div
                        style={{
                          gridTemplateColumns: isWide
                            ? 'repeat(auto-fill, minmax(180px, 1fr))'
                            : 'repeat(auto-fill, minmax(146px, 1fr))'
                        }}
                        className="grid gap-2.5"
                      >
                        {[0, 1, 2, 3, 4, 5].map((i) => (
                          <div
                            key={i}
                            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                            className="h-[52px] px-3 rounded-[16px] flex items-center gap-2.5"
                          >
                            <div style={{ backgroundColor: 'var(--bg-panel)' }} className="w-8 h-8 rounded-[10px] shrink-0" />
                            <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-3 flex-1 max-w-[70%] rounded-full" />
                          </div>
                        ))}
                      </div>
                      <div style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="rounded-[22px] p-2 space-y-1.5">
                        {[0, 1, 2].map((i) => (
                          <div key={i} className="px-3 py-2.5 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 flex-1">
                              <div style={{ backgroundColor: 'var(--bg-panel)' }} className="w-8 h-8 rounded-[10px] shrink-0" />
                              <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-3 w-48 max-w-[65%] rounded-full" />
                            </div>
                            <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-7 w-14 rounded-full shrink-0" />
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : driveFiles.length === 0 ? (
                    <div
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="rounded-[22px] min-h-[220px] px-4 flex flex-col items-center justify-center gap-2 text-center"
                    >
                      <Folder size={22} className="opacity-30" />
                      <span className="text-[12px] opacity-65">{pick('Không có tệp nào.', 'No files found.')}</span>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {folderItems.length > 0 && (
                        <div className="space-y-2">
                          {regularFiles.length > 0 && (
                            <div className="px-1 text-[11px] font-semibold opacity-60" style={{ color: 'var(--text-secondary)' }}>
                              {pick('Thư mục', 'Folders')}
                            </div>
                          )}
                          <div
                            style={{
                              gridTemplateColumns: isWide
                                ? 'repeat(auto-fill, minmax(180px, 1fr))'
                                : 'repeat(auto-fill, minmax(146px, 1fr))'
                            }}
                            className="grid gap-2.5"
                          >
                            {folderItems.map((item) => (
                              <div
                                key={item.id}
                                style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                                className="group h-[52px] pl-3 pr-1.5 rounded-[16px] flex items-center gap-1.5 hover:brightness-110 hover:-translate-y-px transition-all min-w-0"
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticLight();
                                    const next = [...folderStack, { id: item.id, name: item.name }];
                                    setFolderStack(next);
                                    void refreshFilesTab(session.accessToken, { folderId: item.id, category: 'all' });
                                  }}
                                  className="flex items-center gap-2.5 flex-1 min-w-0 h-full text-left"
                                  title={item.name}
                                >
                                  <span
                                    style={{ backgroundColor: 'rgba(245, 158, 11, 0.14)' }}
                                    className="w-8 h-8 rounded-[10px] text-amber-400 flex items-center justify-center shrink-0"
                                  >
                                    <Folder size={15} />
                                  </span>
                                  <span
                                    className="text-[12.5px] font-semibold truncate flex-1 min-w-0"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {item.name}
                                  </span>
                                  {item.starred && <Star size={10} className="text-amber-400 fill-current shrink-0" />}
                                </button>
                                <button
                                  type="button"
                                  onClick={(e) => openItemContextMenu(e, item)}
                                  style={{ color: 'var(--text-secondary)' }}
                                  className="w-6 h-6 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-80 focus:opacity-100 hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] transition-all shrink-0"
                                  title={pick('Tùy chọn', 'Options')}
                                >
                                  <MoreHorizontal size={12.5} />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {regularFiles.length > 0 && (
                        <div className="space-y-2">
                          {folderItems.length > 0 && (
                            <div className="px-1 text-[11px] font-semibold opacity-60" style={{ color: 'var(--text-secondary)' }}>
                              {pick('Tệp', 'Files')}
                            </div>
                          )}
                          <div style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="rounded-[22px] p-1.5 space-y-0.5">
                            {regularFiles.map((item) => {
                              const lower = item.name.toLowerCase();
                              const exportInfo = getGoogleWorkspaceExportInfo(item.mimeType);
                              const isSqlite = /\.(?:sqlite3?|db|s3db)$/.test(lower);
                              const isPdf =
                                item.mimeType === 'application/pdf' || lower.endsWith('.pdf') || exportInfo?.kind === 'pdf';
                              const isSheetFile = item.mimeType === GOOGLE_SHEETS_MIME;
                              const isImage =
                                !exportInfo &&
                                (item.mimeType.startsWith('image/') || /\.(?:png|jpe?g|webp|gif|svg)$/.test(lower));
                              const isOfficeDoc =
                                !exportInfo &&
                                /\.(?:pptx?|docx?|xlsx?|key|pages|numbers|rtf)$/i.test(lower);
                              const canDirectQuickLook = isOfficeDoc && isNativeIpadBridgeAvailable();
                              const metaText = `${exportInfo ? exportInfo.label : formatDriveBytes(item.size)}${
                                item.modifiedTime ? ` · ${formatShortDate(item.modifiedTime)}` : ''
                              }`;
                              const primaryMode = isSqlite ? 'sqlite' : isPdf ? 'pdf' : 'workspace';
                              const badgeStyle =
                                item.mimeType === GOOGLE_SLIDES_MIME || /\.(?:pptx?|key)$/.test(lower)
                                  ? { bg: 'rgba(245, 158, 11, 0.14)', color: '#FBBF24', icon: <Presentation size={15} /> }
                                  : isSheetFile || /\.(?:xlsx?|numbers)$/.test(lower)
                                    ? { bg: 'rgba(16, 185, 129, 0.14)', color: '#34D399', icon: <FileSpreadsheet size={15} /> }
                                    : item.mimeType === GOOGLE_DOC_MIME || /\.(?:docx?|pages|rtf)$/.test(lower)
                                      ? { bg: 'rgba(56, 189, 248, 0.14)', color: '#38BDF8', icon: <FileText size={15} /> }
                                      : isSqlite
                                        ? { bg: 'rgba(6, 182, 212, 0.14)', color: '#22D3EE', icon: <Database size={15} /> }
                                        : isPdf
                                          ? { bg: 'rgba(244, 63, 94, 0.14)', color: '#FB7185', icon: <FileText size={15} /> }
                                          : isImage
                                            ? { bg: 'rgba(16, 185, 129, 0.14)', color: '#34D399', icon: <ImageIcon size={15} /> }
                                            : { bg: 'rgba(56, 189, 248, 0.14)', color: '#38BDF8', icon: <FileCode2 size={15} /> };

                              return (
                                <div
                                  key={item.id}
                                  className="group px-3 py-2.5 rounded-[15px] flex items-center justify-between gap-3 hover:bg-[var(--bg-panel)] transition-colors"
                                >
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      canDirectQuickLook
                                        ? void handleOpenDriveItemQuickLook(item)
                                        : void handlePullDriveFile(item, primaryMode)
                                    }
                                    className="flex items-center gap-3 min-w-0 flex-1 text-left"
                                  >
                                    <span
                                      style={{ backgroundColor: badgeStyle.bg, color: badgeStyle.color }}
                                      className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
                                    >
                                      {badgeStyle.icon}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="text-[12.5px] font-semibold truncate">{item.name}</span>
                                        {item.starred && <Star size={10} className="text-amber-400 fill-current shrink-0" />}
                                      </div>
                                      {!isWide && (
                                        <div className="text-[10.5px] opacity-60 truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                          {metaText}
                                        </div>
                                      )}
                                    </div>
                                  </button>

                                  {isWide && (
                                    <span className="text-[11px] font-mono opacity-50 shrink-0" style={{ color: 'var(--text-secondary)' }}>
                                      {metaText}
                                    </span>
                                  )}

                                  <div className="flex items-center gap-1.5 shrink-0">
                                    {isSqlite ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handlePullDriveFile(item, 'sqlite')}
                                        style={{ backgroundColor: 'rgba(6, 182, 212, 0.16)', color: '#22D3EE' }}
                                        className="h-7 px-3 rounded-full text-[10.5px] font-bold hover:brightness-110 active:scale-95 transition-all"
                                      >
                                        SQL
                                      </button>
                                    ) : isPdf ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handlePullDriveFile(item, 'pdf')}
                                        style={{ backgroundColor: 'rgba(244, 63, 94, 0.15)', color: '#FDA4AF' }}
                                        className="h-7 px-3 rounded-full text-[10.5px] font-bold hover:brightness-110 active:scale-95 transition-all"
                                      >
                                        {exportInfo ? 'PDF' : pick('Đọc', 'Read')}
                                      </button>
                                    ) : isSheetFile ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handlePullDriveFile(item, 'workspace')}
                                        style={{ backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#34D399' }}
                                        className="h-7 px-3 rounded-full text-[10.5px] font-bold hover:brightness-110 active:scale-95 transition-all"
                                      >
                                        CSV
                                      </button>
                                    ) : isImage ? (
                                      <>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handlePullDriveFile(item, 'wallpaper')}
                                          style={{
                                            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                                            color: 'var(--accent-primary)'
                                          }}
                                          className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                                        >
                                          4K
                                        </button>
                                        <button
                                          type="button"
                                          disabled={isBusy}
                                          onClick={() => void handlePullDriveFile(item, 'workspace')}
                                          style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                                          className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                                        >
                                          Asset
                                        </button>
                                      </>
                                    ) : canDirectQuickLook ? (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handleOpenDriveItemQuickLook(item)}
                                        style={{
                                          backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                                          color: 'var(--accent-primary)'
                                        }}
                                        className="h-7 px-3 rounded-full text-[10.5px] font-bold hover:brightness-110 active:scale-95 transition-all"
                                      >
                                        QuickLook
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={isBusy}
                                        onClick={() => void handlePullDriveFile(item, 'workspace')}
                                        style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--accent-primary)' }}
                                        className="h-7 px-3 rounded-full text-[10.5px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                                      >
                                        {pick('Nạp', 'Import')}
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => openItemContextMenu(e, item)}
                                      style={{ color: 'var(--text-secondary)' }}
                                      className="w-7 h-7 rounded-full flex items-center justify-center opacity-50 group-hover:opacity-100 hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] active:scale-90 transition-all shrink-0"
                                      title={pick('Tùy chọn', 'Options')}
                                    >
                                      <MoreHorizontal size={13} />
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {filesNextToken && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void refreshFilesTab(session.accessToken, { pageToken: filesNextToken })}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="w-full h-8 rounded-full text-[11.5px] font-semibold hover:text-[var(--text-primary)]"
                    >
                      {pick('Tải thêm', 'Load more')}
                    </button>
                  )}
                </div>
              );
            })() : activeTab === 'pdfs' ? (() => {
              /* ==================== TAB 3: PDF & SLIDES ==================== */
              const cachedIds = new Set(cachedPdfs.map((c) => c.id));
              const uniqueRecentPdfs = (config.recentPdfs || []).filter((rp) => !cachedIds.has(rp.id));

              return (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        void refreshPdfsTab(session.accessToken, pdfSearch);
                      }}
                      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                      className="flex-1 min-w-0 h-9 px-3.5 rounded-full flex items-center gap-2"
                    >
                      <Search size={13.5} style={{ color: 'var(--text-secondary)' }} className="shrink-0 opacity-60" />
                      <input
                        value={pdfSearch}
                        onChange={(e) => setPdfSearch(e.target.value)}
                        placeholder={pick('Tìm PDF, Slides, Docs...', 'Search PDF, Slides, Docs...')}
                        style={{ color: 'var(--text-primary)' }}
                        className="flex-1 min-w-0 bg-transparent text-[12px] outline-none placeholder:opacity-45 select-text"
                      />
                      {pdfSearch && (
                        <button
                          type="button"
                          onClick={() => setPdfSearch('')}
                          style={{ color: 'var(--text-secondary)' }}
                          className="w-5 h-5 rounded-full flex items-center justify-center hover:text-[var(--text-primary)]"
                        >
                          <X size={11.5} />
                        </button>
                      )}
                    </form>
                    <button
                      type="button"
                      onClick={() => void refreshPdfsTab(session.accessToken)}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="w-9 h-9 rounded-full flex items-center justify-center shrink-0 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all"
                      title={pick('Làm mới', 'Refresh')}
                    >
                      <RefreshCw size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => localPdfInputRef.current?.click()}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                      className="h-9 px-3.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <Upload size={12.5} />
                      <span>{pick('PDF máy', 'Local')}</span>
                    </button>
                  </div>

                  {activePdfName && onResumeActivePdf && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        onResumeActivePdf();
                      }}
                      style={{
                        background:
                          'radial-gradient(220px circle at 0% 50%, rgba(244, 63, 94, 0.16), transparent 72%), var(--bg-panel-alt)'
                      }}
                      className="w-full px-3.5 py-2.5 rounded-[18px] flex items-center justify-between gap-3 text-left hover:brightness-110 active:scale-[0.99] transition-all"
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          style={{ backgroundColor: 'rgba(244, 63, 94, 0.16)' }}
                          className="w-8 h-8 rounded-[10px] text-rose-400 flex items-center justify-center shrink-0"
                        >
                          <BookOpen size={14.5} />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="text-[10.5px] font-semibold text-rose-400 leading-tight">
                            {pick('Tiếp tục đọc', 'Resume reading')}
                          </div>
                          <div className="text-[12.5px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {activePdfName.replace(/\.pdf$/i, '')}
                          </div>
                        </div>
                      </div>
                      <ChevronRight size={14} className="text-rose-400 opacity-75 shrink-0" />
                    </button>
                  )}

                  {cachedPdfs.length > 0 && !pdfSearch.trim() && (
                    <div className="space-y-2">
                      <div className="px-1 flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        <span className="inline-flex items-center gap-1.5 text-emerald-400">
                          <HardDrive size={11.5} />
                          <span>
                            Offline ({cachedPdfs.length} · {formatDriveBytes(totalCachedPdfBytes)})
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await clearPdfCache();
                            setCachedPdfs([]);
                            onNotify(pick('Đã xóa cache PDF offline', 'Cleared offline PDF cache'), 'info');
                          }}
                          className="text-[10.5px] opacity-65 hover:text-rose-400 hover:opacity-100"
                        >
                          {pick('Xóa', 'Clear')}
                        </button>
                      </div>
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                        {cachedPdfs.map((cp) => (
                          <div
                            key={cp.id}
                            style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#6EE7B7' }}
                            className="h-8 pl-3 pr-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 shrink-0 max-w-[230px]"
                          >
                            <button
                              type="button"
                              onClick={() => void handleOpenCachedPdf(cp)}
                              className="inline-flex items-center gap-1.5 min-w-0"
                            >
                              <FileText size={11.5} className="shrink-0" />
                              <span className="truncate">{cp.name}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await removeCachedPdf(cp.id);
                                void reloadCachedPdfs();
                              }}
                              className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-black/20 shrink-0"
                            >
                              <X size={10} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {uniqueRecentPdfs.length > 0 && !pdfSearch.trim() && (
                    <div className="space-y-2">
                      <div className="px-1 text-[11px] font-semibold opacity-65" style={{ color: 'var(--text-secondary)' }}>
                        {pick('Gần đây', 'Recent')}
                      </div>
                      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                        {uniqueRecentPdfs.slice(0, 6).map((rp) => (
                          <button
                            key={rp.id}
                            type="button"
                            onClick={() =>
                              void handlePullDriveFile(
                                {
                                  id: rp.id,
                                  name: rp.name,
                                  mimeType: rp.mimeType || 'application/pdf',
                                  size: rp.size,
                                  modifiedTime: rp.modifiedTime
                                },
                                'pdf'
                              )
                            }
                            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                            className="h-8 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 shrink-0 max-w-[215px] hover:brightness-110 active:scale-95 transition-all"
                          >
                            <FileText size={11.5} className="text-rose-400 shrink-0" />
                            <span className="truncate">{rp.name}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="space-y-2">
                    <div className="px-1 flex items-center justify-between text-[11px] font-semibold opacity-65" style={{ color: 'var(--text-secondary)' }}>
                      <span>PDF & Slides</span>
                      <span className="tabular-nums opacity-75">{pdfFiles.length}</span>
                    </div>

                    {loadingTab === 'pdfs' && pdfFiles.length === 0 ? (
                      <div style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="rounded-[22px] p-2 space-y-1.5">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <div key={i} className="px-3 py-2.5 flex items-center justify-between gap-3 animate-pulse">
                            <div className="flex items-center gap-3 flex-1">
                              <div style={{ backgroundColor: 'var(--bg-panel)' }} className="w-8 h-8 rounded-[10px] shrink-0" />
                              <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-3 w-52 max-w-[68%] rounded-full" />
                            </div>
                            <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-3 w-20 rounded-full opacity-60 shrink-0" />
                          </div>
                        ))}
                      </div>
                    ) : pdfFiles.length === 0 ? (
                      <div
                        style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                        className="rounded-[22px] py-10 px-4 text-center text-[12px] opacity-65"
                      >
                        {pick('Chưa tìm thấy PDF hoặc Slides.', 'No PDFs or Slides found.')}
                      </div>
                    ) : (
                      <div style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="rounded-[22px] p-1.5 space-y-0.5">
                        {pdfFiles.map((pdf) => {
                          const isSlides = pdf.mimeType === GOOGLE_SLIDES_MIME;
                          const isDoc = pdf.mimeType === GOOGLE_DOC_MIME;
                          const isCached = cachedIds.has(pdf.id);
                          return (
                            <button
                              key={pdf.id}
                              type="button"
                              disabled={isBusy}
                              onClick={() => void handlePullDriveFile(pdf, 'pdf')}
                              className="w-full px-3 py-2.5 rounded-[15px] flex items-center justify-between gap-3 text-left hover:bg-[var(--bg-panel)] active:scale-[0.99] transition-all"
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <span
                                  style={{
                                    backgroundColor: isSlides
                                      ? 'rgba(245, 158, 11, 0.14)'
                                      : isDoc
                                        ? 'rgba(56, 189, 248, 0.14)'
                                        : 'rgba(244, 63, 94, 0.14)',
                                    color: isSlides ? '#FBBF24' : isDoc ? '#38BDF8' : '#FB7185'
                                  }}
                                  className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
                                >
                                  {isSlides ? <Presentation size={15} /> : <FileText size={15} />}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <div className="text-[12.5px] font-semibold truncate">{pdf.name}</div>
                                  {!isWide && (
                                    <div className="text-[10.5px] opacity-60 flex items-center gap-1.5 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                      <span>{isSlides ? 'Slides' : isDoc ? 'Docs' : formatDriveBytes(pdf.size)}</span>
                                      {pdf.modifiedTime && <span>· {formatShortDate(pdf.modifiedTime)}</span>}
                                      {isCached && <span className="text-emerald-400 font-semibold">· Offline</span>}
                                    </div>
                                  )}
                                </div>
                              </div>
                              {isWide && (
                                <div className="flex items-center gap-2 shrink-0 text-[11px] font-mono">
                                  {isCached && (
                                    <span
                                      style={{ backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#34D399' }}
                                      className="px-2 py-0.5 rounded-full text-[9.5px] font-sans font-bold"
                                    >
                                      Offline
                                    </span>
                                  )}
                                  <span className="opacity-50" style={{ color: 'var(--text-secondary)' }}>
                                    {isSlides ? 'Slides' : isDoc ? 'Docs' : formatDriveBytes(pdf.size)}
                                    {pdf.modifiedTime ? ` · ${formatShortDate(pdf.modifiedTime)}` : ''}
                                  </span>
                                </div>
                              )}
                              <ChevronRight size={13.5} className="opacity-35 shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {pdfsNextToken && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void refreshPdfsTab(session.accessToken, pdfSearch, pdfsNextToken)}
                        style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                        className="w-full h-8 rounded-full text-[11.5px] font-semibold hover:text-[var(--text-primary)]"
                      >
                        {pick('Tải thêm', 'Load more')}
                      </button>
                    )}
                  </div>
                </div>
              );
            })() : (
              /* ==================== TAB 4: 4K WALLPAPERS ==================== */
              <div className="space-y-4">
                <div
                  style={{
                    background:
                      'radial-gradient(280px circle at 0% 0%, color-mix(in srgb, var(--accent-primary) 13%, transparent), transparent 72%), var(--bg-panel-alt)',
                    boxShadow: '0 14px 34px -20px rgba(0, 0, 0, 0.45)'
                  }}
                  className={`rounded-[24px] p-4 flex gap-3 ${isWide ? 'items-center justify-between' : 'flex-col'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        style={{ backgroundColor: 'rgba(139, 92, 246, 0.16)', color: '#A78BFA' }}
                        className="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0"
                      >
                        <ImageIcon size={18} />
                      </span>
                      <span className="text-[14px] font-bold truncate">
                        {pick('Kho Hình nền 4K', '4K Wallpapers')}
                      </span>
                    </div>
                    {!isWide && (
                      <button
                        type="button"
                        onClick={() => void refreshWallpapersTab(session.accessToken)}
                        style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                        className="w-8 h-8 rounded-full flex items-center justify-center hover:text-[var(--text-primary)]"
                      >
                        <RefreshCw size={12.5} />
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      ref={uploadWallpaperInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUpload4kWallpaper(f, true);
                        e.target.value = '';
                      }}
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => uploadWallpaperInputRef.current?.click()}
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: '#FFFFFF',
                        boxShadow: '0 8px 22px -10px var(--accent-glow)'
                      }}
                      className={`arena-sheen-card h-9 px-4 rounded-full text-[12px] font-bold inline-flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50 overflow-hidden ${
                        isWide ? '' : 'flex-1'
                      }`}
                    >
                      <Upload size={13} />
                      <span>{pick('Tải ảnh 4K & Áp dụng', 'Upload 4K & Apply')}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSyncCurrentHdWallpaperUp()}
                      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                      className="h-9 px-3.5 rounded-full text-[11.5px] font-semibold shrink-0 hover:brightness-110 active:scale-95 transition-all disabled:opacity-50"
                      title={pick('Đẩy hình nền 4K đang dùng lên Drive', 'Sync active 4K wallpaper')}
                    >
                      {pick('Đẩy lên', 'Sync')}
                    </button>
                    {isWide && (
                      <button
                        type="button"
                        onClick={() => void refreshWallpapersTab(session.accessToken)}
                        style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                        className="w-9 h-9 rounded-full flex items-center justify-center hover:text-[var(--text-primary)]"
                      >
                        <RefreshCw size={13} />
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {(
                      [
                        { id: 'app', label: pick('Thư mục App', 'App Folder') },
                        { id: 'all', label: pick('Mọi ảnh Drive', 'All Drive') }
                      ] as Array<{ id: 'app' | 'all'; label: string }>
                    ).map((sc) => {
                      const active = wallpaperScope === sc.id;
                      return (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => {
                            setWallpaperScope(sc.id);
                            void refreshWallpapersTab(session.accessToken, sc.id);
                          }}
                          style={{
                            backgroundColor: active ? 'var(--bg-panel-alt)' : 'transparent',
                            color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                          }}
                          className={`h-7 px-3 rounded-full text-[11.5px] transition-all ${
                            active ? 'font-semibold' : 'font-medium opacity-65 hover:opacity-100'
                          }`}
                        >
                          {sc.label}
                        </button>
                      );
                    })}
                  </div>
                  {wallpaperFiles.length > 0 && (
                    <span className="text-[11px] opacity-45 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {pick(`${wallpaperFiles.length} ảnh`, `${wallpaperFiles.length}`)}
                    </span>
                  )}
                </div>

                {loadingTab === 'wallpapers' && wallpaperFiles.length === 0 ? (
                  <div
                    style={{
                      gridTemplateColumns: isWide
                        ? 'repeat(auto-fill, minmax(188px, 1fr))'
                        : 'repeat(2, minmax(0, 1fr))'
                    }}
                    className="grid gap-3 animate-pulse"
                  >
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} style={{ backgroundColor: 'var(--bg-panel-alt)' }} className="rounded-[18px] overflow-hidden">
                        <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-28" />
                        <div className="p-2.5 space-y-2">
                          <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-3 w-2/3 rounded-full" />
                          <div style={{ backgroundColor: 'var(--bg-panel)' }} className="h-7 rounded-full" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : wallpaperFiles.length === 0 ? (
                  <div
                    style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                    className="rounded-[22px] py-10 px-4 text-center text-[12px] opacity-65"
                  >
                    {pick('Chưa có ảnh nền nào.', 'No wallpapers yet.')}
                  </div>
                ) : (
                  <>
                    <div
                      style={{
                        gridTemplateColumns: isWide
                          ? 'repeat(auto-fill, minmax(188px, 1fr))'
                          : 'repeat(2, minmax(0, 1fr))'
                      }}
                      className="grid gap-3"
                    >
                      {wallpaperFiles.map((img) => {
                        const confirmingTrash = confirmTrashKey === `wp:${img.id}`;
                        return (
                          <div
                            key={img.id}
                            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                            className="rounded-[18px] overflow-hidden flex flex-col group"
                          >
                            <div
                              style={{ backgroundColor: 'var(--bg-canvas)' }}
                              className="h-28 relative flex items-center justify-center overflow-hidden"
                            >
                              <DriveWallpaperThumb item={img} accessToken={session.accessToken} />
                              {img.size !== undefined && (
                                <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-mono backdrop-blur-sm">
                                  {formatDriveBytes(img.size)}
                                </span>
                              )}
                            </div>
                            <div className="p-2.5 space-y-2">
                              <div className="text-[11.5px] font-semibold truncate">{img.name}</div>
                              <div className="flex items-center gap-1.5">
                                {confirmingTrash ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void handleTrashDriveItem(img, () =>
                                          refreshWallpapersTab(session.accessToken, 'app')
                                        )
                                      }
                                      className="flex-1 h-7 rounded-full bg-rose-500 text-white text-[10.5px] font-bold"
                                    >
                                      {pick('Xóa', 'Trash')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmTrashKey(null)}
                                      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                      className="h-7 px-2.5 rounded-full text-[10.5px]"
                                    >
                                      {pick('Hủy', 'No')}
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handlePullDriveFile(img, 'wallpaper')}
                                      style={{
                                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                                        color: 'var(--accent-primary)'
                                      }}
                                      className="flex-1 h-7 rounded-full text-[10.5px] font-bold hover:brightness-110 active:scale-95 transition-all"
                                    >
                                      {pick('Đặt nền', 'Apply')}
                                    </button>
                                    {wallpaperScope === 'app' && (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmTrashKey(`wp:${img.id}`)}
                                        style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                                        className="w-7 h-7 rounded-full flex items-center justify-center hover:text-rose-400"
                                        title={pick('Chuyển vào Thùng rác', 'Move to Trash')}
                                      >
                                        <Trash2 size={10.5} />
                                      </button>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {wallpapersNextToken && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          void refreshWallpapersTab(session.accessToken, wallpaperScope, wallpapersNextToken)
                        }
                        style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                        className="w-full h-8 rounded-full text-[11.5px] font-semibold hover:text-[var(--text-primary)]"
                      >
                        {pick('Tải thêm', 'Load more')}
                      </button>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </>
      )}
      {/* Drag & Drop Upload Overlay */}
      {isDragOverPanel && (
        <div
          style={{
            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
            backdropFilter: 'blur(10px)',
            border: '2px dashed var(--accent-primary)'
          }}
          className="pointer-events-none absolute inset-3 rounded-[22px] flex flex-col items-center justify-center gap-2 z-40"
        >
          <CloudUpload size={28} style={{ color: 'var(--accent-primary)' }} />
          <span className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
            {session && activeTab === 'files'
              ? pick('Thả tệp để tải lên Google Drive', 'Drop files to upload to Google Drive')
              : pick('Thả tệp PDF để đọc ngay', 'Drop PDF file to read')}
          </span>
        </div>
      )}

      {/* Portaled Per-Item Liquid Glass Morph Context Menu */}
      {itemMenuPopover.mounted &&
        lastItemMenuRef.current &&
        typeof document !== 'undefined' &&
        createPortal(
          (() => {
            const menu = lastItemMenuRef.current!;
            const target = menu.item;
            const isFolder = target.mimeType === FOLDER_MIME;
            const webUrl =
              target.webViewLink ||
              (isFolder
                ? `https://drive.google.com/drive/folders/${encodeURIComponent(target.id)}`
                : `https://drive.google.com/file/d/${encodeURIComponent(target.id)}/view`);
            const menuW = 210;
            const menuH = Math.max(isFolder ? 156 : 196, itemMenuPopover.contentHeight);
            return (
              <div
                ref={itemMenuRef}
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                style={{
                  position: 'fixed',
                  left: `${itemMenuPopover.expanded ? menu.left : menu.left + menuW - 28}px`,
                  top: `${itemMenuPopover.expanded ? menu.top : menu.openUp ? menu.top + menuH - 28 : menu.top - 10}px`,
                  width: `${itemMenuPopover.expanded ? menuW : 28}px`,
                  height: `${itemMenuPopover.expanded ? menuH : 28}px`,
                  borderRadius: itemMenuPopover.expanded ? '22px' : '14px',
                  opacity: itemMenuPopover.expanded ? 1 : 0,
                  pointerEvents: itemMenuPopover.expanded ? 'auto' : 'none',
                  zIndex: 9998,
                  background:
                    'radial-gradient(220px circle at 85% 0%, color-mix(in srgb, var(--accent-primary) 19%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
                  backdropFilter: 'blur(36px) saturate(195%)',
                  WebkitBackdropFilter: 'blur(36px) saturate(195%)',
                  border: itemMenuPopover.morphPulse
                    ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                    : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
                  boxShadow: itemMenuPopover.morphPulse
                    ? '0 26px 68px -12px rgba(0, 0, 0, 0.74), 0 0 26px -8px color-mix(in srgb, var(--accent-primary) 40%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
                    : '0 26px 66px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
                  color: 'var(--text-primary)',
                  overflow: 'hidden',
                  transition: itemMenuPopover.expanded
                    ? [
                        'left 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
                        'top 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
                        'width 0.38s cubic-bezier(0.32, 1.16, 0.38, 1)',
                        'height 0.38s cubic-bezier(0.32, 1.12, 0.38, 1)',
                        'border-radius 0.32s cubic-bezier(0.22, 1, 0.36, 1)',
                        'opacity 0.16s ease',
                        'box-shadow 0.28s ease',
                        'border-color 0.28s ease'
                      ].join(', ')
                    : [
                        'left 0.26s cubic-bezier(0.32, 0.72, 0, 1)',
                        'top 0.26s cubic-bezier(0.32, 0.72, 0, 1)',
                        'width 0.26s cubic-bezier(0.32, 0.72, 0, 1)',
                        'height 0.26s cubic-bezier(0.32, 0.72, 0, 1)',
                        'border-radius 0.24s cubic-bezier(0.32, 0.72, 0, 1)',
                        'opacity 0.16s ease 0.08s',
                        'box-shadow 0.2s ease',
                        'border-color 0.2s ease'
                      ].join(', ')
                }}
                className="liquid-glass-surface fixed select-none"
              >
                <div
                  ref={itemMenuPopover.innerRef}
                  style={{
                    width: `${menuW}px`,
                    opacity: itemMenuPopover.expanded ? 1 : 0,
                    transform: itemMenuPopover.expanded
                      ? 'scale(1) translate3d(0, 0, 0)'
                      : `scale(0.88) translate3d(0, ${menu.openUp ? '10px' : '-10px'}, 0)`,
                    filter: itemMenuPopover.expanded ? 'blur(0px)' : 'blur(6px)',
                    transformOrigin: menu.openUp ? 'bottom right' : 'top right',
                    transition: itemMenuPopover.expanded
                      ? 'opacity 0.2s ease 0.05s, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1) 0.02s, filter 0.2s ease 0.04s'
                      : 'opacity 0.12s ease, transform 0.2s cubic-bezier(0.32, 0.72, 0, 1), filter 0.12s ease'
                  }}
                  className="p-1.5 space-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => void handleToggleStarItem(target, false)}
                    className="w-full px-2 py-1.5 rounded-[12px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                  >
                    <span
                      style={{ backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#FBBF24' }}
                      className="w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0"
                    >
                      <Star size={12.5} className={target.starred ? 'fill-current' : ''} />
                    </span>
                    <span className="truncate">
                      {target.starred ? pick('Bỏ gắn sao', 'Remove star') : pick('Gắn sao', 'Add star')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setItemMenuState(null);
                      setNewFolderOpen(false);
                      setRenamingItem(target);
                      setRenameDraft(target.name);
                    }}
                    className="w-full px-2 py-1.5 rounded-[12px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                  >
                    <span
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                        color: 'var(--accent-primary)'
                      }}
                      className="w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0"
                    >
                      <Pencil size={12} />
                    </span>
                    <span className="truncate">{pick('Đổi tên', 'Rename')}</span>
                  </button>

                  {!isFolder && isNativeIpadBridgeAvailable() && (
                    <button
                      type="button"
                      onClick={() => void handleOpenDriveItemQuickLook(target)}
                      className="w-full px-2 py-1.5 rounded-[12px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                    >
                      <span
                        style={{ backgroundColor: 'rgba(139, 92, 246, 0.16)', color: '#A78BFA' }}
                        className="w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0"
                      >
                        <Eye size={12.5} />
                      </span>
                      <span className="truncate">{pick('Xem nhanh (QuickLook)', 'QuickLook')}</span>
                    </button>
                  )}

                  {!isFolder && (
                    <button
                      type="button"
                      onClick={() => void handleDownloadDriveItemToDevice(target)}
                      className="w-full px-2 py-1.5 rounded-[12px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                    >
                      <span
                        style={{ backgroundColor: 'rgba(16, 185, 129, 0.16)', color: '#34D399' }}
                        className="w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0"
                      >
                        <Download size={12.5} />
                      </span>
                      <span className="truncate">{pick('Tải về máy', 'Download')}</span>
                    </button>
                  )}

                  <a
                    href={webUrl}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => setItemMenuState(null)}
                    className="w-full px-2 py-1.5 rounded-[12px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                  >
                    <span
                      style={{ backgroundColor: 'rgba(56, 189, 248, 0.16)', color: '#38BDF8' }}
                      className="w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0"
                    >
                      <ExternalLink size={12} />
                    </span>
                    <span className="truncate">{pick('Mở trên Drive', 'Open in Drive')}</span>
                  </a>

                  <div className="my-1 mx-2 h-px" style={{ backgroundColor: HAIRLINE_COLOR }} />

                  {itemMenuConfirmTrash ? (
                    <div className="px-1.5 py-1 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setItemMenuState(null);
                          setItemMenuConfirmTrash(false);
                          if (session) {
                            void handleTrashDriveItem(target, () => refreshFilesTab(session.accessToken));
                          }
                        }}
                        className="flex-1 h-7 rounded-full bg-rose-500 text-white text-[11px] font-bold hover:brightness-110 active:scale-95 transition-all"
                      >
                        {pick('Xác nhận xóa', 'Confirm')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setItemMenuConfirmTrash(false)}
                        style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                        className="h-7 px-2.5 rounded-full text-[11px] font-medium"
                      >
                        {pick('Hủy', 'No')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setItemMenuConfirmTrash(true);
                      }}
                      className="w-full px-2 py-1.5 rounded-[12px] text-[12px] font-semibold flex items-center gap-2.5 text-rose-400 hover:bg-rose-500/10 active:scale-[0.98] transition-all text-left"
                    >
                      <span
                        style={{ backgroundColor: 'rgba(244, 63, 94, 0.16)' }}
                        className="w-6 h-6 rounded-[8px] flex items-center justify-center shrink-0"
                      >
                        <Trash2 size={12} />
                      </span>
                      <span className="truncate">{pick('Chuyển vào thùng rác', 'Move to trash')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })(),
          document.body
        )}
    </div>
  );
};
