import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Info,
  AlertCircle,
  Square,
  Trophy,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Clock,
  ChevronDown,
  Minimize2,
  X,
  Link2,
  ExternalLink,
  Trash2,
  Cpu,
  Timer
} from 'lucide-react';
import { ContestSession, formatContestClock } from '../services/contestEngine';
import { GoogleDriveLogo } from './GoogleDriveLogo';
import { GitHubLogo } from './GitHubLogo';
import { FileTypeIcon } from './FileTypeIcon';
import { formatDriveBytes } from '../services/googleDriveSync';
import {
  focusTimerActions,
  formatFocusTimerDuration,
  useFocusTimer
} from '../utils/focusTimerStore';
import { islandDragActions, useIslandDrag } from '../utils/islandDragStore';
import type { IslandAiActivityState, IslandSyncActivityState } from '../utils/islandLiveStore';
import { hapticLight, hapticSelection } from '../utils/iosNative';
import { useI18n } from '../utils/i18n';
import {
  isNativeDynamicIslandAvailable,
  subscribeNativeIslandActions,
  syncNativeDynamicIsland,
  type NativeDynamicIslandPayload
} from '../utils/nativeIpadBridge';

export const INTERNAL_WORKSPACE_DRAG_MIME = 'application/x-cwy-workspace-file';

export type IslandDropSlot = 'drive' | 'ai' | 'shelf';

export interface IslandToastState {
  message: string;
  tone: 'success' | 'info' | 'error';
  seq: number;
}

export interface IslandDragPayload {
  files: File[];
  workspacePaths: string[];
  text?: string;
}

export interface IslandShelfItem {
  id: string;
  name: string;
  size: number;
  mimeType: string;
  file?: File;
  textContent?: string;
  isBinaryDataUrl?: boolean;
  workspacePath?: string;
  addedAt: number;
}

export interface IslandDriveUploadState {
  status: 'uploading' | 'done' | 'auth-required' | 'error';
  fileName: string;
  currentIndex: number;
  totalCount: number;
  percent: number;
  uploadedLinks?: Array<{ name: string; url: string }>;
  errorMessage?: string;
}

export interface IslandFocusTimerInfo {
  mode: 'countdown' | 'stopwatch';
  seconds: number;
  targetMinutes: number;
  running: boolean;
  finished: boolean;
}

interface DynamicIslandLiveProps {
  enabled: boolean;
  toast: IslandToastState | null;
  isRunning: boolean;
  isRunningTests: boolean;
  activeFileName?: string;
  activeLanguage?: string;
  activeContest?: ContestSession | null;
  contestRemainingSec?: number;
  zenMode?: boolean;
  celebrateKey?: number;
  onKill?: () => void;
  onRun?: () => void;
  onExitZen?: () => void;
  onSelectContestProblem?: (index: number) => void;
  onFinishContest?: () => void;
  // Multi-Drop Notch
  isDragging?: boolean;
  dragLabel?: string | null;
  externalHoverSlot?: IslandDropSlot | null;
  onHoverSlotChange?: (slot: IslandDropSlot | null) => void;
  onDropToSlot?: (slot: IslandDropSlot, payload: IslandDragPayload) => void;
  // Drive QuickDrop Live Progress
  driveUpload?: IslandDriveUploadState | null;
  onCancelDriveUpload?: () => void;
  onDismissDriveUpload?: () => void;
  onOpenDrivePanel?: () => void;
  onCopyDriveLink?: (url: string) => void;
  // Drop Shelf (DropOver-style pinned tray)
  shelfItems?: IslandShelfItem[];
  onRemoveShelfItem?: (id: string) => void;
  onClearShelf?: () => void;
  onShelfUploadToDrive?: () => void;
  onShelfImportToWorkspace?: () => void;
  onShelfExportZip?: () => void;
  onShelfSendToAi?: () => void;
  // Background Offline WASM Download + Live Pomodoro
  wasmPreloadPercent?: number | null;
  focusTimer?: IslandFocusTimerInfo | null;
  onToggleFocusTimer?: () => void;
  onResetFocusTimer?: () => void;
  // Background AI Live Activity (when AI panel is closed)
  aiActivity?: IslandAiActivityState | null;
  onOpenAiPanel?: () => void;
  onDismissAiActivity?: () => void;
  // Cloud Sync Live Progress (GitHub Push/Pull & Google Drive Backup/Restore)
  syncActivity?: IslandSyncActivityState | null;
  onOpenGitHubPanel?: () => void;
  onDismissSyncActivity?: () => void;
}

type FloatingIslandMode =
  | 'drive-upload'
  | 'cloud-sync'
  | 'toast'
  | 'running'
  | 'ai-live'
  | 'wasm-preload'
  | 'contest-zen'
  | 'zen'
  | 'pomodoro'
  | 'shelf';

type PillPresenceMode = FloatingIslandMode | 'hidden';

function splitToastTag(raw: string): { prefix: string | null; body: string } {
  const idx = raw.indexOf(': ');
  if (idx > 0 && idx <= 24) {
    return { prefix: raw.slice(0, idx), body: raw.slice(idx + 2) };
  }
  return { prefix: null, body: raw };
}

function getFileExtLabel(fileName: string): string {
  const dot = fileName.lastIndexOf('.');
  if (dot <= 0 || dot === fileName.length - 1) return 'FILE';
  return fileName.slice(dot + 1).toUpperCase().slice(0, 6);
}

function getExpandedIslandWidth(): number {
  if (typeof window === 'undefined') return 348;
  return Math.min(348, Math.max(292, window.innerWidth - 24));
}

const NOTCH_OBSIDIAN = '#05060B';

/** Modern Apple SF Symbols-inspired layered duotone 3D stack glyph for Drop Shelf (Kệ tạm) */
const ShelfStackIcon: React.FC<{ size?: number; className?: string }> = ({ size = 16, className }) => {
  const gradId = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradId} x1="4" y1="3.5" x2="20" y2="13.5" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FEF08A" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <path
        d="M4.6 15.2L12 19.3L19.4 15.2"
        stroke="#F59E0B"
        strokeOpacity="0.42"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.6 11.4L12 15.5L19.4 11.4"
        stroke="#FBBF24"
        strokeOpacity="0.72"
        strokeWidth="2.15"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11.1 3.7C11.66 3.39 12.34 3.39 12.9 3.7L19.45 7.32C20.22 7.75 20.22 8.85 19.45 9.28L12.9 12.9C12.34 13.21 11.66 13.21 11.1 12.9L4.55 9.28C3.78 8.85 3.78 7.75 4.55 7.32L11.1 3.7Z"
        fill={`url(#${gradId})`}
      />
    </svg>
  );
};

/** Modern Apple Intelligence-style luminous gradient prism glyph for Ask AI (Hỏi AI) */
const AiPrismIcon: React.FC<{ size?: number; className?: string }> = ({ size = 20, className }) => {
  const gradId = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
          <stop stopColor="#38BDF8" />
          <stop offset="0.52" stopColor="#C084FC" />
          <stop offset="1" stopColor="#F472B6" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.4C12.42 7.72 16.28 11.58 21.6 12C16.28 12.42 12.42 16.28 12 21.6C11.58 16.28 7.72 12.42 2.4 12C7.72 11.58 11.58 7.72 12 2.4Z"
        fill={`url(#${gradId})`}
      />
      <circle cx="12" cy="12" r="2.2" fill="#FFFFFF" fillOpacity="0.9" />
    </svg>
  );
};

/** Modern macOS Sequoia solid duotone folder glyph for Workspace import */
const WorkspaceFolderIcon: React.FC<{ size?: number; className?: string }> = ({ size = 20, className }) => {
  const gradId = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradId} x1="3" y1="8" x2="21" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6EE7B7" />
          <stop offset="1" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <path
        d="M3.2 7.6C3.2 6.05 4.45 4.8 6 4.8H9.25C9.98 4.8 10.67 5.14 11.12 5.72L12.1 7H18C19.55 7 20.8 8.25 20.8 9.8V11.2H3.2V7.6Z"
        fill="#10B981"
        fillOpacity="0.48"
      />
      <rect x="3.2" y="8.4" width="17.6" height="11.4" rx="3.2" fill={`url(#${gradId})`} />
      <path
        d="M12 11.6V16.2M12 16.2L9.9 14.1M12 16.2L14.1 14.1"
        stroke="#042F2E"
        strokeOpacity="0.72"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};

/** Modern macOS Archive Utility solid duotone package glyph for .ZIP export */
const ZipPackageIcon: React.FC<{ size?: number; className?: string }> = ({ size = 20, className }) => {
  const gradId = useId();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={gradId} x1="4" y1="4" x2="20" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FDE68A" />
          <stop offset="1" stopColor="#F59E0B" />
        </linearGradient>
      </defs>
      <rect x="4" y="4" width="16" height="16" rx="4.2" fill={`url(#${gradId})`} />
      <rect x="10.75" y="4" width="2.5" height="7.5" fill="#451A03" fillOpacity="0.48" />
      <rect x="9.7" y="10.6" width="4.6" height="4.2" rx="1.4" fill="#FFFBEB" />
      <circle cx="12" cy="12.7" r="0.9" fill="#B45309" />
    </svg>
  );
};

/**
 * Hardware OLED Dynamic Notch & Liquid Island
 * Dual independent 2-way presence tracks (Notch + Floating Pill) with Apple iOS 18
 * Live Activity cards & 4-Orb Control Center Drop Shelf.
 */
