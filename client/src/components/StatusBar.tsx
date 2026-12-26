import React, { useEffect, useRef, useState } from 'react';
import { Check, CheckCircle2, AlertTriangle, Cloud, HardDrive, Command, WifiOff, Cpu } from 'lucide-react';
import { CompilerSettings, EditorSettings, ExecutionMode, WorkspaceFile } from '../types/ide';
import { CustomSelect } from './CustomSelect';
import { useI18n } from '../utils/i18n';
import { useCursorPos } from '../utils/cursorPosStore';

const StatusBarCursorReadout: React.FC<{ fallbackCursor?: { line: number; column: number } }> = React.memo(
  ({ fallbackCursor }) => {
    const liveCursor = useCursorPos();
    const pos = fallbackCursor ?? liveCursor;
    return (
      <span className="font-mono text-[11px] tabular-nums" style={{ color: 'var(--text-primary)' }}>
        Ln {pos.line}, Col {pos.column}
      </span>
    );
  }
);

interface StatusBarProps {
  mode: ExecutionMode;
  onToggleMode: () => void;
  activeFile: WorkspaceFile | null;
  cursor?: { line: number; column: number };
  editorSettings: EditorSettings;
  compilerSettings: CompilerSettings;
  lspStatus: { cpp: string; python: string };
  errorCount: number;
  lastSavedAt?: number;
  isDirty?: boolean;
  onChangeCompiler: (next: CompilerSettings) => void;
  onOpenShortcutsHud?: () => void;
}

