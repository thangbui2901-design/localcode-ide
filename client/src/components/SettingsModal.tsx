import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Palette,
  Cpu,
  Code2,
  Database,
  Download,
  Upload,
  Check,
  Volume2,
  VolumeX,
  Minus,
  Plus,
  ImagePlus,
  FolderSync,
  RefreshCw,
  WifiOff,
  Sparkles,
  KeyRound,
  Eye,
  EyeOff,
  ExternalLink,
  GraduationCap,
  Zap,
  Brain,
  Globe,
  Braces,
  Cloud,
  CloudUpload,
  CloudDownload,
  Fingerprint,
  Search,
  Trophy,
  SlidersHorizontal
} from 'lucide-react';
import { CompilerSettings, CppCompilerEngine, EditorSettings, ExecutionMode } from '../types/ide';
import {
  AI_PROVIDERS,
  AiSettings,
  AiThinkingLevel,
  getProviderPreset,
  resolveActiveProvider,
  resolveEffectiveApiKey,
  resolveEffectiveModelId
} from '../services/geminiAi';
import { GitHubSettings } from '../services/githubSync';
import { GitHubLogo } from './GitHubLogo';
import { GoogleDriveLogo } from './GoogleDriveLogo';
import { IDB_HD_WALLPAPER_REF } from '../utils/wallpaperVault';
import {
  CloudSyncMeta,
  loadCloudSyncMeta,
  pullCloudSettings,
  pushCloudSettings
} from '../services/cloudSettingsSync';
import {
  playSoftKeyClick,
  KeySoundProfile,
  getSavedSoundProfile,
  getSavedSoundVolume
} from '../services/typingSound';
import {
  isOfflineSqlReactPackReady,
  preloadOfflineSqlAndReactPack
} from '../services/sqlRunner';
import {
  ACCENT_PRESETS,
  WALLPAPER_PRESETS,
  VisualPreferences,
  compressWallpaperFile
} from '../utils/visualPrefs';
import {
  hapticLight,
  isIosFilesAutoMirrorEnabled,
  isNativeIosFilesSyncAvailable,
  setIosFilesAutoMirrorEnabled
} from '../utils/iosNative';
import {
  authenticateNativeBiometric,
  getNativeBiometricStatus,
  isBiometricAppLockEnabled,
  isBiometricSecretsLockEnabled,
  isNativeIpadBridgeAvailable,
  setBiometricAppLockEnabled,
  setBiometricSecretsLockEnabled,
  type NativeBiometricStatus,
  type NativeLinkedFolderInfo
} from '../utils/nativeIpadBridge';
import { UI_THEMES, UiThemeId } from '../utils/themes';
import { UiLanguage, useI18n } from '../utils/i18n';
import { CustomSelect } from './CustomSelect';
import { SnippetsSettingsSection } from './SnippetsSettingsSection';

export type { UiThemeId };
export type UiDensity = 'bento' | 'compact' | 'vscode';

type SettingsTab = 'general' | 'appearance' | 'editor' | 'snippets' | 'compiler' | 'ai' | 'data';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  mode: ExecutionMode;
  onChangeMode: (mode: ExecutionMode) => void;
  editorSettings: EditorSettings;
  onUpdateEditor: React.Dispatch<React.SetStateAction<EditorSettings>>;
  compilerSettings: CompilerSettings;
  onUpdateCompiler: (next: CompilerSettings) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  uiTheme?: UiThemeId;
  onChangeUiTheme?: (theme: UiThemeId) => void;
  uiDensity?: UiDensity;
  onChangeUiDensity?: (density: UiDensity) => void;
  typingSound?: boolean;
  onChangeTypingSound?: (enabled: boolean) => void;
  hapticsEnabled?: boolean;
  onChangeHapticsEnabled?: (enabled: boolean) => void;
  onSyncDeviceFiles?: () => void;
  isSyncingFiles?: boolean;
  linkedIosFolder?: NativeLinkedFolderInfo;
  onPickIosFolder?: () => void;
  onPushIosFolder?: () => void;
  onPullIosFolder?: () => void;
  onUnlinkIosFolder?: () => void;
  spotlightIndexedCount?: number;
  onReindexSpotlight?: () => void;
  onPreloadOfflineCpp?: () => void;
  offlineCppState?: 'idle' | 'loading' | 'ready';
  offlineCppPercent?: number;
  visualPrefs?: VisualPreferences;
  onUpdateVisualPrefs?: (patch: Partial<VisualPreferences>) => void;
  aiSettings?: AiSettings;
  onUpdateAiSettings?: (patch: Partial<AiSettings>) => void;
  githubSettings?: GitHubSettings;
  onOpenGitHubPanel?: () => void;
  onOpenGoogleDrive?: (tab?: 'backup' | 'files' | 'pdfs' | 'wallpapers') => void;
  hdWallpaperUrl?: string | null;
  onInsertSnippet?: (code: string) => void;
}

const HAIRLINE_COLOR = 'color-mix(in srgb, var(--text-primary) 6%, transparent)';

/** Nhóm thẻ cài đặt tinh gọn theo phong cách macOS Sequoia / Apple Settings (0% viền cứng) */
const SettingsGroup: React.FC<{
  title?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, action, children }) => (
  <section className="space-y-2">
    {(title || action) && (
      <div className="px-1 flex items-center justify-between gap-2 flex-wrap">
        {title && (
          <h4
            className="text-[11.5px] font-semibold tracking-tight"
            style={{ color: 'var(--text-secondary)' }}
          >
            {title}
          </h4>
        )}
        {action}
      </div>
    )}
    <div
      style={{ backgroundColor: 'var(--bg-panel)' }}
      className="rounded-2xl overflow-hidden"
    >
      {children}
    </div>
  </section>
);

const RowDivider: React.FC = () => (
  <div className="mx-4 h-px" style={{ backgroundColor: HAIRLINE_COLOR }} />
);

interface IOSSwitchRowProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

const IOSSwitchRow: React.FC<IOSSwitchRowProps> = ({ label, description, checked, onChange }) => (
  <button
    type="button"
    title={description}
    onClick={() => onChange(!checked)}
    className="w-full min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[var(--bg-panel-alt)]/65 transition-colors"
  >
    <span className="text-[13px] font-medium truncate min-w-0" style={{ color: 'var(--text-primary)' }}>
      {label}
    </span>

    <span
      style={{
        backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-elevated)'
      }}
      className="w-[42px] h-[24px] rounded-full p-[3px] flex items-center transition-colors duration-200 shrink-0"
    >
      <span
        style={{ transition: 'transform 0.28s var(--ease-ios-bounce)' }}
        className={`w-[18px] h-[18px] rounded-full bg-white shadow-sm ${
          checked ? 'translate-x-[18px]' : 'translate-x-0'
        }`}
      />
    </span>
  </button>
);

function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange
}: {
  options: Array<{ id: T; label: string; icon?: React.ReactNode }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="ios-segment-track p-[3px] rounded-[11px] inline-flex items-center gap-0.5 shrink-0">
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={String(opt.id)}
            type="button"
            onClick={() => onChange(opt.id)}
            style={active ? undefined : { color: 'var(--text-secondary)' }}
            className={`h-[26px] px-2.5 rounded-[8px] text-[11px] flex items-center gap-1 transition-all ${
              active
                ? 'ios-segment-active font-semibold'
                : 'font-medium hover:text-[var(--text-primary)]'
            }`}
          >
            {opt.icon}
            <span>{opt.label}</span>
          </button>
        );
      })}
    </div>
  );
}