export const DynamicIslandLive: React.FC<DynamicIslandLiveProps> = React.memo(({
  enabled,
  toast,
  isRunning,
  isRunningTests,
  activeFileName,
  activeLanguage,
  activeContest,
  contestRemainingSec = 0,
  zenMode = false,
  celebrateKey = 0,
  onKill,
  onRun,
  onExitZen,
  onSelectContestProblem,
  onFinishContest,
  isDragging: isDraggingProp,
  dragLabel: dragLabelProp,
  externalHoverSlot: externalHoverSlotProp,
  onHoverSlotChange,
  onDropToSlot,
  driveUpload = null,
  onCancelDriveUpload,
  onDismissDriveUpload,
  onOpenDrivePanel,
  onCopyDriveLink,
  shelfItems = [],
  onRemoveShelfItem,
  onClearShelf,
  onShelfUploadToDrive,
  onShelfImportToWorkspace,
  onShelfExportZip,
  onShelfSendToAi,
  wasmPreloadPercent = null,
  focusTimer: focusTimerProp,
  onToggleFocusTimer = focusTimerActions.toggleRun,
  onResetFocusTimer = focusTimerActions.reset,
  aiActivity = null,
  onOpenAiPanel,
  onDismissAiActivity,
  syncActivity = null,
  onOpenGitHubPanel,
  onDismissSyncActivity
}) => {
  const { isEn, pick } = useI18n();
  const useNativeIsland = isNativeDynamicIslandAvailable();
  const lastNativeSyncSigRef = useRef<string>('');
  const dragStore = useIslandDrag();
  const isDragging = isDraggingProp !== undefined ? isDraggingProp : dragStore.dragActive;
  const dragLabel = dragLabelProp !== undefined ? dragLabelProp : dragStore.dragLabel;
  const externalHoverSlot =
    externalHoverSlotProp !== undefined ? externalHoverSlotProp : dragStore.nativeHoverSlot;
  const notifyHoverSlot = useCallback(
    (slot: IslandDropSlot | null) => {
      if (onHoverSlotChange) {
        onHoverSlotChange(slot);
      } else {
        islandDragActions.setHoverSlot(slot);
      }
    },
    [onHoverSlotChange]
  );

  const storeFocusTimer = useFocusTimer();
  const focusTimer: IslandFocusTimerInfo | null =
    focusTimerProp !== undefined
      ? focusTimerProp
      : storeFocusTimer.running || storeFocusTimer.finished
        ? {
            mode: storeFocusTimer.mode,
            seconds: storeFocusTimer.seconds,
            targetMinutes: storeFocusTimer.targetMinutes,
            running: storeFocusTimer.running,
            finished: storeFocusTimer.finished
          }
        : null;
  const [expanded, setExpanded] = useState(false);
  const [expandedTab, setExpandedTab] = useState<'shelf' | 'timer' | 'contest'>('shelf');
  const [lockedWidth, setLockedWidth] = useState<number | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<IslandDropSlot | null>(null);
  const [hoveredShelfAction, setHoveredShelfAction] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [runSec, setRunSec] = useState(0);
  const [aiSec, setAiSec] = useState(0);
  const [syncSec, setSyncSec] = useState(0);
  const [sparkSeq, setSparkSeq] = useState<number>(0);

  // Track A: Top-Docked Hardware OLED Notch single-render GPU keyframe lifecycle (zero double-rAF hitch!)
  const [notchPhase, setNotchPhase] = useState<'hidden' | 'enter' | 'exit'>('hidden');
  const notchPhaseRef = useRef<'hidden' | 'enter' | 'exit'>('hidden');
  const notchExitTimerRef = useRef<number | null>(null);

  // Track B: Floating Live Island Pill single-render GPU keyframe lifecycle (zero double-rAF hitch!)
  const [storedPillMode, setStoredPillMode] = useState<PillPresenceMode>('hidden');
  const [storedPillOpen, setStoredPillOpen] = useState(false);
  const pillModeRef = useRef<PillPresenceMode>('hidden');
  const pillOpenRef = useRef(false);
  const pillExitTimerRef = useRef<number | null>(null);

  // Smooth pixel-width morph refs for expandable pills (Shelf / Pomodoro / Contest)
  const pillShellRef = useRef<HTMLDivElement | null>(null);
  const collapsedWidthRef = useRef<number>(190);
  const widthReleaseTimerRef = useRef<number | null>(null);
  const expandRaf1Ref = useRef<number>(0);
  const expandRaf2Ref = useRef<number>(0);

  // Preserve last content snapshots while exit animations finish
  const lastToastRef = useRef<IslandToastState | null>(null);
  const lastDriveUploadRef = useRef<IslandDriveUploadState | null>(null);
  const lastDragLabelRef = useRef<string | null>(null);
  const lastShelfRef = useRef<IslandShelfItem[]>([]);
  const lastFocusTimerRef = useRef<IslandFocusTimerInfo | null>(null);
  const lastContestRef = useRef<ContestSession | null>(null);
  const lastWasmPctRef = useRef<number>(0);
  const lastAiActivityRef = useRef<IslandAiActivityState | null>(null);
  const lastSyncActivityRef = useRef<IslandSyncActivityState | null>(null);

  if (toast) lastToastRef.current = toast;
  if (driveUpload) lastDriveUploadRef.current = driveUpload;
  if (isDragging) lastDragLabelRef.current = dragLabel;
  if (shelfItems.length > 0) lastShelfRef.current = shelfItems;
  if (focusTimer) lastFocusTimerRef.current = focusTimer;
  if (activeContest) lastContestRef.current = activeContest;
  if (typeof wasmPreloadPercent === 'number') lastWasmPctRef.current = wasmPreloadPercent;
  if (aiActivity) lastAiActivityRef.current = aiActivity;
  if (syncActivity) lastSyncActivityRef.current = syncActivity;

  const hasTimerActivity = Boolean(focusTimer && (focusTimer.running || focusTimer.finished));
  const hasShelf = shelfItems.length > 0;
  const hasWasmLoading = typeof wasmPreloadPercent === 'number' && wasmPreloadPercent < 100;
  const isContestLive = Boolean(activeContest && activeContest.finishedAt === null);

  const allowInteractiveDropModes =
    isDragging || Boolean(driveUpload) || Boolean(syncActivity) || hasShelf;

  const wantNotch = isDragging;

  const desiredPillMode: PillPresenceMode =
    isDragging || (!enabled && !allowInteractiveDropModes)
      ? 'hidden'
      : driveUpload
        ? 'drive-upload'
        : syncActivity
          ? 'cloud-sync'
          : enabled && toast
            ? 'toast'
            : enabled && (isRunning || isRunningTests)
              ? 'running'
              : enabled && aiActivity
                ? 'ai-live'
                : enabled && hasWasmLoading
                  ? 'wasm-preload'
                  : enabled && zenMode && isContestLive
                    ? 'contest-zen'
                    : enabled && zenMode
                      ? 'zen'
                      : enabled && hasTimerActivity
                        ? 'pomodoro'
                        : hasShelf
                          ? 'shelf'
                          : 'hidden';

  const cancelExpandTimers = useCallback(() => {
    if (widthReleaseTimerRef.current !== null) {
      window.clearTimeout(widthReleaseTimerRef.current);
      widthReleaseTimerRef.current = null;
    }
    if (expandRaf1Ref.current) {
      window.cancelAnimationFrame(expandRaf1Ref.current);
      expandRaf1Ref.current = 0;
    }
    if (expandRaf2Ref.current) {
      window.cancelAnimationFrame(expandRaf2Ref.current);
      expandRaf2Ref.current = 0;
    }
  }, []);

  const collapseExpandedSmoothly = useCallback(() => {
    cancelExpandTimers();
    setExpanded((wasExpanded) => {
      if (!wasExpanded) return false;
      setLockedWidth(collapsedWidthRef.current);
      widthReleaseTimerRef.current = window.setTimeout(() => {
        widthReleaseTimerRef.current = null;
        setLockedWidth(null);
      }, 320);
      return false;
    });
  }, [cancelExpandTimers]);

  const toggleExpandTab = useCallback(
    (tab: 'shelf' | 'timer' | 'contest') => {
      hapticSelection();
      cancelExpandTimers();

      if (expanded) {
        if (expandedTab !== tab) {
          setExpandedTab(tab);
          setLockedWidth(getExpandedIslandWidth());
          return;
        }
        setExpanded(false);
        setLockedWidth(collapsedWidthRef.current);
        widthReleaseTimerRef.current = window.setTimeout(() => {
          widthReleaseTimerRef.current = null;
          setLockedWidth(null);
        }, 320);
        return;
      }

      const measuredW = pillShellRef.current
        ? Math.round(pillShellRef.current.getBoundingClientRect().width)
        : 190;
      const safeStartW = Math.max(120, Math.min(measuredW, getExpandedIslandWidth()));
      collapsedWidthRef.current = safeStartW;
      setExpandedTab(tab);
      setLockedWidth(safeStartW);

      expandRaf1Ref.current = window.requestAnimationFrame(() => {
        expandRaf1Ref.current = 0;
        expandRaf2Ref.current = window.requestAnimationFrame(() => {
          expandRaf2Ref.current = 0;
          setLockedWidth(getExpandedIslandWidth());
          setExpanded(true);
        });
      });
    },
    [cancelExpandTimers, expanded, expandedTab]
  );

  // Track A effect: OLED Notch enter / exit (0-delay mount on Frame 0, pure GPU keyframes)
  useEffect(() => {
    if (wantNotch) {
      if (notchExitTimerRef.current !== null) {
        window.clearTimeout(notchExitTimerRef.current);
        notchExitTimerRef.current = null;
      }
      notchPhaseRef.current = 'enter';
      setNotchPhase('enter');
      return;
    }

    if (notchPhaseRef.current === 'enter') {
      notchPhaseRef.current = 'exit';
      setNotchPhase('exit');
      if (notchExitTimerRef.current !== null) {
        window.clearTimeout(notchExitTimerRef.current);
      }
      notchExitTimerRef.current = window.setTimeout(() => {
        notchExitTimerRef.current = null;
        notchPhaseRef.current = 'hidden';
        setNotchPhase('hidden');
      }, 250);
    }
  }, [wantNotch]);

  // Track B effect: Floating Island Pill enter / morph / exit (0-delay mount on Frame 0, pure GPU keyframes)
  useEffect(() => {
    if (desiredPillMode !== 'hidden') {
      if (pillExitTimerRef.current !== null) {
        window.clearTimeout(pillExitTimerRef.current);
        pillExitTimerRef.current = null;
      }

      const isExpandableTarget =
        desiredPillMode === 'shelf' ||
        desiredPillMode === 'pomodoro' ||
        desiredPillMode === 'contest-zen';

      if (!isExpandableTarget) {
        cancelExpandTimers();
        setExpanded(false);
        setLockedWidth(null);
      }

      pillModeRef.current = desiredPillMode;
      pillOpenRef.current = true;
      setStoredPillMode(desiredPillMode);
      setStoredPillOpen(true);
      return;
    }

    if (pillModeRef.current !== 'hidden') {
      pillOpenRef.current = false;
      setStoredPillOpen(false);
      if (pillExitTimerRef.current !== null) {
        window.clearTimeout(pillExitTimerRef.current);
      }
      pillExitTimerRef.current = window.setTimeout(() => {
        pillExitTimerRef.current = null;
        pillModeRef.current = 'hidden';
        cancelExpandTimers();
        setExpanded(false);
        setLockedWidth(null);
        setStoredPillMode('hidden');
      }, 260);
    }
  }, [desiredPillMode, cancelExpandTimers]);

  useEffect(() => {
    return () => {
      cancelExpandTimers();
      if (notchExitTimerRef.current !== null) window.clearTimeout(notchExitTimerRef.current);
      if (pillExitTimerRef.current !== null) window.clearTimeout(pillExitTimerRef.current);
    };
  }, [cancelExpandTimers]);

  const activeHoverSlot = hoveredSlot || externalHoverSlot;

  useEffect(() => {
    if (!isDragging) {
      setHoveredSlot(null);
      notifyHoverSlot(null);
    }
  }, [isDragging, notifyHoverSlot]);

  useEffect(() => {
    setCopiedLink(false);
  }, [driveUpload?.status, driveUpload?.fileName]);

  useEffect(() => {
    if (!celebrateKey) return;
    setSparkSeq(celebrateKey);
    const t = window.setTimeout(() => setSparkSeq(0), 820);
    return () => window.clearTimeout(t);
  }, [celebrateKey]);

  useEffect(() => {
    if (!isRunning && !isRunningTests) {
      setRunSec(0);
      return;
    }
    const start = Date.now();
    const id = window.setInterval(() => {
      setRunSec(Math.max(0.1, Math.round((Date.now() - start) / 100) / 10));
    }, 100);
    return () => window.clearInterval(id);
  }, [isRunning, isRunningTests]);

  useEffect(() => {
    if (!aiActivity || aiActivity.status !== 'thinking') {
      setAiSec(0);
      return;
    }
    const start = aiActivity.startedAt || Date.now();
    const tick = () => setAiSec(Math.max(0.1, Math.round((Date.now() - start) / 100) / 10));
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [aiActivity?.status, aiActivity?.startedAt]);

  useEffect(() => {
    if (!syncActivity || syncActivity.status !== 'syncing') {
      setSyncSec(0);
      return;
    }
    const start = syncActivity.startedAt || Date.now();
    const tick = () => setSyncSec(Math.max(0.1, Math.round((Date.now() - start) / 100) / 10));
    tick();
    const id = window.setInterval(tick, 100);
    return () => window.clearInterval(id);
  }, [syncActivity?.status, syncActivity?.startedAt]);

  useEffect(() => {
    if (expanded && expandedTab === 'shelf' && shelfItems.length === 0 && desiredPillMode !== 'hidden') {
      if (desiredPillMode === 'pomodoro') {
        setExpandedTab('timer');
      } else {
        collapseExpandedSmoothly();
      }
    }
  }, [expanded, expandedTab, shelfItems.length, desiredPillMode, collapseExpandedSmoothly]);

  // Native Apple popover feel: clicking outside an expanded island smoothly collapses it back to its compact pill
  useEffect(() => {
    if (!expanded) return;
    const onPointerDownOutside = (e: MouseEvent) => {
      if (pillShellRef.current && !pillShellRef.current.contains(e.target as Node)) {
        collapseExpandedSmoothly();
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') collapseExpandedSmoothly();
    };
    window.addEventListener('mousedown', onPointerDownOutside);
    window.addEventListener('keydown', onEscape);
    return () => {
      window.removeEventListener('mousedown', onPointerDownOutside);
      window.removeEventListener('keydown', onEscape);
    };
  }, [expanded, collapseExpandedSmoothly]);

  // Keep latest callbacks in ref so native iOS Dynamic Island action listener subscribes once
  const nativeActionCallbacksRef = useRef({
    onKill,
    onRun,
    onExitZen,
    onToggleFocusTimer,
    onResetFocusTimer,
    onOpenAiPanel,
    onOpenDrivePanel,
    onOpenGitHubPanel,
    onCancelDriveUpload,
    onDismissDriveUpload,
    onCopyDriveLink,
    onDismissAiActivity,
    onDismissSyncActivity,
    onRemoveShelfItem,
    onClearShelf,
    onShelfUploadToDrive,
    onShelfImportToWorkspace,
    onShelfExportZip,
    onShelfSendToAi
  });
  nativeActionCallbacksRef.current = {
    onKill,
    onRun,
    onExitZen,
    onToggleFocusTimer,
    onResetFocusTimer,
    onOpenAiPanel,
    onOpenDrivePanel,
    onOpenGitHubPanel,
    onCancelDriveUpload,
    onDismissDriveUpload,
    onCopyDriveLink,
    onDismissAiActivity,
    onDismissSyncActivity,
    onRemoveShelfItem,
    onClearShelf,
    onShelfUploadToDrive,
    onShelfImportToWorkspace,
    onShelfExportZip,
    onShelfSendToAi
  };

  useEffect(() => {
    if (!useNativeIsland) return;
    return subscribeNativeIslandActions((ev) => {
      const cb = nativeActionCallbacksRef.current;
      switch (ev.action) {
        case 'toggle-timer':
          cb.onToggleFocusTimer?.();
          break;
        case 'reset-timer':
          cb.onResetFocusTimer?.();
          break;
        case 'kill':
          cb.onKill?.();
          break;
        case 'run':
          cb.onRun?.();
          break;
        case 'exit-zen':
          cb.onExitZen?.();
          break;
        case 'open-ai':
          cb.onOpenAiPanel?.();
          break;
        case 'open-drive':
          cb.onOpenDrivePanel?.();
          break;
        case 'open-github':
          cb.onOpenGitHubPanel?.();
          break;
        case 'cancel-drive-upload':
          cb.onCancelDriveUpload?.();
          break;
        case 'dismiss-drive-upload':
          cb.onDismissDriveUpload?.();
          break;
        case 'copy-drive-link':
          if (ev.url) cb.onCopyDriveLink?.(ev.url);
          break;
        case 'dismiss-ai':
          cb.onDismissAiActivity?.();
          break;
        case 'dismiss-sync':
          cb.onDismissSyncActivity?.();
          break;
        case 'shelf-drive':
          cb.onShelfUploadToDrive?.();
          break;
        case 'shelf-workspace':
          cb.onShelfImportToWorkspace?.();
          break;
        case 'shelf-ai':
          cb.onShelfSendToAi?.();
          break;
        case 'shelf-zip':
          cb.onShelfExportZip?.();
          break;
        case 'shelf-clear':
          cb.onClearShelf?.();
          break;
        case 'shelf-remove':
          if (ev.id) cb.onRemoveShelfItem?.(ev.id);
          break;
        default:
          break;
      }
    });
  }, [useNativeIsland]);

  useEffect(() => {
    if (!useNativeIsland) return;

    let title = '';
    let subtitle = '';
    let badge = '';
    let progress = 0;
    let provider = '';
    let status = '';
    let linkUrl = '';
    let canCancel = false;
    let openPanelAction = '';
    let canStop = false;

    if (desiredPillMode === 'toast' && toast) {
      title = toast.message;
    } else if (desiredPillMode === 'running') {
      title = isRunningTests
        ? pick('Đang chấm Test Cases...', 'Running Tests...')
        : `${activeFileName || 'code'} · ${runSec.toFixed(1)}s`;
      canStop = Boolean(onKill);
    } else if (desiredPillMode === 'ai-live' && aiActivity) {
      provider = 'ai';
      status = aiActivity.status;
      title =
        aiActivity.status === 'done'
          ? pick('AI đã trả lời xong', 'AI Response Ready')
          : aiActivity.status === 'error'
            ? aiActivity.detail || aiActivity.label || pick('AI gặp lỗi', 'AI Error')
            : aiActivity.label || pick('AI đang suy nghĩ...', 'AI is thinking...');
      badge = aiActivity.status === 'thinking' ? `${aiSec}s` : '';
      openPanelAction = 'open-ai';
      canCancel = aiActivity.status !== 'thinking';
    } else if (desiredPillMode === 'cloud-sync' && syncActivity) {
      provider = syncActivity.provider;
      status = syncActivity.status;
      title =
        syncActivity.status === 'done'
          ? syncActivity.label || pick('Đồng bộ xong', 'Sync Complete')
          : syncActivity.status === 'error'
            ? syncActivity.label || pick('Lỗi đồng bộ', 'Sync Error')
            : syncActivity.label || pick('Đang đồng bộ...', 'Syncing...');
      progress = typeof syncActivity.percent === 'number' ? syncActivity.percent : 0;
      badge =
        syncActivity.status === 'syncing'
          ? progress > 0
            ? `${Math.round(progress)}%`
            : `${syncSec}s`
          : syncActivity.metaTag || '';
      linkUrl = syncActivity.actionUrl || '';
      openPanelAction = syncActivity.provider === 'github' ? 'open-github' : 'open-drive';
      canCancel = syncActivity.status !== 'syncing';
    } else if (desiredPillMode === 'drive-upload' && driveUpload) {
      provider = 'drive';
      status = driveUpload.status;
      title =
        driveUpload.status === 'done'
          ? pick(`Đã tải ${driveUpload.fileName}`, `Uploaded ${driveUpload.fileName}`)
          : driveUpload.status === 'error'
            ? driveUpload.errorMessage || pick('Lỗi tải Drive', 'Drive Upload Error')
            : driveUpload.status === 'auth-required'
              ? pick('Cần đăng nhập Google Drive', 'Sign in to Google Drive')
              : driveUpload.fileName;
      progress = driveUpload.percent;
      badge = driveUpload.status === 'uploading' ? `${Math.round(driveUpload.percent)}%` : '';
      linkUrl = driveUpload.uploadedLinks?.[0]?.url || '';
      openPanelAction = 'open-drive';
      canCancel = true;
    } else if (desiredPillMode === 'wasm-preload') {
      title = pick('Đang nạp C++ Offline', 'Loading Offline C++');
      progress = typeof wasmPreloadPercent === 'number' ? wasmPreloadPercent : 0;
      badge = `${Math.round(progress)}%`;
    } else if (desiredPillMode === 'contest-zen' && activeContest) {
      title = `${formatContestClock(contestRemainingSec)} · Contest`;
    } else if (desiredPillMode === 'zen') {
      title = 'Zen Mode';
    }

    const payload: NativeDynamicIslandPayload = {
      mode: desiredPillMode,
      tone: toast?.tone || 'info',
      title,
      subtitle,
      badge,
      progress,
      provider,
      status,
      linkUrl,
      canCancel,
      canOpenPanel: Boolean(openPanelAction),
      openPanelAction,
      canStop,
      timerSeconds: focusTimer?.seconds ?? 0,
      timerTargetMinutes: focusTimer?.targetMinutes ?? 25,
      timerMode: focusTimer?.mode ?? 'countdown',
      timerRunning: Boolean(focusTimer?.running),
      timerFinished: Boolean(focusTimer?.finished),
      dragActive: isDragging,
      dragLabel: dragLabel || '',
      hoveredSlot: activeHoverSlot || undefined,
      isEnglish: isEn,
      shelfItems: shelfItems.slice(0, 6).map((item) => ({
        id: item.id,
        name: item.name,
        subtitle: item.workspacePath ? 'Workspace' : formatDriveBytes(item.size)
      }))
    };

    const sig = JSON.stringify(payload);
    if (sig === lastNativeSyncSigRef.current) return;
    lastNativeSyncSigRef.current = sig;
    void syncNativeDynamicIsland(payload);
  }, [
    useNativeIsland,
    desiredPillMode,
    toast,
    isRunningTests,
    activeFileName,
    runSec,
    aiActivity,
    aiSec,
    syncActivity,
    syncSec,
    driveUpload,
    wasmPreloadPercent,
    activeContest,
    contestRemainingSec,
    focusTimer,
    isDragging,
    dragLabel,
    activeHoverSlot,
    shelfItems,
    isEn,
    onKill,
    pick
  ]);

  if (useNativeIsland) {
    return null;
  }

  const effectiveNotchPhase = wantNotch ? 'enter' : notchPhase;
  const notchMounted = effectiveNotchPhase !== 'hidden';
  const notchOpen = effectiveNotchPhase === 'enter';

  const pillMode: PillPresenceMode = desiredPillMode !== 'hidden' ? desiredPillMode : storedPillMode;
  const pillOpen = desiredPillMode !== 'hidden' ? true : storedPillOpen;

  if (!notchMounted && pillMode === 'hidden') return null;

  const activeToast = toast ?? lastToastRef.current;
  const activeDriveUpload = driveUpload ?? lastDriveUploadRef.current;
  const activeDragLabel = isDragging ? dragLabel : lastDragLabelRef.current;
  const activeShelfItems = shelfItems.length > 0 ? shelfItems : lastShelfRef.current;
  const activeFocusTimer = focusTimer ?? lastFocusTimerRef.current;
  const activeContestData = activeContest ?? lastContestRef.current;
  const activeWasmPct =
    typeof wasmPreloadPercent === 'number' ? wasmPreloadPercent : lastWasmPctRef.current;
  const activeAiActivity = aiActivity ?? lastAiActivityRef.current;
  const activeSyncActivity = syncActivity ?? lastSyncActivityRef.current;

  const tone = activeToast?.tone || 'info';
  const toastParts = activeToast ? splitToastTag(activeToast.message) : null;

  const toneGradient =
    tone === 'success'
      ? 'linear-gradient(135deg, #10B981 0%, #34D399 100%)'
      : tone === 'error'
        ? 'linear-gradient(135deg, #F43F5E 0%, #FB7185 100%)'
        : 'linear-gradient(135deg, var(--accent-primary) 0%, #38BDF8 100%)';

  const toneGlow =
    tone === 'success'
      ? 'rgba(16, 185, 129, 0.45)'
      : tone === 'error'
        ? 'rgba(244, 63, 94, 0.45)'
        : 'color-mix(in srgb, var(--accent-primary) 45%, transparent)';

  const hoveredSlotIndex =
    activeHoverSlot === 'drive' ? 0 : activeHoverSlot === 'ai' ? 1 : activeHoverSlot === 'shelf' ? 2 : -1;

  const isExpandablePill =
    pillMode === 'shelf' || pillMode === 'pomodoro' || pillMode === 'contest-zen';
  const isExpandedNow = expanded && isExpandablePill;
  const isSoloTimerStadium = pillMode === 'pomodoro' && isExpandedNow && !hasShelf;
  const isDrawerMounted = isExpandablePill && (isExpandedNow || lockedWidth !== null);
  const expandedFullW = getExpandedIslandWidth();

  // Compute live Pomodoro progress
  const focusTotalSec = Math.max(1, (activeFocusTimer?.targetMinutes || 25) * 60);
  const focusRemainPct = activeFocusTimer
    ? activeFocusTimer.mode === 'countdown'
      ? Math.max(0, Math.min(100, (activeFocusTimer.seconds / focusTotalSec) * 100))
      : ((activeFocusTimer.seconds % 60) / 60) * 100 || (activeFocusTimer.seconds > 0 ? 100 : 0)
    : 0;

  // Apple Intelligence 2-layer Volumetric Ambient Underglow behind pitch-black OLED island (0 borders!)
  const underglowWideGradient =
    pillMode === 'drive-upload'
      ? activeDriveUpload?.status === 'done'
        ? 'radial-gradient(ellipse at 32% 50%, rgba(16, 185, 129, 0.46), transparent 64%), radial-gradient(ellipse at 72% 52%, rgba(52, 211, 153, 0.32), transparent 66%)'
        : activeDriveUpload?.status === 'error'
          ? 'radial-gradient(ellipse at 36% 50%, rgba(244, 63, 94, 0.46), transparent 64%), radial-gradient(ellipse at 70% 52%, rgba(251, 113, 133, 0.28), transparent 66%)'
          : activeDriveUpload?.status === 'auth-required'
            ? 'radial-gradient(ellipse at 34% 50%, rgba(245, 158, 11, 0.44), transparent 64%), radial-gradient(ellipse at 72% 52%, rgba(251, 191, 36, 0.28), transparent 66%)'
            : 'radial-gradient(ellipse at 30% 50%, rgba(56, 189, 248, 0.48), transparent 64%), radial-gradient(ellipse at 74% 50%, rgba(129, 140, 248, 0.34), transparent 66%)'
      : pillMode === 'cloud-sync'
        ? activeSyncActivity?.status === 'done'
          ? 'radial-gradient(ellipse at 32% 50%, rgba(16, 185, 129, 0.46), transparent 64%), radial-gradient(ellipse at 72% 52%, rgba(52, 211, 153, 0.32), transparent 66%)'
          : activeSyncActivity?.status === 'error'
            ? 'radial-gradient(ellipse at 34% 50%, rgba(244, 63, 94, 0.46), transparent 64%), radial-gradient(ellipse at 70% 52%, rgba(251, 113, 133, 0.28), transparent 66%)'
            : activeSyncActivity?.provider === 'github'
              ? 'radial-gradient(ellipse at 28% 50%, rgba(167, 139, 250, 0.46), transparent 64%), radial-gradient(ellipse at 74% 50%, rgba(56, 189, 248, 0.36), transparent 66%)'
              : 'radial-gradient(ellipse at 28% 50%, rgba(56, 189, 248, 0.48), transparent 64%), radial-gradient(ellipse at 74% 50%, rgba(129, 140, 248, 0.34), transparent 66%)'
        : pillMode === 'ai-live'
          ? activeAiActivity?.status === 'done'
            ? 'radial-gradient(ellipse at 28% 50%, rgba(168, 85, 247, 0.44), transparent 62%), radial-gradient(ellipse at 74% 50%, rgba(16, 185, 129, 0.4), transparent 64%)'
            : activeAiActivity?.status === 'error'
              ? 'radial-gradient(ellipse at 34% 50%, rgba(244, 63, 94, 0.46), transparent 64%), radial-gradient(ellipse at 70% 50%, rgba(251, 113, 133, 0.28), transparent 66%)'
              : 'radial-gradient(ellipse at 24% 50%, rgba(56, 189, 248, 0.44), transparent 62%), radial-gradient(ellipse at 54% 48%, rgba(192, 132, 252, 0.46), transparent 64%), radial-gradient(ellipse at 82% 52%, rgba(244, 114, 182, 0.34), transparent 64%)'
          : pillMode === 'toast'
            ? tone === 'success'
              ? 'radial-gradient(ellipse at 32% 50%, rgba(16, 185, 129, 0.44), transparent 64%), radial-gradient(ellipse at 72% 50%, rgba(52, 211, 153, 0.28), transparent 66%)'
              : tone === 'error'
                ? 'radial-gradient(ellipse at 34% 50%, rgba(244, 63, 94, 0.46), transparent 64%), radial-gradient(ellipse at 70% 50%, rgba(251, 113, 133, 0.26), transparent 66%)'
                : 'radial-gradient(ellipse at 30% 50%, rgba(56, 189, 248, 0.44), transparent 64%), radial-gradient(ellipse at 72% 50%, rgba(129, 140, 248, 0.3), transparent 66%)'
            : pillMode === 'running' || pillMode === 'wasm-preload'
              ? 'radial-gradient(ellipse at 28% 50%, rgba(56, 189, 248, 0.46), transparent 64%), radial-gradient(ellipse at 74% 50%, rgba(167, 139, 250, 0.34), transparent 66%)'
              : pillMode === 'pomodoro'
                ? isExpandedNow && expandedTab === 'shelf'
                  ? 'radial-gradient(ellipse at 30% 46%, rgba(251, 191, 36, 0.42), transparent 64%), radial-gradient(ellipse at 74% 58%, rgba(249, 115, 22, 0.26), transparent 66%), radial-gradient(ellipse at 52% 82%, rgba(168, 85, 247, 0.16), transparent 68%)'
                  : activeFocusTimer?.finished
                    ? 'radial-gradient(ellipse at 30% 50%, rgba(16, 185, 129, 0.48), transparent 64%), radial-gradient(ellipse at 72% 50%, rgba(52, 211, 153, 0.32), transparent 66%)'
                    : 'radial-gradient(ellipse at 26% 52%, rgba(56, 189, 248, 0.48), transparent 62%), radial-gradient(ellipse at 76% 48%, rgba(129, 140, 248, 0.36), transparent 64%)'
                : pillMode === 'shelf'
                  ? 'radial-gradient(ellipse at 30% 44%, rgba(251, 191, 36, 0.42), transparent 64%), radial-gradient(ellipse at 74% 58%, rgba(249, 115, 22, 0.26), transparent 66%), radial-gradient(ellipse at 52% 82%, rgba(168, 85, 247, 0.16), transparent 68%)'
                  : 'radial-gradient(ellipse at 30% 50%, rgba(56, 189, 248, 0.4), transparent 64%), radial-gradient(ellipse at 72% 50%, rgba(129, 140, 248, 0.28), transparent 66%)';

  const underglowCloseGradient =
    pillMode === 'drive-upload'
      ? activeDriveUpload?.status === 'done'
        ? 'radial-gradient(ellipse at 50% 50%, rgba(52, 211, 153, 0.36), transparent 72%)'
        : activeDriveUpload?.status === 'error'
          ? 'radial-gradient(ellipse at 50% 50%, rgba(251, 113, 133, 0.36), transparent 72%)'
          : activeDriveUpload?.status === 'auth-required'
            ? 'radial-gradient(ellipse at 50% 50%, rgba(251, 191, 36, 0.34), transparent 72%)'
            : 'radial-gradient(ellipse at 50% 50%, rgba(56, 189, 248, 0.38), transparent 72%)'
      : pillMode === 'cloud-sync'
        ? activeSyncActivity?.status === 'done'
          ? 'radial-gradient(ellipse at 50% 50%, rgba(52, 211, 153, 0.36), transparent 72%)'
          : activeSyncActivity?.status === 'error'
            ? 'radial-gradient(ellipse at 50% 50%, rgba(251, 113, 133, 0.36), transparent 72%)'
            : activeSyncActivity?.provider === 'github'
              ? 'radial-gradient(ellipse at 50% 50%, rgba(167, 139, 250, 0.38), transparent 72%)'
              : 'radial-gradient(ellipse at 50% 50%, rgba(56, 189, 248, 0.38), transparent 72%)'
        : pillMode === 'ai-live'
          ? activeAiActivity?.status === 'done'
            ? 'radial-gradient(ellipse at 50% 50%, rgba(168, 85, 247, 0.36), rgba(52, 211, 153, 0.24) 54%, transparent 74%)'
            : activeAiActivity?.status === 'error'
              ? 'radial-gradient(ellipse at 50% 50%, rgba(251, 113, 133, 0.36), transparent 72%)'
              : 'radial-gradient(ellipse at 50% 50%, rgba(192, 132, 252, 0.4), rgba(56, 189, 248, 0.24) 55%, transparent 74%)'
          : pillMode === 'toast'
            ? tone === 'success'
              ? 'radial-gradient(ellipse at 50% 50%, rgba(52, 211, 153, 0.34), transparent 72%)'
              : tone === 'error'
                ? 'radial-gradient(ellipse at 50% 50%, rgba(251, 113, 133, 0.36), transparent 72%)'
                : 'radial-gradient(ellipse at 50% 50%, rgba(56, 189, 248, 0.34), transparent 72%)'
            : pillMode === 'running' || pillMode === 'wasm-preload'
              ? 'radial-gradient(ellipse at 50% 50%, rgba(99, 102, 241, 0.36), transparent 72%)'
              : pillMode === 'pomodoro'
                ? isExpandedNow && expandedTab === 'shelf'
                  ? 'radial-gradient(ellipse at 50% 50%, rgba(251, 191, 36, 0.34), transparent 72%)'
                  : activeFocusTimer?.finished
                    ? 'radial-gradient(ellipse at 50% 50%, rgba(52, 211, 153, 0.38), transparent 72%)'
                    : 'radial-gradient(ellipse at 42% 50%, rgba(56, 189, 248, 0.38), rgba(129, 140, 248, 0.24) 52%, transparent 74%)'
                : pillMode === 'shelf'
                  ? 'radial-gradient(ellipse at 50% 50%, rgba(251, 191, 36, 0.32), rgba(249, 115, 22, 0.16) 54%, transparent 74%)'
                  : 'radial-gradient(ellipse at 50% 50%, rgba(56, 189, 248, 0.32), transparent 72%)';

  const ambientZenithTint =
    pillMode === 'drive-upload'
      ? activeDriveUpload?.status === 'done'
        ? 'rgba(16, 185, 129, 0.2)'
        : activeDriveUpload?.status === 'error'
          ? 'rgba(244, 63, 94, 0.2)'
          : activeDriveUpload?.status === 'auth-required'
            ? 'rgba(245, 158, 11, 0.2)'
            : 'rgba(56, 189, 248, 0.22)'
      : pillMode === 'cloud-sync'
        ? activeSyncActivity?.status === 'done'
          ? 'rgba(16, 185, 129, 0.2)'
          : activeSyncActivity?.status === 'error'
            ? 'rgba(244, 63, 94, 0.2)'
            : activeSyncActivity?.provider === 'github'
              ? 'rgba(167, 139, 250, 0.22)'
              : 'rgba(56, 189, 248, 0.22)'
        : pillMode === 'ai-live'
          ? activeAiActivity?.status === 'done'
            ? 'rgba(168, 85, 247, 0.22)'
            : activeAiActivity?.status === 'error'
              ? 'rgba(244, 63, 94, 0.2)'
              : 'rgba(192, 132, 252, 0.24)'
          : pillMode === 'toast'
            ? tone === 'success'
              ? 'rgba(16, 185, 129, 0.18)'
              : tone === 'error'
                ? 'rgba(244, 63, 94, 0.2)'
                : 'rgba(56, 189, 248, 0.18)'
            : pillMode === 'running' || pillMode === 'wasm-preload'
              ? 'rgba(56, 189, 248, 0.2)'
              : pillMode === 'pomodoro'
                ? isExpandedNow && expandedTab === 'shelf'
                  ? 'rgba(251, 191, 36, 0.16)'
                  : activeFocusTimer?.finished
                    ? 'rgba(16, 185, 129, 0.22)'
                    : 'rgba(56, 189, 248, 0.18)'
                : pillMode === 'shelf'
                  ? 'rgba(251, 191, 36, 0.16)'
                  : 'rgba(245, 158, 11, 0.16)';

  const langTag =
    activeLanguage === 'cpp'
      ? 'G++'
      : activeLanguage === 'c'
        ? 'GCC'
        : activeLanguage === 'python'
          ? 'Py3'
          : activeLanguage === 'java'
            ? 'JDK'
            : activeLanguage === 'csharp'
              ? '.NET'
              : activeLanguage === 'sql'
                ? 'SQL'
                : 'Run';

  const handleSlotDragOver = (slot: IslandDropSlot, e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }
    if (hoveredSlot !== slot) {
      hapticSelection();
      setHoveredSlot(slot);
      notifyHoverSlot(slot);
    }
  };

  const handleSlotDrop = (slot: IslandDropSlot, e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const droppedFiles = e.dataTransfer?.files ? Array.from(e.dataTransfer.files) : [];
    const rawWsPath = e.dataTransfer?.getData(INTERNAL_WORKSPACE_DRAG_MIME) || '';
    const workspacePaths = rawWsPath ? rawWsPath.split('\n').filter(Boolean) : [];
    const plainText =
      droppedFiles.length === 0 && workspacePaths.length === 0
        ? e.dataTransfer?.getData('text/plain') || ''
        : '';

    setHoveredSlot(null);
    notifyHoverSlot(null);
    onDropToSlot?.(slot, {
      files: droppedFiles,
      workspacePaths,
      text: plainText || undefined
    });
  };

  const renderMiniProgressRing = (pct: number, strokeHex: string, size = 22) => {
    const r = 8.5;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(4, Math.min(100, pct));
    return (
      <svg viewBox="0 0 22 22" style={{ width: size, height: size }} className="-rotate-90 shrink-0">
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.14)"
          strokeWidth="2.4"
        />
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke={strokeHex}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped / 100)}
          style={{ transition: 'stroke-dashoffset 0.3s ease' }}
        />
      </svg>
    );
  };

  const renderSpinningRing = (strokeHex: string, size = 22) => {
    const r = 8.5;
    const c = 2 * Math.PI * r;
    return (
      <svg
        viewBox="0 0 22 22"
        style={{ width: size, height: size }}
        className="animate-spin shrink-0"
      >
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="2.4"
        />
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke={strokeHex}
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * 0.72}
        />
      </svg>
    );
  };

  const renderCollapsibleDrawer = (open: boolean, children: React.ReactNode) => {
    if (!isDrawerMounted) return null;
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateRows: open ? '1fr' : '0fr',
          opacity: open ? 1 : 0,
          transition: open
            ? 'grid-template-rows 0.42s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.26s ease 0.06s'
            : 'grid-template-rows 0.28s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.14s ease'
        }}
      >
        <div className="overflow-hidden min-h-0">
          <div
            style={{
              width: `${expandedFullW}px`,
              transform: open ? 'translate3d(0, 0, 0) scale(1)' : 'translate3d(0, -6px, 0) scale(0.95)',
              filter: open ? 'blur(0px)' : 'blur(4px)',
              transformOrigin: 'top center',
              transition: open
                ? 'transform 0.42s cubic-bezier(0.22, 1, 0.36, 1) 0.02s, filter 0.26s ease 0.04s'
                : 'transform 0.22s ease, filter 0.16s ease'
            }}
            className="px-3 pb-3"
          >
            {children}
          </div>
        </div>
      </div>
    );
  };

  const renderShelfExpandedBody = () => {
    const shelfTileActions = [
      onShelfUploadToDrive && {
        id: 'drive',
        label: 'Drive',
        hoverBg: 'linear-gradient(180deg, rgba(56, 189, 248, 0.2) 0%, rgba(56, 189, 248, 0.06) 100%)',
        glowColor: 'rgba(56, 189, 248, 0.5)',
        barColor: '#38BDF8',
        icon: <GoogleDriveLogo size={19} />,
        onClick: () => {
          hapticLight();
          setHoveredShelfAction(null);
          collapseExpandedSmoothly();
          onShelfUploadToDrive();
        }
      },
      onShelfImportToWorkspace && {
        id: 'workspace',
        label: 'Workspace',
        hoverBg: 'linear-gradient(180deg, rgba(16, 185, 129, 0.2) 0%, rgba(16, 185, 129, 0.06) 100%)',
        glowColor: 'rgba(52, 211, 153, 0.5)',
        barColor: '#34D399',
        icon: <WorkspaceFolderIcon size={20} />,
        onClick: () => {
          hapticLight();
          setHoveredShelfAction(null);
          collapseExpandedSmoothly();
          onShelfImportToWorkspace();
        }
      },
      onShelfSendToAi && {
        id: 'ai',
        label: pick('Hỏi AI', 'Ask AI'),
        hoverBg: 'linear-gradient(180deg, rgba(192, 132, 252, 0.22) 0%, rgba(168, 85, 247, 0.07) 100%)',
        glowColor: 'rgba(192, 132, 252, 0.55)',
        barColor: '#C084FC',
        icon: <AiPrismIcon size={20} />,
        onClick: () => {
          hapticLight();
          setHoveredShelfAction(null);
          collapseExpandedSmoothly();
          onShelfSendToAi();
        }
      },
      onShelfExportZip && {
        id: 'zip',
        label: pick('Nén .ZIP', 'Zip'),
        hoverBg: 'linear-gradient(180deg, rgba(251, 191, 36, 0.2) 0%, rgba(245, 158, 11, 0.06) 100%)',
        glowColor: 'rgba(251, 191, 36, 0.5)',
        barColor: '#FBBF24',
        icon: <ZipPackageIcon size={19} />,
        onClick: () => {
          hapticLight();
          onShelfExportZip();
        }
      }
    ].filter(Boolean) as Array<{
      id: string;
      label: string;
      hoverBg: string;
      glowColor: string;
      barColor: string;
      icon: React.ReactNode;
      onClick: () => void;
    }>;

    return (
      <div className="space-y-2.5 pt-1">
        {/* Borderless Pinned File Rows with Real FileTypeIcon */}
        <div className="max-h-[168px] overflow-y-auto no-scrollbar space-y-1.5">
          {activeShelfItems.map((item) => {
            const extLabel = getFileExtLabel(item.name);
            const subMeta = item.workspacePath
              ? `Workspace · ${extLabel}`
              : item.size > 0
                ? `${formatDriveBytes(item.size)} · ${extLabel}`
                : extLabel;
            return (
              <div
                key={item.id}
                style={{ backgroundColor: 'rgba(255, 255, 255, 0.06)' }}
                className="px-2.5 py-2 rounded-[16px] flex items-center justify-between gap-2.5 transition-colors hover:bg-white/[0.095]"
              >
                <div className="min-w-0 flex-1 flex items-center gap-2.5">
                  <span
                    style={{ backgroundColor: 'rgba(255, 255, 255, 0.07)' }}
                    className="w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0"
                  >
                    <FileTypeIcon fileName={item.name} size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold text-white leading-tight truncate">
                      {item.name}
                    </div>
                    <div className="text-[10px] font-mono text-white/45 leading-tight mt-0.5 truncate">
                      {subMeta}
                    </div>
                  </div>
                </div>
                {onRemoveShelfItem && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      onRemoveShelfItem(item.id);
                    }}
                    className="w-6 h-6 rounded-full bg-white/[0.06] hover:bg-rose-500/25 text-white/50 hover:text-rose-200 flex items-center justify-center shrink-0 transition-colors"
                    title={pick('Bỏ khỏi Kệ tạm', 'Remove')}
                  >
                    <X size={11.5} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* 4 Sleek Borderless Smoked-Glass Action Tiles (Zero circles, bare luminous icons) */}
        {shelfTileActions.length > 0 && (
          <div className="pt-0.5 grid grid-cols-4 gap-1.5">
            {shelfTileActions.map((act) => {
              const isHovered = hoveredShelfAction === act.id;
              return (
                <button
                  key={act.id}
                  type="button"
                  onMouseEnter={() => setHoveredShelfAction(act.id)}
                  onMouseLeave={() => setHoveredShelfAction((cur) => (cur === act.id ? null : cur))}
                  onClick={act.onClick}
                  style={{
                    background: isHovered ? act.hoverBg : 'rgba(255, 255, 255, 0.055)',
                    transform: isHovered ? 'translate3d(0, -1.5px, 0)' : 'translate3d(0, 0, 0)',
                    transition:
                      'background 0.24s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)'
                  }}
                  className="relative overflow-hidden py-2.5 px-1 rounded-[16px] flex flex-col items-center justify-center gap-2 active:scale-[0.95]"
                >
                  {/* Soft diffused ambient light behind bare icon on hover (no circle!) */}
                  <span
                    aria-hidden="true"
                    style={{
                      background: `radial-gradient(circle, ${act.glowColor} 0%, transparent 70%)`,
                      opacity: isHovered ? 0.55 : 0,
                      transition: 'opacity 0.26s ease'
                    }}
                    className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 w-10 h-10 blur-md"
                  />

                  <span
                    style={{
                      transform: isHovered ? 'scale(1.12)' : 'scale(1)',
                      transition: 'transform 0.3s cubic-bezier(0.34, 1.48, 0.64, 1)'
                    }}
                    className="relative z-10 h-5 flex items-center justify-center"
                  >
                    {act.icon}
                  </span>

                  <span
                    style={{
                      color: isHovered ? '#FFFFFF' : 'rgba(248, 250, 252, 0.78)',
                      transition: 'color 0.2s ease'
                    }}
                    className="relative z-10 text-[10.5px] font-semibold leading-none whitespace-nowrap"
                  >
                    {act.label}
                  </span>

                  {/* Subtle luminous bottom indicator bar on hover */}
                  <span
                    aria-hidden="true"
                    style={{
                      backgroundColor: act.barColor,
                      boxShadow: `0 0 8px ${act.barColor}`,
                      opacity: isHovered ? 0.9 : 0,
                      transform: isHovered ? 'scaleX(1)' : 'scaleX(0.3)',
                      transition: 'opacity 0.22s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)'
                    }}
                    className="pointer-events-none absolute bottom-1 w-4 h-[2px] rounded-full"
                  />
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderPomodoroExpandedBody = (soloStadium: boolean) => {
    if (!activeFocusTimer) return null;
    const isCountdown = activeFocusTimer.mode === 'countdown';
    const r = 23.5;
    const c = 2 * Math.PI * r;
    const clampedPct = activeFocusTimer.finished ? 100 : Math.max(2, Math.min(100, focusRemainPct));
    const dashOffset = c * (1 - clampedPct / 100);

    return (
      <div
        className={`flex items-center justify-between gap-4 px-1.5 ${
          soloStadium ? 'pt-3 pb-0.5' : 'pt-1.5 pb-0.5'
        }`}
      >
        {/* Left: Concentric 52x52 Progress-Ring Play/Pause Jewel + Frosted Reset Orb */}
        <div className="flex items-center gap-2.5 shrink-0">
          {onToggleFocusTimer && (
            <div className="relative w-[52px] h-[52px] flex items-center justify-center shrink-0">
              {(activeFocusTimer.running || activeFocusTimer.finished) && (
                <span
                  aria-hidden="true"
                  style={{
                    background: activeFocusTimer.finished
                      ? 'radial-gradient(circle, rgba(16, 185, 129, 0.34) 0%, rgba(16, 185, 129, 0.1) 42%, transparent 70%)'
                      : 'radial-gradient(circle, rgba(56, 189, 248, 0.32) 0%, rgba(99, 102, 241, 0.1) 42%, transparent 70%)'
                  }}
                  className="island-halo-breathe pointer-events-none absolute -inset-[10px] rounded-full"
                />
              )}

              <svg
                viewBox="0 0 52 52"
                width="52"
                height="52"
                aria-hidden="true"
                style={{ overflow: 'visible' }}
                className="pointer-events-none absolute inset-0 -rotate-90 block"
              >
                <defs>
                  <linearGradient id="islandOrbRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={activeFocusTimer.finished ? '#34D399' : '#38BDF8'} />
                    <stop offset="100%" stopColor={activeFocusTimer.finished ? '#10B981' : '#818CF8'} />
                  </linearGradient>
                </defs>
                <circle
                  cx="26"
                  cy="26"
                  r={r}
                  fill="none"
                  stroke="rgba(255,255,255,0.09)"
                  strokeWidth="3"
                />
                <circle
                  cx="26"
                  cy="26"
                  r={r}
                  fill="none"
                  stroke="url(#islandOrbRingGrad)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={c}
                  strokeDashoffset={dashOffset}
                  style={{
                    transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)'
                  }}
                />
              </svg>

              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onToggleFocusTimer();
                }}
                style={
                  activeFocusTimer.running
                    ? {
                        background:
                          'radial-gradient(circle at 50% 35%, rgba(56, 189, 248, 0.38), rgba(99, 102, 241, 0.2))',
                        color: '#E0F2FE',
                        boxShadow: '0 0 18px -2px rgba(56, 189, 248, 0.42)'
                      }
                    : activeFocusTimer.finished
                      ? {
                          background: 'linear-gradient(135deg, #10B981 0%, #34D399 100%)',
                          color: '#FFFFFF',
                          boxShadow: '0 0 20px -2px rgba(16, 185, 129, 0.58)'
                        }
                      : {
                          background: 'linear-gradient(135deg, #38BDF8 0%, #6366F1 100%)',
                          color: '#FFFFFF',
                          boxShadow: '0 0 20px -2px rgba(56, 189, 248, 0.58)'
                        }
                }
                className="relative z-10 w-[38px] h-[38px] rounded-full flex items-center justify-center hover:brightness-120 hover:scale-105 active:scale-90 transition-all"
                title={
                  activeFocusTimer.running
                    ? pick('Tạm dừng', 'Pause')
                    : activeFocusTimer.finished
                      ? pick('Chạy lại', 'Restart')
                      : pick('Tiếp tục', 'Resume')
                }
              >
                {activeFocusTimer.running ? (
                  <Pause size={14} fill="currentColor" />
                ) : activeFocusTimer.finished ? (
                  <RotateCcw size={14} />
                ) : (
                  <Play size={14} fill="currentColor" className="translate-x-[1px]" />
                )}
              </button>
            </div>
          )}

          {onResetFocusTimer && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                collapseExpandedSmoothly();
                onResetFocusTimer();
              }}
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
                color: 'rgba(248, 250, 252, 0.82)'
              }}
              className="w-[38px] h-[38px] rounded-full flex items-center justify-center hover:bg-white/[0.18] hover:text-white active:scale-90 transition-all shrink-0"
              title={pick('Đặt lại đồng hồ', 'Reset timer')}
            >
              <RotateCcw size={15} />
            </button>
          )}
        </div>

        {/* Right: Pure Apple Dynamic Island Sculptural Time Readout (Tap to collapse) */}
        <button
          type="button"
          onClick={() => collapseExpandedSmoothly()}
          className="group min-w-0 flex-1 flex flex-col items-end justify-center text-right py-0.5 pr-1"
          title={pick('Thu gọn Đảo nổi', 'Collapse Dynamic Island')}
        >
          <span
            style={{
              color: activeFocusTimer.finished
                ? 'rgba(110, 231, 183, 0.85)'
                : activeFocusTimer.running
                  ? 'rgba(186, 230, 253, 0.72)'
                  : 'rgba(255, 255, 255, 0.5)'
            }}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-[-0.01em] leading-none mb-1.5"
          >
            <span>
              {activeFocusTimer.finished
                ? pick('Hoàn thành', 'Complete')
                : isCountdown
                  ? pick(`Tập trung · ${activeFocusTimer.targetMinutes}p`, `Focus · ${activeFocusTimer.targetMinutes}m`)
                  : pick('Bấm giờ', 'Stopwatch')}
            </span>
            {soloStadium && (
              <ChevronDown
                size={11}
                className="rotate-180 opacity-45 group-hover:opacity-90 transition-opacity"
              />
            )}
          </span>

          <span
            style={{
              color: activeFocusTimer.finished ? '#34D399' : '#FFFFFF',
              textShadow: activeFocusTimer.running
                ? '0 0 24px rgba(56, 189, 248, 0.36)'
                : activeFocusTimer.finished
                  ? '0 0 24px rgba(16, 185, 129, 0.42)'
                  : undefined
            }}
            className="font-mono text-[32px] font-bold tabular-nums tracking-[-0.04em] leading-none"
          >
            {formatFocusTimerDuration(activeFocusTimer.seconds)}
          </span>
        </button>
      </div>
    );
  };

  const dropSlots = [
    {
      id: 'drive' as const,
      title: 'Drive',
      beamColor: 'rgba(56, 189, 248, 0.42)',
      padActiveBg: 'linear-gradient(180deg, rgba(56, 189, 248, 0.24) 0%, rgba(37, 99, 235, 0.07) 100%)',
      glowColor: 'rgba(56, 189, 248, 0.58)',
      barColor: '#38BDF8',
      auraHex: 'rgba(56, 189, 248, 0.54)',
      icon: <GoogleDriveLogo size={24} />
    },
    {
      id: 'ai' as const,
      title: pick('Hỏi AI', 'Ask AI'),
      beamColor: 'rgba(192, 132, 252, 0.44)',
      padActiveBg: 'linear-gradient(180deg, rgba(192, 132, 252, 0.26) 0%, rgba(168, 85, 247, 0.08) 100%)',
      glowColor: 'rgba(192, 132, 252, 0.62)',
      barColor: '#C084FC',
      auraHex: 'rgba(168, 85, 247, 0.58)',
      icon: <AiPrismIcon size={25} />
    },
    {
      id: 'shelf' as const,
      title: pick('Kệ tạm', 'Shelf'),
      beamColor: 'rgba(251, 191, 36, 0.42)',
      padActiveBg: 'linear-gradient(180deg, rgba(251, 191, 36, 0.24) 0%, rgba(245, 158, 11, 0.07) 100%)',
      glowColor: 'rgba(251, 191, 36, 0.58)',
      barColor: '#FBBF24',
      auraHex: 'rgba(245, 158, 11, 0.54)',
      icon: <ShelfStackIcon size={25} />
    }
  ] as const;

  const activeSlotAura =
    hoveredSlotIndex === 0
      ? dropSlots[0].auraHex
      : hoveredSlotIndex === 1
        ? dropSlots[1].auraHex
        : hoveredSlotIndex === 2
          ? dropSlots[2].auraHex
          : null;

  const activeBeamColor =
    hoveredSlotIndex === 0
      ? dropSlots[0].beamColor
      : hoveredSlotIndex === 1
        ? dropSlots[1].beamColor
        : hoveredSlotIndex === 2
          ? dropSlots[2].beamColor
          : 'transparent';

  const island = (
    <>
      {/* ==================== TRACK A: HARDWARE OLED DYNAMIC NOTCH (PURE GPU KEYFRAME SLIDE) ==================== */}
      {notchMounted && (
        <div
          style={{
            position: 'fixed',
            top: 'env(safe-area-inset-top, 0px)',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 162,
            contain: 'layout style'
          }}
          className="pointer-events-none flex flex-col items-center max-w-[96vw]"
        >
          <div
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                setHoveredSlot(null);
                notifyHoverSlot(null);
              }
            }}
            style={{
              pointerEvents: notchOpen ? 'auto' : 'none'
            }}
            className={`relative flex items-start justify-center ${
              notchOpen ? 'island-notch-enter' : 'island-notch-exit'
            }`}
          >
            {/* Apple Intelligence Volumetric Prismatic Underglow beneath the OLED Notch (GPU-optimized layer) */}
            <div
              aria-hidden="true"
              className="perf-hide-blur island-notch-glow-in pointer-events-none absolute -inset-x-4 top-2 -bottom-4 rounded-b-[44px] overflow-hidden blur-[22px] transition-opacity duration-200"
              style={{
                opacity: notchOpen ? (activeSlotAura ? 0.92 : 0.62) : 0,
                transform: 'translateZ(0)',
                contain: 'layout style'
              }}
            >
              {activeSlotAura ? (
                <div
                  style={{
                    background: `radial-gradient(ellipse at ${
                      hoveredSlotIndex === 0 ? '22%' : hoveredSlotIndex === 2 ? '78%' : '50%'
                    } 58%, ${activeSlotAura} 0%, transparent 72%)`,
                    transition: 'background 0.35s ease'
                  }}
                  className="w-full h-full"
                />
              ) : (
                <div
                  style={{
                    background:
                      'conic-gradient(from 0deg at 50% 50%, rgba(56,189,248,0.58), rgba(168,85,247,0.58), rgba(236,72,153,0.48), rgba(251,191,36,0.52), rgba(52,211,153,0.5), rgba(56,189,248,0.58))'
                  }}
                  className="island-aura-orbit w-[160%] h-[220%] -ml-[30%] -mt-[55%]"
                />
              )}
            </div>

            {/* Left Concave Hardware Notch Ear */}
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 22 22"
              className="pointer-events-none shrink-0 -mr-[1px] relative z-10 hidden sm:block"
            >
              <path d="M22 0 L0 0 C12.15 0 22 9.85 22 22 Z" fill={NOTCH_OBSIDIAN} />
            </svg>

            {/* Main Seamless Pitch-Black OLED Notch Body */}
            <div
              style={{
                backgroundColor: NOTCH_OBSIDIAN,
                boxShadow: '0 26px 64px -10px rgba(0, 0, 0, 0.92)',
                color: '#F8FAFC'
              }}
              className="relative z-10 w-[336px] max-w-[92vw] rounded-b-[34px] px-4 pt-2 pb-4 overflow-hidden"
            >
              {/* Gliding Volumetric Light Pool inside the OLED ceiling */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    hoveredSlotIndex >= 0
                      ? `radial-gradient(155px circle at ${
                          hoveredSlotIndex === 0 ? '18%' : hoveredSlotIndex === 1 ? '50%' : '82%'
                        } 58%, ${activeBeamColor} 0%, transparent 72%)`
                      : 'radial-gradient(240px circle at 50% 105%, rgba(255, 255, 255, 0.05) 0%, transparent 70%)',
                  transition: 'background 0.34s ease'
                }}
                className="pointer-events-none"
              />

              {/* Minimal Hardware Pill / Dragged File Tag */}
              <div className="relative z-10 flex items-center justify-center mb-2.5 min-h-[16px]">
                {activeDragLabel ? (
                  <span className="inline-flex items-center gap-1.5 max-w-[220px]">
                    <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse shrink-0" />
                    <span className="text-[11px] font-medium tracking-[-0.01em] text-white/75 truncate">
                      {activeDragLabel}
                    </span>
                    {hasShelf && (
                      <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-300 text-[9.5px] font-bold leading-none shrink-0">
                        {shelfItems.length}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="w-9 h-[3.5px] rounded-full bg-white/[0.18]" />
                )}
              </div>

              {/* 3 Sleek Borderless Sculpted OLED Drop Pads (Entrance stagger decoupled from hover transform!) */}
              <div className="relative z-10 grid grid-cols-3 gap-2">
                {dropSlots.map((slot, idx) => {
                  const active = activeHoverSlot === slot.id;
                  const anotherActive = activeHoverSlot !== null && !active;
                  return (
                    <div
                      key={slot.id}
                      style={{ animationDelay: `${20 + idx * 30}ms` }}
                      className="island-notch-pad-in"
                    >
                      <div
                        onDragEnter={(e) => handleSlotDragOver(slot.id, e)}
                        onDragOver={(e) => handleSlotDragOver(slot.id, e)}
                        onDrop={(e) => handleSlotDrop(slot.id, e)}
                        style={{
                          background: active ? slot.padActiveBg : 'rgba(255, 255, 255, 0.048)',
                          opacity: anotherActive ? 0.38 : 1,
                          transform: active
                            ? 'translate3d(0, -2px, 0) scale(1.04)'
                            : anotherActive
                              ? 'scale(0.95)'
                              : 'scale(1)',
                          transition:
                            'transform 0.26s cubic-bezier(0.22, 1.06, 0.36, 1), opacity 0.18s ease, background 0.22s ease'
                        }}
                        className="relative overflow-hidden py-3 px-2 rounded-[20px] flex flex-col items-center justify-center gap-2 cursor-copy select-none"
                      >
                        {/* Diffused ambient light bloom behind bare icon on hover (no circle!) */}
                        <span
                          aria-hidden="true"
                          style={{
                            background: `radial-gradient(circle, ${slot.glowColor} 0%, transparent 70%)`,
                            opacity: active ? 0.65 : 0,
                            transform: active ? 'scale(1.2)' : 'scale(0.75)',
                            transition: 'opacity 0.24s ease, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)'
                          }}
                          className="pointer-events-none absolute top-1 left-1/2 -translate-x-1/2 w-12 h-12 blur-lg"
                        />

                        <span
                          style={{
                            transform: active ? 'scale(1.18) translateY(-1px)' : 'scale(1)',
                            transition: 'transform 0.3s cubic-bezier(0.34, 1.5, 0.64, 1)'
                          }}
                          className="relative z-10 h-6 flex items-center justify-center"
                        >
                          {slot.icon}
                        </span>

                        <span
                          style={{
                            color: active ? '#FFFFFF' : 'rgba(248, 250, 252, 0.78)',
                            letterSpacing: active ? '0.01em' : '-0.01em',
                            transition: 'color 0.2s ease, letter-spacing 0.2s ease'
                          }}
                          className="relative z-10 text-[11.5px] font-semibold leading-none"
                        >
                          {slot.title}
                        </span>

                        {/* Luminous bottom lock-on pill bar when hovered */}
                        <span
                          aria-hidden="true"
                          style={{
                            backgroundColor: slot.barColor,
                            boxShadow: `0 0 10px ${slot.barColor}`,
                            opacity: active ? 0.95 : 0,
                            transform: active ? 'scaleX(1)' : 'scaleX(0.25)',
                            transition: 'opacity 0.2s ease, transform 0.26s cubic-bezier(0.22, 1, 0.36, 1)'
                          }}
                          className="pointer-events-none absolute bottom-1.5 w-6 h-[2.5px] rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Right Concave Hardware Notch Ear */}
            <svg
              aria-hidden="true"
              width="22"
              height="22"
              viewBox="0 0 22 22"
              className="pointer-events-none shrink-0 -ml-[1px] relative z-10 hidden sm:block"
            >
              <path d="M0 0 L22 0 C9.85 0 0 9.85 0 22 Z" fill={NOTCH_OBSIDIAN} />
            </svg>
          </div>
        </div>
      )}

      {/* ==================== TRACK B: FLOATING LIVE ISLAND PILL (INDEPENDENT 2-WAY MORPH) ==================== */}
      {pillMode !== 'hidden' && (
        <div
          style={{
            position: 'fixed',
            top: 'max(10px, env(safe-area-inset-top))',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 160
          }}
          className="pointer-events-none flex flex-col items-center max-w-[96vw]"
        >
          {/* AC 100% Radial Spark Burst around Dynamic Island */}
          {sparkSeq > 0 && (
            <div
              key={`sparks-${sparkSeq}`}
              aria-hidden="true"
              className="pointer-events-none absolute left-1/2 top-1/2 w-0 h-0 z-10"
            >
              {[
                { sx: -112, sy: -26, c: '#34D399', s: 6, sr: -35, d: 0 },
                { sx: -92, sy: 30, c: '#38BDF8', s: 5, sr: 40, d: 35 },
                { sx: -62, sy: -44, c: '#FBBF24', s: 6, sr: 55, d: 20 },
                { sx: -34, sy: 44, c: '#10B981', s: 4.5, sr: -45, d: 55 },
                { sx: -12, sy: -48, c: '#A78BFA', s: 5, sr: 30, d: 15 },
                { sx: 16, sy: 46, c: '#34D399', s: 5.5, sr: -60, d: 40 },
                { sx: 40, sy: -42, c: '#38BDF8', s: 5, sr: 70, d: 25 },
                { sx: 68, sy: 38, c: '#FBBF24', s: 6, sr: -40, d: 10 },
                { sx: 96, sy: -30, c: '#10B981', s: 5.5, sr: 50, d: 45 },
                { sx: 118, sy: 18, c: '#A78BFA', s: 5, sr: -55, d: 30 },
                { sx: -124, sy: 6, c: '#FBBF24', s: 4.5, sr: 45, d: 50 },
                { sx: 124, sy: -8, c: '#34D399', s: 4.5, sr: -30, d: 20 }
              ].map((p, i) => (
                <span
                  key={i}
                  style={
                    {
                      width: p.s,
                      height: p.s,
                      borderRadius: i % 2 === 0 ? '9999px' : '2px',
                      backgroundColor: p.c,
                      boxShadow: `0 0 10px ${p.c}`,
                      animationDelay: `${p.d}ms`,
                      '--sx': `${p.sx}px`,
                      '--sy': `${p.sy}px`,
                      '--sr': `${p.sr}deg`
                    } as React.CSSProperties
                  }
                  className="ac-spark-particle absolute left-0 top-0 block"
                />
              ))}
            </div>
          )}

          <div
            className={`relative ${pillOpen ? 'island-pill-enter' : 'island-pill-exit'}`}
          >
            {/* Layer 1: Wide Diffuse Apple Intelligence Ambient Underglow (Pre-feathered soft gradient — zero 36px blur filter cost!) */}
            <div
              aria-hidden="true"
              style={{
                background: underglowWideGradient,
                opacity: pillOpen ? (isExpandedNow ? 0.88 : 0.68) : 0,
                transform: isExpandedNow ? 'scale(1.06)' : 'scale(0.98)',
                contain: 'layout style',
                transition:
                  'opacity 0.44s cubic-bezier(0.22, 1, 0.36, 1), transform 0.48s cubic-bezier(0.22, 1, 0.36, 1), background 0.42s ease'
              }}
              className="perf-hide-blur pointer-events-none absolute -inset-x-11 -top-6 -bottom-8 rounded-[56px] z-0"
            />

            {/* Layer 2: Soft Close Backlight Halo separating pitch-black OLED silhouette in 3D (Zero blur filter cost!) */}
            <div
              aria-hidden="true"
              style={{
                background: underglowCloseGradient,
                opacity: pillOpen ? (isExpandedNow ? 0.54 : 0.4) : 0,
                transform: isExpandedNow ? 'scale(1.02)' : 'scale(0.99)',
                contain: 'layout style',
                transition:
                  'opacity 0.4s cubic-bezier(0.22, 1, 0.36, 1), transform 0.42s cubic-bezier(0.22, 1, 0.36, 1), background 0.38s ease'
              }}
              className="perf-hide-blur pointer-events-none absolute -inset-x-3.5 -top-2.5 -bottom-3.5 rounded-[44px] z-0"
            />

            <div
              ref={pillShellRef}
              style={{
                pointerEvents: pillOpen ? 'auto' : 'none',
                width: lockedWidth !== null ? `${lockedWidth}px` : undefined,
                borderRadius: isSoloTimerStadium ? '38px' : isExpandedNow ? '28px' : '20px',
                background:
                  pillMode === 'pomodoro' && isExpandedNow && expandedTab === 'timer'
                    ? `linear-gradient(180deg, rgba(255, 255, 255, 0.03) 0%, rgba(255, 255, 255, 0) 36%), radial-gradient(155px circle at 44px 52%, ${
                        activeFocusTimer?.finished ? 'rgba(16, 185, 129, 0.2)' : 'rgba(56, 189, 248, 0.16)'
                      }, transparent 72%), ${NOTCH_OBSIDIAN}`
                    : `linear-gradient(180deg, rgba(255, 255, 255, 0.03) 0%, rgba(255, 255, 255, 0) 36%), radial-gradient(240px 90px at 50% -14%, ${ambientZenithTint}, transparent 76%), ${NOTCH_OBSIDIAN}`,
                boxShadow:
                  '0 28px 70px -12px rgba(0, 0, 0, 0.92), 0 8px 26px -8px rgba(0, 0, 0, 0.72)',
                color: '#F8FAFC',
                transition: pillOpen
                  ? 'width 0.44s cubic-bezier(0.22, 1.04, 0.36, 1), border-radius 0.38s cubic-bezier(0.22, 1, 0.36, 1), background 0.38s ease'
                  : 'width 0.28s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.26s ease',
                willChange: 'width, border-radius'
              }}
              className="relative z-10 overflow-hidden"
            >

            {/* ==================== MODE 0.5: LIVE GOOGLE DRIVE QUICKDROP UPLOAD ==================== */}
            {pillMode === 'drive-upload' && activeDriveUpload && (
              <div className="pl-2.5 pr-2 py-1.5 flex items-center gap-2.5 max-w-[440px]">
                {activeDriveUpload.status === 'uploading' && (
                  <>
                    <div className="relative flex items-center justify-center shrink-0">
                      {renderMiniProgressRing(activeDriveUpload.percent, '#38BDF8')}
                      <span className="absolute inset-0 flex items-center justify-center">
                        <GoogleDriveLogo size={10} />
                      </span>
                    </div>
                    <div className="min-w-0 flex items-center gap-2 text-[12px]">
                      <span className="font-semibold text-white truncate max-w-[165px]">
                        {activeDriveUpload.fileName}
                      </span>
                      {activeDriveUpload.totalCount > 1 && (
                        <span className="px-1.5 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-white/75 shrink-0">
                          {activeDriveUpload.currentIndex}/{activeDriveUpload.totalCount}
                        </span>
                      )}
                      <span className="font-mono text-[11px] font-bold text-sky-300 tabular-nums shrink-0">
                        {Math.round(activeDriveUpload.percent)}%
                      </span>
                    </div>
                    {onCancelDriveUpload && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          onCancelDriveUpload();
                        }}
                        className="h-6 px-2.5 rounded-full bg-rose-500/[0.22] hover:bg-rose-500 text-rose-200 hover:text-white text-[10.5px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all shrink-0"
                      >
                        <X size={10.5} />
                        <span>{pick('Hủy', 'Cancel')}</span>
                      </button>
                    )}
                  </>
                )}

                {activeDriveUpload.status === 'done' && (
                  <>
                    <span
                      style={{
                        background: 'linear-gradient(135deg, #10B981 0%, #34D399 100%)',
                        boxShadow: '0 0 16px -2px rgba(16, 185, 129, 0.55)'
                      }}
                      className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-white"
                    >
                      <Check size={13} strokeWidth={3} />
                    </span>
                    <span className="text-[12px] font-semibold text-white truncate max-w-[160px]">
                      {activeDriveUpload.totalCount > 1
                        ? pick(`Đã lên Drive (${activeDriveUpload.totalCount})`, `Uploaded (${activeDriveUpload.totalCount})`)
                        : activeDriveUpload.fileName}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {activeDriveUpload.uploadedLinks && activeDriveUpload.uploadedLinks[0]?.url && onCopyDriveLink && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            onCopyDriveLink(activeDriveUpload.uploadedLinks![0].url);
                            setCopiedLink(true);
                          }}
                          className="h-6 px-2.5 rounded-full bg-emerald-500/[0.24] hover:bg-emerald-500/[0.38] text-emerald-200 text-[10.5px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all"
                        >
                          {copiedLink ? <Check size={10.5} /> : <Link2 size={10.5} />}
                          <span>{copiedLink ? pick('Đã chép', 'Copied') : 'Link'}</span>
                        </button>
                      )}
                      {onOpenDrivePanel && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            onDismissDriveUpload?.();
                            onOpenDrivePanel();
                          }}
                          className="h-6 px-2 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-[10.5px] font-semibold inline-flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <ExternalLink size={10} />
                          <span>Drive</span>
                        </button>
                      )}
                      {onDismissDriveUpload && (
                        <button
                          type="button"
                          onClick={onDismissDriveUpload}
                          className="w-6 h-6 rounded-full hover:bg-white/15 text-white/55 hover:text-white flex items-center justify-center transition-colors"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  </>
                )}

                {activeDriveUpload.status === 'auth-required' && (
                  <>
                    <GoogleDriveLogo size={17} className="shrink-0" />
                    <span className="text-[12px] font-semibold text-amber-200 truncate max-w-[180px]">
                      {pick('Chưa đăng nhập Drive', 'Sign in to Drive')}
                    </span>
                    {onOpenDrivePanel && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          onDismissDriveUpload?.();
                          onOpenDrivePanel();
                        }}
                        className="h-6 px-2.5 rounded-full bg-amber-400 text-slate-950 text-[10.5px] font-bold hover:brightness-110 active:scale-95 transition-all shrink-0"
                      >
                        {pick('Kết nối', 'Sign in')}
                      </button>
                    )}
                    {onDismissDriveUpload && (
                      <button
                        type="button"
                        onClick={onDismissDriveUpload}
                        className="w-6 h-6 rounded-full hover:bg-white/15 text-white/55 hover:text-white flex items-center justify-center shrink-0"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </>
                )}

                {activeDriveUpload.status === 'error' && (
                  <>
                    <span className="w-6 h-6 rounded-full bg-rose-500/[0.24] text-rose-300 flex items-center justify-center shrink-0">
                      <AlertCircle size={13} />
                    </span>
                    <span className="text-[12px] font-semibold text-rose-200 truncate max-w-[230px]">
                      {activeDriveUpload.errorMessage || pick('Tải lên thất bại', 'Upload failed')}
                    </span>
                    {onDismissDriveUpload && (
                      <button
                        type="button"
                        onClick={onDismissDriveUpload}
                        className="w-6 h-6 rounded-full hover:bg-white/15 text-white/55 hover:text-white flex items-center justify-center shrink-0"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ==================== MODE 0.8: GITHUB PUSH/PULL & DRIVE BACKUP LIVE SYNC ==================== */}
            {pillMode === 'cloud-sync' && activeSyncActivity && (
              <div className="pl-3 pr-2 py-1.5 flex items-center gap-2.5 max-w-[440px]">
                {activeSyncActivity.status === 'syncing' && (
                  <>
                    <div className="relative flex items-center justify-center shrink-0">
                      {typeof activeSyncActivity.percent === 'number'
                        ? renderMiniProgressRing(
                            activeSyncActivity.percent,
                            activeSyncActivity.provider === 'github' ? '#A78BFA' : '#38BDF8'
                          )
                        : renderSpinningRing(
                            activeSyncActivity.provider === 'github' ? '#A78BFA' : '#38BDF8'
                          )}
                      <span className="absolute inset-0 flex items-center justify-center">
                        {activeSyncActivity.provider === 'github' ? (
                          <GitHubLogo size={10.5} className="text-white" />
                        ) : (
                          <GoogleDriveLogo size={10} />
                        )}
                      </span>
                    </div>

                    <div className="min-w-0 flex items-center gap-2 text-[12px]">
                      <span className="font-semibold text-white truncate max-w-[190px]">
                        {activeSyncActivity.label}
                      </span>
                      {typeof activeSyncActivity.percent === 'number' ? (
                        <span
                          style={{
                            color: activeSyncActivity.provider === 'github' ? '#C4B5FD' : '#7DD3FC'
                          }}
                          className="font-mono text-[11px] font-bold tabular-nums shrink-0"
                        >
                          {Math.round(activeSyncActivity.percent)}%
                        </span>
                      ) : activeSyncActivity.metaTag ? (
                        <span className="px-1.5 py-0.5 rounded-full bg-white/10 font-mono text-[10px] text-white/75 shrink-0 max-w-[80px] truncate">
                          {activeSyncActivity.metaTag}
                        </span>
                      ) : (
                        <span className="font-mono text-[11px] text-sky-300/85 tabular-nums shrink-0">
                          {syncSec.toFixed(1)}s
                        </span>
                      )}
                    </div>

                    {activeSyncActivity.onCancel && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          activeSyncActivity.onCancel?.();
                        }}
                        className="h-6 px-2.5 rounded-full bg-rose-500/[0.22] hover:bg-rose-500 text-rose-200 hover:text-white text-[10.5px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all shrink-0"
                      >
                        <X size={10.5} />
                        <span>{pick('Hủy', 'Cancel')}</span>
                      </button>
                    )}
                  </>
                )}

                {activeSyncActivity.status === 'done' && (
                  <>
                    <Check
                      size={15}
                      strokeWidth={3}
                      className="text-emerald-400 shrink-0"
                      style={{ filter: 'drop-shadow(0 0 8px rgba(52, 211, 153, 0.55))' }}
                    />
                    <div className="min-w-0 flex items-center gap-1.5 text-[12px]">
                      <span className="font-semibold text-white truncate max-w-[180px]">
                        {activeSyncActivity.label}
                      </span>
                      {activeSyncActivity.metaTag && (
                        <span className="px-1.5 py-0.5 rounded-full bg-white/10 font-mono text-[10px] font-bold text-violet-200 shrink-0">
                          {activeSyncActivity.metaTag}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {activeSyncActivity.actionUrl ? (
                        <a
                          href={activeSyncActivity.actionUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => {
                            hapticLight();
                            onDismissSyncActivity?.();
                          }}
                          style={{ backgroundColor: 'rgba(167, 139, 250, 0.22)' }}
                          className="h-6 px-2.5 rounded-full hover:brightness-125 text-violet-200 text-[10.5px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <ExternalLink size={10} />
                          <span>{pick('Xem', 'View')}</span>
                        </a>
                      ) : activeSyncActivity.provider === 'github' && onOpenGitHubPanel ? (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            onDismissSyncActivity?.();
                            onOpenGitHubPanel();
                          }}
                          className="h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-[10.5px] font-semibold inline-flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <GitHubLogo size={10.5} />
                          <span>GitHub</span>
                        </button>
                      ) : activeSyncActivity.provider === 'drive' && onOpenDrivePanel ? (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            onDismissSyncActivity?.();
                            onOpenDrivePanel();
                          }}
                          className="h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-[10.5px] font-semibold inline-flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <GoogleDriveLogo size={10.5} />
                          <span>Drive</span>
                        </button>
                      ) : null}
                      {onDismissSyncActivity && (
                        <button
                          type="button"
                          onClick={onDismissSyncActivity}
                          className="w-6 h-6 rounded-full hover:bg-white/15 text-white/55 hover:text-white flex items-center justify-center transition-colors"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  </>
                )}

                {activeSyncActivity.status === 'error' && (
                  <>
                    <AlertCircle size={15} className="text-rose-400 shrink-0" />
                    <span className="text-[12px] font-semibold text-rose-200 truncate max-w-[230px]">
                      {activeSyncActivity.label}
                    </span>
                    {onDismissSyncActivity && (
                      <button
                        type="button"
                        onClick={onDismissSyncActivity}
                        className="w-6 h-6 rounded-full hover:bg-white/15 text-white/55 hover:text-white flex items-center justify-center shrink-0"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ==================== MODE 1: TOAST BURST ==================== */}
            {pillMode === 'toast' && activeToast && toastParts && (
              <>
                <div className="pl-2 pr-4 py-1.5 flex items-center gap-2.5 max-w-[440px]">
                  <span
                    style={{
                      background: toneGradient,
                      boxShadow: `0 0 16px -2px ${toneGlow}`
                    }}
                    className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-white"
                  >
                    {tone === 'success' ? (
                      <Check size={13} strokeWidth={3} />
                    ) : tone === 'error' ? (
                      <AlertCircle size={13} strokeWidth={2.5} />
                    ) : (
                      <Info size={13} strokeWidth={2.5} />
                    )}
                  </span>

                  <div className="flex items-center gap-1.5 min-w-0 text-[12.5px] leading-snug tracking-[-0.01em]">
                    {toastParts.prefix && (
                      <span
                        style={{
                          backgroundColor: 'rgba(255, 255, 255, 0.1)',
                          color: 'rgba(248, 250, 252, 0.8)'
                        }}
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0"
                      >
                        {toastParts.prefix}
                      </span>
                    )}
                    <span className="font-semibold text-white truncate">{toastParts.body}</span>
                  </div>
                </div>

                <span
                  key={`drain-${activeToast.seq}`}
                  aria-hidden="true"
                  style={{ background: toneGradient }}
                  className="island-life-drain pointer-events-none absolute bottom-0 left-4 right-4 h-[2px] rounded-full opacity-85"
                />
              </>
            )}

            {/* ==================== MODE 2: LIVE COMPILING / JUDGING ==================== */}
            {pillMode === 'running' && (
              <div className="pl-3 pr-1.5 py-1.5 flex items-center gap-2.5">
                <div className="flex items-end gap-[2.5px] h-3.5 shrink-0" aria-hidden="true">
                  <span
                    style={{ animationDelay: '0ms', backgroundColor: '#38BDF8' }}
                    className="island-wave-bar w-[2.5px] h-full rounded-full"
                  />
                  <span
                    style={{ animationDelay: '160ms', backgroundColor: '#34D399' }}
                    className="island-wave-bar w-[2.5px] h-full rounded-full"
                  />
                  <span
                    style={{ animationDelay: '320ms', backgroundColor: '#A78BFA' }}
                    className="island-wave-bar w-[2.5px] h-full rounded-full"
                  />
                </div>

                <div className="flex items-center gap-2 text-[12px] font-semibold min-w-0">
                  <span className="px-1.5 py-0.5 rounded-full bg-sky-500/20 text-sky-300 font-mono text-[10px] font-bold">
                    {isRunningTests ? 'JUDGE' : langTag}
                  </span>
                  <span className="truncate max-w-[170px] text-white/95">
                    {isRunningTests
                      ? pick('Đang chấm Test...', 'Judging...')
                      : activeFileName || pick('Đang chạy...', 'Running...')}
                  </span>
                  <span className="font-mono text-[11px] text-sky-300/90 tabular-nums shrink-0">
                    {runSec.toFixed(1)}s
                  </span>
                </div>

                {onKill && isRunning && (
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      onKill();
                    }}
                    className="h-6 px-2.5 rounded-full bg-rose-500/[0.24] hover:bg-rose-500 text-rose-200 hover:text-white text-[10.5px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all shrink-0"
                  >
                    <Square size={8.5} fill="currentColor" />
                    <span>Stop</span>
                  </button>
                )}
              </div>
            )}

            {/* ==================== MODE 2.2: BACKGROUND AI THINKING / READY LIVE ACTIVITY ==================== */}
            {pillMode === 'ai-live' && activeAiActivity && (
              <div className="pl-3 pr-2 py-1.5 flex items-center gap-2.5 max-w-[440px]">
                {activeAiActivity.status === 'thinking' && (
                  <>
                    <AiPrismIcon size={17} className="animate-pulse shrink-0" />
                    <div className="flex items-end gap-[2px] h-3 shrink-0" aria-hidden="true">
                      <span
                        style={{ animationDelay: '0ms', backgroundColor: '#38BDF8' }}
                        className="island-wave-bar w-[2px] h-full rounded-full"
                      />
                      <span
                        style={{ animationDelay: '150ms', backgroundColor: '#C084FC' }}
                        className="island-wave-bar w-[2px] h-full rounded-full"
                      />
                      <span
                        style={{ animationDelay: '300ms', backgroundColor: '#F472B6' }}
                        className="island-wave-bar w-[2px] h-full rounded-full"
                      />
                    </div>
                    <div className="min-w-0 flex items-center gap-2 text-[12px]">
                      <span className="font-semibold text-white/95 truncate max-w-[175px]">
                        {activeAiActivity.label}
                      </span>
                      <span className="font-mono text-[11px] font-semibold text-violet-300/90 tabular-nums shrink-0">
                        {aiSec.toFixed(1)}s
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onOpenAiPanel && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            onOpenAiPanel();
                          }}
                          style={{ backgroundColor: 'rgba(192, 132, 252, 0.2)' }}
                          className="h-6 px-2.5 rounded-full hover:brightness-125 text-violet-200 text-[10.5px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all"
                        >
                          <span>{pick('Mở', 'Open')}</span>
                        </button>
                      )}
                      {activeAiActivity.onStop && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            activeAiActivity.onStop?.();
                          }}
                          className="w-6 h-6 rounded-full bg-rose-500/[0.22] hover:bg-rose-500 text-rose-200 hover:text-white flex items-center justify-center active:scale-90 transition-all"
                          title={pick('Dừng AI', 'Stop AI')}
                        >
                          <Square size={8.5} fill="currentColor" />
                        </button>
                      )}
                    </div>
                  </>
                )}

                {activeAiActivity.status === 'done' && (
                  <>
                    <AiPrismIcon size={17} className="shrink-0" />
                    <span className="text-[12px] font-semibold text-white truncate max-w-[180px]">
                      {activeAiActivity.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {onOpenAiPanel && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            onDismissAiActivity?.();
                            onOpenAiPanel();
                          }}
                          style={{
                            background: 'linear-gradient(135deg, #A855F7 0%, #38BDF8 100%)',
                            boxShadow: '0 4px 14px -4px rgba(168, 85, 247, 0.65)'
                          }}
                          className="h-6 px-2.5 rounded-full text-white text-[10.5px] font-bold hover:brightness-115 active:scale-95 transition-all whitespace-nowrap"
                        >
                          {pick('Xem ngay', 'View')}
                        </button>
                      )}
                      {onDismissAiActivity && (
                        <button
                          type="button"
                          onClick={onDismissAiActivity}
                          className="w-6 h-6 rounded-full hover:bg-white/15 text-white/55 hover:text-white flex items-center justify-center transition-colors"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  </>
                )}

                {activeAiActivity.status === 'error' && (
                  <>
                    <AlertCircle size={15} className="text-rose-400 shrink-0" />
                    <span className="text-[12px] font-semibold text-rose-200 truncate max-w-[190px]">
                      {activeAiActivity.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {onOpenAiPanel && (
                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            onDismissAiActivity?.();
                            onOpenAiPanel();
                          }}
                          className="h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white/90 text-[10.5px] font-semibold active:scale-95 transition-all"
                        >
                          {pick('Mở', 'Open')}
                        </button>
                      )}
                      {onDismissAiActivity && (
                        <button
                          type="button"
                          onClick={onDismissAiActivity}
                          className="w-6 h-6 rounded-full hover:bg-white/15 text-white/55 hover:text-white flex items-center justify-center shrink-0"
                        >
                          <X size={11} />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* ==================== MODE 2.5: BACKGROUND OFFLINE CLANG WASM PRELOAD ==================== */}
            {pillMode === 'wasm-preload' && (
              <div className="pl-2.5 pr-3.5 py-1.5 flex items-center gap-2.5">
                <div className="relative flex items-center justify-center shrink-0">
                  {renderMiniProgressRing(activeWasmPct, '#38BDF8')}
                  <Cpu size={9.5} className="absolute text-sky-300" />
                </div>
                <span className="text-[12px] font-semibold text-white/95">Clang WASM</span>
                <span className="font-mono text-[11px] font-bold text-sky-300 tabular-nums">
                  {Math.round(activeWasmPct)}%
                </span>
              </div>
            )}

            {/* ==================== MODE 3: ZEN + LIVE CONTEST ISLAND ==================== */}
            {pillMode === 'contest-zen' && activeContestData && (
              <div>
                <div className="min-h-[38px] px-3 py-1.5 flex items-center justify-between gap-2.5">
                  <button
                    type="button"
                    onClick={() => toggleExpandTab('contest')}
                    className="flex items-center gap-2 text-[12px] font-semibold whitespace-nowrap"
                  >
                    <Trophy size={13} className="text-amber-400 shrink-0" />
                    <span className="font-mono tabular-nums text-amber-300">
                      {activeContestData.problems.filter((p) => p.solved).length}/{activeContestData.problems.length} AC
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/10 font-mono text-[11px] tabular-nums inline-flex items-center gap-1">
                      <Clock size={10} />
                      {formatContestClock(contestRemainingSec)}
                    </span>
                    <ChevronDown
                      size={12}
                      style={{
                        transform: isExpandedNow ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)'
                      }}
                      className="opacity-65 shrink-0"
                    />
                  </button>

                  {onRun && (
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        onRun();
                      }}
                      className="h-6 px-2.5 rounded-full bg-emerald-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0"
                    >
                      <Play size={9.5} fill="currentColor" />
                      <span>Run</span>
                    </button>
                  )}
                </div>

                {renderCollapsibleDrawer(
                  isExpandedNow,
                  <div className="space-y-2 pt-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      {activeContestData.problems.map((p, idx) => (
                        <button
                          key={p.problemId}
                          type="button"
                          onClick={() => {
                            hapticSelection();
                            onSelectContestProblem?.(idx);
                            collapseExpandedSmoothly();
                          }}
                          className="px-2.5 py-2 rounded-2xl bg-white/[0.08] hover:bg-white/[0.14] text-left flex items-center justify-between gap-1.5 transition-colors"
                        >
                          <span className="text-[11.5px] font-bold truncate">
                            {p.slotLabel}. {p.title}
                          </span>
                          {p.solved && <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />}
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      {onExitZen && (
                        <button
                          type="button"
                          onClick={() => {
                            collapseExpandedSmoothly();
                            onExitZen();
                          }}
                          className="h-7 px-3 rounded-full bg-white/10 hover:bg-white/[0.18] text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <Minimize2 size={11} />
                          <span>{pick('Thoát Zen', 'Exit Zen')}</span>
                        </button>
                      )}
                      {onFinishContest && (
                        <button
                          type="button"
                          onClick={() => {
                            collapseExpandedSmoothly();
                            onFinishContest();
                          }}
                          className="h-7 px-3 rounded-full bg-rose-500/[0.24] hover:bg-rose-500 text-rose-200 hover:text-white text-[11px] font-bold ml-auto"
                        >
                          {pick('Nộp bài', 'Submit')}
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ==================== MODE 4: ZEN FOCUS MINI ISLAND (+ INLINE POMODORO) ==================== */}
            {pillMode === 'zen' && (
              <div className="pl-3 pr-1.5 py-1.5 flex items-center gap-2.5 text-[11.5px]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-white/90">
                  <Sparkles size={12} style={{ color: 'var(--accent-primary)' }} />
                  <span className="truncate max-w-[140px]">{activeFileName || 'Zen'}</span>
                </span>
                {hasTimerActivity && activeFocusTimer && (
                  <button
                    type="button"
                    onClick={() => onToggleFocusTimer?.()}
                    className="h-6 px-2 rounded-full bg-white/10 hover:bg-white/[0.18] font-mono text-[11px] font-bold tabular-nums inline-flex items-center gap-1 text-sky-300 transition-colors"
                  >
                    <Timer size={10.5} />
                    <span>{formatFocusTimerDuration(activeFocusTimer.seconds)}</span>
                  </button>
                )}
                {onRun && (
                  <button
                    type="button"
                    onClick={onRun}
                    className="h-6 px-2.5 rounded-full bg-emerald-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <Play size={9.5} fill="currentColor" />
                    <span>Run</span>
                  </button>
                )}
                {onExitZen && (
                  <button
                    type="button"
                    onClick={onExitZen}
                    className="h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/[0.18] text-white/85 text-[10.5px] font-semibold inline-flex items-center gap-1 active:scale-95 transition-all"
                  >
                    <Minimize2 size={10} />
                    <span>{pick('Thoát', 'Exit')}</span>
                  </button>
                )}
              </div>
            )}

            {/* ==================== MODE 5: LIVE POMODORO (+ OPTIONAL SHELF TAB) ==================== */}
            {pillMode === 'pomodoro' && activeFocusTimer && (
              <div>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateRows: isSoloTimerStadium ? '0fr' : '1fr',
                    opacity: isSoloTimerStadium ? 0 : 1,
                    transition: isSoloTimerStadium
                      ? 'grid-template-rows 0.34s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease'
                      : 'grid-template-rows 0.3s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease 0.05s'
                  }}
                >
                  <div className="overflow-hidden min-h-0">
                    <div
                      className={`min-h-[38px] flex items-center justify-between gap-2 transition-[padding] duration-300 ${
                        isExpandedNow && hasShelf ? 'px-3 pt-2.5 pb-1.5' : 'pl-3 pr-2 py-1.5'
                      }`}
                    >
                      {isExpandedNow && hasShelf ? (
                        <>
                          <div
                            style={{ backgroundColor: 'rgba(255, 255, 255, 0.065)' }}
                            className="p-0.5 rounded-full inline-flex items-center gap-0.5"
                          >
                            <button
                              type="button"
                              onClick={() => setExpandedTab('timer')}
                              style={
                                expandedTab === 'timer'
                                  ? {
                                      backgroundColor: 'rgba(56, 189, 248, 0.22)',
                                      color: '#BAE6FD'
                                    }
                                  : { color: 'rgba(255, 255, 255, 0.58)' }
                              }
                              className="h-6 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
                            >
                              <Timer size={11} />
                              <span>{pick('Tập trung', 'Focus')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setExpandedTab('shelf')}
                              style={
                                expandedTab === 'shelf'
                                  ? {
                                      backgroundColor: 'rgba(251, 191, 36, 0.22)',
                                      color: '#FDE68A'
                                    }
                                  : { color: 'rgba(255, 255, 255, 0.58)' }
                              }
                              className="h-6 px-2.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 transition-all whitespace-nowrap"
                            >
                              <ShelfStackIcon size={12.5} />
                              <span>{pick('Kệ tạm', 'Shelf')}</span>
                              <span className="font-mono text-[10px] opacity-85">{shelfItems.length}</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {expandedTab === 'shelf' && onClearShelf && (
                              <button
                                type="button"
                                onClick={() => {
                                  hapticLight();
                                  onClearShelf();
                                }}
                                style={{
                                  backgroundColor: 'rgba(244, 63, 94, 0.16)'
                                }}
                                className="h-6 px-2.5 rounded-full hover:brightness-125 text-[10.5px] font-bold text-rose-300 inline-flex items-center gap-1 active:scale-95 transition-all whitespace-nowrap"
                              >
                                <Trash2 size={10} />
                                <span>{pick('Xóa hết', 'Clear')}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => collapseExpandedSmoothly()}
                              style={{ backgroundColor: 'rgba(255, 255, 255, 0.08)' }}
                              className="w-6 h-6 rounded-full hover:bg-white/[0.16] text-white/70 hover:text-white flex items-center justify-center active:scale-90 transition-all"
                              title={pick('Thu gọn', 'Collapse')}
                            >
                              <ChevronDown size={12.5} className="rotate-180" />
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleExpandTab('timer')}
                            className="inline-flex items-center gap-2 text-[12px] font-semibold whitespace-nowrap"
                          >
                            {renderMiniProgressRing(
                              focusRemainPct,
                              activeFocusTimer.finished ? '#34D399' : '#38BDF8',
                              18
                            )}
                            <span className="font-mono font-bold tabular-nums text-white">
                              {formatFocusTimerDuration(activeFocusTimer.seconds)}
                            </span>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {hasShelf && (
                              <button
                                type="button"
                                onClick={() => toggleExpandTab('shelf')}
                                style={{
                                  backgroundColor: 'rgba(251, 191, 36, 0.2)'
                                }}
                                className="h-6 px-2 rounded-full hover:brightness-125 text-amber-300 text-[10.5px] font-bold inline-flex items-center gap-1 transition-all"
                              >
                                <ShelfStackIcon size={12} />
                                <span>{shelfItems.length}</span>
                              </button>
                            )}
                            {onToggleFocusTimer && (
                              <button
                                type="button"
                                onClick={() => {
                                  hapticLight();
                                  onToggleFocusTimer();
                                }}
                                style={{ backgroundColor: 'rgba(255, 255, 255, 0.11)' }}
                                className="w-6 h-6 rounded-full hover:bg-white/20 text-white flex items-center justify-center active:scale-90 transition-all"
                              >
                                {activeFocusTimer.running ? (
                                  <Pause size={10} fill="currentColor" />
                                ) : (
                                  <Play size={10} fill="currentColor" className="translate-x-[0.5px]" />
                                )}
                              </button>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {renderCollapsibleDrawer(
                  isExpandedNow && expandedTab === 'timer',
                  renderPomodoroExpandedBody(isSoloTimerStadium)
                )}

                {renderCollapsibleDrawer(
                  isExpandedNow && expandedTab === 'shelf' && activeShelfItems.length > 0,
                  renderShelfExpandedBody()
                )}
              </div>
            )}

            {/* ==================== MODE 6: DROP SHELF COMPACT PILL / EXPANDED TRAY ==================== */}
            {pillMode === 'shelf' && activeShelfItems.length > 0 && (
              <div>
                <div
                  className={`min-h-[38px] flex items-center justify-between gap-3 transition-[padding] duration-300 ${
                    isExpandedNow ? 'pl-4 pr-3 pt-3 pb-2' : 'pl-3.5 pr-2 py-1.5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpandTab('shelf')}
                    className="inline-flex items-center gap-2 text-[12.5px] font-semibold text-white/95 whitespace-nowrap"
                  >
                    <ShelfStackIcon size={16} className="shrink-0" />
                    <span>{pick('Kệ tạm', 'Shelf')}</span>
                    <span
                      style={{ backgroundColor: 'rgba(251, 191, 36, 0.16)' }}
                      className="px-1.5 py-0.5 rounded-full font-mono text-[10.5px] font-bold text-amber-300 leading-none"
                    >
                      {activeShelfItems.length}
                    </span>
                    <ChevronDown
                      size={12.5}
                      style={{
                        transform: isExpandedNow ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)'
                      }}
                      className="opacity-55 shrink-0"
                    />
                  </button>

                  {isExpandedNow ? (
                    onClearShelf ? (
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          onClearShelf();
                        }}
                        style={{
                          backgroundColor: 'rgba(244, 63, 94, 0.16)'
                        }}
                        className="h-6 px-2.5 rounded-full hover:brightness-125 text-[10.5px] font-bold text-rose-300 inline-flex items-center gap-1 active:scale-95 transition-all shrink-0 whitespace-nowrap"
                      >
                        <Trash2 size={10} />
                        <span>{pick('Xóa hết', 'Clear')}</span>
                      </button>
                    ) : null
                  ) : (
                    onShelfUploadToDrive && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          collapseExpandedSmoothly();
                          onShelfUploadToDrive();
                        }}
                        style={{
                          backgroundColor: 'rgba(56, 189, 248, 0.18)'
                        }}
                        className="h-6 px-2.5 rounded-full hover:brightness-125 text-sky-200 text-[10.5px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all shrink-0 whitespace-nowrap"
                      >
                        <GoogleDriveLogo size={11} />
                        <span>Drive</span>
                      </button>
                    )
                  )}
                </div>

                {renderCollapsibleDrawer(isExpandedNow, renderShelfExpandedBody())}
              </div>
            )}
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (typeof document === 'undefined') return island;
  return createPortal(island, document.body);
});
