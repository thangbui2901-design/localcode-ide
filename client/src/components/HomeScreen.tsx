import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Settings,
  Plus,
  MoreHorizontal,
  Home,
  Palette,
  Search,
  Trash2,
  ExternalLink,
  Download,
  Upload,
  X,
  Layers,
  Code2,
  Pin,
  PinOff,
  Pencil,
  FileArchive,
  FileUp,
  LayoutGrid,
  List,
  ChevronDown,
  ArrowUpRight,
  FolderPlus,
  Trophy,
  Zap,
  Lock,
  Check
} from 'lucide-react';
import { DeviceBreakpoint, FileNode, SupportedLanguage, WorkspaceFile } from '../types/ide';
import {
  computeCurrentStreak,
  getTodayDateKey,
  loadActivityState
} from '../services/activityTracker';
import { DSA_ARENA_PROBLEMS } from '../data/dsaArenaProblems';
import { FileTypeIcon } from './FileTypeIcon';
import { isNativeMotionAvailable } from '../utils/nativeMotion';
import {
  isNativeIpadBridgeAvailable,
  presentNativeActionSheet
} from '../utils/nativeIpadBridge';
import { useI18n } from '../utils/i18n';
import { WorkspaceSwitcher } from './WorkspaceSwitcher';
import { GitHubLogo } from './GitHubLogo';
import { GoogleDriveLogo } from './GoogleDriveLogo';
import {
  SeasonalAmbient,
  SeasonalCardPreviewWatermark,
  SeasonalCardTopDecor,
  SeasonalLogoCharm
} from './SeasonalAmbient';
import type { ActiveSeason, WallpaperPresetId } from '../utils/visualPrefs';
import type { WorkspaceProfile, WorkspaceTemplate } from '../services/indexedDbWorkspace';

export type QuickStartKind =
  | 'python'
  | 'javascript'
  | 'cpp'
  | 'html'
  | 'css'
  | 'cpp-oop'
  | 'web-starter'
  | 'c'
  | 'java'
  | 'csharp'
  | 'sql'
  | 'react-ts';

export type NewProjectTemplate =
  | 'web'
  | 'react-ts'
  | 'cpp'
  | 'cpp-oop'
  | 'java'
  | 'csharp'
  | 'sql'
  | 'python'
  | 'javascript';

type ProjectFilter = 'all' | 'folders' | 'cpp' | 'jvm' | 'sql' | 'python' | 'web';

interface HomeScreenProps {
  breakpoint: DeviceBreakpoint;
  tree: FileNode[];
  files: WorkspaceFile[];
  pinnedPaths: string[];
  themeSwatch: string;
  onTogglePin: (path: string) => void;
  onCycleTheme: () => void;
  onOpenSettings: () => void;
  onOpenCommandPalette: () => void;
  onOpenProjects: () => void;
  onOpenFile: (
    file: WorkspaceFile,
    originRect?: { left: number; top: number; width: number; height: number }
  ) => void;
  onRunActive?: () => void;
  onOpenGitHub?: () => void;
  onOpenGoogleDrive?: () => void;
  onOpenDsaArena?: () => void;
  dsaModeEnabled?: boolean;
  githubPendingCount?: number;
  onQuickStart: (kind: QuickStartKind) => void;
  onCreateProject: (projectName: string, template: NewProjectTemplate) => Promise<void> | void;
  onRenameEntry: (oldPath: string, newPath: string) => Promise<void> | void;
  onExportProjectZip: (path: string, isFolder: boolean) => void;
  onImportCodeFiles: (fileList: FileList) => Promise<void> | void;
  onDeleteEntry: (relPath: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onReplaySplash?: () => void;
  splashPhase?: 'active' | 'exiting' | 'done';
  disablePopAnimation?: boolean;
  activeSeason?: ActiveSeason;
  performanceMode?: boolean;
  activeWallpaperPreset?: WallpaperPresetId;
  onApplyWallpaperPreset?: (preset: WallpaperPresetId) => void;
  workspaces?: WorkspaceProfile[];
  activeWorkspace?: WorkspaceProfile;
  onSwitchWorkspace?: (id: string) => void | Promise<void>;
  onCreateWorkspace?: (name: string, template: WorkspaceTemplate, color: string) => void | Promise<void>;
  onRenameWorkspace?: (id: string, nextName: string) => void;
  onDeleteWorkspace?: (id: string) => void | Promise<void>;
}

interface GalleryProjectItem {
  id: string;
  name: string;
  path: string;
  isFolder: boolean;
  isPinned: boolean;
  updatedAt: number;
  fileCount: number;
  sizeLabel: string;
  timeLabel: string;
  langCategory: 'cpp' | 'jvm' | 'sql' | 'python' | 'web' | 'other';
  langBadge: string;
  langTint: string;
  previewLines: string[];
  previewSummary: string;
  folderFiles: WorkspaceFile[];
  entryFile: WorkspaceFile | null;
}

/* ==================== CRISP MINI LANGUAGE SVG BADGES ==================== */

const PythonBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <path
      fill="#3776AB"
      d="M23.8 5c-9.1 0-8.5 3.9-8.5 3.9v4.1h8.7v1.3H12c-3.9 0-7 2.4-7 6.9s2.7 7.1 6.6 7.1h3.9v-4.2c0-3.5 3-6.4 6.6-6.4h8.6c2.8 0 5-2.3 5-5.1V9.5C35.7 6.4 31.3 5 23.8 5zm-4.5 3.1a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4z"
    />
    <path
      fill="#FFD43B"
      d="M24.2 43c9.1 0 8.5-3.9 8.5-3.9V35H24v-1.3h12c3.9 0 7-2.4 7-6.9s-2.7-7.1-6.6-7.1h-3.9v4.2c0 3.5-3 6.4-6.6 6.4h-8.6c-2.8 0-5 2.3-5 5.1v3.1C12.3 41.6 16.7 43 24.2 43zm4.5-3.1a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0-3.4z"
    />
  </svg>
);

const JsBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <rect x="6" y="6" width="36" height="36" rx="8" fill="#F7DF1E" />
    <text
      x="26"
      y="35"
      textAnchor="middle"
      fontFamily="Inter, system-ui, sans-serif"
      fontWeight="800"
      fontSize="18"
      fill="#1A1A1A"
    >
      JS
    </text>
  </svg>
);

const CppBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <polygon points="24,4 42,14 42,34 24,44 6,34 6,14" fill="#00599C" />
    <polygon points="24,4 42,14 42,34 24,24" fill="#004482" />
    <polygon points="24,24 42,34 24,44 6,34" fill="#004D8F" opacity="0.65" />
    <circle
      cx="22.5"
      cy="24"
      r="9.5"
      fill="none"
      stroke="#FFFFFF"
      strokeWidth="4.2"
      strokeDasharray="45 18"
      strokeDashoffset="-9"
    />
    <path
      d="M32 21.5h5M34.5 19v5M38.5 21.5h5M41 19v5"
      stroke="#FFFFFF"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
  </svg>
);

const HtmlBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <path fill="#E34F26" d="M8 6h32l-3 33-13 4-13-4L8 6z" />
    <path fill="#EF652A" d="M24 9v31l10.5-3.1L37 9H24z" />
    <path
      fill="#FFFFFF"
      d="M15.5 14.5h17l-.5 4.2H19.8l.4 4.3h11.3l-1 10.6-6.5 1.9-6.5-1.9-.4-4.9h4.1l.2 2.4 2.6.7 2.6-.7.3-3.9H16.5l-1-12.7z"
    />
  </svg>
);

const CssBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <path fill="#1572B6" d="M8 6h32l-3 33-13 4-13-4L8 6z" />
    <path fill="#33A9DC" d="M24 9v31l10.5-3.1L37 9H24z" />
    <path
      fill="#FFFFFF"
      d="M15.5 14.5h17l-.4 4.2H20.1l.3 3.9h11.2l-1 11-6.6 1.9-6.6-1.9-.4-4.7h4.1l.2 2.3 2.7.7 2.7-.7.3-4.3H16.6l-1.1-12.4z"
    />
  </svg>
);

const JavaBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <rect x="4" y="4" width="40" height="40" rx="10" fill="#EA580C" />
    <text
      x="24"
      y="30"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="14.5"
      fontWeight="800"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      JAVA
    </text>
  </svg>
);

const CsharpBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <polygon points="24,4 42,14 42,34 24,44 6,34 6,14" fill="#7C3AED" />
    <text
      x="24"
      y="30"
      textAnchor="middle"
      fill="#FFFFFF"
      fontSize="17"
      fontWeight="800"
      fontFamily="system-ui, -apple-system, sans-serif"
    >
      C#
    </text>
  </svg>
);

const SqlBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <ellipse cx="24" cy="12" rx="15" ry="6" fill="#22D3EE" />
    <path d="M9 12v10c0 3.3 6.7 6 15 6s15-2.7 15-6V12" fill="#0891B2" />
    <path d="M9 22v11c0 3.3 6.7 6 15 6s15-2.7 15-6V22" fill="#0E7490" />
    <ellipse cx="24" cy="12" rx="15" ry="6" fill="#22D3EE" />
  </svg>
);

const ReactTsBadge: React.FC<{ size?: string }> = ({ size = 'w-4 h-4' }) => (
  <svg viewBox="0 0 48 48" className={`${size} shrink-0`}>
    <rect x="4" y="4" width="40" height="40" rx="10" fill="#16222F" />
    <circle cx="24" cy="24" r="3.4" fill="#61DAFB" />
    <ellipse cx="24" cy="24" rx="14" ry="5.6" fill="none" stroke="#61DAFB" strokeWidth="2.4" />
    <ellipse
      cx="24"
      cy="24"
      rx="14"
      ry="5.6"
      fill="none"
      stroke="#61DAFB"
      strokeWidth="2.4"
      transform="rotate(60 24 24)"
    />
    <ellipse
      cx="24"
      cy="24"
      rx="14"
      ry="5.6"
      fill="none"
      stroke="#61DAFB"
      strokeWidth="2.4"
      transform="rotate(120 24 24)"
    />
  </svg>
);

const BlueFolderIcon: React.FC<{ size?: string }> = ({ size = 'w-6 h-5' }) => (
  <svg viewBox="0 0 36 30" className={`${size} shrink-0`}>
    <defs>
      <linearGradient id="galleryFolderGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#60A5FA" />
        <stop offset="100%" stopColor="#2563EB" />
      </linearGradient>
    </defs>
    <path
      d="M3 6.5C3 4.567 4.567 3 6.5 3h7.2c1.1 0 2.13.52 2.79 1.4l1.42 1.9c.38.5.97.8 1.6.8H29.5C31.433 7.1 33 8.667 33 10.6V23.5c0 1.933-1.567 3.5-3.5 3.5h-23C4.567 27 3 25.433 3 23.5v-17Z"
      fill="url(#galleryFolderGrad)"
    />
    <path
      d="M3 11.5h30v12c0 1.933-1.567 3.5-3.5 3.5h-23C4.567 27 3 25.433 3 23.5v-12Z"
      fill="#93C5FD"
      opacity="0.22"
    />
  </svg>
);

/* ==================== HELPERS & MINI SYNTAX TINTING ==================== */