export const StatusBar: React.FC<StatusBarProps> = React.memo(({
  mode,
  onToggleMode,
  activeFile,
  cursor,
  editorSettings,
  compilerSettings,
  lspStatus,
  errorCount,
  lastSavedAt = 0,
  isDirty = false,
  onChangeCompiler,
  onOpenShortcutsHud
}) => {
  const { pick } = useI18n();
  const lang = activeFile?.language || 'cpp';
  const currentLsp = lang === 'python' ? lspStatus.python : lspStatus.cpp;
  const [justSaved, setJustSaved] = useState(false);
  const lastSeenSaveRef = useRef<number>(lastSavedAt);

  // #10 Breathing Auto-Save Pill: morphs into emerald "Saved ✓" pill for ~1.8s after save
  useEffect(() => {
    if (!lastSavedAt || lastSavedAt === lastSeenSaveRef.current) return;
    lastSeenSaveRef.current = lastSavedAt;
    setJustSaved(true);
    const t = window.setTimeout(() => setJustSaved(false), 1850);
    return () => window.clearTimeout(t);
  }, [lastSavedAt]);

  return (
    <footer
      style={{
        backgroundColor: 'transparent',
        color: 'var(--text-secondary)'
      }}
      className="vscode-statusbar h-7 text-[11px] px-1.5 flex items-center justify-between select-none shrink-0"
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          onClick={onToggleMode}
          title={pick('Chuyển đổi chế độ thực thi', 'Switch execution mode')}
          style={{
            backgroundColor: 'var(--bg-panel)',
            color: 'var(--text-primary)'
          }}
          className="h-[22px] px-2.5 rounded-full flex items-center gap-1.5 font-medium cursor-pointer hover:brightness-110 active:scale-95 transition-all"
        >
          {mode === 'standalone' ? (
            <Cloud size={11} className="text-sky-400" />
          ) : (
            <HardDrive size={11} className="text-emerald-400" />
          )}
          <span>{mode === 'standalone' ? 'Standalone' : 'Local PC'}</span>
        </button>

        {/* #10 Breathing Auto-Save Pill */}
        {activeFile && (
          <span
            title={
              justSaved
                ? pick('Đã lưu thay đổi', 'Changes saved')
                : isDirty
                  ? pick('Đang chỉnh sửa — chưa lưu', 'Editing — unsaved changes')
                  : pick('Tất cả thay đổi đã được lưu', 'All changes saved')
            }
            style={{
              backgroundColor: justSaved
                ? 'rgba(16, 185, 129, 0.16)'
                : isDirty
                  ? 'rgba(245, 158, 11, 0.13)'
                  : 'var(--bg-panel)',
              color: justSaved ? '#34D399' : isDirty ? '#FBBF24' : 'var(--text-secondary)',
              maxWidth: justSaved ? 92 : 22,
              paddingLeft: justSaved ? 8 : 0,
              paddingRight: justSaved ? 9 : 0,
              boxShadow: justSaved
                ? '0 0 14px -4px rgba(16, 185, 129, 0.5)'
                : undefined,
              transition:
                'max-width 0.38s cubic-bezier(0.32, 1.16, 0.38, 1), padding 0.3s ease, background-color 0.28s ease, color 0.24s ease, box-shadow 0.28s ease'
            }}
            className="h-[22px] min-w-[22px] rounded-full inline-flex items-center justify-center gap-1 overflow-hidden whitespace-nowrap shrink-0"
          >
            {justSaved ? (
              <>
                <Check size={10.5} strokeWidth={3} className="shrink-0" />
                <span className="text-[10.5px] font-semibold tracking-[-0.01em]">
                  {pick('Đã lưu', 'Saved')}
                </span>
              </>
            ) : (
              <span
                style={{
                  backgroundColor: isDirty ? '#F59E0B' : '#10B981',
                  boxShadow: isDirty
                    ? '0 0 8px rgba(245, 158, 11, 0.65)'
                    : '0 0 8px rgba(16, 185, 129, 0.55)'
                }}
                className="status-dot-breathe w-[7px] h-[7px] rounded-full shrink-0"
              />
            )}
          </span>
        )}

        <span
          className={`flex items-center gap-1 font-medium ${
            errorCount > 0 ? 'text-rose-400' : 'text-emerald-400'
          }`}
        >
          {errorCount > 0 ? <AlertTriangle size={12} /> : <CheckCircle2 size={12} />}
          <span>
            {errorCount === 0
              ? pick('0 lỗi', '0 errors')
              : pick(`${errorCount} lỗi`, `${errorCount} ${errorCount === 1 ? 'error' : 'errors'}`)}
          </span>
        </span>

        <span className="hidden sm:inline opacity-75 truncate">{currentLsp}</span>
      </div>

      <div className="flex items-center gap-3 shrink-0">
        <StatusBarCursorReadout fallbackCursor={cursor} />
        <span className="hidden md:inline opacity-75">Spaces: {editorSettings.tabSize}</span>
        <span className="hidden md:inline opacity-75">UTF-8</span>

        {onOpenShortcutsHud && (
          <button
            type="button"
            onClick={onOpenShortcutsHud}
            style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
            className="hidden sm:inline-flex items-center gap-1 h-[22px] px-2.5 rounded-full text-[10.5px] font-semibold hover:brightness-110 active:scale-95 transition-all"
            title={pick('Xem bảng phím tắt Magic Keyboard (hoặc giữ phím ⌘)', 'View keyboard shortcuts (or hold ⌘)')}
          >
            <Command size={10} style={{ color: 'var(--accent-primary)' }} />
            <span>{pick('Phím tắt', 'Shortcuts')}</span>
          </button>
        )}

        {mode === 'standalone' && (lang === 'cpp' || lang === 'c') && (
          <button
            type="button"
            onClick={() => {
              const order: Array<NonNullable<CompilerSettings['cppEngine']>> = [
                'auto',
                'offline-wasm',
                'cloud'
              ];
              const curr = compilerSettings.cppEngine || 'auto';
              const next = order[(order.indexOf(curr) + 1) % order.length];
              onChangeCompiler({ ...compilerSettings, cppEngine: next });
            }}
            style={{
              backgroundColor: 'var(--bg-panel)',
              color:
                compilerSettings.cppEngine === 'offline-wasm'
                  ? '#10B981'
                  : 'var(--text-primary)'
            }}
            className="hidden sm:inline-flex items-center gap-1 h-[22px] px-2.5 rounded-full text-[10.5px] font-semibold hover:brightness-110 active:scale-95 transition-all cursor-pointer"
            title={pick('Chuyển nhanh engine biên dịch C/C++ (Tự động / Offline Clang WASM / Cloud GCC)', 'Switch C/C++ engine (Auto / Offline Clang WASM / Cloud GCC)')}
          >
            {compilerSettings.cppEngine === 'offline-wasm' ? (
              <WifiOff size={10} />
            ) : (
              <Cpu size={10} style={{ color: 'var(--accent-primary)' }} />
            )}
            <span>
              {compilerSettings.cppEngine === 'offline-wasm'
                ? 'Offline Clang'
                : compilerSettings.cppEngine === 'cloud'
                  ? 'Cloud GCC'
                  : 'Auto C/C++'}
            </span>
          </button>
        )}

        {lang === 'cpp' && (
          <CustomSelect<CompilerSettings['cppStandard']>
            value={compilerSettings.cppStandard}
            onChange={(val) =>
              onChangeCompiler({
                ...compilerSettings,
                cppStandard: val
              })
            }
            size="xs"
            variant="subtle"
            minMenuWidth={126}
            className="font-semibold"
            options={[
              { value: 'gnu++14', label: 'GNU++14' },
              { value: 'gnu++17', label: 'GNU++17' },
              { value: 'gnu++20', label: 'GNU++20' },
              { value: 'gnu++23', label: 'GNU++23' }
            ]}
          />
        )}

        {lang === 'c' && (
          <CustomSelect<CompilerSettings['cStandard']>
            value={compilerSettings.cStandard}
            onChange={(val) =>
              onChangeCompiler({
                ...compilerSettings,
                cStandard: val
              })
            }
            size="xs"
            variant="subtle"
            minMenuWidth={118}
            className="font-semibold"
            options={[
              { value: 'c11', label: 'GCC C11' },
              { value: 'c17', label: 'GCC C17' }
            ]}
          />
        )}

        {lang === 'python' && (
          <span
            style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
            className="h-[22px] px-2.5 rounded-full inline-flex items-center text-[10.5px] font-semibold"
          >
            Python 3
          </span>
        )}

        {lang === 'java' && (
          <span
            style={{ backgroundColor: 'rgba(234, 88, 12, 0.14)', color: '#FB923C' }}
            className="h-[22px] px-2.5 rounded-full inline-flex items-center text-[10.5px] font-semibold"
          >
            Java OpenJDK
          </span>
        )}

        {lang === 'csharp' && (
          <span
            style={{ backgroundColor: 'rgba(139, 92, 246, 0.16)', color: '#C4B5FD' }}
            className="h-[22px] px-2.5 rounded-full inline-flex items-center text-[10.5px] font-semibold"
          >
            C# .NET
          </span>
        )}

        {lang === 'sql' && (
          <span
            style={{ backgroundColor: 'rgba(6, 182, 212, 0.15)', color: '#22D3EE' }}
            className="h-[22px] px-2.5 rounded-full inline-flex items-center text-[10.5px] font-semibold"
          >
            SQLite Offline
          </span>
        )}

        {lang === 'typescript' && (
          <span
            style={{ backgroundColor: 'rgba(56, 189, 248, 0.15)', color: '#38BDF8' }}
            className="h-[22px] px-2.5 rounded-full inline-flex items-center text-[10.5px] font-semibold"
          >
            TypeScript
          </span>
        )}
      </div>
    </footer>
  );
});