const AppleSlider: React.FC<{
  min: number;
  max: number;
  step?: number;
  value: number;
  onChange: (val: number) => void;
  onCommit?: () => void;
}> = ({ min, max, step = 1, value, onChange, onCommit }) => {
  const pct = Math.min(100, Math.max(0, ((value - min) / Math.max(1, max - min)) * 100));
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      onMouseUp={onCommit}
      onTouchEnd={onCommit}
      style={{
        background: `linear-gradient(to right, var(--accent-primary) 0%, var(--accent-primary) ${pct}%, var(--bg-elevated) ${pct}%, var(--bg-elevated) 100%)`
      }}
      className="ios-slider flex-1 w-full"
    />
  );
};

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  onClose,
  mode,
  onChangeMode,
  editorSettings,
  onUpdateEditor,
  compilerSettings,
  onUpdateCompiler,
  onExportBackup,
  onImportBackup,
  uiTheme = 'midnight-indigo',
  onChangeUiTheme,
  uiDensity = 'bento',
  onChangeUiDensity,
  typingSound = true,
  onChangeTypingSound,
  hapticsEnabled = true,
  onChangeHapticsEnabled,
  onSyncDeviceFiles,
  isSyncingFiles = false,
  linkedIosFolder,
  onPickIosFolder,
  onPushIosFolder,
  onPullIosFolder,
  onUnlinkIosFolder,
  spotlightIndexedCount = 0,
  onReindexSpotlight,
  onPreloadOfflineCpp,
  offlineCppState = 'idle',
  offlineCppPercent = 0,
  visualPrefs,
  onUpdateVisualPrefs,
  aiSettings,
  onUpdateAiSettings,
  githubSettings,
  onOpenGitHubPanel,
  onOpenGoogleDrive,
  hdWallpaperUrl,
  onInsertSnippet
}) => {
  const { lang, setLang, pick } = useI18n();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const wallpaperInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [showAiApiKey, setShowAiApiKey] = useState(false);
  const [soundProfile, setSoundProfile] = useState<KeySoundProfile>(() => getSavedSoundProfile());
  const [soundVolume, setSoundVolume] = useState<number>(() => getSavedSoundVolume());
  const [iosAutoMirror, setIosAutoMirror] = useState<boolean>(() => isIosFilesAutoMirrorEnabled());
  const [biometricStatus, setBiometricStatus] = useState<NativeBiometricStatus | null>(null);
  const [biometricAppLock, setBiometricAppLock] = useState<boolean>(() => isBiometricAppLockEnabled());
  const [biometricSecretsLock, setBiometricSecretsLock] = useState<boolean>(() =>
    isBiometricSecretsLockEnabled()
  );
  const [biometricNotice, setBiometricNotice] = useState<string | null>(null);
  const [cloudMeta, setCloudMeta] = useState<CloudSyncMeta | null>(() => loadCloudSyncMeta());
  const [cloudBusy, setCloudBusy] = useState<'idle' | 'push' | 'pull'>('idle');
  const [cloudNotice, setCloudNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [themeFilter, setThemeFilter] = useState<'all' | 'dark' | 'light'>('all');
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const dragStartRef = useRef<{ y: number; time: number } | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const requestAnimatedClose = () => {
    if (closing) return;
    setClosing(true);
    setIsDragging(false);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onClose();
    }, 240);
  };

  useEffect(() => {
    if (!open) {
      setEntered(false);
      setClosing(false);
      setDragY(0);
      setIsDragging(false);
      return;
    }
    if (isNativeIpadBridgeAvailable()) {
      void getNativeBiometricStatus().then((status) => setBiometricStatus(status));
      setBiometricAppLock(isBiometricAppLockEnabled());
      setBiometricSecretsLock(isBiometricSecretsLockEnabled());
    }
    setClosing(false);
    setDragY(0);
    setIsDragging(false);
    const raf = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => setEntered(true));
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        requestAnimatedClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKeyDown);
      if (closeTimerRef.current) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [open]);

  if (!open) return null;

  const handleSheetPointerDown = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragStartRef.current = { y: e.clientY, time: performance.now() };
    setIsDragging(true);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };

  const handleSheetPointerMove = (e: React.PointerEvent) => {
    if (!dragStartRef.current) return;
    const rawDelta = e.clientY - dragStartRef.current.y;
    const nextY = rawDelta < 0 ? Math.round(rawDelta * 0.16) : rawDelta;
    setDragY(nextY);
  };

  const handleSheetPointerUp = (e: React.PointerEvent) => {
    const start = dragStartRef.current;
    if (!start) return;
    const rawDelta = e.clientY - start.y;
    const elapsed = Math.max(16, performance.now() - start.time);
    const velocity = rawDelta / elapsed;
    dragStartRef.current = null;
    setIsDragging(false);

    if (rawDelta > 95 || (rawDelta > 35 && velocity > 0.55)) {
      requestAnimatedClose();
    } else {
      setDragY(0);
    }
  };

  const handleUploadWallpaper = async (file: File) => {
    if (!onUpdateVisualPrefs) return;
    try {
      const dataUrl = await compressWallpaperFile(file);
      onUpdateVisualPrefs({
        wallpaperPreset: 'custom',
        customWallpaper: dataUrl
      });
    } catch {
      // Bỏ qua nếu không đọc được ảnh
    }
  };

  const handleSelectProfile = (p: KeySoundProfile) => {
    setSoundProfile(p);
    localStorage.setItem('codeide_sound_profile', p);
    playSoftKeyClick('normal', p, soundVolume);
  };

  const handleChangeVolume = (nextVol: number, preview = false) => {
    const clamped = Math.min(1, Math.max(0, nextVol));
    setSoundVolume(clamped);
    localStorage.setItem('codeide_sound_volume', String(clamped));
    if (preview && clamped > 0) {
      playSoftKeyClick('normal', soundProfile, clamped);
    }
  };

  const [offlinePackState, setOfflinePackState] = useState<'idle' | 'loading' | 'ready'>(() =>
    isOfflineSqlReactPackReady() ? 'ready' : 'idle'
  );
  const [offlinePackPercent, setOfflinePackPercent] = useState<number>(() =>
    isOfflineSqlReactPackReady() ? 100 : 0
  );
  const [offlinePackNote, setOfflinePackNote] = useState<string>('');

  const handlePreloadSqlReactPack = async () => {
    if (offlinePackState === 'loading') return;
    setOfflinePackState('loading');
    setOfflinePackPercent(10);
    setOfflinePackNote('');
    const res = await preloadOfflineSqlAndReactPack((pct, label) => {
      setOfflinePackPercent(pct);
      setOfflinePackNote(label);
    });
    if (res.ok) {
      setOfflinePackState('ready');
      setOfflinePackPercent(100);
      setOfflinePackNote(res.details);
    } else {
      setOfflinePackState('idle');
      setOfflinePackPercent(0);
      setOfflinePackNote(res.details);
    }
  };

  const volumePercent = Math.round(soundVolume * 100);
  const isApplePlatform =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);

  const soundProfiles: Array<{ id: KeySoundProfile; label: string }> = [
    { id: 'waterdrop', label: pick('Giọt nước', 'Waterdrop') },
    { id: 'creamy', label: 'Creamy' },
    { id: 'typewriter', label: 'Marimba' }
  ];

  const navItems: Array<{
    id: SettingsTab;
    label: string;
    subtitle: string;
    mobileLabel: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'general',
      label: pick('Chung', 'General'),
      subtitle: pick('Ngôn ngữ, chế độ DSA, hiệu năng & cảm giác phản hồi', 'Language, DSA mode, performance & feedback'),
      mobileLabel: pick('Chung', 'General'),
      icon: <SlidersHorizontal size={15} />
    },
    {
      id: 'appearance',
      label: pick('Giao diện', 'Appearance'),
      subtitle: pick('Chủ đề màu sắc, màu nhấn, hình nền & trang trí lễ hội', 'Color themes, accent, wallpaper & seasonal'),
      mobileLabel: pick('Giao diện', 'Look'),
      icon: <Palette size={15} />
    },
    {
      id: 'editor',
      label: pick('Soạn thảo', 'Editor'),
      subtitle: pick('Phông chữ, bố cục editor và gợi ý mã nguồn', 'Font, layout & IntelliSense suggestions'),
      mobileLabel: pick('Soạn thảo', 'Editor'),
      icon: <Code2 size={15} />
    },
    {
      id: 'snippets',
      label: 'Snippets',
      subtitle: pick('Kho mẫu code C++, Python, Web & snippet cá nhân', 'C++, Python, Web templates & custom snippets'),
      mobileLabel: 'Snippets',
      icon: <Braces size={15} />
    },
    {
      id: 'compiler',
      label: pick('Biên dịch', 'Compiler'),
      subtitle: pick('Trình biên dịch C/C++, chuẩn ngôn ngữ & Offline WASM', 'C/C++ engine, language standards & Offline WASM'),
      mobileLabel: pick('Biên dịch', 'Build'),
      icon: <Cpu size={15} />
    },
    {
      id: 'ai',
      label: pick('Trợ lý AI', 'AI Assistant'),
      subtitle: pick('Kết nối Gemini API, chọn model & mức suy luận', 'Gemini API key, model & thinking level'),
      mobileLabel: 'AI',
      icon: <Sparkles size={15} />
    },
    {
      id: 'data',
      label: pick('Dữ liệu & Bảo mật', 'Data & Security'),
      subtitle: pick('GitHub Cloud, bảo mật iPadOS, sao lưu & thông tin ứng dụng', 'GitHub Cloud, iPadOS security, backups & app info'),
      mobileLabel: pick('Dữ liệu', 'Data'),
      icon: <Database size={15} />
    }
  ];

  const activeNav = navItems.find((n) => n.id === activeTab) || navItems[0];
  const activeNavIndex = Math.max(
    0,
    navItems.findIndex((n) => n.id === activeTab)
  );

  const backdropOpacity = closing
    ? 0
    : !entered
      ? 0
      : Math.max(0.18, 1 - Math.max(0, dragY) / 420);

  const sheetTransform = closing
    ? 'translate3d(0, 100%, 0)'
    : !entered
      ? 'translate3d(0, 32px, 0) scale(0.975)'
      : `translate3d(0, ${dragY}px, 0)`;

  return (
    <div
      onClick={requestAnimatedClose}
      style={{
        opacity: backdropOpacity,
        transition: isDragging ? 'none' : 'opacity 0.24s var(--ease-ios-out)'
      }}
      className="fixed inset-0 z-50 bg-black/52 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-5 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background:
            'radial-gradient(420px circle at 92% 0%, color-mix(in srgb, var(--accent-primary) 11%, transparent), transparent 68%), var(--bg-canvas)',
          color: 'var(--text-primary)',
          boxShadow: '0 34px 92px -20px rgba(0, 0, 0, 0.65)',
          transform: sheetTransform,
          opacity: !entered && !closing ? 0 : 1,
          transition: isDragging
            ? 'none'
            : closing
              ? 'transform 0.24s var(--ease-ios-spring), opacity 0.2s ease'
              : 'transform 0.34s var(--ease-ios-spring), opacity 0.22s var(--ease-ios-out)',
          willChange: isDragging || !entered || closing ? 'transform, opacity' : undefined
        }}
        className="w-full sm:max-w-[800px] h-[88vh] sm:h-[630px] max-h-[88vh] rounded-t-[28px] sm:rounded-[28px] flex flex-col overflow-hidden"
      >
        {/* ==================== MOBILE HEADER (< md) ==================== */}
        <div style={{ backgroundColor: 'var(--bg-panel)' }} className="md:hidden shrink-0">
          <div
            onPointerDown={handleSheetPointerDown}
            onPointerMove={handleSheetPointerMove}
            onPointerUp={handleSheetPointerUp}
            onPointerCancel={handleSheetPointerUp}
            className="touch-none cursor-grab active:cursor-grabbing"
            title={pick('Vuốt xuống để đóng', 'Swipe down to close')}
          >
            <div className="pt-2.5 pb-1 flex justify-center">
              <span
                className="w-9 h-1 rounded-full opacity-35"
                style={{ backgroundColor: 'var(--text-secondary)' }}
              />
            </div>

            <div className="h-11 px-5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src="/app-logo.png"
                  alt="Code With You"
                  className="w-6 h-6 rounded-lg object-contain shrink-0 pointer-events-none"
                />
                <h2 className="text-[15px] font-bold tracking-tight truncate">
                  {pick('Cài đặt', 'Settings')}
                </h2>
              </div>

              <button
                type="button"
                onClick={requestAnimatedClose}
                style={{ color: 'var(--accent-primary)' }}
                className="px-2 py-1 text-[13px] font-semibold active:opacity-60 transition-opacity shrink-0"
              >
                {pick('Xong', 'Done')}
              </button>
            </div>
          </div>

          <div className="px-3.5 pb-3">
            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="p-1 rounded-2xl flex items-center gap-1 overflow-x-auto no-scrollbar"
            >
              {navItems.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      boxShadow: active ? '0 2px 6px -2px rgba(0, 0, 0, 0.16)' : undefined
                    }}
                    className="py-1.5 px-2.5 min-w-[58px] shrink-0 rounded-xl text-[9.5px] font-semibold flex flex-col items-center justify-center gap-1 transition-all"
                  >
                    <span>{tab.icon}</span>
                    <span className="truncate max-w-full">{tab.mobileLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* ==================== BODY: BORDERLESS MACOS 2-COLUMN SPLIT ==================== */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* LEFT SIDEBAR RAIL (iPad & Desktop) — 100% KHÔNG VIỀN, TÔNG DỊU */}
          <aside
            style={{ backgroundColor: 'var(--bg-panel)' }}
            className="hidden md:flex w-[196px] shrink-0 flex-col p-3 gap-1"
          >
            <div className="px-2.5 pt-2 pb-4 flex items-center gap-2.5">
              <img
                src="/app-logo.png"
                alt="Code With You"
                className="w-6 h-6 rounded-lg object-contain shrink-0"
              />
              <h2 className="text-[14.5px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                {pick('Cài đặt', 'Settings')}
              </h2>
            </div>

            <nav className="relative space-y-0.5">
              {/* GPU-composited elastic sliding active pill */}
              <div
                aria-hidden="true"
                style={{
                  height: 36,
                  backgroundColor: 'var(--bg-panel-alt)',
                  boxShadow:
                    '0 6px 18px -10px rgba(0, 0, 0, 0.42), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 7%, transparent)',
                  transform: `translate3d(0, ${activeNavIndex * 38}px, 0)`,
                  transition: 'transform 0.34s cubic-bezier(0.32, 1.18, 0.38, 1)',
                  willChange: 'transform'
                }}
                className="pointer-events-none absolute inset-x-0 top-0 rounded-[11px] z-0"
              >
                <span
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    boxShadow: '0 0 10px color-mix(in srgb, var(--accent-primary) 60%, transparent)'
                  }}
                  className="absolute left-1 top-2 bottom-2 w-[3px] rounded-full"
                />
              </div>

              {navItems.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    style={{
                      color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                    }}
                    className={`relative z-10 w-full h-9 px-3 rounded-[11px] flex items-center gap-2.5 text-[12.5px] transition-colors text-left ${
                      active
                        ? 'font-semibold'
                        : 'font-medium hover:bg-[var(--bg-panel-alt)]/45 hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      style={{
                        color: active ? 'var(--accent-primary)' : 'var(--text-secondary)'
                      }}
                      className="shrink-0 flex items-center justify-center transition-colors"
                    >
                      {tab.icon}
                    </span>
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-auto pt-4 px-2.5 flex items-center justify-between text-[10.5px] opacity-65">
              <span style={{ color: 'var(--text-secondary)' }}>v3.0</span>
              <span style={{ color: 'var(--text-secondary)' }}>
                {pick('Tự động lưu', 'Auto-saved')}
              </span>
            </div>
          </aside>

          {/* RIGHT DETAIL CONTENT COLUMN */}
          <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
            {/* Clean Borderless Right Header */}
            <div className="hidden md:flex h-[54px] px-6 pt-4 pb-2 items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <h3
                  className="text-[16px] font-bold tracking-tight truncate"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeNav.label}
                </h3>
              </div>

              <button
                type="button"
                onClick={requestAnimatedClose}
                style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                className="w-8 h-8 rounded-full hover:brightness-110 hover:text-[var(--text-primary)] active:scale-90 flex items-center justify-center transition-all shrink-0"
                title={pick('Đóng Cài đặt (Esc)', 'Close Settings (Esc)')}
              >
                <X size={15} strokeWidth={2} />
              </button>
            </div>

            <div
              key={activeTab}
              style={{ paddingBottom: 'max(24px, env(safe-area-inset-bottom))' }}
              className="flex-1 min-w-0 overflow-y-auto no-scrollbar px-4 sm:px-6 pt-2 sm:pt-1 space-y-5 tab-content-enter"
            >
              {/* ==================== TAB 1: CHUNG (GENERAL) ==================== */}
              {activeTab === 'general' && (
                <>
                  {/* GROUP 1: NGÔN NGỮ & CHẾ ĐỘ HỌC TẬP */}
                  <SettingsGroup title={pick('Ngôn ngữ & Học tập', 'Language & Study')}>
                    {/* Language Switcher */}
                    <div className="min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))',
                            color: 'var(--accent-primary)'
                          }}
                          className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                        >
                          <Globe size={14} />
                        </span>
                        <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                          {pick('Ngôn ngữ hiển thị', 'Interface Language')}
                        </span>
                      </div>
                      <SegmentedControl<UiLanguage>
                        value={lang}
                        onChange={(next) => {
                          setLang(next);
                          hapticLight();
                        }}
                        options={[
                          { id: 'vi', label: 'Tiếng Việt' },
                          { id: 'en', label: 'English' }
                        ]}
                      />
                    </div>

                    {/* Master Switch: DSA Practice Mode (Home Arena + Streak + Stress/Viz/STL) */}
                    {visualPrefs && onUpdateVisualPrefs && (
                      <>
                        <RowDivider />
                        <button
                          type="button"
                          onClick={() => {
                            const next = visualPrefs.dsaMode === false;
                            onUpdateVisualPrefs({ dsaMode: next });
                            hapticLight();
                          }}
                          className="w-full min-h-[46px] px-4 py-2.5 flex items-center justify-between gap-4 text-left hover:bg-[var(--bg-panel-alt)]/65 transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              style={{
                                backgroundColor:
                                  visualPrefs.dsaMode !== false
                                    ? 'rgba(245, 158, 11, 0.16)'
                                    : 'var(--bg-panel-alt)',
                                color:
                                  visualPrefs.dsaMode !== false
                                    ? '#F59E0B'
                                    : 'var(--text-secondary)'
                              }}
                              className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0 transition-colors"
                            >
                              <Trophy size={14} />
                            </span>
                            <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                              {pick('Chế độ Phòng luyện DSA', 'DSA Practice Mode')}
                            </span>
                          </div>

                          <span
                            style={{
                              backgroundColor:
                                visualPrefs.dsaMode !== false
                                  ? 'var(--accent-primary)'
                                  : 'var(--bg-elevated)'
                            }}
                            className="w-[42px] h-[24px] rounded-full p-[3px] flex items-center transition-colors duration-200 shrink-0"
                          >
                            <span
                              style={{ transition: 'transform 0.28s var(--ease-ios-bounce)' }}
                              className={`w-[18px] h-[18px] rounded-full bg-white shadow-sm ${
                                visualPrefs.dsaMode !== false ? 'translate-x-[18px]' : 'translate-x-0'
                              }`}
                            />
                          </span>
                        </button>
                      </>
                    )}
                  </SettingsGroup>

                  {/* GROUP 2: HIỆU NĂNG & CẢM GIÁC PHẢN HỒI */}
                  <SettingsGroup title={pick('Hiệu năng & Cảm giác', 'Performance & Feedback')}>
                    {visualPrefs && onUpdateVisualPrefs && (
                      <>
                        <IOSSwitchRow
                          label={pick('Chế độ hiệu năng', 'Performance Mode')}
                          description={pick('Tắt kính mờ & giảm animation', 'Disable blur & animations')}
                          checked={Boolean(visualPrefs.performanceMode)}
                          onChange={(v) => onUpdateVisualPrefs({ performanceMode: v })}
                        />
                        <RowDivider />
                      </>
                    )}

                    <IOSSwitchRow
                      label={pick('Âm thanh gõ phím', 'Typing Sound Effects')}
                      checked={typingSound}
                      onChange={(v) => {
                        onChangeTypingSound?.(v);
                        if (v) playSoftKeyClick('normal', soundProfile, soundVolume);
                      }}
                    />

                    {typingSound && (
                      <div className="px-3.5 pb-3 pt-0.5">
                        <div
                          style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                          className="rounded-xl px-3.5 py-3 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-[12px] font-medium" style={{ color: 'var(--text-secondary)' }}>
                              {pick('Chất âm', 'Sound Profile')}
                            </span>
                            <SegmentedControl
                              value={soundProfile}
                              onChange={handleSelectProfile}
                              options={soundProfiles}
                            />
                          </div>

                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => handleChangeVolume(soundVolume > 0 ? 0 : 0.5, true)}
                              style={{ color: soundVolume === 0 ? 'var(--text-secondary)' : 'var(--accent-primary)' }}
                              className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 hover:bg-[var(--bg-elevated)] transition-colors"
                              title={soundVolume === 0 ? pick('Bật tiếng', 'Unmute') : pick('Tắt tiếng', 'Mute')}
                            >
                              {soundVolume === 0 ? <VolumeX size={14} /> : <Volume2 size={14} />}
                            </button>
                            <AppleSlider
                              min={0}
                              max={100}
                              step={5}
                              value={volumePercent}
                              onChange={(val) => handleChangeVolume(val / 100, false)}
                              onCommit={() => playSoftKeyClick('normal', soundProfile, soundVolume)}
                            />
                            <span
                              className="text-[11px] font-mono font-semibold w-8 text-right tabular-nums"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {volumePercent}%
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {onChangeHapticsEnabled && (
                      <>
                        <RowDivider />
                        <IOSSwitchRow
                          label={pick('Rung phản hồi Taptic', 'Taptic Haptic Feedback')}
                          description="iOS / iPadOS"
                          checked={hapticsEnabled}
                          onChange={(v) => {
                            onChangeHapticsEnabled(v);
                            if (v) hapticLight();
                          }}
                        />
                      </>
                    )}
                  </SettingsGroup>
                </>
              )}

              {/* ==================== TAB 2: GIAO DIỆN (APPEARANCE) ==================== */}
              {activeTab === 'appearance' && (
                <>
                  {/* Compact Apple Sequoia Theme Gallery */}
                  <SettingsGroup
                    title={pick('Chủ đề màu sắc', 'Color Themes')}
                    action={
                      <SegmentedControl
                        value={themeFilter}
                        onChange={setThemeFilter}
                        options={[
                          { id: 'all', label: pick('Tất cả', 'All') },
                          { id: 'dark', label: pick('Tối', 'Dark') },
                          { id: 'light', label: pick('Sáng', 'Light') }
                        ]}
                      />
                    }
                  >
                    <div className="p-3 grid grid-cols-3 sm:grid-cols-4 gap-2">
                      {UI_THEMES.filter(
                        (item) => themeFilter === 'all' || item.mode === themeFilter
                      ).map((item) => {
                        const isSelected = uiTheme === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => onChangeUiTheme?.(item.id)}
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              boxShadow: isSelected
                                ? `0 0 0 1.75px ${item.accentSwatch}`
                                : undefined
                            }}
                            className="group p-1.5 rounded-xl text-left hover:brightness-95 active:scale-[0.98] transition-all space-y-1.5"
                          >
                            <div
                              style={{ backgroundColor: item.canvasBg }}
                              className="h-[42px] rounded-lg p-1 flex gap-1 relative overflow-hidden"
                            >
                              <div
                                style={{ backgroundColor: item.bgSwatch }}
                                className="w-5 rounded-[5px] p-0.5 flex flex-col gap-0.5 shrink-0"
                              >
                                <span
                                  className="block h-0.5 w-full rounded-full opacity-65"
                                  style={{ backgroundColor: item.accentSwatch }}
                                />
                                <span
                                  className="block h-0.5 w-3/4 rounded-full opacity-25"
                                  style={{ backgroundColor: item.syntax.foreground }}
                                />
                              </div>

                              <div
                                style={{ backgroundColor: item.bgSwatch }}
                                className="flex-1 rounded-[5px] p-1 flex flex-col justify-center gap-1"
                              >
                                <div className="flex items-center gap-1">
                                  <span
                                    className="block h-1 w-4 rounded-full"
                                    style={{ backgroundColor: `#${item.syntax.keyword}` }}
                                  />
                                  <span
                                    className="block h-1 w-6 rounded-full"
                                    style={{ backgroundColor: `#${item.syntax.type}` }}
                                  />
                                </div>
                                <div className="flex items-center gap-1 pl-1.5">
                                  <span
                                    className="block h-1 w-7 rounded-full"
                                    style={{ backgroundColor: `#${item.syntax.string}` }}
                                  />
                                </div>
                              </div>

                              {isSelected && (
                                <span
                                  style={{ backgroundColor: item.accentSwatch }}
                                  className="absolute top-1 right-1 w-3.5 h-3.5 rounded-full flex items-center justify-center text-white"
                                >
                                  <Check size={8.5} strokeWidth={3} />
                                </span>
                              )}
                            </div>

                            <div className="px-0.5 flex items-center justify-between gap-1">
                              <span
                                className="text-[11px] font-medium truncate"
                                style={{
                                  color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)'
                                }}
                              >
                                {item.name}
                              </span>
                              <span
                                className="w-1.5 h-1.5 rounded-full shrink-0"
                                style={{ backgroundColor: item.accentSwatch }}
                              />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </SettingsGroup>

                  {/* Unified Color & Surface Group (Accent + Wallpaper + Glass) */}
                  {visualPrefs && onUpdateVisualPrefs && (
                    <SettingsGroup title={pick('Màu nhấn & Hình nền', 'Color & Wallpaper')}>
                      {/* Row 1: Calm macOS Accent Color Row */}
                      <div className="min-h-[48px] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                        <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                          {pick('Màu nhấn', 'Accent Color')}
                        </span>
                        <div className="flex items-center gap-2.5">
                          {ACCENT_PRESETS.map((ac) => {
                            const selected = visualPrefs.accentColor === ac.id;
                            return (
                              <button
                                key={ac.id}
                                type="button"
                                onClick={() => onUpdateVisualPrefs({ accentColor: ac.id })}
                                style={{
                                  background:
                                    ac.id === 'auto'
                                      ? 'conic-gradient(#3B82F6, #10B981, #8B5CF6, #EC4899, #F59E0B, #3B82F6)'
                                      : ac.primary,
                                  boxShadow: selected
                                    ? `0 0 0 2px var(--bg-panel), 0 0 0 3.75px ${ac.primary}`
                                    : undefined
                                }}
                                className="w-5 h-5 rounded-full flex items-center justify-center hover:scale-110 active:scale-95 transition-transform"
                                title={ac.id === 'auto' ? pick('Tự động theo Theme', 'Auto (Theme Accent)') : ac.label}
                              >
                                {selected && (
                                  <Check size={10.5} strokeWidth={3} className="text-white drop-shadow-sm" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <RowDivider />

                      {/* Row 2: Wallpaper & Glass */}
                      <div className="px-4 py-3 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                            {pick('Hình nền', 'Wallpaper')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {onOpenGoogleDrive && (
                              <button
                                type="button"
                                onClick={() => {
                                  requestAnimatedClose();
                                  window.setTimeout(() => onOpenGoogleDrive('wallpapers'), 160);
                                }}
                                style={{
                                  backgroundColor: 'var(--bg-panel-alt)',
                                  color: 'var(--text-primary)'
                                }}
                                className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-95 active:scale-95 transition-all"
                                title={pick('Chọn ảnh nền 4K không giới hạn từ Google Drive', 'Pick unlimited 4K wallpapers from Google Drive')}
                              >
                                <GoogleDriveLogo size={11.5} />
                                <span>{pick('Kho 4K Drive', 'Drive 4K')}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => wallpaperInputRef.current?.click()}
                              style={{
                                backgroundColor: 'var(--bg-panel-alt)',
                                color: 'var(--text-primary)'
                              }}
                              className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all"
                            >
                              <ImagePlus size={11.5} style={{ color: 'var(--accent-primary)' }} />
                              <span>{pick('Ảnh từ máy', 'Custom Image')}</span>
                            </button>
                          </div>
                          <input
                            ref={wallpaperInputRef}
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadWallpaper(f);
                              e.target.value = '';
                            }}
                          />
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {WALLPAPER_PRESETS.map((wp) => {
                            const active = visualPrefs.wallpaperPreset === wp.id;
                            const wpLabel = pick(wp.label, wp.labelEn);
                            return (
                              <button
                                key={wp.id}
                                type="button"
                                onClick={() => onUpdateVisualPrefs({ wallpaperPreset: wp.id })}
                                className="group flex flex-col items-center gap-1.5 active:scale-95 transition-transform"
                                title={wpLabel}
                              >
                                <div
                                  style={{
                                    backgroundColor: 'var(--bg-panel-alt)',
                                    boxShadow: active
                                      ? '0 0 0 2px var(--accent-primary)'
                                      : 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 8%, transparent)'
                                  }}
                                  className="w-full h-11 rounded-xl flex items-center justify-center relative overflow-hidden"
                                >
                                  {wp.imageUrl && (
                                    <img
                                      src={wp.imageUrl}
                                      alt={wpLabel}
                                      loading="lazy"
                                      className="absolute inset-0 w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                    />
                                  )}
                                  {wp.id === 'none' && !active && (
                                    <span
                                      className="text-[10.5px] font-medium"
                                      style={{ color: 'var(--text-secondary)' }}
                                    >
                                      {pick('Tắt', 'Off')}
                                    </span>
                                  )}
                                  {active && (
                                    <span
                                      style={{
                                        backgroundColor: 'var(--accent-primary)',
                                        boxShadow: '0 2px 8px rgba(0,0,0,0.35)'
                                      }}
                                      className="relative z-10 w-5 h-5 rounded-full text-white flex items-center justify-center"
                                    >
                                      <Check size={10.5} strokeWidth={3} />
                                    </span>
                                  )}
                                </div>
                                <span
                                  className="text-[10.5px] truncate max-w-full"
                                  style={{
                                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                                    fontWeight: active ? 600 : 400
                                  }}
                                >
                                  {wpLabel}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {visualPrefs.wallpaperPreset === 'custom' && visualPrefs.customWallpaper && (() => {
                          const isHdVault = visualPrefs.customWallpaper === IDB_HD_WALLPAPER_REF;
                          const previewSrc = isHdVault
                            ? hdWallpaperUrl || ''
                            : visualPrefs.customWallpaper;
                          return (
                            <div
                              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {previewSrc ? (
                                  <img
                                    src={previewSrc}
                                    alt="Custom wallpaper"
                                    className="w-7 h-7 rounded-lg object-cover shrink-0"
                                  />
                                ) : (
                                  <span
                                    style={{ backgroundColor: 'var(--bg-panel)' }}
                                    className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                                  >
                                    <GoogleDriveLogo size={14} />
                                  </span>
                                )}
                                <span className="truncate text-[12px] font-medium">
                                  {isHdVault
                                    ? pick('Ảnh nền 4K từ Google Drive', '4K Wallpaper from Google Drive')
                                    : pick('Ảnh nền cá nhân', 'Custom wallpaper')}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onUpdateVisualPrefs({ wallpaperPreset: 'none' })}
                                className="text-[11px] font-semibold text-rose-500 shrink-0 px-2 hover:opacity-80"
                              >
                                {pick('Gỡ', 'Remove')}
                              </button>
                            </div>
                          );
                        })()}

                        {visualPrefs.wallpaperPreset !== 'none' && !visualPrefs.performanceMode && (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                            <div className="space-y-1.5">
                              <div className="flex justify-between text-[11px]">
                                <span style={{ color: 'var(--text-secondary)' }}>
                                  {pick('Độ mờ kính', 'Glass Blur')}
                                </span>
                                <span className="font-mono font-semibold">{visualPrefs.glassBlur}px</span>
                              </div>
                              <AppleSlider
                                min={0}
                                max={28}
                                step={2}
                                value={visualPrefs.glassBlur}
                                onChange={(val) => onUpdateVisualPrefs({ glassBlur: val })}
                              />
                            </div>
                            <div className="space-y-1.5">
                              <div className="flex justify-between text-[11px]">
                                <span style={{ color: 'var(--text-secondary)' }}>
                                  {pick('Độ phủ nền', 'Surface Opacity')}
                                </span>
                                <span className="font-mono font-semibold">{visualPrefs.glassOpacity}%</span>
                              </div>
                              <AppleSlider
                                min={52}
                                max={96}
                                step={2}
                                value={visualPrefs.glassOpacity}
                                onChange={(val) => onUpdateVisualPrefs({ glassOpacity: val })}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </SettingsGroup>
                  )}

                  {/* GROUP 3: KHÔNG GIAN & LỄ HỘI */}
                  {((visualPrefs && onUpdateVisualPrefs) || onChangeUiDensity) && (
                    <SettingsGroup title={pick('Không gian & Lễ hội', 'Layout & Seasonal')}>
                      {onChangeUiDensity && (
                        <div className="min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-3">
                          <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                            {pick('Bố cục giao diện', 'Interface Density')}
                          </span>
                          <SegmentedControl
                            value={uiDensity}
                            onChange={onChangeUiDensity}
                            options={[
                              { id: 'bento', label: 'Bento' },
                              { id: 'compact', label: 'Compact' },
                              { id: 'vscode', label: 'VS Code' }
                            ]}
                          />
                        </div>
                      )}

                      {onChangeUiDensity && visualPrefs && onUpdateVisualPrefs && <RowDivider />}

                      {visualPrefs && onUpdateVisualPrefs && (
                        <div className="min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                          <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                            {pick('Trang trí lễ hội', 'Seasonal Theme')}
                          </span>
                          <SegmentedControl
                            value={visualPrefs.seasonalTheme || 'auto'}
                            onChange={(val) => onUpdateVisualPrefs({ seasonalTheme: val })}
                            options={[
                              { id: 'off', label: pick('Tắt', 'Off') },
                              { id: 'auto', label: pick('Tự động', 'Auto') },
                              { id: 'christmas', label: '🎄 Noel' },
                              { id: 'tet', label: '🧧 Tết' }
                            ]}
                          />
                        </div>
                      )}
                    </SettingsGroup>
                  )}

                  {/* GROUP 4: HIỆU ỨNG WOW (TỪNG MÓN BẬT/TẮT ĐỘC LẬP) */}
                  {visualPrefs && onUpdateVisualPrefs && (
                    <SettingsGroup title={pick('Hiệu ứng thị giác WOW (v3.0)', 'WOW Visual Craft (v3.0)')}>
                      <IOSSwitchRow
                        label={pick('Dynamic Island Sống (Live Activity)', 'Interactive Dynamic Island')}
                        description={pick(
                          'Đảo nổi đỉnh màn hình hiện sóng chạy code, chấm test, Zen & thông báo',
                          'Live notch capsule for running status, tests, Zen & notifications'
                        )}
                        checked={visualPrefs.dynamicIslandLive !== false}
                        onChange={(next) => onUpdateVisualPrefs({ dynamicIslandLive: next })}
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Kính lỏng Liquid Glass & Ánh sáng ngôn ngữ', 'Liquid Glass Rim & Language Aura')}
                        description={pick(
                          'Viền pha lê khúc xạ theo con trỏ chuột & ánh nền dịu đổi theo C++/Web',
                          'Pointer-reactive crystal edge & subtle language-tinted ambient wash'
                        )}
                        checked={visualPrefs.liquidGlass !== false}
                        onChange={(next) => onUpdateVisualPrefs({ liquidGlass: next })}
                      />
                      <RowDivider />
                      <div className="min-h-[44px] px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                        <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                          {pick('Bầu trời thực (Living Sky)', 'Living Sky Backdrop')}
                        </span>
                        <SegmentedControl
                          value={visualPrefs.livingSky || 'auto'}
                          onChange={(sky) => onUpdateVisualPrefs({ livingSky: sky })}
                          options={[
                            { id: 'off', label: pick('Tắt', 'Off') },
                            { id: 'auto', label: pick('Tự động', 'Auto') },
                            { id: 'dawn', label: pick('Sáng', 'Dawn') },
                            { id: 'sunset', label: pick('Chiều', 'Sunset') },
                            { id: 'night', label: pick('Đêm', 'Night') }
                          ]}
                        />
                      </div>
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Chuyển cảnh Nở thẻ (Hero Card Morph)', 'Hero Card Morph Transition')}
                        description={pick(
                          'Phóng bung trực tiếp từ thẻ file ngoài Home vào khung Editor',
                          'Physical FLIP expansion from Home card straight into the Editor'
                        )}
                        checked={visualPrefs.heroCardMorph !== false}
                        onChange={(next) => onUpdateVisualPrefs({ heroCardMorph: next })}
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Cửa sổ nổi PiP (Stage Manager)', 'Floating PiP Windows')}
                        description={pick(
                          'Cho phép tách nổi Console, Drive, PDF & Web/Markdown Preview',
                          'Pop out Console, Drive, PDF & Web/Markdown Preview'
                        )}
                        checked={visualPrefs.floatingPipEnabled !== false}
                        onChange={(next) => onUpdateVisualPrefs({ floatingPipEnabled: next })}
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Viền Editor phản hồi AC / CE & Liquid Caret', 'Living Edge AC/CE & Liquid Caret')}
                        description={pick(
                          'Quét ánh lục bảo khi 100% AC, gợn đỏ khi lỗi biên dịch & con trỏ phát sáng',
                          'Emerald sweep on AC, subtle rose pulse on CE & glowing smooth caret'
                        )}
                        checked={visualPrefs.livingEdgeFeedback !== false}
                        onChange={(next) => onUpdateVisualPrefs({ livingEdgeFeedback: next })}
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Nghiêng kính 3D (Home Bento)', '3D Glass Micro-Tilt')}
                        description={pick(
                          'Nghiêng nhẹ & sáng viền khúc xạ theo con trỏ trên thẻ ngoài Home',
                          'Subtle perspective tilt & specular rim shimmer on Home cards'
                        )}
                        checked={visualPrefs.cardTilt3d !== false}
                        onChange={(next) => onUpdateVisualPrefs({ cardTilt3d: next })}
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Vân kính mờ (Film Grain)', 'Frosted Film Grain')}
                        description={pick(
                          'Phủ hạt mịn 2% khử dải màu & tăng chiều sâu trên nền tối',
                          'Ultra-fine monochrome noise to remove dark banding & add depth'
                        )}
                        checked={visualPrefs.frostedGrain !== false}
                        onChange={(next) => onUpdateVisualPrefs({ frostedGrain: next })}
                      />
                    </SettingsGroup>
                  )}
                </>
              )}

                {/* ==================== TAB 2: SOẠN THẢO ==================== */}
                {activeTab === 'editor' && (
                  <>
                    <SettingsGroup title={pick('Chữ & Hiển thị', 'Typography & Display')}>
                      {/* Font Size Stepper */}
                      <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3">
                        <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                          {pick('Cỡ chữ', 'Font Size')}
                        </span>
                        <div
                          style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                          className="p-0.5 rounded-[10px] inline-flex items-center gap-1 shrink-0"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEditor((prev) => ({
                                ...prev,
                                fontSize: Math.max(11, prev.fontSize - 1)
                              }))
                            }
                            style={{ color: 'var(--text-primary)' }}
                            className="w-7 h-7 rounded-lg hover:bg-[var(--bg-panel)] flex items-center justify-center transition-colors"
                          >
                            <Minus size={13} />
                          </button>
                          <span className="w-10 text-center text-xs font-mono font-semibold tabular-nums">
                            {editorSettings.fontSize}px
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateEditor((prev) => ({
                                ...prev,
                                fontSize: Math.min(28, prev.fontSize + 1)
                              }))
                            }
                            style={{ color: 'var(--text-primary)' }}
                            className="w-7 h-7 rounded-lg hover:bg-[var(--bg-panel)] flex items-center justify-center transition-colors"
                          >
                            <Plus size={13} />
                          </button>
                        </div>
                      </div>

                      <RowDivider />

                      {/* Tab Size */}
                      <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3">
                        <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                          {pick('Cỡ Tab', 'Tab Size')}
                        </span>
                        <SegmentedControl
                          value={editorSettings.tabSize}
                          onChange={(sz) => onUpdateEditor((prev) => ({ ...prev, tabSize: sz }))}
                          options={[
                            { id: 2, label: '2' },
                            { id: 4, label: '4' },
                            { id: 8, label: '8' }
                          ]}
                        />
                      </div>

                      <RowDivider />

                      {/* Font Family */}
                      <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3">
                        <span className="text-[13px] font-medium shrink-0" style={{ color: 'var(--text-primary)' }}>
                          {pick('Font chữ', 'Font Family')}
                        </span>
                        <CustomSelect
                          value={editorSettings.fontFamily}
                          onChange={(val) =>
                            onUpdateEditor((prev) => ({ ...prev, fontFamily: val }))
                          }
                          minMenuWidth={172}
                          className="min-w-[152px]"
                          options={[
                            { value: 'JetBrains Mono', label: 'JetBrains Mono', fontFamily: "'JetBrains Mono', monospace" },
                            { value: 'Geist Mono', label: 'Geist Mono', fontFamily: "'Geist Mono', monospace" },
                            { value: 'IBM Plex Mono', label: 'IBM Plex Mono', fontFamily: "'IBM Plex Mono', monospace" },
                            { value: 'Fira Code', label: 'Fira Code', fontFamily: "'Fira Code', monospace" },
                            { value: 'Cascadia Code', label: 'Cascadia Code', fontFamily: "'Cascadia Code', monospace" },
                            { value: 'Consolas, monospace', label: 'Consolas', fontFamily: 'Consolas, monospace' }
                          ]}
                        />
                      </div>

                      <RowDivider />

                      <IOSSwitchRow
                        label={pick('Bàn phím rời', 'Hardware Keyboard')}
                        description={pick('Ẩn phím ảo iPad', 'Hide iPad virtual keys')}
                        checked={Boolean(editorSettings.hardwareKeyboardMode)}
                        onChange={(v) =>
                          onUpdateEditor((prev) => ({ ...prev, hardwareKeyboardMode: v }))
                        }
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Tự xuống dòng', 'Word Wrap')}
                        checked={editorSettings.wordWrap === 'on'}
                        onChange={(v) =>
                          onUpdateEditor((prev) => ({ ...prev, wordWrap: v ? 'on' : 'off' }))
                        }
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label="Minimap"
                        checked={editorSettings.minimap}
                        onChange={(v) => onUpdateEditor((prev) => ({ ...prev, minimap: v }))}
                      />
                      {visualPrefs && onUpdateVisualPrefs && (
                        <>
                          <RowDivider />
                          <IOSSwitchRow
                            label={pick('Phát sáng dòng đang gõ', 'Active Line Glow')}
                            description={pick('Tạo điểm nhấn dòng con trỏ hiện tại', 'Highlight active cursor line')}
                            checked={visualPrefs.glowCaret}
                            onChange={(v) => onUpdateVisualPrefs({ glowCaret: v })}
                          />
                        </>
                      )}
                    </SettingsGroup>

                    <SettingsGroup title={pick('Thông minh', 'Intelligence')}>
                      <IOSSwitchRow
                        label={pick('Tự động lưu', 'Auto Save')}
                        checked={editorSettings.autoSave}
                        onChange={(v) => onUpdateEditor((prev) => ({ ...prev, autoSave: v }))}
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Format khi lưu', 'Format on Save')}
                        description={isApplePlatform ? '⌘S' : 'Ctrl+S'}
                        checked={editorSettings.formatOnSave}
                        onChange={(v) => onUpdateEditor((prev) => ({ ...prev, formatOnSave: v }))}
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Gợi ý cú pháp', 'Quick Suggestions')}
                        description="IntelliSense"
                        checked={editorSettings.quickSuggestions}
                        onChange={(v) => onUpdateEditor((prev) => ({ ...prev, quickSuggestions: v }))}
                      />
                      <RowDivider />
                      <IOSSwitchRow
                        label={pick('Gợi ý theo ký tự', 'Trigger Character Suggest')}
                        description=". : > < #"
                        checked={editorSettings.suggestOnTriggerCharacters}
                        onChange={(v) =>
                          onUpdateEditor((prev) => ({ ...prev, suggestOnTriggerCharacters: v }))
                        }
                      />
                    </SettingsGroup>
                  </>
                )}

                {/* ==================== TAB 2.5: SNIPPETS ==================== */}
                {activeTab === 'snippets' && (
                  <SnippetsSettingsSection
                    onInsertSnippet={onInsertSnippet}
                    onCloseSettings={requestAnimatedClose}
                  />
                )}

              {/* ==================== TAB 3: BIÊN DỊCH ==================== */}
              {activeTab === 'compiler' && (
                <>
                  <SettingsGroup title={pick('Trình biên dịch C/C++', 'C/C++ Compiler')}>
                    <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                        {pick('Chế độ chạy', 'Execution Mode')}
                      </span>
                      <CustomSelect<ExecutionMode>
                        value={mode}
                        onChange={(val) => onChangeMode(val)}
                        minMenuWidth={164}
                        className="min-w-[150px]"
                        options={[
                          { value: 'standalone', label: 'Cloud + WASM' },
                          { value: 'local', label: 'Local PC Server' }
                        ]}
                      />
                    </div>

                    <RowDivider />

                    <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                        {pick('Engine C/C++', 'C/C++ Engine')}
                      </span>
                      <SegmentedControl
                        value={(compilerSettings.cppEngine || 'auto') as CppCompilerEngine}
                        onChange={(eng) => onUpdateCompiler({ ...compilerSettings, cppEngine: eng })}
                        options={[
                          { id: 'auto', label: pick('Tự động', 'Auto') },
                          { id: 'offline-wasm', label: 'Offline' },
                          { id: 'cloud', label: 'Cloud' }
                        ]}
                      />
                    </div>

                    <RowDivider />

                    <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                        {pick('Chuẩn C++', 'C++ Standard')}
                      </span>
                      <SegmentedControl
                        value={compilerSettings.cppStandard}
                        onChange={(std) => onUpdateCompiler({ ...compilerSettings, cppStandard: std })}
                        options={[
                          { id: 'gnu++14', label: 'C++14' },
                          { id: 'gnu++17', label: 'C++17' },
                          { id: 'gnu++20', label: 'C++20' },
                          { id: 'gnu++23', label: 'C++23' }
                        ]}
                      />
                    </div>

                    <RowDivider />

                    <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3">
                      <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                        {pick('Chuẩn C', 'C Standard')}
                      </span>
                      <SegmentedControl
                        value={compilerSettings.cStandard}
                        onChange={(std) => onUpdateCompiler({ ...compilerSettings, cStandard: std })}
                        options={[
                          { id: 'c99', label: 'C99' },
                          { id: 'c11', label: 'C11' },
                          { id: 'c17', label: 'C17' }
                        ]}
                      />
                    </div>
                  </SettingsGroup>

                  {onPreloadOfflineCpp && (
                    <SettingsGroup title={pick('Ngoại tuyến (Offline WASM)', 'Offline Runtime')}>
                      <div className="px-4 py-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              style={{
                                backgroundColor:
                                  offlineCppState === 'ready'
                                    ? 'rgba(16, 185, 129, 0.13)'
                                    : 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))',
                                color: offlineCppState === 'ready' ? '#10B981' : 'var(--accent-primary)'
                              }}
                              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                            >
                              <WifiOff size={15} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  LLVM Clang WASM
                                </span>
                                {offlineCppState === 'ready' && (
                                  <span
                                    style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#10B981' }}
                                    className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold shrink-0"
                                  >
                                    {pick('Sẵn sàng', 'Ready')}
                                  </span>
                                )}
                              </div>
                              {offlineCppState === 'loading' && (
                                <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                                  {pick(`Đang tải ${offlineCppPercent}%...`, `Downloading ${offlineCppPercent}%...`)}
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={offlineCppState === 'loading'}
                            onClick={onPreloadOfflineCpp}
                            style={
                              offlineCppState === 'ready'
                                ? {
                                    backgroundColor: 'var(--bg-panel-alt)',
                                    color: 'var(--text-primary)'
                                  }
                                : {
                                    backgroundColor: 'var(--accent-primary)',
                                    color: '#FFFFFF'
                                  }
                            }
                            className="h-7 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 transition-all disabled:opacity-55 shrink-0"
                          >
                            {offlineCppState === 'loading' ? (
                              <>
                                <RefreshCw size={11.5} className="animate-spin" />
                                <span>{offlineCppPercent}%</span>
                              </>
                            ) : offlineCppState === 'ready' ? (
                              <>
                                <RefreshCw size={11.5} />
                                <span>{pick('Kiểm tra', 'Verify')}</span>
                              </>
                            ) : (
                              <>
                                <Download size={11.5} />
                                <span>{pick('Tải về', 'Download')}</span>
                              </>
                            )}
                          </button>
                        </div>

                        {offlineCppState === 'loading' && (
                          <div
                            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                            className="w-full h-1.5 rounded-full overflow-hidden"
                          >
                            <div
                              style={{
                                width: `${Math.max(8, offlineCppPercent)}%`,
                                backgroundColor: 'var(--accent-primary)'
                              }}
                              className="h-full rounded-full transition-all duration-300"
                            />
                          </div>
                        )}
                      </div>

                      <RowDivider />

                      {/* SQLite 3 WASM + React 18 + TypeScript Offline Classroom Pack */}
                      <div className="px-4 py-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              style={{
                                backgroundColor:
                                  offlinePackState === 'ready'
                                    ? 'rgba(16, 185, 129, 0.13)'
                                    : 'rgba(6, 182, 212, 0.14)',
                                color: offlinePackState === 'ready' ? '#10B981' : '#22D3EE'
                              }}
                              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                            >
                              <Database size={15} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  SQLite 3 + React 18 · TS
                                </span>
                                {offlinePackState === 'ready' && (
                                  <span
                                    style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#10B981' }}
                                    className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold shrink-0"
                                  >
                                    {pick('Sẵn sàng', 'Ready')}
                                  </span>
                                )}
                              </div>
                              {offlinePackNote && (
                                <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                                  {offlinePackNote}
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={offlinePackState === 'loading'}
                            onClick={() => void handlePreloadSqlReactPack()}
                            style={
                              offlinePackState === 'ready'
                                ? {
                                    backgroundColor: 'var(--bg-panel-alt)',
                                    color: 'var(--text-primary)'
                                  }
                                : {
                                    backgroundColor: '#06B6D4',
                                    color: '#042F2E'
                                  }
                            }
                            className="h-7 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-105 active:scale-95 transition-all disabled:opacity-55 shrink-0"
                          >
                            {offlinePackState === 'loading' ? (
                              <>
                                <RefreshCw size={11.5} className="animate-spin" />
                                <span>{offlinePackPercent}%</span>
                              </>
                            ) : offlinePackState === 'ready' ? (
                              <>
                                <RefreshCw size={11.5} />
                                <span>{pick('Cập nhật', 'Refresh')}</span>
                              </>
                            ) : (
                              <>
                                <Download size={11.5} />
                                <span>{pick('Tải sẵn', 'Preload')}</span>
                              </>
                            )}
                          </button>
                        </div>

                        {offlinePackState === 'loading' && (
                          <div
                            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                            className="w-full h-1.5 rounded-full overflow-hidden"
                          >
                            <div
                              style={{
                                width: `${Math.max(10, offlinePackPercent)}%`,
                                backgroundColor: '#06B6D4'
                              }}
                              className="h-full rounded-full transition-all duration-300"
                            />
                          </div>
                        )}
                      </div>
                    </SettingsGroup>
                  )}

                  <SettingsGroup title={pick('Tối ưu & Kiểm tra lỗi (C/C++ Pro)', 'Optimization & Diagnostics')}>
                    <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                        {pick('Mức tối ưu hóa', 'Optimization Level')}
                      </span>
                      <SegmentedControl
                        value={compilerSettings.optimizationLevel || 'O2'}
                        onChange={(lvl) =>
                          onUpdateCompiler({ ...compilerSettings, optimizationLevel: lvl })
                        }
                        options={[
                          { id: 'O0', label: '-O0' },
                          { id: 'O1', label: '-O1' },
                          { id: 'O2', label: '-O2' },
                          { id: 'O3', label: '-O3' }
                        ]}
                      />
                    </div>

                    <RowDivider />

                    <IOSSwitchRow
                      label={pick('Bật Sanitizer (ASan + UBSan)', 'Sanitizer (ASan + UBSan)')}
                      description={pick(
                        'Tự bắt tràn mảng a[n], tràn số int (2.1e9) & con trỏ null (chạy trên Cloud GCC)',
                        'Detect out-of-bounds arrays, signed int overflow & null dereference (Cloud GCC)'
                      )}
                      checked={Boolean(compilerSettings.sanitizer)}
                      onChange={(next) =>
                        onUpdateCompiler({ ...compilerSettings, sanitizer: next })
                      }
                    />

                    <RowDivider />

                    <IOSSwitchRow
                      label={pick('Cảnh báo nghiêm ngặt (-Wextra -Wshadow)', 'Strict Warnings (-Wextra -Wshadow)')}
                      description={pick(
                        'Phát hiện biến trùng tên che khuất, biến chưa dùng & so sánh sai dấu',
                        'Warn on shadowed variables, unused values & signed/unsigned mismatch'
                      )}
                      checked={Boolean(compilerSettings.extraWarnings)}
                      onChange={(next) =>
                        onUpdateCompiler({ ...compilerSettings, extraWarnings: next })
                      }
                    />

                    <RowDivider />

                    <div className="px-4 py-2.5 flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[13px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                        {pick('Cờ biên dịch tùy chỉnh', 'Custom Compiler Flags')}
                      </span>
                      <input
                        type="text"
                        value={compilerSettings.customFlags || ''}
                        onChange={(e) =>
                          onUpdateCompiler({ ...compilerSettings, customFlags: e.target.value })
                        }
                        placeholder="-DDEBUG -lm"
                        style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                        className="w-full sm:w-56 h-8 px-3 rounded-full text-xs font-mono outline-none select-text placeholder:opacity-45"
                      />
                    </div>
                  </SettingsGroup>
                </>
              )}

              {/* ==================== TAB 4: TRỢ LÝ AI PRO ==================== */}
              {activeTab === 'ai' && aiSettings && onUpdateAiSettings && (() => {
                const activeProv = resolveActiveProvider(aiSettings);
                const provPreset = getProviderPreset(activeProv);
                const effectiveKey = resolveEffectiveApiKey(aiSettings);
                const effectiveMod = resolveEffectiveModelId(aiSettings);
                return (
                <>
                  {/* GROUP 1: PROVIDER, CONNECTION & MODEL */}
                  <SettingsGroup
                    title={pick('Nhà cung cấp & Mô hình AI Pro', 'AI Pro Provider & Model')}
                    action={
                      <a
                        href={provPreset.keyUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ color: 'var(--accent-primary)' }}
                        className="text-[11px] font-semibold hover:underline inline-flex items-center gap-1"
                      >
                        <span>{pick('Lấy API Key', 'Get API Key')}</span>
                        <ExternalLink size={10} />
                      </a>
                    }
                  >
                    {/* Row 0: 5-Provider Switcher */}
                    <div className="px-4 py-3 space-y-2">
                      <span className="text-[12px] font-semibold block" style={{ color: 'var(--text-secondary)' }}>
                        {pick('Nhà cung cấp AI', 'AI Provider')}
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {AI_PROVIDERS.map((prov) => {
                          const selected = activeProv === prov.id;
                          return (
                            <button
                              key={prov.id}
                              type="button"
                              onClick={() =>
                                onUpdateAiSettings({
                                  provider: prov.id,
                                  providerModelId:
                                    prov.id === 'gemini'
                                      ? aiSettings.providerModelId
                                      : prov.models[0]?.id || ''
                                })
                              }
                              style={{
                                backgroundColor: selected
                                  ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                                  : 'var(--bg-panel-alt)',
                                color: selected ? 'var(--accent-primary)' : 'var(--text-secondary)'
                              }}
                              className={`h-7 px-3 rounded-full text-[11.5px] transition-all ${
                                selected ? 'font-bold' : 'font-medium hover:text-[var(--text-primary)]'
                              }`}
                            >
                              {prov.shortLabel}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <RowDivider />

                    {/* Row 1: Active Provider API Key */}
                    <div className="px-4 py-3 space-y-2">
                      <div className="flex items-center gap-3 flex-wrap sm:flex-nowrap">
                        <div className="flex items-center gap-2.5 shrink-0 min-w-[115px]">
                          <span
                            style={{
                              backgroundColor:
                                'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))',
                              color: 'var(--accent-primary)'
                            }}
                            className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                          >
                            <KeyRound size={13.5} />
                          </span>
                          <span className="text-[13px] font-medium inline-flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                            <span>API Key</span>
                            {isNativeIpadBridgeAvailable() && effectiveKey && (
                              <span
                                style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#10B981' }}
                                className="px-1.5 py-0.5 rounded-full text-[9px] font-semibold"
                              >
                                Keychain
                              </span>
                            )}
                          </span>
                        </div>

                        <div
                          style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                          className="flex-1 min-w-[180px] h-8 px-3 rounded-full flex items-center gap-2"
                        >
                          <input
                            type={showAiApiKey ? 'text' : 'password'}
                            value={activeProv === 'gemini' ? aiSettings.apiKey : aiSettings.providerApiKey || ''}
                            onChange={(e) =>
                              activeProv === 'gemini'
                                ? onUpdateAiSettings({ apiKey: e.target.value })
                                : onUpdateAiSettings({ providerApiKey: e.target.value })
                            }
                            placeholder={`Dán khóa ${provPreset.keyPlaceholder}`}
                            style={{ color: 'var(--text-primary)' }}
                            className="flex-1 min-w-0 bg-transparent font-mono text-[11.5px] outline-none select-text"
                          />
                          <span
                            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                              effectiveKey ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              if (!showAiApiKey && isNativeIpadBridgeAvailable() && isBiometricSecretsLockEnabled()) {
                                const auth = await authenticateNativeBiometric(
                                  pick('Xác thực để xem API Key', 'Authenticate to reveal API Key')
                                );
                                if (!auth.authenticated) return;
                              }
                              setShowAiApiKey((v) => !v);
                            }}
                            style={{ color: 'var(--text-secondary)' }}
                            className="p-0.5 hover:text-[var(--text-primary)]"
                          >
                            {showAiApiKey ? <EyeOff size={13} /> : <Eye size={13} />}
                          </button>
                        </div>
                      </div>

                      {activeProv === 'gemini' && (
                        <input
                          type="password"
                          value={aiSettings.extraApiKeys || ''}
                          onChange={(e) => onUpdateAiSettings({ extraApiKeys: e.target.value })}
                          placeholder={pick(
                            'API Key Gemini dự phòng xoay vòng khi 429 (ngăn cách bởi dấu phẩy, tùy chọn)',
                            'Optional backup Gemini keys (comma-separated) for 429 rotation'
                          )}
                          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                          className="w-full h-8 px-3 rounded-full font-mono text-[11px] outline-none select-text placeholder:opacity-55"
                        />
                      )}

                      {activeProv === 'openai-compat' && (
                        <input
                          type="text"
                          value={aiSettings.providerBaseUrl || ''}
                          onChange={(e) => onUpdateAiSettings({ providerBaseUrl: e.target.value })}
                          placeholder="Base URL (vd: https://api.openai.com/v1/chat/completions)"
                          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                          className="w-full h-8 px-3 rounded-full font-mono text-[11px] outline-none select-text placeholder:opacity-55"
                        />
                      )}
                    </div>

                    <RowDivider />

                    {/* Row 2: Model Selection List */}
                    <div className="px-4 py-3 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                          {pick(`Mô hình ${provPreset.shortLabel}`, `${provPreset.shortLabel} Model`)}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {provPreset.models.map((m) => {
                          const selected = effectiveMod === m.id;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() =>
                                activeProv === 'gemini'
                                  ? onUpdateAiSettings({ modelId: m.id })
                                  : onUpdateAiSettings({ providerModelId: m.id })
                              }
                              style={{
                                backgroundColor: selected
                                  ? 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))'
                                  : 'var(--bg-panel-alt)'
                              }}
                              className="px-3 py-2 rounded-xl text-left hover:brightness-95 active:scale-[0.99] transition-all flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  style={{
                                    backgroundColor: selected ? 'var(--accent-primary)' : 'transparent',
                                    color: '#FFFFFF',
                                    boxShadow: selected
                                      ? undefined
                                      : 'inset 0 0 0 1.5px color-mix(in srgb, var(--text-secondary) 35%, transparent)'
                                  }}
                                  className="w-3.5 h-3.5 rounded-full flex items-center justify-center shrink-0"
                                >
                                  {selected && <Check size={9} strokeWidth={3} />}
                                </span>
                                <span
                                  className="text-[12px] font-medium truncate"
                                  style={{
                                    color: selected ? 'var(--text-primary)' : 'var(--text-secondary)'
                                  }}
                                >
                                  {m.label}
                                </span>
                              </div>
                              <span
                                className="text-[10px] font-medium shrink-0 opacity-70"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {m.tierLabel}
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Subtle Custom Model Row */}
                      <div className="flex items-center gap-1.5 pt-0.5">
                        <input
                          type="text"
                          value={aiSettings.customModelId}
                          onChange={(e) =>
                            activeProv === 'gemini'
                              ? onUpdateAiSettings({
                                  customModelId: e.target.value,
                                  modelId: e.target.value.trim() ? '__custom__' : aiSettings.modelId
                                })
                              : onUpdateAiSettings({
                                  customModelId: e.target.value,
                                  providerModelId: e.target.value.trim()
                                    ? '__custom__'
                                    : aiSettings.providerModelId
                                })
                          }
                          placeholder={pick('Hoặc nhập Custom Model ID...', 'Or custom Model ID...')}
                          style={{
                            backgroundColor: 'var(--bg-panel-alt)',
                            color: 'var(--text-primary)'
                          }}
                          className="flex-1 min-w-0 h-8 px-3 rounded-full font-mono text-[11.5px] outline-none select-text"
                        />
                        {aiSettings.customModelId.trim() && (
                          <button
                            type="button"
                            onClick={() =>
                              activeProv === 'gemini'
                                ? onUpdateAiSettings({ modelId: '__custom__' })
                                : onUpdateAiSettings({ providerModelId: '__custom__' })
                            }
                            style={{
                              backgroundColor:
                                (activeProv === 'gemini'
                                  ? aiSettings.modelId === '__custom__'
                                  : aiSettings.providerModelId === '__custom__')
                                  ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                                  : 'var(--bg-panel-alt)',
                              color:
                                (activeProv === 'gemini'
                                  ? aiSettings.modelId === '__custom__'
                                  : aiSettings.providerModelId === '__custom__')
                                  ? 'var(--accent-primary)'
                                  : 'var(--text-secondary)'
                            }}
                            className="h-8 px-3 rounded-full text-[11px] font-semibold shrink-0 transition-colors"
                          >
                            {(activeProv === 'gemini'
                              ? aiSettings.modelId === '__custom__'
                              : aiSettings.providerModelId === '__custom__')
                              ? pick('Đang dùng', 'Active')
                              : pick('Dùng', 'Use')}
                          </button>
                        )}
                      </div>
                    </div>
                  </SettingsGroup>

                  {/* GROUP 2: BEHAVIOR & AI PRO GUARDRAILS */}
                  <SettingsGroup title={pick('Hành vi & AI Pro', 'Behavior & AI Pro')}>
                    <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[13px] font-medium" style={{ color: 'var(--text-primary)' }}>
                        {pick('Phong cách', 'Mode')}
                      </span>
                      <SegmentedControl
                        value={aiSettings.assistantMode}
                        onChange={(m) => onUpdateAiSettings({ assistantMode: m })}
                        options={[
                          { id: 'tutor', label: pick('Gia sư', 'Tutor'), icon: <GraduationCap size={12} /> },
                          { id: 'coder', label: pick('Kỹ sư', 'Coder'), icon: <Zap size={12} /> },
                          { id: 'critic', label: pick('Phản biện', 'Critic') }
                        ]}
                      />
                    </div>

                    <RowDivider />

                    <div className="min-h-[44px] px-4 py-2 flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-[13px] font-medium flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                        <Brain size={13.5} style={{ color: 'var(--text-secondary)' }} />
                        <span>{pick('Mức suy luận', 'Thinking')}</span>
                      </span>
                      <SegmentedControl
                        value={aiSettings.thinkingLevel}
                        onChange={(lv) => onUpdateAiSettings({ thinkingLevel: lv })}
                        options={
                          [
                            { id: 'minimal', label: pick('Tức thì', 'Instant') },
                            { id: 'low', label: pick('Nhanh', 'Fast') },
                            { id: 'medium', label: pick('Chuẩn', 'Pro') },
                            { id: 'high', label: pick('Sâu', 'Deep') }
                          ] as Array<{ id: AiThinkingLevel; label: string }>
                        }
                      />
                    </div>

                    {activeProv === 'gemini' && (
                      <>
                        <RowDivider />
                        <IOSSwitchRow
                          label={pick('Tự chạy code kiểm chứng (Code Execution)', 'Server Code Execution Verification')}
                          description={pick(
                            'Gemini tự chạy Python trên máy chủ Google để kiểm tra đáp án & test biên chính xác hơn',
                            'Let Gemini execute Python server-side to verify math & edge-case outputs'
                          )}
                          checked={aiSettings.enableCodeExecution !== false}
                          onChange={(checked) => onUpdateAiSettings({ enableCodeExecution: checked })}
                        />
                        <RowDivider />
                        <IOSSwitchRow
                          label={pick('Chặn tự tụt xuống Flash-Lite', 'Prevent Flash-Lite Downgrade')}
                          description={pick(
                            'Khi model chính nghẽn 503/429, chỉ đổi sang 3.8 Flash hoặc Gemma 4 31B (giữ suy luận)',
                            'On 503/429, only fall back to 3.8 Flash or Gemma 4 31B instead of Flash-Lite'
                          )}
                          checked={!aiSettings.allowLiteFallback}
                          onChange={(checked) => onUpdateAiSettings({ allowLiteFallback: !checked })}
                        />
                      </>
                    )}

                    <RowDivider />

                    <IOSSwitchRow
                      label={pick('Hiện nút AI trên thanh công cụ', 'Show AI button in toolbar')}
                      checked={aiSettings.showDockButton}
                      onChange={(checked) => onUpdateAiSettings({ showDockButton: checked })}
                    />
                  </SettingsGroup>
                </>
                );
              })()}

              {/* ==================== TAB 5: DỮ LIỆU & THÔNG TIN ==================== */}
              {activeTab === 'data' && (
                <>
                  {/* GROUP 1: CLOUD & GITHUB (CALM SEQUOIA ROW LIST) */}
                  <SettingsGroup
                    title={pick('Cloud & GitHub', 'Cloud & GitHub')}
                    action={
                      cloudMeta?.htmlUrl ? (
                        <a
                          href={cloudMeta.htmlUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{ color: 'var(--accent-primary)' }}
                          className="text-[11px] font-semibold inline-flex items-center gap-1 hover:underline"
                        >
                          <span>{cloudMeta.provider === 'gist' ? 'Secret Gist' : 'Private Repo'}</span>
                          <ExternalLink size={10} />
                        </a>
                      ) : undefined
                    }
                  >
                    {onOpenGitHubPanel && (
                      <>
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              style={{
                                backgroundColor:
                                  'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))',
                                color: 'var(--accent-primary)'
                              }}
                              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                            >
                              <GitHubLogo size={16} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  GitHub
                                </span>
                                {isNativeIpadBridgeAvailable() && githubSettings?.token?.trim() && (
                                  <span
                                    style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#10B981' }}
                                    className="px-1.5 py-0.5 rounded-full text-[9.5px] font-semibold shrink-0"
                                  >
                                    Keychain
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                                {githubSettings?.token?.trim()
                                  ? githubSettings.owner && githubSettings.repo
                                    ? `${githubSettings.owner}/${githubSettings.repo} · ${githubSettings.branch}`
                                    : githubSettings.userLogin
                                      ? `@${githubSettings.userLogin}`
                                      : pick('Đã kết nối', 'Connected')
                                  : pick('Chưa kết nối', 'Not connected')}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              requestAnimatedClose();
                              window.setTimeout(() => onOpenGitHubPanel(), 160);
                            }}
                            style={
                              githubSettings?.token?.trim()
                                ? {
                                    backgroundColor: 'var(--bg-panel-alt)',
                                    color: 'var(--text-primary)'
                                  }
                                : {
                                    backgroundColor: 'var(--accent-primary)',
                                    color: '#FFFFFF'
                                  }
                            }
                            className="h-7 px-3 rounded-full text-[11.5px] font-semibold hover:brightness-95 active:scale-95 transition-all shrink-0"
                          >
                            {githubSettings?.token?.trim()
                              ? pick('Mở', 'Open')
                              : pick('Kết nối', 'Connect')}
                          </button>
                        </div>
                        <RowDivider />
                      </>
                    )}

                    {onOpenGoogleDrive && (
                      <>
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              style={{
                                backgroundColor: 'var(--bg-panel-alt)'
                              }}
                              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                            >
                              <GoogleDriveLogo size={16} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="text-[13px] font-semibold truncate"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  Google Drive
                                </span>
                              </div>
                              <div
                                className="text-[11px] truncate"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {pick(
                                  'Backup Time Machine · Dataset .sqlite · Slide PDF · Nền 4K',
                                  'Time Machine Backup · .sqlite Datasets · Slide PDF · 4K Wallpapers'
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              requestAnimatedClose();
                              window.setTimeout(() => onOpenGoogleDrive('backup'), 160);
                            }}
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              color: 'var(--text-primary)'
                            }}
                            className="h-7 px-3 rounded-full text-[11.5px] font-semibold hover:brightness-95 active:scale-95 transition-all shrink-0"
                          >
                            {pick('Mở', 'Open')}
                          </button>
                        </div>
                        <RowDivider />
                      </>
                    )}

                    {/* Row 2: Cloud Settings & Snippets Sync */}
                    <div className="px-4 py-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span
                            style={{
                              backgroundColor:
                                'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))',
                              color: 'var(--accent-primary)'
                            }}
                            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          >
                            <Cloud size={15} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {pick('Đồng bộ Cài đặt & Snippets', 'Settings & Snippets Sync')}
                            </div>
                            {cloudMeta?.lastSyncedAt && (
                              <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                                {pick(
                                  `Cập nhật ${new Date(cloudMeta.lastSyncedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`,
                                  `Synced ${new Date(cloudMeta.lastSyncedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`
                                )}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={cloudBusy !== 'idle' || !githubSettings?.token?.trim()}
                            onClick={async () => {
                              if (!githubSettings?.token?.trim() || !visualPrefs) return;
                              setCloudBusy('push');
                              setCloudNotice(null);
                              try {
                                const { meta, snippetCount } = await pushCloudSettings(
                                  githubSettings.token,
                                  {
                                    uiTheme,
                                    visualPrefs,
                                    editorSettings,
                                    lang,
                                    typingSound
                                  }
                                );
                                setCloudMeta(meta);
                                setCloudNotice({
                                  tone: 'success',
                                  text: pick(
                                    `Đã đẩy cài đặt & ${snippetCount} snippet (${meta.provider === 'gist' ? 'Gist' : meta.repoFullName})`,
                                    `Pushed settings & ${snippetCount} snippets (${meta.provider === 'gist' ? 'Gist' : meta.repoFullName})`
                                  )
                                });
                                hapticLight();
                              } catch (err) {
                                setCloudNotice({
                                  tone: 'error',
                                  text: err instanceof Error ? err.message : String(err)
                                });
                              } finally {
                                setCloudBusy('idle');
                              }
                            }}
                            style={{
                              backgroundColor:
                                'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))',
                              color: 'var(--accent-primary)'
                            }}
                            className="h-7 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all disabled:opacity-40"
                          >
                            {cloudBusy === 'push' ? (
                              <RefreshCw size={11.5} className="animate-spin" />
                            ) : (
                              <CloudUpload size={12} />
                            )}
                            <span>{pick('Đẩy lên', 'Push')}</span>
                          </button>

                          <button
                            type="button"
                            disabled={cloudBusy !== 'idle' || !githubSettings?.token?.trim()}
                            onClick={async () => {
                              if (!githubSettings?.token?.trim()) return;
                              setCloudBusy('pull');
                              setCloudNotice(null);
                              try {
                                const { payload, meta, restoredSnippets } = await pullCloudSettings(
                                  githubSettings.token,
                                  lang
                                );
                                if (payload.uiTheme && onChangeUiTheme) {
                                  onChangeUiTheme(payload.uiTheme);
                                }
                                if (payload.visualPrefs && onUpdateVisualPrefs) {
                                  onUpdateVisualPrefs(payload.visualPrefs);
                                }
                                if (payload.editorSettings) {
                                  onUpdateEditor((prev) => ({ ...prev, ...payload.editorSettings }));
                                }
                                if (typeof payload.typingSound === 'boolean' && onChangeTypingSound) {
                                  onChangeTypingSound(payload.typingSound);
                                }
                                if (payload.lang === 'vi' || payload.lang === 'en') {
                                  setLang(payload.lang);
                                }
                                setCloudMeta(meta);
                                setCloudNotice({
                                  tone: 'success',
                                  text: pick(
                                    `Đã tải cài đặt & ${restoredSnippets} snippet từ ${payload.deviceLabel || 'Cloud'}`,
                                    `Restored settings & ${restoredSnippets} snippets from ${payload.deviceLabel || 'Cloud'}`
                                  )
                                });
                                hapticLight();
                              } catch (err) {
                                setCloudNotice({
                                  tone: 'error',
                                  text: err instanceof Error ? err.message : String(err)
                                });
                              } finally {
                                setCloudBusy('idle');
                              }
                            }}
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              color: 'var(--text-primary)'
                            }}
                            className="h-7 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all disabled:opacity-40"
                          >
                            {cloudBusy === 'pull' ? (
                              <RefreshCw size={11.5} className="animate-spin" />
                            ) : (
                              <CloudDownload size={12} />
                            )}
                            <span>{pick('Tải về', 'Pull')}</span>
                          </button>
                        </div>
                      </div>

                      {cloudNotice && (
                        <div
                          style={{
                            backgroundColor:
                              cloudNotice.tone === 'success'
                                ? 'rgba(16, 185, 129, 0.12)'
                                : 'rgba(244, 63, 94, 0.12)'
                          }}
                          className={`px-3 py-1.5 rounded-xl text-[11px] font-medium ${
                            cloudNotice.tone === 'success' ? 'text-emerald-500' : 'text-rose-500'
                          }`}
                        >
                          {cloudNotice.text}
                        </div>
                      )}
                    </div>
                  </SettingsGroup>

                  {/* GROUP 1.5: IPADOS SECURITY (TOUCH ID / FACE ID) & CORESPOTLIGHT */}
                  {isNativeIpadBridgeAvailable() && (
                    <SettingsGroup title={pick('Bảo mật & Tìm kiếm iPadOS', 'iPadOS Security & Spotlight')}>
                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            style={{
                              backgroundColor:
                                biometricAppLock || biometricSecretsLock
                                  ? 'rgba(16, 185, 129, 0.14)'
                                  : 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))',
                              color:
                                biometricAppLock || biometricSecretsLock
                                  ? '#10B981'
                                  : 'var(--accent-primary)'
                            }}
                            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          >
                            <Fingerprint size={15} />
                          </span>
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {biometricStatus?.label || 'Touch ID / Face ID'}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={async () => {
                            const res = await authenticateNativeBiometric(
                              pick('Kiểm tra xác thực Touch ID / Face ID trên Code With You', 'Test Touch ID / Face ID on Code With You')
                            );
                            if (res.authenticated) {
                              hapticLight();
                              setBiometricNotice(pick('Xác thực sinh trắc học thành công!', 'Biometric verification succeeded!'));
                            } else if (!res.cancelled) {
                              setBiometricNotice(res.error || pick('Xác thực thất bại', 'Authentication failed'));
                            }
                          }}
                          style={{
                            backgroundColor: 'var(--bg-panel-alt)',
                            color: 'var(--text-primary)'
                          }}
                          className="h-7 px-3 rounded-full text-[11px] font-semibold hover:brightness-95 active:scale-95 transition-all shrink-0"
                        >
                          {pick('Thử ngay', 'Test')}
                        </button>
                      </div>

                      {biometricNotice && (
                        <div className="px-4 pb-2.5">
                          <div
                            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                            className="px-3 py-1.5 rounded-xl text-[11px] font-medium"
                          >
                            {biometricNotice}
                          </div>
                        </div>
                      )}

                      <RowDivider />

                      <IOSSwitchRow
                        label={pick('Khóa mở ứng dụng', 'Lock App on Launch & Resume')}
                        description={pick('Yêu cầu Touch ID / Face ID mỗi khi mở lại app', 'Require Touch ID / Face ID when opening the app')}
                        checked={biometricAppLock}
                        onChange={async (next) => {
                          const auth = await authenticateNativeBiometric(
                            next
                              ? pick('Xác thực để bật khóa ứng dụng', 'Authenticate to enable App Lock')
                              : pick('Xác thực để tắt khóa ứng dụng', 'Authenticate to disable App Lock')
                          );
                          if (!auth.authenticated) {
                            if (!auth.cancelled && auth.error) setBiometricNotice(auth.error);
                            return;
                          }
                          setBiometricAppLock(next);
                          setBiometricAppLockEnabled(next);
                          setBiometricNotice(null);
                          hapticLight();
                        }}
                      />

                      <RowDivider />

                      <IOSSwitchRow
                        label={pick('Bảo vệ API Key & Token', 'Protect API Key & Tokens')}
                        description={pick('Xác thực sinh trắc học trước khi hiển thị khóa bí mật', 'Require biometrics before revealing secret keys')}
                        checked={biometricSecretsLock}
                        onChange={async (next) => {
                          const auth = await authenticateNativeBiometric(
                            next
                              ? pick('Xác thực để bật bảo vệ API Key', 'Authenticate to protect API keys')
                              : pick('Xác thực để tắt bảo vệ API Key', 'Authenticate to disable key lock')
                          );
                          if (!auth.authenticated) {
                            if (!auth.cancelled && auth.error) setBiometricNotice(auth.error);
                            return;
                          }
                          setBiometricSecretsLock(next);
                          setBiometricSecretsLockEnabled(next);
                          setBiometricNotice(null);
                          hapticLight();
                        }}
                      />

                      <RowDivider />

                      <div className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))',
                              color: 'var(--accent-primary)'
                            }}
                            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                          >
                            <Search size={14.5} />
                          </span>
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              Spotlight Search
                            </span>
                            <span
                              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                              className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold shrink-0 tabular-nums"
                            >
                              {spotlightIndexedCount}
                            </span>
                          </div>
                        </div>

                        {onReindexSpotlight && (
                          <button
                            type="button"
                            onClick={() => {
                              hapticLight();
                              onReindexSpotlight();
                            }}
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              color: 'var(--text-primary)'
                            }}
                            className="h-7 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all shrink-0"
                          >
                            <RefreshCw size={11} />
                            <span>{pick('Lập chỉ mục', 'Reindex')}</span>
                          </button>
                        )}
                      </div>
                    </SettingsGroup>
                  )}

                  {/* GROUP 2: LOCAL STORAGE & BACKUP (UNIFIED CLEAN ROWS) */}
                  <SettingsGroup title={pick('Lưu trữ & Sao lưu', 'Storage & Backup')}>
                    {/* Real iPadOS Files / iCloud Drive Security-Scoped Folder (Native Swift) */}
                    {isNativeIpadBridgeAvailable() && onPickIosFolder && (
                      <>
                        <div className="px-4 py-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-3 flex-wrap">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                              <span
                                style={{
                                  backgroundColor: linkedIosFolder?.linked
                                    ? 'rgba(16, 185, 129, 0.14)'
                                    : 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))',
                                  color: linkedIosFolder?.linked ? '#10B981' : 'var(--accent-primary)'
                                }}
                                className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                              >
                                <FolderSync size={15} />
                              </span>
                              <div className="min-w-0">
                                <div className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {linkedIosFolder?.linked
                                    ? `iCloud / Tệp · ${linkedIosFolder.folderName || 'Folder'}`
                                    : pick('Thư mục iCloud / app Tệp', 'iCloud / Files Folder')}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                              <button
                                type="button"
                                disabled={isSyncingFiles}
                                onClick={onPickIosFolder}
                                style={{
                                  backgroundColor: linkedIosFolder?.linked
                                    ? 'var(--bg-panel-alt)'
                                    : 'var(--accent-primary)',
                                  color: linkedIosFolder?.linked ? 'var(--text-primary)' : '#FFFFFF'
                                }}
                                className="h-7 px-3 rounded-full text-[11.5px] font-semibold hover:brightness-95 active:scale-95 transition-all disabled:opacity-50"
                              >
                                {linkedIosFolder?.linked
                                  ? pick('Đổi thư mục', 'Change')
                                  : pick('Chọn thư mục', 'Pick Folder')}
                              </button>

                              {linkedIosFolder?.linked && onPushIosFolder && (
                                <button
                                  type="button"
                                  disabled={isSyncingFiles}
                                  onClick={onPushIosFolder}
                                  style={{
                                    backgroundColor:
                                      'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))',
                                    color: 'var(--accent-primary)'
                                  }}
                                  className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all disabled:opacity-50"
                                >
                                  <Upload size={11} />
                                  <span>{pick('Đẩy → Tệp', 'Push')}</span>
                                </button>
                              )}

                              {linkedIosFolder?.linked && onPullIosFolder && (
                                <button
                                  type="button"
                                  disabled={isSyncingFiles}
                                  onClick={onPullIosFolder}
                                  style={{
                                    backgroundColor: 'var(--bg-panel-alt)',
                                    color: 'var(--text-primary)'
                                  }}
                                  className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all disabled:opacity-50"
                                >
                                  <Download size={11} />
                                  <span>{pick('Nạp ← Tệp', 'Pull')}</span>
                                </button>
                              )}

                              {linkedIosFolder?.linked && onUnlinkIosFolder && (
                                <button
                                  type="button"
                                  disabled={isSyncingFiles}
                                  onClick={onUnlinkIosFolder}
                                  className="h-7 px-2 rounded-full text-[11px] font-medium text-rose-400 hover:bg-rose-500/15 transition-colors"
                                >
                                  {pick('Gỡ', 'Unlink')}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                        <RowDivider />
                      </>
                    )}

                    {onSyncDeviceFiles && (
                      <>
                        <IOSSwitchRow
                          label={pick('Tự lưu sang app Tệp', 'Auto-mirror to Files app')}
                          description="iPadOS / iOS"
                          checked={iosAutoMirror}
                          onChange={(v) => {
                            setIosAutoMirror(v);
                            setIosFilesAutoMirrorEnabled(v);
                            hapticLight();
                          }}
                        />
                        <RowDivider />
                        <div className="px-4 py-3 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <span
                              style={{
                                backgroundColor: 'var(--bg-panel-alt)',
                                color: 'var(--text-secondary)'
                              }}
                              className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                            >
                              <FolderSync size={15} />
                            </span>
                            <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {isNativeIosFilesSyncAvailable()
                                ? pick('Đồng bộ app Tệp', 'Files App Sync')
                                : pick('Thư mục trên máy', 'Local Folder Sync')}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={isSyncingFiles}
                            onClick={onSyncDeviceFiles}
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              color: 'var(--text-primary)'
                            }}
                            className="h-7 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-95 active:scale-95 transition-all disabled:opacity-50 shrink-0"
                          >
                            <RefreshCw size={11.5} className={isSyncingFiles ? 'animate-spin' : ''} />
                            <span>{isSyncingFiles ? pick('Đang chạy...', 'Syncing...') : pick('Đồng bộ', 'Sync')}</span>
                          </button>
                        </div>
                        <RowDivider />
                      </>
                    )}

                    {/* Row: Workspace Backup (.json) */}
                    <div className="px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          style={{
                            backgroundColor: 'var(--bg-panel-alt)',
                            color: 'var(--text-secondary)'
                          }}
                          className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                        >
                          <Database size={15} />
                        </span>
                        <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {pick('Sao lưu Workspace (.json)', 'Workspace Backup (.json)')}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={onExportBackup}
                          style={{
                            backgroundColor:
                              'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))',
                            color: 'var(--accent-primary)'
                          }}
                          className="h-7 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all"
                        >
                          <Download size={12} />
                          <span>{pick('Xuất', 'Export')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          style={{
                            backgroundColor: 'var(--bg-panel-alt)',
                            color: 'var(--text-primary)'
                          }}
                          className="h-7 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1 hover:brightness-95 active:scale-95 transition-all"
                        >
                          <Upload size={12} className="text-emerald-500" />
                          <span>{pick('Nhập', 'Import')}</span>
                        </button>
                      </div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept=".json"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) onImportBackup(f);
                          e.target.value = '';
                        }}
                      />
                    </div>
                  </SettingsGroup>

                  <div
                    style={{ backgroundColor: 'var(--bg-panel)' }}
                    className="rounded-2xl px-4 py-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src="/app-logo.png"
                        alt="Code With You"
                        className="w-8 h-8 rounded-xl object-contain shrink-0"
                      />
                      <span className="text-[13px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        Code With You
                      </span>
                    </div>
                    <span className="text-[11px] font-mono shrink-0" style={{ color: 'var(--text-secondary)' }}>
                      v3.0
                    </span>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