function getGreeting(isEn: boolean): string {
  const h = new Date().getHours();
  if (h < 12) return isEn ? 'Good morning' : 'Chào buổi sáng';
  if (h < 18) return isEn ? 'Good afternoon' : 'Chào buổi chiều';
  return isEn ? 'Good evening' : 'Chào buổi tối';
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${Math.max(1, bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

function formatRelativeTime(timestamp: number | undefined, isEn: boolean): string {
  if (!timestamp) return isEn ? 'Recently' : 'Gần đây';
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return isEn ? 'Just now' : 'Vừa xong';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return isEn ? `${diffMin}m ago` : `${diffMin} phút trước`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return isEn ? `${diffHour}h ago` : `${diffHour} giờ trước`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return isEn ? 'Yesterday' : 'Hôm qua';
  if (diffDay < 7) return isEn ? `${diffDay}d ago` : `${diffDay} ngày trước`;
  const diffWeek = Math.floor(diffDay / 7);
  if (diffWeek < 5) return isEn ? `${diffWeek}w ago` : `${diffWeek} tuần trước`;
  return new Date(timestamp).toLocaleDateString(isEn ? 'en-US' : 'vi-VN');
}

function getLangCategory(lang?: SupportedLanguage): 'cpp' | 'jvm' | 'sql' | 'python' | 'web' | 'other' {
  if (lang === 'cpp' || lang === 'c') return 'cpp';
  if (lang === 'java' || lang === 'csharp') return 'jvm';
  if (lang === 'sql') return 'sql';
  if (lang === 'python') return 'python';
  if (
    lang === 'html' ||
    lang === 'css' ||
    lang === 'javascript' ||
    lang === 'typescript' ||
    lang === 'json'
  ) {
    return 'web';
  }
  return 'other';
}

function getLangBadgeLabel(lang?: SupportedLanguage): string {
  switch (lang) {
    case 'cpp':
      return 'C++';
    case 'c':
      return 'C';
    case 'java':
      return 'Java';
    case 'csharp':
      return 'C#';
    case 'sql':
      return 'SQL';
    case 'python':
      return 'Python';
    case 'javascript':
      return 'JS';
    case 'typescript':
      return 'TSX';
    case 'html':
      return 'HTML';
    case 'css':
      return 'CSS';
    case 'json':
      return 'JSON';
    case 'markdown':
      return 'MD';
    default:
      return 'TXT';
  }
}

function getLangAccentTint(lang?: SupportedLanguage, isFolder?: boolean): string {
  if (isFolder) return '#3b82f6';
  switch (lang) {
    case 'html':
      return '#ea580c';
    case 'java':
      return '#f97316';
    case 'csharp':
      return '#8b5cf6';
    case 'sql':
      return '#06b6d4';
    case 'typescript':
      return '#38bdf8';
    case 'css':
      return '#0ea5e9';
    case 'javascript':
      return '#eab308';
    case 'cpp':
    case 'c':
      return '#3b82f6';
    case 'python':
      return '#10b981';
    case 'json':
      return '#8b5cf6';
    default:
      return '#64748b';
  }
}

const SKIP_HEAD_LINE_RE = /^(?:<!DOCTYPE\b|<\/?html\b|<\/?head\b|<meta\b|<link\b|#pragma\b)/i;

function extractDocumentWindowLines(file: WorkspaceFile | null, maxLines = 7): string[] {
  if (!file || file.language === 'asset' || file.content.startsWith('data:')) return [];
  const raw = file.content.replace(/\r/g, '').split('\n');
  const nonEmpty = raw.filter((l) => l.trim().length > 0);
  if (nonEmpty.length === 0) return [];

  // Bỏ qua phần khai báo đầu lặp lại của HTML để cửa sổ preview nhìn sinh động hơn
  let startIdx = 0;
  if (file.language === 'html') {
    const firstInteresting = nonEmpty.findIndex((l) => !SKIP_HEAD_LINE_RE.test(l.trim()));
    if (firstInteresting >= 0) startIdx = firstInteresting;
  }

  const slice = nonEmpty.slice(startIdx, startIdx + maxLines);
  const indents = slice.map((l) => l.match(/^\s*/)?.[0].length ?? 0);
  const minIndent = indents.length > 0 ? Math.min(...indents) : 0;

  return slice.map((l) => {
    const dedented = l.slice(minIndent).replace(/\t/g, '  ');
    return dedented.length > 46 ? `${dedented.slice(0, 46)}…` : dedented;
  });
}

function extractCompactSummaryLine(file: WorkspaceFile | null): string {
  if (!file || file.language === 'asset' || file.content.startsWith('data:')) return '';
  const lines = file.content
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('//') && !l.startsWith('/*') && !l.startsWith('*'));
  const meaningful = lines.find(
    (l) =>
      !/^(?:#include\b|using\s+namespace\b|<!DOCTYPE\b|<\/?(?:html|head|body)\b|<meta\b|<link\b|[{}();]+$)/i.test(
        l
      )
  );
  return (meaningful || lines[0] || '').slice(0, 68);
}

const MINI_TOKEN_RE =
  /(\/\/.*$|\/\*.*?\*\/|<!--.*?-->|"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|<\/?[a-zA-Z][\w-]*|>|#include\b|#define\b|\b(?:int|long|double|float|char|bool|void|auto|const|struct|class|return|for|while|if|else|switch|using|namespace|std|def|import|from|as|elif|try|except|async|await|function|let|var|export|default|new|true|false|null|nullptr|printf|scanf|cin|cout|print|console)\b|-?\b\d+(?:\.\d+)?\b)/g;

function renderTintedCodeLine(line: string): React.ReactNode {
  const trimmed = line.trimStart();
  if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('<!--') || trimmed.startsWith('# ')) {
    return (
      <span className="italic opacity-45" style={{ color: 'var(--text-secondary)' }}>
        {line}
      </span>
    );
  }

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  MINI_TOKEN_RE.lastIndex = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = MINI_TOKEN_RE.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('//') || token.startsWith('/*') || token.startsWith('<!--')) {
      parts.push(
        <span key={k++} className="italic opacity-45" style={{ color: 'var(--text-secondary)' }}>
          {token}
        </span>
      );
    } else if (token.startsWith('"') || token.startsWith("'")) {
      parts.push(
        <span key={k++} style={{ color: '#10b981' }}>
          {token}
        </span>
      );
    } else if (/^-?\d/.test(token)) {
      parts.push(
        <span key={k++} style={{ color: '#f59e0b' }}>
          {token}
        </span>
      );
    } else {
      parts.push(
        <span key={k++} style={{ color: 'var(--accent-primary)' }}>
          {token}
        </span>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }

  return parts.length > 0 ? parts : line;
}

function collectFolderFiles(node: FileNode): WorkspaceFile[] {
  const result: WorkspaceFile[] = [];
  if (node.type === 'file' && node.file) result.push(node.file);
  if (node.children) {
    for (const child of node.children) result.push(...collectFolderFiles(child));
  }
  return result;
}

function handleSpotlightMove(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  const x = e.clientX - rect.left;
  const y = e.clientY - rect.top;
  el.style.setProperty('--spot-x', `${x}px`);
  el.style.setProperty('--spot-y', `${y}px`);
  el.style.setProperty('--spot-opacity', '1');
  if (e.pointerType !== 'touch' && rect.width > 0 && rect.height > 0 && el.classList.contains('vision-tilt-card')) {
    const nx = x / rect.width - 0.5;
    const ny = y / rect.height - 0.5;
    el.style.setProperty('--tilt-rx', `${(-ny * 5.2).toFixed(2)}deg`);
    el.style.setProperty('--tilt-ry', `${(nx * 6.4).toFixed(2)}deg`);
    el.style.setProperty('--lg-x', `${Math.round(x)}px`);
    el.style.setProperty('--lg-y', `${Math.round(y)}px`);
  }
}

function handleSpotlightLeave(e: React.PointerEvent<HTMLElement>) {
  const el = e.currentTarget;
  el.style.setProperty('--spot-opacity', '0');
  if (el.classList.contains('vision-tilt-card')) {
    el.style.setProperty('--tilt-rx', '0deg');
    el.style.setProperty('--tilt-ry', '0deg');
  }
}

/* ==================== PLAYGROUNDS / CRAFT VISUAL CODE CARD ==================== */

interface GalleryCardProps {
  item: GalleryProjectItem;
  isLatest: boolean;
  index: number;
  surfaceShadow: string;
  splashPhase: 'active' | 'exiting' | 'done';
  allowStagger: boolean;
  activeSeason: ActiveSeason;
  onOpen: (rect?: { left: number; top: number; width: number; height: number }) => void;
  onOpenActionSheet: () => void;
}

const GalleryCard: React.FC<GalleryCardProps> = ({
  item,
  isLatest,
  index,
  surfaceShadow,
  splashPhase,
  allowStagger,
  activeSeason,
  onOpen,
  onOpenActionSheet
}) => {
  const { pick } = useI18n();
  const isSplashReveal = splashPhase !== 'done';
  const revealDelay = isSplashReveal ? `${155 + Math.min(index, 7) * 55}ms` : undefined;
  const cardBg =
    activeSeason === 'christmas'
      ? `radial-gradient(240px circle at 90% 8%, rgba(56, 189, 248, 0.14), transparent 70%), radial-gradient(180px circle at 10% 96%, rgba(16, 185, 129, 0.1), transparent 68%), var(--bg-panel)`
      : activeSeason === 'tet'
        ? `radial-gradient(240px circle at 90% 8%, rgba(244, 63, 94, 0.14), transparent 70%), radial-gradient(180px circle at 10% 96%, rgba(251, 191, 36, 0.11), transparent 68%), var(--bg-panel)`
        : `radial-gradient(240px circle at 90% 8%, color-mix(in srgb, ${item.langTint} 15%, transparent), transparent 70%), var(--bg-panel)`;
  const windowDots =
    activeSeason === 'christmas'
      ? [
          { color: '#EF4444', glow: '0 0 6px rgba(239, 68, 68, 0.75)' },
          { color: '#FBBF24', glow: '0 0 6px rgba(251, 191, 36, 0.75)' },
          { color: '#34D399', glow: '0 0 6px rgba(52, 211, 153, 0.75)' }
        ]
      : activeSeason === 'tet'
        ? [
            { color: '#F43F5E', glow: '0 0 6px rgba(244, 63, 94, 0.75)' },
            { color: '#FBBF24', glow: '0 0 6px rgba(251, 191, 36, 0.75)' },
            { color: '#FDA4AF', glow: '0 0 6px rgba(253, 164, 175, 0.7)' }
          ]
        : null;
  return (
    <div
      onPointerMove={handleSpotlightMove}
      onPointerLeave={handleSpotlightLeave}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onOpen({ left: r.left, top: r.top, width: r.width, height: r.height });
      }}
      style={{
        background: cardBg,
        boxShadow: surfaceShadow,
        transitionDelay: revealDelay,
        animationDelay: allowStagger ? `${70 + Math.min(index, 10) * 32}ms` : undefined
      }}
      className={`${
        isSplashReveal
          ? 'home-gallery-card'
          : allowStagger
            ? 'home-stagger transition-all duration-300'
            : 'transition-all duration-300'
      } liquid-glass-surface vision-tilt-card group spotlight-card arena-sheen-card relative rounded-[24px] overflow-hidden flex flex-col cursor-pointer hover:-translate-y-1.5 active:scale-[0.985]`}
    >
      {/* SEASONAL TOP RIM & CORNER STICKER PACK */}
      <SeasonalCardTopDecor season={activeSeason} cardIndex={index} />

      {/* BORDERLESS MINI CODE / DOCUMENT PREVIEW WINDOW (PRESERVES CODE PREVIEW 100%) */}
      <div
        style={{
          background:
            activeSeason === 'christmas'
              ? `radial-gradient(155px circle at 92% 10%, color-mix(in srgb, #38BDF8 14%, transparent), transparent 72%), color-mix(in srgb, var(--bg-canvas) 54%, var(--bg-panel-alt))`
              : activeSeason === 'tet'
                ? `radial-gradient(155px circle at 92% 10%, color-mix(in srgb, #F43F5E 14%, transparent), transparent 72%), color-mix(in srgb, var(--bg-canvas) 54%, var(--bg-panel-alt))`
                : `radial-gradient(155px circle at 92% 10%, color-mix(in srgb, ${item.langTint} 13%, transparent), transparent 72%), color-mix(in srgb, var(--bg-canvas) 54%, var(--bg-panel-alt))`
        }}
        className="m-2.5 mb-0 h-[126px] sm:h-[146px] rounded-[16px] overflow-hidden relative flex flex-col select-none"
      >
        {/* Subtle Miniature Window Header */}
        <div className="px-3 pt-2.5 pb-1.5 flex items-center justify-between gap-2 shrink-0">
          {windowDots ? (
            <div className="flex items-center gap-1.5">
              {windowDots.map((dot, di) => (
                <span
                  key={di}
                  className="w-[5.5px] h-[5.5px] rounded-full"
                  style={{ backgroundColor: dot.color, boxShadow: dot.glow }}
                />
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1 opacity-30">
              <span
                className="w-[5px] h-[5px] rounded-full"
                style={{ backgroundColor: 'var(--text-secondary)' }}
              />
              <span
                className="w-[5px] h-[5px] rounded-full"
                style={{ backgroundColor: 'var(--text-secondary)' }}
              />
              <span
                className="w-[5px] h-[5px] rounded-full"
                style={{ backgroundColor: 'var(--text-secondary)' }}
              />
            </div>
          )}

          <div className={`flex items-center gap-1.5 ${activeSeason !== 'none' ? 'pr-9' : ''}`}>
            {item.isPinned && (
              <Pin size={10} className="text-amber-400 fill-amber-400/80 shrink-0" />
            )}
            <span
              className="text-[9.5px] font-semibold uppercase tracking-[0.06em] opacity-55"
              style={{ color: 'var(--text-secondary)' }}
            >
              {item.isFolder ? `${item.fileCount} ${pick('tệp', 'files')}` : item.langBadge}
            </span>
          </div>
        </div>

        {/* Miniature Document Body */}
        {item.isFolder ? (
          <div className="px-3 pb-3 pt-1 flex-1 flex flex-col gap-1.5 overflow-hidden">
            {item.folderFiles.slice(0, 4).map((f) => (
              <div
                key={f.path}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-panel) 65%, transparent)'
                }}
                className="px-2 py-1 rounded-lg flex items-center gap-2 min-w-0"
              >
                <FileTypeIcon fileName={f.name} size={12} />
                <span
                  className="text-[10px] font-mono truncate opacity-80"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {f.name}
                </span>
              </div>
            ))}
            {item.folderFiles.length === 0 && (
              <div
                className="flex-1 flex items-center justify-center text-[10.5px] opacity-45"
                style={{ color: 'var(--text-secondary)' }}
              >
                {pick('Thư mục trống', 'Empty folder')}
              </div>
            )}
          </div>
        ) : item.previewLines.length > 0 ? (
          <div className="px-3 pb-3 pt-0.5 flex-1 overflow-hidden font-mono text-[10px] leading-[1.62] space-y-[1px]">
            {item.previewLines.map((line, i) => (
              <div key={i} className="flex items-baseline gap-2 min-w-0 whitespace-pre overflow-hidden">
                <span
                  className="w-3 text-right text-[8.5px] opacity-30 shrink-0"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {i + 1}
                </span>
                <span
                  className="truncate opacity-85"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {renderTintedCodeLine(line)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-1.5 opacity-40">
            <FileTypeIcon fileName={item.name} size={24} />
            <span className="text-[10px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              {pick('Tệp trống', 'Empty file')}
            </span>
          </div>
        )}

        {/* Subtle Seasonal Watermark in Bottom-Right of Code Preview */}
        <SeasonalCardPreviewWatermark season={activeSeason} />

        {/* Silky Bottom Paper Fade */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-8"
          style={{
            background:
              'linear-gradient(to bottom, transparent 0%, color-mix(in srgb, var(--bg-canvas) 54%, var(--bg-panel-alt)) 100%)'
          }}
        />
      </div>

      {/* CLEAN GALLERY CAPTION BAR */}
      <div className="px-3.5 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {item.isFolder ? (
            <BlueFolderIcon size="w-5 h-4" />
          ) : (
            <FileTypeIcon fileName={item.name} size={19} />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <span
                className="text-[13.5px] font-semibold tracking-[-0.01em] truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {item.name}
              </span>
              {isLatest && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  title="Vừa chỉnh sửa gần nhất"
                />
              )}
            </div>
            <div
              className="text-[11px] truncate mt-0.5 opacity-75"
              style={{ color: 'var(--text-secondary)' }}
            >
              {item.timeLabel} · {item.sizeLabel}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenActionSheet();
          }}
          style={{ color: 'var(--text-secondary)' }}
          className="w-7 h-7 rounded-full sm:opacity-35 sm:group-hover:opacity-100 flex items-center justify-center hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] transition-all shrink-0"
          title="Tùy chọn"
        >
          <MoreHorizontal size={15} />
        </button>
      </div>
    </div>
  );
};

/* ==================== SWIPEABLE LIST ROW (OPTIONAL LIST VIEW) ==================== */

const SWIPE_ACTION_WIDTH = 156;

interface ProjectListRowProps {
  item: GalleryProjectItem;
  isLatest: boolean;
  index: number;
  surfaceShadow: string;
  splashPhase?: 'active' | 'exiting' | 'done';
  allowStagger?: boolean;
  activeSeason?: ActiveSeason;
  isSwiped: boolean;
  onSetSwiped: (id: string | null) => void;
  onOpen: (rect?: { left: number; top: number; width: number; height: number }) => void;
  onOpenActionSheet: () => void;
  onPin: () => void;
  onExportZip: () => void;
  onDelete: () => void;
}

const ProjectListRow: React.FC<ProjectListRowProps> = ({
  item,
  isLatest,
  index,
  surfaceShadow,
  splashPhase = 'done',
  allowStagger = true,
  activeSeason = 'none',
  isSwiped,
  onSetSwiped,
  onOpen,
  onOpenActionSheet,
  onPin,
  onExportZip,
  onDelete
}) => {
  const { pick } = useI18n();
  const [dragOffset, setDragOffset] = useState<number | null>(null);
  const startRef = useRef<{ x: number; y: number; base: number; locked: 'h' | 'v' | null } | null>(
    null
  );
  const didSwipeRef = useRef(false);

  const currentX = dragOffset !== null ? dragOffset : isSwiped ? -SWIPE_ACTION_WIDTH : 0;
  const showSwipeTray = currentX < -2;
  const isSplashReveal = splashPhase !== 'done';
  const revealDelay = isSplashReveal ? `${155 + Math.min(index, 7) * 45}ms` : undefined;

  const rowBg =
    activeSeason === 'christmas'
      ? `radial-gradient(240px circle at 96% 18%, rgba(56, 189, 248, 0.13), transparent 72%), radial-gradient(180px circle at 4% 90%, rgba(16, 185, 129, 0.09), transparent 70%), var(--bg-panel)`
      : activeSeason === 'tet'
        ? `radial-gradient(240px circle at 96% 18%, rgba(244, 63, 94, 0.13), transparent 72%), radial-gradient(180px circle at 4% 90%, rgba(251, 191, 36, 0.1), transparent 70%), var(--bg-panel)`
        : `radial-gradient(240px circle at 4% 50%, color-mix(in srgb, ${item.langTint} 13%, transparent), transparent 68%), radial-gradient(200px circle at 96% 50%, color-mix(in srgb, ${item.langTint} 8%, transparent), transparent 72%), var(--bg-panel)`;

  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    didSwipeRef.current = false;
    startRef.current = {
      x: t.clientX,
      y: t.clientY,
      base: isSwiped ? -SWIPE_ACTION_WIDTH : 0,
      locked: null
    };
  };

  const onTouchMove = (e: React.TouchEvent) => {
    const st = startRef.current;
    const t = e.touches[0];
    if (!st || !t) return;
    const dx = t.clientX - st.x;
    const dy = t.clientY - st.y;

    if (!st.locked) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        st.locked = 'h';
      } else if (Math.abs(dy) > 10) {
        st.locked = 'v';
        return;
      } else {
        return;
      }
    }

    if (st.locked !== 'h') return;
    didSwipeRef.current = true;
    const nextX = Math.max(-SWIPE_ACTION_WIDTH - 12, Math.min(0, st.base + dx));
    setDragOffset(nextX);
  };

  const onTouchEnd = () => {
    const st = startRef.current;
    startRef.current = null;
    if (!st || st.locked !== 'h') {
      setDragOffset(null);
      return;
    }
    const finalX = dragOffset ?? currentX;
    setDragOffset(null);
    if (finalX < -SWIPE_ACTION_WIDTH * 0.42) {
      onSetSwiped(item.id);
    } else {
      onSetSwiped(null);
    }
  };

  return (
    <div
      style={{
        transitionDelay: revealDelay,
        animationDelay: allowStagger ? `${65 + Math.min(index, 10) * 28}ms` : undefined
      }}
      className={`${
        isSplashReveal
          ? 'home-gallery-card'
          : allowStagger
            ? 'home-stagger'
            : ''
      } relative overflow-hidden rounded-[20px]`}
    >
      {showSwipeTray && (
        <div
          style={{ width: `${SWIPE_ACTION_WIDTH}px` }}
          className="absolute inset-y-0 right-0 flex items-stretch select-none rounded-r-[20px] overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => {
              onSetSwiped(null);
              onPin();
            }}
            className="flex-1 bg-amber-500 text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
          >
            {item.isPinned ? <PinOff size={13} /> : <Pin size={13} />}
            <span>{item.isPinned ? pick('Bỏ ghim', 'Unpin') : pick('Ghim', 'Pin')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSetSwiped(null);
              onExportZip();
            }}
            className="flex-1 bg-emerald-500 text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
          >
            <FileArchive size={13} />
            <span>ZIP</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onSetSwiped(null);
              onDelete();
            }}
            className="flex-1 bg-rose-500 text-white flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold"
          >
            <Trash2 size={13} />
            <span>{pick('Xóa', 'Delete')}</span>
          </button>
        </div>
      )}

      <div
        onPointerMove={handleSpotlightMove}
        onPointerLeave={handleSpotlightLeave}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
        onTouchCancel={onTouchEnd}
        onClick={(e) => {
          if (didSwipeRef.current) {
            didSwipeRef.current = false;
            return;
          }
          if (isSwiped) {
            onSetSwiped(null);
            return;
          }
          const r = e.currentTarget.getBoundingClientRect();
          onOpen({ left: r.left, top: r.top, width: r.width, height: r.height });
        }}
        style={{
          background: rowBg,
          boxShadow: surfaceShadow,
          transform: `translate3d(${currentX}px, 0, 0)`,
          transition:
            dragOffset === null
              ? 'transform 0.34s var(--ease-ios-spring), filter 0.22s ease'
              : 'none'
        }}
        className="liquid-glass-surface spotlight-card arena-sheen-card group relative z-10 px-4 py-3 rounded-[20px] flex items-center justify-between gap-3.5 cursor-pointer hover:brightness-105 active:scale-[0.992] overflow-hidden"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div
            style={{
              background: `radial-gradient(36px circle at 30% 25%, color-mix(in srgb, ${item.langTint} 26%, transparent), transparent 76%), color-mix(in srgb, var(--bg-canvas) 54%, var(--bg-panel-alt))`,
              boxShadow: '0 8px 18px -10px rgba(0, 0, 0, 0.45)'
            }}
            className="w-10 h-10 rounded-[13px] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform duration-300"
          >
            {item.isFolder ? (
              <BlueFolderIcon size="w-5 h-4" />
            ) : (
              <FileTypeIcon fileName={item.name} size={20} />
            )}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="text-[13.5px] font-semibold tracking-[-0.01em] truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {item.name}
              </span>
              {item.isPinned && (
                <Pin size={10.5} className="text-amber-400 shrink-0 fill-amber-400/80" />
              )}
              {isLatest && !item.isPinned && (
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    boxShadow: '0 0 8px var(--accent-primary)'
                  }}
                />
              )}
            </div>
            <div
              style={{ color: 'var(--text-secondary)' }}
              className="font-mono text-[11px] opacity-80 truncate mt-0.5"
            >
              {!item.isFolder && item.previewSummary ? (
                renderTintedCodeLine(item.previewSummary)
              ) : (
                <span className="font-sans opacity-75">
                  {item.isFolder
                    ? `${item.fileCount} ${pick('tệp trong dự án', 'files in project')}`
                    : pick('Tệp trống', 'Empty file')}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <span
            style={{
              backgroundColor: `color-mix(in srgb, ${item.langTint} 15%, var(--bg-panel-alt))`,
              color: item.langTint
            }}
            className="hidden sm:inline-flex items-center h-6 px-2.5 rounded-full text-[10px] font-bold uppercase tracking-[0.05em] shrink-0"
          >
            {item.isFolder ? `${item.fileCount} ${pick('tệp', 'files')}` : item.langBadge}
          </span>

          <div className="text-right hidden md:block min-w-[66px]">
            <div
              className="text-[11px] font-medium tabular-nums"
              style={{ color: 'var(--text-primary)', opacity: 0.78 }}
            >
              {item.timeLabel}
            </div>
            <div
              className="text-[10px] font-mono opacity-55 tabular-nums"
              style={{ color: 'var(--text-secondary)' }}
            >
              {item.sizeLabel}
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenActionSheet();
            }}
            style={{
              backgroundColor: 'var(--bg-panel-alt)',
              color: 'var(--text-secondary)'
            }}
            className="w-7 h-7 rounded-full sm:opacity-55 sm:group-hover:opacity-100 flex items-center justify-center hover:brightness-110 hover:text-[var(--text-primary)] active:scale-90 transition-all shrink-0"
            title={pick('Tùy chọn', 'Options')}
          >
            <MoreHorizontal size={14.5} />
          </button>
        </div>
      </div>
    </div>
  );
};

/* ==================== MAIN PLAYGROUNDS × CRAFT GALLERY HOME SCREEN ==================== */

export const HomeScreen: React.FC<HomeScreenProps> = ({
  breakpoint: _breakpoint,
  tree,
  files,
  pinnedPaths,
  themeSwatch: _themeSwatch,
  onTogglePin,
  onCycleTheme,
  onOpenSettings,
  onOpenCommandPalette,
  onOpenProjects,
  onOpenFile,
  onRunActive: _onRunActive,
  onOpenGitHub,
  onOpenGoogleDrive,
  onOpenDsaArena,
  dsaModeEnabled = true,
  githubPendingCount = 0,
  onQuickStart,
  onCreateProject,
  onRenameEntry,
  onExportProjectZip,
  onImportCodeFiles,
  onDeleteEntry,
  onExportBackup,
  onImportBackup,
  onReplaySplash,
  splashPhase = 'done',
  disablePopAnimation = false,
  activeSeason = 'none',
  performanceMode = false,
  activeWallpaperPreset = 'none',
  onApplyWallpaperPreset,
  workspaces,
  activeWorkspace,
  onSwitchWorkspace,
  onCreateWorkspace,
  onRenameWorkspace,
  onDeleteWorkspace
}) => {
  const { isEn, pick } = useI18n();
  const [filter, setFilter] = useState<ProjectFilter>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [activityTick, setActivityTick] = useState(0);

  useEffect(() => {
    const onUpdate = () => setActivityTick((t) => t + 1);
    window.addEventListener('lci:activity-updated', onUpdate);
    return () => window.removeEventListener('lci:activity-updated', onUpdate);
  }, []);

  const activitySnapshot = useMemo(() => {
    void activityTick;
    const state = loadActivityState();
    const solvedIds = Object.entries(state.arena).filter(([, p]) => p.solved).length;
    const streak = computeCurrentStreak(state.days);
    const totalAc = Object.values(state.days).reduce((s, d) => s + (d.acCount || 0), 0);
    const nextProblem =
      DSA_ARENA_PROBLEMS.find((p) => !state.arena[p.id]?.solved) || DSA_ARENA_PROBLEMS[0];
    let easySolved = 0;
    let medSolved = 0;
    let hardSolved = 0;
    for (const p of DSA_ARENA_PROBLEMS) {
      if (!state.arena[p.id]?.solved) continue;
      if (p.difficulty === 'easy') easySolved++;
      else if (p.difficulty === 'medium') medSolved++;
      else hardSolved++;
    }

    // Current Mon..Sun week energy pods
    const now = new Date();
    const todayKey = getTodayDateKey(now);
    const jsDay = now.getDay(); // 0=Sun..6=Sat
    const diffToMon = jsDay === 0 ? -6 : 1 - jsDay;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
    const dayLabelsVi = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    const dayLabelsEn = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
    const weekDays = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const dateKey = getTodayDateKey(d);
      const entry = state.days[dateKey];
      const score = entry ? (entry.runs || 0) + (entry.acCount || 0) * 3 + (entry.commits || 0) * 2 : 0;
      return {
        dateKey,
        labelVi: dayLabelsVi[i],
        labelEn: dayLabelsEn[i],
        isToday: dateKey === todayKey,
        isFuture: d.getTime() > new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime(),
        active: score > 0,
        runs: entry?.runs || 0,
        acCount: entry?.acCount || 0
      };
    });
    const activeWeekDays = weekDays.filter((w) => w.active).length;

    return {
      solvedCount: solvedIds,
      totalProblems: DSA_ARENA_PROBLEMS.length,
      easySolved,
      medSolved,
      hardSolved,
      nextProblem,
      streak,
      bestStreak: Math.max(streak, state.bestStreak || 0),
      totalAc,
      weekDays,
      activeWeekDays
    };
  }, [activityTick]);
  const [searchQuery, setSearchQuery] = useState('');
  const [swipedRowId, setSwipedRowId] = useState<string | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [createMenuMounted, setCreateMenuMounted] = useState(false);
  const [createMenuExpanded, setCreateMenuExpanded] = useState(false);
  const [createMorphPulse, setCreateMorphPulse] = useState(false);
  const [createGeom, setCreateGeom] = useState<{
    trigTop: number;
    trigLeft: number;
    trigW: number;
    trigH: number;
    menuTop: number;
    menuLeft: number;
    menuW: number;
  } | null>(null);
  const [createMenuHeight, setCreateMenuHeight] = useState<number>(436);
  const [actionTarget, setActionTarget] = useState<GalleryProjectItem | null>(null);
  const [actionMounted, setActionMounted] = useState(false);
  const [actionVisible, setActionVisible] = useState(false);
  const [renderedActionTarget, setRenderedActionTarget] = useState<GalleryProjectItem | null>(null);
  const [hoveredDockIdx, setHoveredDockIdx] = useState<number | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createModalMounted, setCreateModalMounted] = useState(false);
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectTemplate, setNewProjectTemplate] = useState<NewProjectTemplate>('web');
  const [creating, setCreating] = useState(false);
  const [renameTarget, setRenameTarget] = useState<GalleryProjectItem | null>(null);
  const [renameMounted, setRenameMounted] = useState(false);
  const [renameVisible, setRenameVisible] = useState(false);
  const [renderedRenameTarget, setRenderedRenameTarget] = useState<GalleryProjectItem | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const createMenuRef = useRef<HTMLDivElement>(null);
  const createTriggerRef = useRef<HTMLButtonElement>(null);
  const createPopoverRef = useRef<HTMLDivElement>(null);
  const createInnerRef = useRef<HTMLDivElement>(null);
  const createUnmountRef = useRef<number | null>(null);
  const createPulseRef = useRef<number | null>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const mainScrollRef = useRef<HTMLElement>(null);

  const pinnedSet = useMemo(() => new Set(pinnedPaths), [pinnedPaths]);

  useEffect(() => {
    if (!actionTarget && !renameTarget && !createModalOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActionTarget(null);
        setRenameTarget(null);
        setCreateModalOpen(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [actionTarget, renameTarget, createModalOpen]);

  // 2-way smooth bloom/collapse lifecycle for Create New Project modal
  useEffect(() => {
    if (createModalOpen) {
      setCreateModalMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setCreateModalVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    if (createModalMounted) {
      setCreateModalVisible(false);
      const t = window.setTimeout(() => setCreateModalMounted(false), 280);
      return () => window.clearTimeout(t);
    }
  }, [createModalOpen]);

  // 2-way elastic bloom/collapse lifecycle for File Action Sheet
  useEffect(() => {
    if (actionTarget) {
      setRenderedActionTarget(actionTarget);
      setActionMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setActionVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    if (actionMounted) {
      setActionVisible(false);
      const t = window.setTimeout(() => {
        setActionMounted(false);
        setRenderedActionTarget(null);
      }, 270);
      return () => window.clearTimeout(t);
    }
  }, [actionTarget]);

  // 2-way elastic bloom/collapse lifecycle for Rename Modal
  useEffect(() => {
    if (renameTarget) {
      setRenderedRenameTarget(renameTarget);
      setRenameMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setRenameVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    if (renameMounted) {
      setRenameVisible(false);
      const t = window.setTimeout(() => {
        setRenameMounted(false);
        setRenderedRenameTarget(null);
      }, 270);
      return () => window.clearTimeout(t);
    }
  }, [renameTarget]);

  const measureCreateTrigger = () => {
    if (!createTriggerRef.current) return null;
    const rect = createTriggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const menuW = Math.min(300, Math.max(264, vw - 24));
    const menuLeft = Math.max(12, Math.min(rect.right - menuW, vw - menuW - 12));
    return {
      trigTop: rect.top,
      trigLeft: rect.left,
      trigW: Math.max(96, rect.width),
      trigH: Math.max(36, rect.height),
      menuTop: rect.bottom + 10,
      menuLeft,
      menuW
    };
  };

  // 2-way elastic spring morph lifecycle for "+ Tạo mới" popover (portaled onto document.body)
  useLayoutEffect(() => {
    const triggerPulse = () => {
      if (createPulseRef.current) window.clearTimeout(createPulseRef.current);
      setCreateMorphPulse(true);
      createPulseRef.current = window.setTimeout(() => setCreateMorphPulse(false), 400);
    };

    if (createMenuOpen) {
      if (createUnmountRef.current) {
        window.clearTimeout(createUnmountRef.current);
        createUnmountRef.current = null;
      }
      const nextGeom = measureCreateTrigger();
      if (nextGeom) setCreateGeom(nextGeom);
      setCreateMenuMounted(true);
      triggerPulse();
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        const el = createInnerRef.current;
        if (el) {
          const measured = Math.ceil(Math.max(el.scrollHeight, el.offsetHeight)) + 2;
          if (measured > 100) setCreateMenuHeight(measured);
        }
        raf2 = window.requestAnimationFrame(() => setCreateMenuExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (createMenuMounted) {
      const latestGeom = measureCreateTrigger();
      if (latestGeom) setCreateGeom(latestGeom);
      triggerPulse();
      setCreateMenuExpanded(false);
      createUnmountRef.current = window.setTimeout(() => {
        createUnmountRef.current = null;
        setCreateMenuMounted(false);
      }, 340);
    }

    return () => {
      if (createUnmountRef.current) {
        window.clearTimeout(createUnmountRef.current);
        createUnmountRef.current = null;
      }
    };
  }, [createMenuOpen]);

  // Continuously measure inner content height whenever mounted (prevents clipping on first open or font/i18n reflow)
  useLayoutEffect(() => {
    if (!createMenuMounted) return;
    const el = createInnerRef.current;
    if (!el) return;
    const measure = () => {
      const measured = Math.ceil(Math.max(el.scrollHeight, el.offsetHeight)) + 2;
      if (measured > 100) setCreateMenuHeight(measured);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [createMenuMounted, isEn]);

  useEffect(() => {
    return () => {
      if (createPulseRef.current) window.clearTimeout(createPulseRef.current);
      if (createUnmountRef.current) window.clearTimeout(createUnmountRef.current);
    };
  }, []);

  useEffect(() => {
    if (!createMenuOpen) return;
    const handleScrollOrResize = (e: Event) => {
      if (
        createPopoverRef.current &&
        e.target instanceof Node &&
        createPopoverRef.current.contains(e.target)
      ) {
        return;
      }
      if (!createTriggerRef.current) return;
      const rect = createTriggerRef.current.getBoundingClientRect();
      if (rect.bottom < 40 || rect.top > window.innerHeight) {
        setCreateMenuOpen(false);
        return;
      }
      const next = measureCreateTrigger();
      if (next) setCreateGeom(next);
    };
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        createMenuRef.current &&
        !createMenuRef.current.contains(target) &&
        (!createPopoverRef.current || !createPopoverRef.current.contains(target))
      ) {
        setCreateMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCreateMenuOpen(false);
    };
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
    };
  }, [createMenuOpen]);

  const galleryItems = useMemo<GalleryProjectItem[]>(() => {
    const items: GalleryProjectItem[] = [];

    for (const node of tree) {
      if (node.type === 'folder') {
        const innerFiles = collectFolderFiles(node);
        const totalBytes = innerFiles.reduce((acc, f) => acc + new Blob([f.content]).size, 0);
        const latestTs = innerFiles.reduce(
          (maxTs, f) => Math.max(maxTs, f.updatedAt || 0),
          node.updatedAt || 0
        );
        const preferred =
          innerFiles.find((f) => /^(index\.html|main\.cpp|main\.py|app\.js)$/i.test(f.name)) ||
          innerFiles[0] ||
          null;
        items.push({
          id: `folder:${node.path}`,
          name: node.name,
          path: node.path,
          isFolder: true,
          isPinned: pinnedSet.has(node.path),
          updatedAt: latestTs,
          fileCount: innerFiles.length,
          sizeLabel: formatBytes(totalBytes),
          timeLabel: formatRelativeTime(latestTs, isEn),
          langCategory: getLangCategory(preferred?.language),
          langBadge: preferred ? getLangBadgeLabel(preferred.language) : pick('Thư mục', 'Folder'),
          langTint: getLangAccentTint(preferred?.language, true),
          previewLines: extractDocumentWindowLines(preferred, 6),
          previewSummary: extractCompactSummaryLine(preferred),
          folderFiles: innerFiles,
          entryFile: preferred
        });
      } else if (node.file) {
        const bytes = new Blob([node.file.content]).size;
        const ts = node.file.updatedAt || node.updatedAt || 0;
        items.push({
          id: `file:${node.path}`,
          name: node.name,
          path: node.path,
          isFolder: false,
          isPinned: pinnedSet.has(node.path),
          updatedAt: ts,
          fileCount: 1,
          sizeLabel: formatBytes(bytes),
          timeLabel: formatRelativeTime(ts, isEn),
          langCategory: getLangCategory(node.file.language),
          langBadge: getLangBadgeLabel(node.file.language),
          langTint: getLangAccentTint(node.file.language, false),
          previewLines: extractDocumentWindowLines(node.file, 7),
          previewSummary: extractCompactSummaryLine(node.file),
          folderFiles: [],
          entryFile: node.file
        });
      }
    }

    items.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt;
      return Number(b.isFolder) - Number(a.isFolder);
    });
    return items;
  }, [tree, pinnedSet, isEn, pick]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return galleryItems.filter((item) => {
      if (q && !item.name.toLowerCase().includes(q)) return false;
      if (filter === 'folders') return item.isFolder;
      if (filter === 'cpp') return item.langCategory === 'cpp';
      if (filter === 'jvm') return item.langCategory === 'jvm';
      if (filter === 'sql') return item.langCategory === 'sql';
      if (filter === 'python') return item.langCategory === 'python';
      if (filter === 'web') return item.langCategory === 'web';
      return true;
    });
  }, [galleryItems, searchQuery, filter]);

  const totalSizeBytes = useMemo(
    () => files.reduce((sum, f) => sum + new Blob([f.content]).size, 0),
    [files]
  );

  const latestItem = useMemo<GalleryProjectItem | null>(() => {
    if (galleryItems.length === 0) return null;
    return galleryItems.reduce((best, cur) => (cur.updatedAt > best.updatedAt ? cur : best));
  }, [galleryItems]);

  const latestEditable = latestItem?.entryFile || files[0] || null;

  const handleSubmitCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newProjectName.trim().replace(/[\\/:*?"<>|]+/g, '-');
    const finalName = cleaned || `Project_${Date.now().toString().slice(-3)}`;
    setCreating(true);
    try {
      await onCreateProject(finalName, newProjectTemplate);
      setCreateModalOpen(false);
      setNewProjectName('');
    } finally {
      setCreating(false);
    }
  };

  const handleSubmitRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const trimmed = renameValue.trim().replace(/[\\/:*?"<>|]+/g, '');
    const target = renameTarget;
    setRenameTarget(null);
    setRenameValue('');
    if (!trimmed || trimmed === target.name) return;
    const parts = target.path.split('/');
    parts[parts.length - 1] = trimmed;
    await onRenameEntry(target.path, parts.join('/'));
  };

  const handleOpenItemActions = async (item: GalleryProjectItem) => {
    if (isNativeIpadBridgeAvailable()) {
      const res = await presentNativeActionSheet({
        title: item.name,
        message: `${item.isFolder ? `${item.fileCount} ${pick('tệp', 'files')}` : item.langBadge} · ${item.timeLabel} · ${item.sizeLabel}`,
        cancelTitle: pick('Hủy', 'Cancel'),
        actions: [
          { id: 'open', title: pick('Mở trong trình soạn thảo', 'Open in Editor'), style: 'default' },
          {
            id: 'pin',
            title: item.isPinned ? pick('Bỏ ghim', 'Unpin') : pick('Ghim lên đầu', 'Pin to Top'),
            style: 'default'
          },
          { id: 'rename', title: pick('Đổi tên', 'Rename'), style: 'default' },
          { id: 'export', title: pick('Xuất .ZIP', 'Export ZIP'), style: 'default' },
          {
            id: 'delete',
            title: item.isFolder ? pick('Xóa thư mục', 'Delete Folder') : pick('Xóa tệp', 'Delete File'),
            style: 'destructive'
          }
        ]
      });
      if (res) {
        if (res.cancelled || !res.actionId) return;
        switch (res.actionId) {
          case 'open':
            if (item.entryFile) onOpenFile(item.entryFile);
            else onOpenProjects();
            return;
          case 'pin':
            onTogglePin(item.path);
            return;
          case 'rename':
            setRenameTarget(item);
            setRenameValue(item.name);
            return;
          case 'export':
            onExportProjectZip(item.path, item.isFolder);
            return;
          case 'delete':
            onDeleteEntry(item.path);
            return;
          default:
            return;
        }
      }
    }
    setActionTarget(item);
  };

  const quickTemplates: Array<{
    kind: QuickStartKind;
    label: string;
    sub: string;
    badge: React.ReactNode;
  }> = [
    { kind: 'cpp', label: 'C++', sub: 'GCC 14.2', badge: <CppBadge size="w-4 h-4" /> },
    { kind: 'java', label: 'Java', sub: 'OpenJDK', badge: <JavaBadge size="w-4 h-4" /> },
    { kind: 'csharp', label: 'C# .NET', sub: '.NET 8', badge: <CsharpBadge size="w-4 h-4" /> },
    { kind: 'sql', label: 'SQL', sub: 'SQLite', badge: <SqlBadge size="w-4 h-4" /> },
    { kind: 'react-ts', label: 'React TS', sub: 'TSX Live', badge: <ReactTsBadge size="w-4 h-4" /> },
    { kind: 'python', label: 'Python', sub: 'Pyodide', badge: <PythonBadge size="w-4 h-4" /> },
    { kind: 'html', label: 'HTML5', sub: 'Live Preview', badge: <HtmlBadge size="w-4 h-4" /> },
    { kind: 'javascript', label: 'JavaScript', sub: 'ES2024', badge: <JsBadge size="w-4 h-4" /> },
    {
      kind: 'web-starter',
      label: 'Web Starter',
      sub: 'HTML+CSS+JS',
      badge: <Layers size={15} className="text-sky-500 shrink-0" />
    },
    {
      kind: 'c',
      label: 'C17',
      sub: 'Standard C',
      badge: <Code2 size={15} className="text-emerald-500 shrink-0" />
    }
  ];

  // Chỉ chạy ios-view-pop khi quay lại Home từ Editor (KHÔNG chạy sau Welcome Screen -> 0 giật!)
  const mountedWithSplashRef = useRef(splashPhase !== 'done');
  if (splashPhase === 'active') {
    mountedWithSplashRef.current = true;
  }
  const allowPopAnimation =
    !disablePopAnimation &&
    !mountedWithSplashRef.current &&
    splashPhase === 'done' &&
    !isNativeMotionAvailable();

  const hasFolders = useMemo(() => galleryItems.some((p) => p.isFolder), [galleryItems]);
  const hasJvm = useMemo(() => galleryItems.some((p) => p.langCategory === 'jvm'), [galleryItems]);
  const hasSql = useMemo(() => galleryItems.some((p) => p.langCategory === 'sql'), [galleryItems]);

  const filterOptions: Array<{ id: ProjectFilter; label: string }> = useMemo(
    () => [
      { id: 'all', label: pick('Tất cả', 'All') },
      ...(hasFolders ? [{ id: 'folders' as const, label: pick('Thư mục', 'Folders') }] : []),
      { id: 'cpp', label: 'C / C++' },
      ...(hasJvm ? [{ id: 'jvm' as const, label: 'Java / C#' }] : []),
      ...(hasSql ? [{ id: 'sql' as const, label: 'SQL' }] : []),
      { id: 'python', label: 'Python' },
      { id: 'web', label: 'Web' }
    ],
    [hasFolders, hasJvm, hasSql, pick]
  );

  const surfaceShadow = '0 18px 42px -18px rgba(0, 0, 0, 0.45)';

  return (
    <div
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      className={`glass-canvas ${
        allowPopAnimation ? 'ios-view-pop' : ''
      } ${
        splashPhase === 'active'
          ? 'home-reveal-waiting'
          : splashPhase === 'exiting'
            ? 'home-reveal-exiting'
            : ''
      } w-full h-full flex flex-col overflow-hidden select-none relative z-10`}
      onClick={() => {
        if (swipedRowId) setSwipedRowId(null);
      }}
    >
      {/* HIDDEN SHARED CODE FILE IMPORTER */}
      <input
        ref={importInputRef}
        type="file"
        multiple
        accept=".cpp,.cc,.cxx,.c,.h,.hpp,.java,.cs,.sql,.py,.html,.htm,.css,.js,.mjs,.jsx,.ts,.tsx,.json,.md,.txt"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onImportCodeFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* DELICATE TOP GALLERY AMBIENT AURA */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(760px circle at 50% -6%, color-mix(in srgb, var(--accent-primary) 7.5%, transparent), transparent 62%)'
        }}
      />

      {/* SEASONAL HOME-ONLY AMBIENT (NOEL SNOW / TET PETALS — AUTO-OFF IN PERFORMANCE MODE) */}
      <SeasonalAmbient season={activeSeason} disabled={performanceMode} />

      {/* CLEAN APPLE DOCUMENT GALLERY HEADER */}
      <header
        style={{
          backgroundColor: 'transparent',
          paddingTop: 'env(safe-area-inset-top)',
          paddingLeft: 'max(20px, env(safe-area-inset-left))',
          paddingRight: 'max(20px, env(safe-area-inset-right))'
        }}
        className="home-reveal-header w-full shrink-0 relative z-30"
      >
        <div className="max-w-[1120px] mx-auto h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onReplaySplash}
            className="flex items-center gap-2.5 min-w-0 group shrink-0"
            title={pick('Xem lại hoạt họa mở đầu', 'Replay intro animation')}
          >
            <span className="relative shrink-0 inline-flex">
              <img
                data-home-logo="true"
                src="/app-logo.png"
                alt="Code With You"
                className="home-reveal-logo w-7 h-7 rounded-lg object-contain shrink-0 group-active:scale-90 transition-transform"
              />
              <SeasonalLogoCharm season={activeSeason} />
            </span>
            <span
              className="home-reveal-header-chrome text-[15px] font-bold tracking-[-0.02em] truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              Code With You
            </span>
          </button>

          {/* RIGHT UTILITY ICONS */}
          <div className="home-reveal-header-chrome flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              style={{ color: 'var(--text-secondary)' }}
              className="w-8 h-8 rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              title={pick('Mở bảng lệnh & tìm nhanh', 'Open Command Palette & Spotlight')}
            >
              <Search size={16} />
            </button>

            <button
              type="button"
              onClick={onCycleTheme}
              style={{ color: 'var(--text-secondary)' }}
              className="h-8 px-2.5 rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] flex items-center gap-1.5 transition-colors"
              title={pick('Đổi nhanh chủ đề màu', 'Cycle color theme')}
            >
              <span
                className="w-2.5 h-2.5 rounded-full"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
              <Palette size={15} />
            </button>

            <button
              type="button"
              onClick={onOpenSettings}
              style={{ color: 'var(--text-secondary)' }}
              className="w-8 h-8 rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              title={pick('Cài đặt', 'Settings')}
            >
              <Settings size={15.5} />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN SPACIOUS PLAYGROUNDS × CRAFT DOCUMENT GALLERY */}
      <main
        ref={mainScrollRef}
        style={{
          paddingLeft: 'max(20px, env(safe-area-inset-left))',
          paddingRight: 'max(20px, env(safe-area-inset-right))',
          paddingBottom: 'calc(84px + max(10px, env(safe-area-inset-bottom)))',
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.55) 10px, black 22px, black 100%)',
          maskImage:
            'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.55) 10px, black 22px, black 100%)'
        }}
        className="relative z-10 flex-1 min-h-0 overflow-y-auto no-scrollbar"
      >
        <div className="max-w-[1120px] mx-auto pt-6 sm:pt-7 space-y-6">
          {/* ===== SECTION 1: SERENE EDITORIAL HEADER + 2 SCULPTED ACTIONS ===== */}
          <section
            style={{ transitionDelay: splashPhase !== 'done' ? '85ms' : undefined }}
            className="home-reveal-item flex flex-col sm:flex-row sm:items-end justify-between gap-4 relative z-30"
          >
            <div className="min-w-0">
              {((workspaces &&
                activeWorkspace &&
                onSwitchWorkspace &&
                onCreateWorkspace &&
                onRenameWorkspace &&
                onDeleteWorkspace) ||
                activeSeason !== 'none') && (
                <div className="mb-2 flex items-center gap-2 flex-wrap">
                  {workspaces &&
                    activeWorkspace &&
                    onSwitchWorkspace &&
                    onCreateWorkspace &&
                    onRenameWorkspace &&
                    onDeleteWorkspace && (
                      <WorkspaceSwitcher
                        workspaces={workspaces}
                        activeWorkspace={activeWorkspace}
                        onSwitch={onSwitchWorkspace}
                        onCreate={onCreateWorkspace}
                        onRename={onRenameWorkspace}
                        onDelete={onDeleteWorkspace}
                      />
                    )}
                  {activeSeason !== 'none' && (() => {
                    const targetWp: WallpaperPresetId =
                      activeSeason === 'christmas' ? 'christmas-eve' : 'tet-lanterns';
                    const hasSeasonalWp = activeWallpaperPreset === targetWp;
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          onApplyWallpaperPreset?.(hasSeasonalWp ? 'none' : targetWp)
                        }
                        style={{
                          background:
                            activeSeason === 'christmas'
                              ? 'radial-gradient(150px circle at 14% 50%, rgba(56, 189, 248, 0.22), transparent 72%), radial-gradient(120px circle at 92% 50%, rgba(16, 185, 129, 0.16), transparent 72%), var(--bg-panel)'
                              : 'radial-gradient(150px circle at 14% 50%, rgba(244, 63, 94, 0.22), transparent 72%), radial-gradient(120px circle at 92% 50%, rgba(251, 191, 36, 0.18), transparent 72%), var(--bg-panel)',
                          color: 'var(--text-primary)',
                          boxShadow: '0 10px 26px -12px rgba(0, 0, 0, 0.45)'
                        }}
                        className="arena-sheen-card h-8 pl-2.5 pr-2 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 overflow-hidden hover:-translate-y-0.5 hover:brightness-110 active:scale-95 transition-all"
                        title={
                          hasSeasonalWp
                            ? pick('Tắt hình nền lễ hội', 'Turn off festive wallpaper')
                            : pick('Thử hình nền lễ hội ngay', 'Try matching festive wallpaper')
                        }
                      >
                        <span aria-hidden="true" className="text-[13px] leading-none">
                          {activeSeason === 'christmas' ? '🎄' : '🧧'}
                        </span>
                        <span>
                          {activeSeason === 'christmas'
                            ? pick('Giáng Sinh an lành', 'Merry Christmas')
                            : pick('Chúc Mừng Năm Mới', 'Happy Lunar New Year')}
                        </span>
                        {onApplyWallpaperPreset && (
                          <span
                            style={{
                              backgroundColor: hasSeasonalWp
                                ? 'color-mix(in srgb, var(--accent-primary) 22%, transparent)'
                                : 'color-mix(in srgb, var(--text-primary) 9%, transparent)',
                              color: hasSeasonalWp
                                ? 'var(--accent-primary)'
                                : 'var(--text-secondary)'
                            }}
                            className="px-2 py-0.5 rounded-full text-[10px] font-semibold hidden sm:inline"
                          >
                            {hasSeasonalWp
                              ? pick('Đang bật nền', 'BG On')
                              : pick('Bật nền', 'Try BG')}
                          </span>
                        )}
                      </button>
                    );
                  })()}
                </div>
              )}
              <h1
                className="text-[28px] sm:text-[34px] font-bold tracking-[-0.03em] leading-[1.12] truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {getGreeting(isEn)}
              </h1>
              <p
                className="text-[12.5px] mt-1.5 flex items-center gap-1.5 truncate"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span>{files.length} {pick('tệp', 'files')}</span>
                <span className="opacity-40">·</span>
                <span>{formatBytes(totalSizeBytes)}</span>
                <span className="opacity-40">·</span>
                <span className="opacity-80">{pick('Lưu cục bộ', 'Stored locally')}</span>
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {latestEditable && (
                <button
                  type="button"
                  onClick={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    onOpenFile(latestEditable, {
                      left: r.left,
                      top: r.top,
                      width: r.width,
                      height: r.height
                    });
                  }}
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    boxShadow: '0 8px 20px -8px var(--accent-glow)'
                  }}
                  className="flex-1 sm:flex-none h-10 px-4 rounded-full text-white text-[13px] font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all max-w-[230px]"
                >
                  <span className="truncate">
                    {pick('Tiếp tục', 'Continue')}{latestItem ? ` · ${latestItem.name}` : ''}
                  </span>
                  <ArrowUpRight size={15} className="shrink-0 opacity-90" />
                </button>
              )}

              {/* CRAFT-STYLE "+ TẠO MỚI" 2-WAY ELASTIC SPRING MORPH POPOVER */}
              <div ref={createMenuRef} className="relative flex-1 sm:flex-none">
                <button
                  ref={createTriggerRef}
                  type="button"
                  onClick={() => setCreateMenuOpen((prev) => !prev)}
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    color: 'var(--text-primary)',
                    boxShadow: createMenuOpen
                      ? `0 0 0 1px color-mix(in srgb, var(--accent-primary) 36%, transparent), ${surfaceShadow}`
                      : surfaceShadow,
                    transform: createMorphPulse ? 'scale(0.96)' : 'scale(1)',
                    transition: 'transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.24s ease'
                  }}
                  className="relative z-10 w-full sm:w-auto h-10 px-4 rounded-full text-[13px] font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--bg-panel-alt)] active:scale-95"
                >
                  <Plus
                    size={15}
                    style={{
                      color: 'var(--accent-primary)',
                      transform: createMenuOpen ? 'rotate(45deg)' : 'rotate(0deg)',
                      transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1)'
                    }}
                  />
                  <span>{pick('Tạo mới', 'New')}</span>
                  <ChevronDown
                    size={14}
                    style={{
                      color: createMenuOpen ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      transform: createMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s ease'
                    }}
                  />
                </button>

                {/* FLUID 2-WAY ELASTIC SPRING MORPH APPLE CREATION POPOVER (PORTALED) */}
                {createMenuMounted &&
                  createGeom &&
                  typeof document !== 'undefined' &&
                  (() => {
                    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
                    const maxMenuH = Math.max(240, vh - createGeom.menuTop - 16);
                    const expandedH = Math.min(Math.max(240, createMenuHeight), maxMenuH);
                    const needsScroll = createMenuHeight > maxMenuH;

                    return createPortal(
                      <div
                        ref={createPopoverRef}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          position: 'fixed',
                          top: `${createMenuExpanded ? createGeom.menuTop : createGeom.trigTop}px`,
                          left: `${createMenuExpanded ? createGeom.menuLeft : createGeom.trigLeft}px`,
                          width: `${createMenuExpanded ? createGeom.menuW : createGeom.trigW}px`,
                          height: `${createMenuExpanded ? expandedH : createGeom.trigH}px`,
                          borderRadius: createMenuExpanded ? '24px' : '20px',
                          opacity: createMenuExpanded ? 1 : 0,
                          pointerEvents: createMenuExpanded ? 'auto' : 'none',
                          zIndex: 999,
                          background:
                            'radial-gradient(240px circle at 85% 0%, color-mix(in srgb, var(--accent-primary) 18%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
                          backdropFilter: 'blur(34px) saturate(195%)',
                          WebkitBackdropFilter: 'blur(34px) saturate(195%)',
                          border: createMorphPulse
                            ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                            : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
                          color: 'var(--text-primary)',
                          boxShadow: createMorphPulse
                            ? '0 26px 68px -12px rgba(0, 0, 0, 0.72), 0 0 26px -8px color-mix(in srgb, var(--accent-primary) 40%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
                            : '0 26px 66px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
                          overflowX: 'hidden',
                          overflowY: createMenuExpanded && needsScroll ? 'auto' : 'hidden',
                          transition: createMenuExpanded
                            ? [
                                'top 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                                'left 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                                'width 0.42s cubic-bezier(0.32, 1.16, 0.38, 1)',
                                'height 0.42s cubic-bezier(0.32, 1.12, 0.38, 1)',
                                'border-radius 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                                'opacity 0.18s ease',
                                'box-shadow 0.32s ease',
                                'border-color 0.32s ease'
                              ].join(', ')
                            : [
                                'top 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                                'left 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                                'width 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                                'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                                'border-radius 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                                'opacity 0.18s ease 0.1s',
                                'box-shadow 0.24s ease',
                                'border-color 0.24s ease'
                              ].join(', ')
                        }}
                        className="liquid-glass-surface fixed no-scrollbar select-none"
                      >
                        <div
                          ref={createInnerRef}
                          style={{
                            width: `${Math.max(240, createGeom.menuW - 2)}px`,
                            opacity: createMenuExpanded ? 1 : 0,
                            transform: createMenuExpanded
                              ? 'scale(1) translate3d(0, 0, 0)'
                              : 'scale(0.88) translate3d(0, -10px, 0)',
                            filter: createMenuExpanded ? 'blur(0px)' : 'blur(6px)',
                            transformOrigin: 'top right',
                            transition: createMenuExpanded
                              ? 'opacity 0.24s ease 0.06s, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.03s, filter 0.24s ease 0.05s'
                              : 'opacity 0.14s ease, transform 0.24s cubic-bezier(0.32, 0.72, 0, 1), filter 0.14s ease'
                          }}
                          className="p-2.5"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setCreateMenuOpen(false);
                              setCreateModalOpen(true);
                            }}
                            className="w-full px-3 py-2.5 rounded-[13px] flex items-center gap-3 text-left hover:bg-[var(--bg-panel-alt)] transition-colors"
                          >
                            <div
                              style={{
                                backgroundColor:
                                  'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))',
                                color: 'var(--accent-primary)'
                              }}
                              className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
                            >
                              <FolderPlus size={15.5} />
                            </div>
                            <div className="min-w-0">
                              <div className="text-[13px] font-semibold">
                                {pick('Dự án mới...', 'New Project...')}
                              </div>
                              <div
                                className="text-[11px] truncate"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {pick(
                                  'Thư mục nhiều tệp có mẫu sẵn',
                                  'Multi-file folder with starter template'
                                )}
                              </div>
                            </div>
                          </button>

                          <div
                            className="my-1.5 mx-2 h-px"
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--text-primary) 6%, transparent)'
                            }}
                          />

                          <div
                            className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] opacity-60"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {pick('Tạo nhanh tệp đơn', 'Quick Single File')}
                          </div>

                          <div className="grid grid-cols-2 gap-1 px-0.5">
                            {quickTemplates.map((tpl) => (
                              <button
                                key={tpl.kind}
                                type="button"
                                onClick={() => {
                                  setCreateMenuOpen(false);
                                  onQuickStart(tpl.kind);
                                }}
                                className="px-2.5 py-2 rounded-[11px] flex items-center gap-2 text-left hover:bg-[var(--bg-panel-alt)] active:scale-[0.97] transition-all"
                              >
                                {tpl.badge}
                                <div className="min-w-0">
                                  <div className="text-[12px] font-semibold leading-tight truncate">
                                    {tpl.label}
                                  </div>
                                  <div
                                    className="text-[9.5px] opacity-65 leading-tight truncate"
                                    style={{ color: 'var(--text-secondary)' }}
                                  >
                                    {tpl.sub}
                                  </div>
                                </div>
                              </button>
                            ))}
                          </div>

                          <div
                            className="my-1.5 mx-2 h-px"
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--text-primary) 6%, transparent)'
                            }}
                          />

                          <button
                            type="button"
                            onClick={() => {
                              setCreateMenuOpen(false);
                              importInputRef.current?.click();
                            }}
                            className="w-full px-3 py-2 rounded-[12px] flex items-center gap-2.5 text-[12.5px] font-medium hover:bg-[var(--bg-panel-alt)] transition-colors"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <FileUp size={14.5} />
                            <span style={{ color: 'var(--text-primary)' }}>
                              {pick('Nhập tệp từ máy...', 'Import files from device...')}
                            </span>
                          </button>
                        </div>
                      </div>,
                      document.body
                    );
                  })()}
              </div>
            </div>
          </section>

          {/* ===== SECTION 1.5: BORDERLESS BENTO — PHÒNG LUYỆN DSA + TECH-CARTOON STREAK ===== */}
          {onOpenDsaArena && (
            <section
              aria-disabled={!dsaModeEnabled}
              style={{ transitionDelay: splashPhase !== 'done' ? '115ms' : undefined }}
              className={`home-reveal-item relative z-10 grid grid-cols-1 md:grid-cols-12 gap-4 ${
                dsaModeEnabled ? '' : 'pointer-events-none select-none'
              }`}
            >
              {/* CARD 1: BORDERLESS SEAMLESS PHÒNG LUYỆN DSA C/C++ */}
              <div
                role="button"
                tabIndex={dsaModeEnabled ? 0 : -1}
                aria-disabled={!dsaModeEnabled}
                onPointerMove={dsaModeEnabled ? handleSpotlightMove : undefined}
                onPointerLeave={dsaModeEnabled ? handleSpotlightLeave : undefined}
                onClick={dsaModeEnabled ? onOpenDsaArena : undefined}
                onKeyDown={(e) => {
                  if (!dsaModeEnabled) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onOpenDsaArena();
                  }
                }}
                style={{
                  background:
                    activeSeason === 'christmas'
                      ? 'radial-gradient(320px circle at 88% 10%, rgba(56, 189, 248, 0.16), transparent 68%), radial-gradient(260px circle at 8% 96%, rgba(16, 185, 129, 0.14), transparent 66%), var(--bg-panel)'
                      : activeSeason === 'tet'
                        ? 'radial-gradient(320px circle at 88% 10%, rgba(244, 63, 94, 0.16), transparent 68%), radial-gradient(260px circle at 8% 96%, rgba(251, 191, 36, 0.14), transparent 66%), var(--bg-panel)'
                        : 'radial-gradient(320px circle at 88% 10%, color-mix(in srgb, var(--accent-primary) 18%, transparent), transparent 68%), radial-gradient(220px circle at 10% 95%, color-mix(in srgb, var(--accent-primary) 9%, transparent), transparent 65%), var(--bg-panel)',
                  boxShadow: '0 18px 42px -18px rgba(0, 0, 0, 0.45)',
                  opacity: dsaModeEnabled ? 1 : 0.4,
                  filter: dsaModeEnabled ? undefined : 'grayscale(0.68) saturate(0.55)'
                }}
                className={`md:col-span-7 relative rounded-[24px] overflow-hidden p-5 transition-all duration-300 flex flex-col justify-between gap-4 ${
                  dsaModeEnabled
                    ? 'liquid-glass-surface vision-tilt-card group spotlight-card arena-sheen-card cursor-pointer hover:-translate-y-1 active:scale-[0.99]'
                    : 'cursor-not-allowed'
                }`}
              >
                <SeasonalCardTopDecor season={activeSeason} cardIndex={0} />

                {/* Subtle Floating Holographic Algorithm Nodes Backdrop */}
                <svg
                  width="110"
                  height="96"
                  viewBox="0 0 110 96"
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-2 right-24 opacity-[0.1] group-hover:opacity-[0.18] arena-sticker-bob transition-opacity"
                >
                  <line x1="20" y1="68" x2="54" y2="24" stroke="var(--accent-primary)" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="54" y1="24" x2="88" y2="62" stroke="var(--accent-primary)" strokeWidth="2.5" strokeLinecap="round" />
                  <line x1="20" y1="68" x2="88" y2="62" stroke="var(--accent-primary)" strokeWidth="1.6" strokeDasharray="4 4" />
                  <circle cx="54" cy="24" r="9" fill="var(--accent-primary)" />
                  <circle cx="20" cy="68" r="7" fill="var(--accent-primary)" opacity="0.72" />
                  <circle cx="88" cy="62" r="7" fill="var(--accent-primary)" opacity="0.72" />
                </svg>

                {/* Header Row */}
                <div
                  className={`flex items-start justify-between gap-3 relative z-10 ${
                    activeSeason !== 'none' ? 'pr-9' : ''
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        style={{ color: 'var(--accent-primary)' }}
                        className="text-[11px] font-bold uppercase tracking-[0.08em] inline-flex items-center gap-1.5"
                      >
                        <Trophy size={12} />
                        <span>DSA Arena · C/C++</span>
                      </span>
                      <span
                        style={{ color: 'var(--text-secondary)' }}
                        className="text-[11px] font-mono opacity-55"
                      >
                        7 {pick('chuyên đề', 'tracks')}
                      </span>
                    </div>

                    <h2
                      className="text-[19px] sm:text-[20px] font-bold tracking-[-0.02em] leading-snug"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {pick('Phòng Luyện Thuật Toán Offline', 'Offline DSA Practice Arena')}
                    </h2>
                  </div>

                  <span
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel-alt))',
                      color: 'var(--text-primary)'
                    }}
                    className="px-3 py-1 rounded-full font-mono text-[11.5px] font-bold tabular-nums shrink-0"
                  >
                    {activitySnapshot.solvedCount}
                    <span className="opacity-45">/{activitySnapshot.totalProblems} AC</span>
                  </span>
                </div>

                {/* Borderless Frosted Next-Up Bar */}
                {activitySnapshot.nextProblem && (
                  <div
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 48%, var(--bg-panel-alt))'
                    }}
                    className="relative z-10 px-3.5 py-2.5 rounded-2xl flex items-center justify-between gap-2.5 group-hover:brightness-105 transition-all"
                  >
                    <div className="min-w-0 flex items-center gap-2.5">
                      <span className="relative flex h-2 w-2 shrink-0">
                        {dsaModeEnabled && (
                          <span
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                            className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-60"
                          />
                        )}
                        <span
                          style={{ backgroundColor: 'var(--accent-primary)' }}
                          className="relative inline-flex rounded-full h-2 w-2"
                        />
                      </span>
                      <span className="text-[11.5px] opacity-55 shrink-0 hidden sm:inline">
                        {pick('Tiếp theo:', 'Next up:')}
                      </span>
                      <span
                        className="text-[12.5px] font-semibold truncate"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {activitySnapshot.nextProblem.code} · {activitySnapshot.nextProblem.title}
                      </span>
                    </div>
                    <span
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 14%, transparent)',
                        color: 'var(--accent-primary)'
                      }}
                      className="px-2 py-0.5 rounded-full text-[10.5px] font-mono font-semibold shrink-0"
                    >
                      {activitySnapshot.nextProblem.targetComplexity}
                    </span>
                  </div>
                )}

                {/* Seamless Footer Progress & Glowing CTA */}
                <div className="relative z-10 flex items-center justify-between gap-3 pt-0.5">
                  <div className="flex-1 min-w-0 space-y-2 max-w-[260px]">
                    <div className="w-full h-1.5 rounded-full bg-black/20 dark:bg-white/10 overflow-hidden">
                      <div
                        style={{
                          width: `${Math.max(
                            activitySnapshot.solvedCount > 0 ? 5 : 0,
                            Math.round(
                              (activitySnapshot.solvedCount /
                                Math.max(1, activitySnapshot.totalProblems)) *
                                100
                            )
                          )}%`,
                          background:
                            'linear-gradient(90deg, var(--accent-primary), #38BDF8)'
                        }}
                        className="h-full rounded-full transition-all duration-700"
                      />
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-mono opacity-80 tabular-nums">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        {activitySnapshot.easySolved}/15
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                        {activitySnapshot.medSolved}/20
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                        {activitySnapshot.hardSolved}/5
                      </span>
                    </div>
                  </div>

                  <span
                    style={
                      dsaModeEnabled
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: '#FFFFFF',
                            boxShadow:
                              '0 8px 20px -6px color-mix(in srgb, var(--accent-primary) 65%, transparent)'
                          }
                        : {
                            backgroundColor: 'var(--bg-panel-alt)',
                            color: 'var(--text-secondary)'
                          }
                    }
                    className={`h-9 px-4 rounded-full text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-all shrink-0 ${
                      dsaModeEnabled ? 'group-hover:brightness-110 group-hover:scale-[1.03] active:scale-95' : ''
                    }`}
                  >
                    {dsaModeEnabled ? (
                      <>
                        <span>{pick('Vào luyện', 'Open Arena')}</span>
                        <ArrowUpRight
                          size={14}
                          className="transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                        />
                      </>
                    ) : (
                      <>
                        <Lock size={12.5} />
                        <span>{pick('Đang tắt', 'Disabled')}</span>
                      </>
                    )}
                  </span>
                </div>
              </div>

              {/* CARD 2: TECH-CARTOON CYBER-BOT STREAK & 7-DAY ENERGY PODS (BORDERLESS!) */}
              <div
                onPointerMove={dsaModeEnabled ? handleSpotlightMove : undefined}
                onPointerLeave={dsaModeEnabled ? handleSpotlightLeave : undefined}
                style={{
                  background:
                    activitySnapshot.streak > 0
                      ? 'radial-gradient(240px circle at 16% 18%, rgba(245, 158, 11, 0.2), transparent 68%), radial-gradient(220px circle at 92% 92%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 68%), var(--bg-panel)'
                      : 'radial-gradient(240px circle at 16% 18%, rgba(56, 189, 248, 0.16), transparent 68%), radial-gradient(220px circle at 90% 90%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 68%), var(--bg-panel)',
                  boxShadow: '0 18px 42px -18px rgba(0, 0, 0, 0.45)',
                  opacity: dsaModeEnabled ? 1 : 0.4,
                  filter: dsaModeEnabled ? undefined : 'grayscale(0.68) saturate(0.55)'
                }}
                className={`md:col-span-5 relative rounded-[24px] overflow-hidden p-5 flex flex-col justify-between gap-4 transition-all duration-300 ${
                  dsaModeEnabled ? 'liquid-glass-surface vision-tilt-card group spotlight-card arena-sheen-card hover:-translate-y-1' : ''
                }`}
              >
                <SeasonalCardTopDecor season={activeSeason} cardIndex={2} />

                {/* Top: Animated Tech-Cartoon Cyber-Flame Bot Mascot + Streak Counter */}
                <div
                  className={`flex items-center gap-3.5 relative z-10 ${
                    activeSeason !== 'none' ? 'pr-8' : ''
                  }`}
                >
                  {/* Handcrafted Animated Tech-Cartoon Mascot ("Sparky Code-Flame Bot") */}
                  <div className="relative w-[66px] h-[66px] shrink-0 flex items-center justify-center">
                    <svg
                      viewBox="0 0 80 80"
                      className="w-[66px] h-[66px] overflow-visible"
                      aria-hidden="true"
                    >
                      <defs>
                        <linearGradient id="cyberFlameBody" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop
                            offset="0%"
                            stopColor={activitySnapshot.streak > 0 ? '#FDE047' : '#38BDF8'}
                          />
                          <stop
                            offset="55%"
                            stopColor={activitySnapshot.streak > 0 ? '#F97316' : '#10B981'}
                          />
                          <stop
                            offset="100%"
                            stopColor={activitySnapshot.streak > 0 ? '#FB7185' : '#0EA5E9'}
                          />
                        </linearGradient>
                        <radialGradient id="cyberFlameAura" cx="50%" cy="50%" r="50%">
                          <stop
                            offset="0%"
                            stopColor={activitySnapshot.streak > 0 ? '#F59E0B' : '#38BDF8'}
                            stopOpacity="0.45"
                          />
                          <stop
                            offset="100%"
                            stopColor={activitySnapshot.streak > 0 ? '#F59E0B' : '#10B981'}
                            stopOpacity="0"
                          />
                        </radialGradient>
                      </defs>

                      {/* Pulsing Cyber Plasma Glow */}
                      <circle
                        cx="40"
                        cy="42"
                        r="32"
                        fill="url(#cyberFlameAura)"
                        className="arena-glow-pulse"
                      />

                      {/* Rotating Holographic Orbit Ring + Nodes */}
                      <g className="arena-orbit-spin">
                        <circle
                          cx="40"
                          cy="42"
                          r="32"
                          fill="none"
                          stroke={activitySnapshot.streak > 0 ? '#FBBF24' : '#38BDF8'}
                          strokeWidth="1.4"
                          strokeDasharray="6 6 2 6"
                          opacity="0.52"
                        />
                        <circle
                          cx="72"
                          cy="42"
                          r="3"
                          fill={activitySnapshot.streak > 0 ? '#FDE047' : '#38BDF8'}
                        />
                        <circle
                          cx="14"
                          cy="24"
                          r="2.2"
                          fill={activitySnapshot.streak > 0 ? '#FB7185' : '#34D399'}
                        />
                      </g>

                      {/* Levitating Cute Tech-Cartoon Bot */}
                      <g className="arena-mascot-float">
                        {/* Cute Cyber Antenna */}
                        <line
                          x1="40"
                          y1="14"
                          x2="40"
                          y2="20"
                          stroke="url(#cyberFlameBody)"
                          strokeWidth="2.4"
                          strokeLinecap="round"
                        />
                        <circle
                          cx="40"
                          cy="11.5"
                          r="3.2"
                          fill={activitySnapshot.streak > 0 ? '#FDE047' : '#38BDF8'}
                        />

                        {/* Playful Flame-Crest Rounded Robot Head */}
                        <path
                          d="M40 17 C49 17, 58 24, 59 35 C60 47, 53 59, 40 60 C27 59, 20 47, 21 35 C22 24, 31 17, 40 17 Z"
                          fill="url(#cyberFlameBody)"
                        />
                        {/* Glossy Cartoon Highlight */}
                        <ellipse
                          cx="31"
                          cy="25"
                          rx="5"
                          ry="2.6"
                          transform="rotate(-24 31 25)"
                          fill="#FFFFFF"
                          opacity="0.45"
                        />

                        {/* Side Ear Cyber Pods */}
                        <rect x="16.5" y="34" width="5" height="11" rx="2.5" fill="#0F172A" opacity="0.72" />
                        <rect x="58.5" y="34" width="5" height="11" rx="2.5" fill="#0F172A" opacity="0.72" />

                        {/* Dark Glass Visor Screen */}
                        <rect
                          x="25"
                          y="30"
                          width="30"
                          height="20"
                          rx="9.5"
                          fill="#091319"
                        />

                        {/* Cute Blinking Neon Eyes */}
                        <g className="arena-mascot-blink">
                          <rect
                            x="31.5"
                            y="35.5"
                            width="4.8"
                            height="6.8"
                            rx="2.4"
                            fill={activitySnapshot.streak > 0 ? '#FDE047' : '#38BDF8'}
                          />
                          <rect
                            x="43.7"
                            y="35.5"
                            width="4.8"
                            height="6.8"
                            rx="2.4"
                            fill={activitySnapshot.streak > 0 ? '#FDE047' : '#38BDF8'}
                          />
                          <circle cx="33" cy="37.2" r="1.1" fill="#FFFFFF" />
                          <circle cx="45.2" cy="37.2" r="1.1" fill="#FFFFFF" />
                        </g>

                        {/* Cute Rosy Cyber Cheeks + Happy Smile */}
                        <ellipse cx="29.5" cy="43.5" rx="2" ry="1.2" fill="#FB7185" opacity="0.65" />
                        <ellipse cx="50.5" cy="43.5" rx="2" ry="1.2" fill="#FB7185" opacity="0.65" />
                        <path
                          d="M36.8 44.2 Q 40 47.2, 43.2 44.2"
                          fill="none"
                          stroke="#A7F3D0"
                          strokeWidth="1.7"
                          strokeLinecap="round"
                        />
                      </g>
                    </svg>
                  </div>

                  {/* Crisp Counter + Status Pill */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-baseline gap-1.5">
                      <span
                        className="text-[28px] font-extrabold font-mono tabular-nums leading-none tracking-tight"
                        style={{
                          color: activitySnapshot.streak > 0 ? '#FBBF24' : 'var(--text-primary)'
                        }}
                      >
                        {activitySnapshot.streak}
                      </span>
                      <span
                        className="text-[12.5px] font-semibold"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {pick('ngày liên tiếp', 'day streak')}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span
                        style={{
                          backgroundColor:
                            activitySnapshot.streak > 0
                              ? 'rgba(245, 158, 11, 0.16)'
                              : 'color-mix(in srgb, var(--accent-primary) 15%, transparent)',
                          color: activitySnapshot.streak > 0 ? '#FBBF24' : 'var(--accent-primary)'
                        }}
                        className="px-2 py-0.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1"
                      >
                        <Zap size={10} fill="currentColor" />
                        <span>
                          {activitySnapshot.streak > 0
                            ? pick('Đang giữ chuỗi!', 'On fire!')
                            : pick('Sẵn sàng châm lửa', 'Ready to spark')}
                        </span>
                      </span>
                      <span
                        className="text-[10.5px] font-mono opacity-60 tabular-nums"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {pick(
                          `Kỷ lục ${activitySnapshot.bestStreak} · ${activitySnapshot.totalAc} AC`,
                          `Best ${activitySnapshot.bestStreak} · ${activitySnapshot.totalAc} AC`
                        )}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bottom: 7-Day Cyber Energy Pods (T2 -> CN) — Clean, Alive, Borderless */}
                <div
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 45%, var(--bg-panel-alt))'
                  }}
                  className="relative z-10 rounded-2xl px-3.5 py-3 space-y-2"
                >
                  <div className="grid grid-cols-7 gap-2">
                    {activitySnapshot.weekDays.map((day) => {
                      return (
                        <div
                          key={day.dateKey}
                          className="flex flex-col items-center gap-1.5"
                          title={`${day.dateKey}: ${day.runs} runs · ${day.acCount} AC`}
                        >
                          <div
                            style={{
                              background: day.active
                                ? 'linear-gradient(180deg, #34D399 0%, var(--accent-primary) 100%)'
                                : day.isToday
                                  ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel))'
                                  : 'color-mix(in srgb, var(--text-primary) 7%, transparent)',
                              boxShadow: day.active
                                ? '0 4px 12px -2px color-mix(in srgb, var(--accent-primary) 65%, transparent)'
                                : day.isToday
                                  ? '0 0 0 2px color-mix(in srgb, var(--accent-primary) 45%, transparent)'
                                  : undefined
                            }}
                            className={`w-full max-w-[32px] h-8 rounded-xl flex items-center justify-center transition-all duration-300 hover:scale-110 ${
                              day.isFuture ? 'opacity-45' : ''
                            }`}
                          >
                            {day.active ? (
                              <Zap size={13} fill="#FFFFFF" color="#FFFFFF" />
                            ) : day.isToday ? (
                              <span
                                style={{ backgroundColor: 'var(--accent-primary)' }}
                                className="w-2 h-2 rounded-full animate-pulse"
                              />
                            ) : (
                              <span className="w-2.5 h-[2.5px] rounded-full bg-current opacity-20" />
                            )}
                          </div>
                          <span
                            style={{
                              color: day.isToday
                                ? 'var(--accent-primary)'
                                : day.active
                                  ? 'var(--text-primary)'
                                  : 'var(--text-secondary)'
                            }}
                            className={`text-[10px] font-mono leading-none ${
                              day.isToday || day.active ? 'font-bold' : 'opacity-55'
                            }`}
                          >
                            {pick(day.labelVi, day.labelEn)}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between text-[10px] opacity-60 pt-0.5">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {pick('Năng lượng tuần này', 'Weekly energy')}
                    </span>
                    <span
                      className="font-mono font-semibold tabular-nums"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {activitySnapshot.activeWeekDays}/7 {pick('ngày', 'days')}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ===== SECTION 2: QUIET FILTER STRIP + PLAYGROUNDS CARD GALLERY ===== */}
          <section
            style={{ transitionDelay: splashPhase !== 'done' ? '145ms' : undefined }}
            className="home-reveal-item space-y-4"
          >
            {/* Ultra-Clean Gallery Control Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {filterOptions.map((opt) => {
                  const active = filter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilter(opt.id)}
                      style={{
                        backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                        boxShadow: active ? surfaceShadow : undefined
                      }}
                      className={`h-8 px-3.5 rounded-full text-[12px] transition-all shrink-0 ${
                        active ? 'font-semibold' : 'font-medium hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div
                  style={{
                    backgroundColor: 'var(--bg-panel)'
                  }}
                  className="w-40 sm:w-52 h-8 px-3 rounded-full flex items-center gap-2 transition-shadow focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/35"
                >
                  <Search
                    size={13}
                    style={{ color: 'var(--text-secondary)' }}
                    className="shrink-0 opacity-65"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={pick('Lọc tệp...', 'Filter files...')}
                    style={{ color: 'var(--text-primary)' }}
                    className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-55"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      style={{ color: 'var(--text-secondary)' }}
                      className="hover:text-[var(--text-primary)]"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Elastic Sliding Grid / List View Switcher */}
                <div
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    boxShadow: surfaceShadow
                  }}
                  className="liquid-glass-surface relative p-0.5 rounded-full grid grid-cols-2 shrink-0"
                >
                  <div
                    aria-hidden="true"
                    style={{
                      left: 2,
                      width: 'calc(50% - 2px)',
                      backgroundColor: 'var(--bg-panel-alt)',
                      boxShadow:
                        '0 4px 10px -4px rgba(0, 0, 0, 0.35), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 7%, transparent)',
                      transform: `translate3d(${viewMode === 'list' ? '100%' : '0%'}, 0, 0)`,
                      transition: 'transform 0.32s cubic-bezier(0.32, 1.18, 0.38, 1)'
                    }}
                    className="pointer-events-none absolute top-0.5 bottom-0.5 rounded-full z-0"
                  />
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    style={{
                      color: viewMode === 'grid' ? 'var(--text-primary)' : 'var(--text-secondary)'
                    }}
                    className="relative z-10 w-7 h-7 rounded-full flex items-center justify-center transition-colors"
                    title={pick('Thư viện thẻ (Gallery)', 'Card Gallery')}
                  >
                    <LayoutGrid size={13.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    style={{
                      color: viewMode === 'list' ? 'var(--text-primary)' : 'var(--text-secondary)'
                    }}
                    className="relative z-10 w-7 h-7 rounded-full flex items-center justify-center transition-colors"
                    title={pick('Danh sách gọn (List)', 'Compact List')}
                  >
                    <List size={13.5} />
                  </button>
                </div>
              </div>
            </div>

            {/* SYMMETRIC VISUAL GALLERY GRID OR CLEAN LIST */}
            {filteredItems.length === 0 ? (
              galleryItems.length === 0 ? (
                /* Empty Workspace: 4 Playgrounds Starter Cards */
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 lg:gap-5">
                  {(
                    [
                      {
                        kind: 'cpp',
                        title: 'C++ Thuật toán',
                        desc: 'GCC 14.2 + STL',
                        tint: '#3b82f6',
                        badge: <CppBadge size="w-7 h-7" />
                      },
                      {
                        kind: 'python',
                        title: 'Python 3',
                        desc: 'Pyodide Offline',
                        tint: '#10b981',
                        badge: <PythonBadge size="w-7 h-7" />
                      },
                      {
                        kind: 'web-starter',
                        title: 'Web Starter',
                        desc: 'Live Preview',
                        tint: '#ea580c',
                        badge: <HtmlBadge size="w-7 h-7" />
                      },
                      {
                        kind: 'javascript',
                        title: 'JavaScript',
                        desc: 'ES2024 Console',
                        tint: '#eab308',
                        badge: <JsBadge size="w-7 h-7" />
                      }
                    ] as const
                  ).map((starter) => (
                    <button
                      key={starter.kind}
                      type="button"
                      onClick={() => onQuickStart(starter.kind)}
                      style={{
                        background: `radial-gradient(150px circle at 90% 10%, color-mix(in srgb, ${starter.tint} 12%, transparent), transparent 72%), var(--bg-panel)`,
                        boxShadow: surfaceShadow
                      }}
                      className="arena-sheen-card rounded-[24px] p-5 text-left flex flex-col justify-between gap-6 hover:-translate-y-1.5 active:scale-[0.98] transition-all duration-300 overflow-hidden"
                    >
                      <div
                        style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                        className="w-12 h-12 rounded-[15px] flex items-center justify-center"
                      >
                        {starter.badge}
                      </div>
                      <div>
                        <div className="text-[14.5px] font-bold">{starter.title}</div>
                        <div
                          className="text-[11.5px] mt-0.5"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {starter.desc}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    boxShadow: surfaceShadow
                  }}
                  className="rounded-[22px] py-14 px-6 text-center space-y-3"
                >
                  <p className="text-[13px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                    {searchQuery
                      ? pick(`Không tìm thấy tệp nào khớp "${searchQuery}"`, `No files matching "${searchQuery}"`)
                      : pick('Chưa có tệp nào trong nhóm này.', 'No files in this category yet.')}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilter('all');
                    }}
                    style={{
                      backgroundColor: 'var(--bg-panel-alt)',
                      color: 'var(--text-primary)'
                    }}
                    className="h-8 px-4 rounded-full text-[12px] font-semibold hover:bg-[var(--bg-elevated)] transition-colors"
                  >
                    {pick('Hiển thị tất cả', 'Show all')}
                  </button>
                </div>
              )
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-4 lg:gap-5">
                {filteredItems.map((item, idx) => (
                  <GalleryCard
                    key={item.id}
                    item={item}
                    isLatest={latestItem?.id === item.id}
                    index={idx}
                    surfaceShadow={surfaceShadow}
                    splashPhase={splashPhase}
                    allowStagger={allowPopAnimation}
                    activeSeason={activeSeason}
                    onOpen={(rect) => {
                      if (item.entryFile) onOpenFile(item.entryFile, rect);
                      else onOpenProjects();
                    }}
                    onOpenActionSheet={() => {
                      void handleOpenItemActions(item);
                    }}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredItems.map((item, idx) => (
                  <ProjectListRow
                    key={item.id}
                    item={item}
                    isLatest={latestItem?.id === item.id}
                    index={idx}
                    surfaceShadow={surfaceShadow}
                    splashPhase={splashPhase}
                    allowStagger={allowPopAnimation}
                    activeSeason={activeSeason}
                    isSwiped={swipedRowId === item.id}
                    onSetSwiped={setSwipedRowId}
                    onOpen={(rect) => {
                      setSwipedRowId(null);
                      if (item.entryFile) onOpenFile(item.entryFile, rect);
                      else onOpenProjects();
                    }}
                    onOpenActionSheet={() => {
                      setSwipedRowId(null);
                      void handleOpenItemActions(item);
                    }}
                    onPin={() => onTogglePin(item.path)}
                    onExportZip={() => onExportProjectZip(item.path, item.isFolder)}
                    onDelete={() => onDeleteEntry(item.path)}
                  />
                ))}
              </div>
            )}

            {/* WHISPER-QUIET FOOTER UTILITIES */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 pt-2 px-1 text-[11.5px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <button
                type="button"
                onClick={() => importInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 opacity-75 hover:opacity-100 hover:text-[var(--text-primary)] transition-all"
              >
                <FileUp size={12.5} />
                <span>{pick('Nhập tệp từ máy', 'Import files')}</span>
              </button>

              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={onExportBackup}
                  className="inline-flex items-center gap-1.5 opacity-75 hover:opacity-100 hover:text-[var(--text-primary)] transition-all"
                >
                  <Download size={12.5} />
                  <span>{pick('Sao lưu', 'Backup')}</span>
                </button>
                <label className="inline-flex items-center gap-1.5 opacity-75 hover:opacity-100 hover:text-[var(--text-primary)] transition-all cursor-pointer">
                  <Upload size={12.5} />
                  <span>{pick('Khôi phục', 'Restore')}</span>
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onImportBackup(f);
                    }}
                  />
                </label>
              </div>
            </div>
          </section>
        </div>
      </main>

      {/* SLEEK MAGNETIC macOS FLOATING DOCK BAR */}
      <nav
        aria-label={pick('Điều hướng nhanh', 'Quick Navigation')}
        style={{
          paddingBottom: 'max(14px, calc(env(safe-area-inset-bottom) - 6px))',
          paddingLeft: 'max(16px, env(safe-area-inset-left))',
          paddingRight: 'max(16px, env(safe-area-inset-right))'
        }}
        className="home-reveal-nav fixed inset-x-0 bottom-0 select-none pt-1 z-30 pointer-events-none"
      >
        <div
          onMouseLeave={() => setHoveredDockIdx(null)}
          className="apple-liquid-dock pointer-events-auto relative w-fit mx-auto rounded-full p-1.5"
        >
          {/* Inner clipped layer for liquid glass specular rim & ambient orb */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full overflow-hidden"
          >
            <div
              className="absolute inset-x-4 top-0 h-[1px] opacity-80"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--accent-primary) 45%, #ffffff) 50%, transparent 100%)'
              }}
            />
            <div
              className="absolute -top-5 left-2 w-16 h-12 rounded-full blur-xl opacity-55"
              style={{
                background: 'color-mix(in srgb, var(--accent-primary) 34%, transparent)'
              }}
            />
          </div>

          <div className="relative z-10 flex items-center gap-1">
            {[
              {
                key: 'home',
                label: pick('Trang chủ', 'Home'),
                ariaLabel: pick('Trang chủ (cuộn lên đầu)', 'Home (scroll to top)'),
                active: true,
                onClick: () => mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' }),
                icon: <Home size={18} strokeWidth={2.2} className="ios-nav-icon-active" />
              },
              {
                key: 'code',
                label: pick('Trình soạn thảo', 'Code Editor'),
                ariaLabel: pick('Vào trình soạn thảo (Code)', 'Open Code Editor'),
                active: false,
                onClick: onOpenProjects,
                icon: <Code2 size={18} strokeWidth={1.9} />
              },
              {
                key: 'github',
                label:
                  githubPendingCount > 0
                    ? `GitHub · ${githubPendingCount}`
                    : pick('GitHub Sync', 'GitHub Sync'),
                ariaLabel: pick('GitHub — Pull / Push code', 'GitHub — Pull / Push'),
                active: false,
                onClick: onOpenGitHub || onOpenSettings,
                badge: githubPendingCount,
                icon: <GitHubLogo size={17.5} />
              },
              {
                key: 'gdrive',
                label: 'Google Drive',
                ariaLabel: pick(
                  'Google Drive — Sao lưu, Dataset, Slide PDF & Nền 4K',
                  'Google Drive — Backup, Datasets, PDFs & 4K Wallpapers'
                ),
                active: false,
                onClick: onOpenGoogleDrive || onOpenSettings,
                icon: <GoogleDriveLogo size={17.5} />
              },
              {
                key: 'create',
                label: pick('Tạo dự án mới', 'New Project'),
                ariaLabel: pick('Tạo dự án mới', 'New Project'),
                active: false,
                onClick: () => {
                  setCreateMenuOpen(false);
                  setCreateModalOpen(true);
                },
                icon: <Plus size={19} strokeWidth={2.1} />
              }
            ].map((item, idx) => {
              const isHovered = !performanceMode && hoveredDockIdx === idx;
              const isNeighbor =
                !performanceMode &&
                hoveredDockIdx !== null &&
                Math.abs(hoveredDockIdx - idx) === 1;
              const dockTransform = isHovered
                ? 'translate3d(0, -6px, 0) scale(1.22)'
                : isNeighbor
                  ? 'translate3d(0, -2px, 0) scale(1.09)'
                  : 'translate3d(0, 0, 0) scale(1)';

              return (
                <div key={item.key} className="relative flex items-center justify-center">
                  {/* Floating glass pill tooltip on hover */}
                  <span
                    aria-hidden="true"
                    style={{
                      bottom: 'calc(100% + 12px)',
                      backgroundColor: 'color-mix(in srgb, var(--bg-panel) 94%, transparent)',
                      color: 'var(--text-primary)',
                      backdropFilter: 'blur(20px) saturate(180%)',
                      WebkitBackdropFilter: 'blur(20px) saturate(180%)',
                      boxShadow:
                        '0 10px 26px -8px rgba(0, 0, 0, 0.5), 0 0 0 1px color-mix(in srgb, var(--text-primary) 10%, transparent)',
                      opacity: isHovered ? 1 : 0,
                      transform: isHovered
                        ? 'translate3d(-50%, 0, 0) scale(1)'
                        : 'translate3d(-50%, 5px, 0) scale(0.9)',
                      transition:
                        'opacity 0.18s ease, transform 0.28s cubic-bezier(0.32, 1.2, 0.38, 1)'
                    }}
                    className="pointer-events-none absolute left-1/2 px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap z-30"
                  >
                    {item.label}
                  </span>

                  <button
                    type="button"
                    aria-label={item.ariaLabel}
                    onMouseEnter={() => setHoveredDockIdx(idx)}
                    onClick={item.onClick}
                    style={{
                      color: item.active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      transform: dockTransform,
                      transition:
                        'transform 0.3s cubic-bezier(0.32, 1.24, 0.38, 1), background-color 0.2s ease, color 0.2s ease',
                      willChange: 'transform'
                    }}
                    className={`${
                      item.active
                        ? 'apple-liquid-dock-active'
                        : 'hover:bg-[color-mix(in_srgb,var(--text-primary)_7%,transparent)] hover:text-[var(--text-primary)]'
                    } relative z-10 w-11 h-9 rounded-full flex items-center justify-center active:scale-95`}
                  >
                    {item.icon}
                    {item.badge && item.badge > 0 ? (
                      <span
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: '#FFFFFF'
                        }}
                        className="pointer-events-none absolute top-0.5 right-1 min-w-[14px] h-[14px] px-1 rounded-full text-[8.5px] font-bold leading-none flex items-center justify-center tabular-nums"
                      >
                        {item.badge > 99 ? '99+' : item.badge}
                      </span>
                    ) : null}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </nav>

      {/* BORDERLESS SCULPTED BENTO FILE ACTION SHEET (2-WAY ELASTIC) */}
      {actionMounted && renderedActionTarget && (
        <div
          onClick={() => setActionTarget(null)}
          style={{
            paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
            paddingLeft: 'max(14px, env(safe-area-inset-left))',
            paddingRight: 'max(14px, env(safe-area-inset-right))',
            opacity: actionVisible ? 1 : 0,
            transition: 'opacity 0.24s ease'
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center pt-3"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: `radial-gradient(280px circle at 14% 0%, color-mix(in srgb, ${renderedActionTarget.langTint} 20%, transparent), transparent 72%), radial-gradient(220px circle at 92% 100%, color-mix(in srgb, var(--accent-primary) 10%, transparent), transparent 70%), color-mix(in srgb, var(--bg-panel) 95%, transparent)`,
              backdropFilter: 'blur(36px) saturate(195%)',
              WebkitBackdropFilter: 'blur(36px) saturate(195%)',
              color: 'var(--text-primary)',
              boxShadow:
                '0 32px 80px -18px rgba(0, 0, 0, 0.62), 0 0 0 1px color-mix(in srgb, var(--text-primary) 8%, transparent)',
              opacity: actionVisible ? 1 : 0,
              filter: actionVisible ? 'blur(0px)' : 'blur(8px)',
              transform: actionVisible
                ? 'translate3d(0, 0, 0) scale(1)'
                : 'translate3d(0, 18px, 0) scale(0.92)',
              transition: actionVisible
                ? 'transform 0.4s cubic-bezier(0.32, 1.16, 0.38, 1), opacity 0.24s ease, filter 0.28s ease'
                : 'transform 0.24s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.18s ease, filter 0.2s ease',
              willChange: 'transform, opacity, filter'
            }}
            className="liquid-glass-surface w-full max-w-[360px] rounded-[28px] p-4 space-y-3 overflow-hidden"
          >
            {/* Mobile Sheet Handle */}
            <div className="sm:hidden -mt-1 pb-0.5 flex justify-center">
              <span
                className="w-10 h-1 rounded-full opacity-25"
                style={{ backgroundColor: 'var(--text-secondary)' }}
              />
            </div>

            {/* Borderless File Identity Header */}
            <div className="flex items-center justify-between gap-3 px-0.5">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  style={{
                    background: `radial-gradient(48px circle at 30% 25%, color-mix(in srgb, ${renderedActionTarget.langTint} 26%, transparent), transparent 75%), var(--bg-panel-alt)`,
                    boxShadow: '0 10px 24px -12px rgba(0, 0, 0, 0.5)'
                  }}
                  className="w-12 h-12 rounded-[16px] flex items-center justify-center shrink-0"
                >
                  {renderedActionTarget.isFolder ? (
                    <BlueFolderIcon size="w-6 h-5" />
                  ) : (
                    <FileTypeIcon fileName={renderedActionTarget.name} size={24} />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[15px] font-bold tracking-[-0.015em] truncate">
                      {renderedActionTarget.name}
                    </span>
                    {renderedActionTarget.isPinned && (
                      <Pin size={11} className="text-amber-400 fill-amber-400/75 shrink-0" />
                    )}
                  </div>
                  <div
                    className="flex items-center gap-1.5 mt-1 text-[11px] flex-wrap"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    <span
                      style={{
                        backgroundColor: `color-mix(in srgb, ${renderedActionTarget.langTint} 16%, var(--bg-panel-alt))`,
                        color: renderedActionTarget.langTint
                      }}
                      className="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider shrink-0"
                    >
                      {renderedActionTarget.isFolder
                        ? `${renderedActionTarget.fileCount} ${pick('tệp', 'files')}`
                        : renderedActionTarget.langBadge}
                    </span>
                    <span className="opacity-75 truncate">
                      {renderedActionTarget.timeLabel} · {renderedActionTarget.sizeLabel}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActionTarget(null)}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all shrink-0"
                aria-label={pick('Đóng', 'Close')}
              >
                <X size={14} />
              </button>
            </div>

            {/* Subtle Code Snippet Peek (when file has content) */}
            {!renderedActionTarget.isFolder && renderedActionTarget.previewSummary && (
              <div
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel-alt))',
                  color: 'var(--text-secondary)'
                }}
                className="px-3 py-2 rounded-[14px] font-mono text-[11px] truncate opacity-80"
              >
                {renderedActionTarget.previewSummary}
              </div>
            )}

            {/* Primary Hero CTA Pill */}
            <button
              type="button"
              onClick={() => {
                const t = renderedActionTarget;
                setActionTarget(null);
                if (t.entryFile) onOpenFile(t.entryFile);
                else onOpenProjects();
              }}
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: '#FFFFFF',
                boxShadow: '0 12px 28px -10px var(--accent-glow)'
              }}
              className="arena-sheen-card group w-full h-11 px-4 rounded-[16px] text-[13.5px] font-bold flex items-center justify-between gap-2 hover:brightness-110 active:scale-[0.98] transition-all overflow-hidden"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <ExternalLink size={15.5} className="shrink-0" />
                <span className="truncate">
                  {pick('Mở trong trình soạn thảo', 'Open in Editor')}
                </span>
              </span>
              <ArrowUpRight
                size={15.5}
                className="shrink-0 opacity-85 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform"
              />
            </button>

            {/* 3-Tile Sculpted Bento Quick Actions */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  const t = renderedActionTarget;
                  setActionTarget(null);
                  onTogglePin(t.path);
                }}
                style={{
                  background: renderedActionTarget.isPinned
                    ? 'radial-gradient(90px circle at 50% 0%, rgba(245, 158, 11, 0.22), transparent 75%), var(--bg-panel-alt)'
                    : 'var(--bg-panel-alt)'
                }}
                className="group rounded-[18px] px-2 py-3 flex flex-col items-center justify-center gap-2 hover:-translate-y-0.5 hover:brightness-110 active:scale-95 transition-all"
              >
                <span
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.14)',
                    color: '#F59E0B'
                  }}
                  className="w-9 h-9 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform"
                >
                  {renderedActionTarget.isPinned ? <PinOff size={16} /> : <Pin size={16} />}
                </span>
                <span className="text-[11.5px] font-semibold truncate max-w-full">
                  {renderedActionTarget.isPinned ? pick('Bỏ ghim', 'Unpin') : pick('Ghim lên', 'Pin')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const t = renderedActionTarget;
                  setActionTarget(null);
                  setRenameTarget(t);
                  setRenameValue(t.name);
                }}
                style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                className="group rounded-[18px] px-2 py-3 flex flex-col items-center justify-center gap-2 hover:-translate-y-0.5 hover:brightness-110 active:scale-95 transition-all"
              >
                <span
                  style={{
                    backgroundColor: 'rgba(139, 92, 246, 0.15)',
                    color: '#A78BFA'
                  }}
                  className="w-9 h-9 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform"
                >
                  <Pencil size={15.5} />
                </span>
                <span className="text-[11.5px] font-semibold truncate max-w-full">
                  {pick('Đổi tên', 'Rename')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const t = renderedActionTarget;
                  setActionTarget(null);
                  onExportProjectZip(t.path, t.isFolder);
                }}
                style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                className="group rounded-[18px] px-2 py-3 flex flex-col items-center justify-center gap-2 hover:-translate-y-0.5 hover:brightness-110 active:scale-95 transition-all"
              >
                <span
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                    color: '#34D399'
                  }}
                  className="w-9 h-9 rounded-xl flex items-center justify-center group-hover:scale-110 transition-transform"
                >
                  <FileArchive size={16} />
                </span>
                <span className="text-[11.5px] font-semibold truncate max-w-full">
                  {pick('Xuất .ZIP', 'Export ZIP')}
                </span>
              </button>
            </div>

            {/* Borderless Separated Danger Pill */}
            <button
              type="button"
              onClick={() => {
                const t = renderedActionTarget;
                setActionTarget(null);
                onDeleteEntry(t.path);
              }}
              style={{
                backgroundColor: 'rgba(244, 63, 94, 0.11)',
                color: '#FB7185'
              }}
              className="w-full h-10 px-3.5 rounded-[16px] text-[13px] font-semibold flex items-center justify-center gap-2 hover:bg-rose-500/20 active:scale-[0.98] transition-all"
            >
              <Trash2 size={14.5} />
              <span>
                {renderedActionTarget.isFolder
                  ? pick('Xóa dự án này', 'Delete project')
                  : pick('Xóa tệp này', 'Delete file')}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* BORDERLESS SEQUOIA LIQUID-GLASS CREATE NEW PROJECT MODAL */}
      {createModalMounted && (
        <div
          onClick={() => setCreateModalOpen(false)}
          style={{
            opacity: createModalVisible ? 1 : 0,
            transition: 'opacity 0.24s ease'
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center p-2.5 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitCreateProject}
            style={{
              background:
                'radial-gradient(280px circle at 14% 0%, color-mix(in srgb, var(--accent-primary) 18%, transparent), transparent 72%), radial-gradient(220px circle at 92% 96%, color-mix(in srgb, var(--accent-secondary) 11%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
              backdropFilter: 'blur(36px) saturate(195%)',
              WebkitBackdropFilter: 'blur(36px) saturate(195%)',
              color: 'var(--text-primary)',
              boxShadow: '0 34px 86px -18px rgba(0, 0, 0, 0.72), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
              opacity: createModalVisible ? 1 : 0,
              transform: createModalVisible
                ? 'scale(1) translate3d(0, 0, 0)'
                : 'scale(0.92) translate3d(0, 14px, 0)',
              filter: createModalVisible ? 'blur(0px)' : 'blur(6px)',
              transition: createModalVisible
                ? 'transform 0.38s cubic-bezier(0.32, 1.14, 0.38, 1), opacity 0.22s ease, filter 0.24s ease'
                : 'transform 0.24s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.18s ease, filter 0.18s ease'
            }}
            className="liquid-glass-surface w-full max-w-[420px] max-h-[88vh] overflow-y-auto no-scrollbar rounded-[28px] p-5 space-y-4"
          >
            <div className="sm:hidden flex justify-center -mt-2 mb-0.5">
              <span
                className="w-10 h-1 rounded-full opacity-30"
                style={{ backgroundColor: 'var(--text-secondary)' }}
              />
            </div>

            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  style={{
                    background:
                      'radial-gradient(28px circle at 30% 25%, color-mix(in srgb, var(--accent-primary) 34%, transparent), transparent 72%), var(--bg-panel-alt)',
                    color: 'var(--accent-primary)'
                  }}
                  className="w-9 h-9 rounded-[13px] flex items-center justify-center shrink-0"
                >
                  <FolderPlus size={16.5} />
                </span>
                <h3 className="text-[16px] font-bold tracking-tight truncate">
                  {pick('Tạo dự án mới', 'New Project')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all shrink-0"
              >
                <X size={14} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                className="px-1 text-[11px] font-semibold block opacity-75"
                style={{ color: 'var(--text-secondary)' }}
              >
                {pick('Tên dự án', 'Project Name')}
              </label>
              <input
                type="text"
                autoFocus
                value={newProjectName}
                onChange={(e) => setNewProjectName(e.target.value)}
                placeholder={pick('VD: WebPortfolio, BaiTapDSA...', 'e.g. WebPortfolio, Algorithms...')}
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  color: 'var(--text-primary)'
                }}
                className="w-full h-11 px-4 rounded-full text-[13.5px] font-medium outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40 transition-shadow placeholder:opacity-50"
              />
            </div>

            <div className="space-y-2">
              <label
                className="px-1 text-[11px] font-semibold block opacity-75"
                style={{ color: 'var(--text-secondary)' }}
              >
                {pick('Mẫu khởi tạo', 'Starter Template')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      id: 'web',
                      title: 'Web Live',
                      tint: '#F97316',
                      icon: <HtmlBadge size="w-4 h-4" />
                    },
                    {
                      id: 'react-ts',
                      title: 'React + TS',
                      tint: '#38BDF8',
                      icon: <ReactTsBadge size="w-4 h-4" />
                    },
                    {
                      id: 'cpp',
                      title: pick('C++ Thuật toán', 'C++ Algorithms'),
                      tint: '#3B82F6',
                      icon: <CppBadge size="w-4 h-4" />
                    },
                    {
                      id: 'java',
                      title: 'Java OOP',
                      tint: '#EA580C',
                      icon: <JavaBadge size="w-4 h-4" />
                    },
                    {
                      id: 'csharp',
                      title: 'C# .NET',
                      tint: '#8B5CF6',
                      icon: <CsharpBadge size="w-4 h-4" />
                    },
                    {
                      id: 'sql',
                      title: 'SQL (SQLite)',
                      tint: '#06B6D4',
                      icon: <SqlBadge size="w-4 h-4" />
                    },
                    {
                      id: 'cpp-oop',
                      title: 'C++ OOP',
                      tint: '#818CF8',
                      icon: <CppBadge size="w-4 h-4" />
                    },
                    {
                      id: 'python',
                      title: 'Python 3',
                      tint: '#10B981',
                      icon: <PythonBadge size="w-4 h-4" />
                    },
                    {
                      id: 'javascript',
                      title: 'JavaScript',
                      tint: '#EAB308',
                      icon: <JsBadge size="w-4 h-4" />
                    }
                  ] as Array<{
                    id: NewProjectTemplate;
                    title: string;
                    tint: string;
                    icon: React.ReactNode;
                  }>
                ).map((tpl, idx, arr) => {
                  const selected = newProjectTemplate === tpl.id;
                  const isLastOdd = idx === arr.length - 1 && arr.length % 2 === 1;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setNewProjectTemplate(tpl.id)}
                      style={{
                        background: selected
                          ? `radial-gradient(150px circle at 14% 50%, color-mix(in srgb, ${tpl.tint} 26%, transparent), transparent 72%), color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))`
                          : `radial-gradient(120px circle at 14% 50%, color-mix(in srgb, ${tpl.tint} 10%, transparent), transparent 72%), var(--bg-panel-alt)`,
                        boxShadow: selected
                          ? `0 10px 24px -12px color-mix(in srgb, ${tpl.tint} 55%, transparent)`
                          : undefined
                      }}
                      className={`${
                        isLastOdd ? 'col-span-2' : ''
                      } group px-3 py-2.5 rounded-[16px] text-left flex items-center justify-between gap-2.5 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.98] transition-all`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{
                            backgroundColor: `color-mix(in srgb, ${tpl.tint} 16%, var(--bg-panel))`
                          }}
                          className="w-8 h-8 rounded-[11px] flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform"
                        >
                          {tpl.icon}
                        </span>
                        <span
                          className={`text-[12.5px] truncate ${selected ? 'font-bold' : 'font-semibold'}`}
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {tpl.title}
                        </span>
                      </div>

                      {selected && (
                        <span
                          style={{
                            backgroundColor: 'var(--accent-primary)',
                            boxShadow: '0 4px 10px -3px var(--accent-glow)'
                          }}
                          className="w-4 h-4 rounded-full text-white flex items-center justify-center shrink-0"
                        >
                          <Check size={9.5} strokeWidth={3} />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={creating}
              style={{
                background:
                  'linear-gradient(135deg, var(--accent-primary) 0%, color-mix(in srgb, var(--accent-secondary) 80%, var(--accent-primary)) 100%)',
                boxShadow: '0 12px 28px -10px var(--accent-glow)'
              }}
              className="arena-sheen-card w-full h-11 rounded-full text-white text-[13.5px] font-bold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-60 overflow-hidden"
            >
              <span>
                {creating ? pick('Đang khởi tạo...', 'Creating...') : pick('Tạo & Mở ngay', 'Create & Open')}
              </span>
              {!creating && <ArrowUpRight size={15} />}
            </button>
          </form>
        </div>
      )}

      {/* BORDERLESS RENAME MODAL (2-WAY ELASTIC) */}
      {renameMounted && renderedRenameTarget && (
        <div
          onClick={() => setRenameTarget(null)}
          style={{
            opacity: renameVisible ? 1 : 0,
            transition: 'opacity 0.24s ease'
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-end sm:items-center justify-center p-2 sm:p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSubmitRename}
            style={{
              background:
                'radial-gradient(240px circle at 15% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
              backdropFilter: 'blur(36px) saturate(195%)',
              WebkitBackdropFilter: 'blur(36px) saturate(195%)',
              color: 'var(--text-primary)',
              boxShadow:
                '0 32px 80px -18px rgba(0, 0, 0, 0.62), 0 0 0 1px color-mix(in srgb, var(--text-primary) 8%, transparent)',
              opacity: renameVisible ? 1 : 0,
              filter: renameVisible ? 'blur(0px)' : 'blur(8px)',
              transform: renameVisible
                ? 'translate3d(0, 0, 0) scale(1)'
                : 'translate3d(0, 16px, 0) scale(0.92)',
              transition: renameVisible
                ? 'transform 0.4s cubic-bezier(0.32, 1.16, 0.38, 1), opacity 0.24s ease, filter 0.28s ease'
                : 'transform 0.24s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.18s ease, filter 0.2s ease',
              willChange: 'transform, opacity, filter'
            }}
            className="liquid-glass-surface w-full max-w-sm rounded-[26px] p-5 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  style={{
                    backgroundColor: 'rgba(139, 92, 246, 0.15)',
                    color: '#A78BFA'
                  }}
                  className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                >
                  <Pencil size={14.5} />
                </span>
                <h3 className="text-[15.5px] font-bold tracking-tight truncate">
                  {renderedRenameTarget.isFolder ? pick('Đổi tên dự án', 'Rename project') : pick('Đổi tên tệp', 'Rename file')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] active:scale-90 transition-all shrink-0"
              >
                <X size={14} />
              </button>
            </div>

            <input
              type="text"
              autoFocus
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              style={{
                backgroundColor: 'var(--bg-panel-alt)',
                color: 'var(--text-primary)'
              }}
              className="w-full h-11 px-4 rounded-[16px] text-[13.5px] font-mono outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/45 transition-shadow"
            />

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                className="flex-1 h-10 rounded-[14px] text-[13px] font-semibold hover:text-[var(--text-primary)] active:scale-95 transition-all"
              >
                {pick('Hủy', 'Cancel')}
              </button>
              <button
                type="submit"
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  boxShadow: '0 10px 24px -10px var(--accent-glow)'
                }}
                className="arena-sheen-card flex-1 h-10 rounded-[14px] text-white text-[13px] font-bold hover:brightness-110 active:scale-95 transition-all overflow-hidden"
              >
                {pick('Lưu tên mới', 'Save Name')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
