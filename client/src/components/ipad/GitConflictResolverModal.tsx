import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  GitMerge,
  Check,
  CheckCircle2,
  AlertTriangle,
  Sparkles,
  FileCode2,
  Layers,
  Pencil,
  RotateCcw,
  Trash2,
  ShieldCheck,
  ChevronDown,
  ChevronRight
} from 'lucide-react';
import {
  GitThreeWayPlan,
  MergeChoice,
  MergeHunk,
  ThreeWayFileEntry,
  renderMergedContent
} from '../../utils/threeWayMerge';
import { FileTypeIcon } from '../FileTypeIcon';
import { hapticLight, hapticMedium, hapticSelection, hapticSuccess } from '../../utils/iosNative';
import { useI18n } from '../../utils/i18n';

export interface GitConflictApplyPayload {
  /** Files to write into local workspace (resolved conflicts + auto-merged + clean remote updates) */
  mergedFiles: Array<{ localPath: string; content: string }>;
  /** Local files to delete (clean remote deletes + user-confirmed delete-modify resolutions) */
  deletedLocalPaths: string[];
  resolvedConflictFilesCount: number;
  autoMergedCount: number;
}

interface GitConflictResolverModalProps {
  open: boolean;
  repoLabel: string;
  branch: string;
  plan: GitThreeWayPlan | null;
  onApply: (payload: GitConflictApplyPayload) => Promise<void> | void;
  onClose: () => void;
}

interface FileResolutionState {
  choices: Record<string, MergeChoice>;
  customByHunk: Record<string, string>;
  /** Full-file manual override when user edits in Result Preview tab */
  manualOverrideText: string | null;
  /** For delete-modify conflicts: explicit keep vs delete decision */
  deleteDecision: 'keep-local' | 'keep-remote' | 'delete' | null;
}

function createEmptyResolution(): FileResolutionState {
  return {
    choices: {},
    customByHunk: {},
    manualOverrideText: null,
    deleteDecision: null
  };
}

function isFileResolved(file: ThreeWayFileEntry, state?: FileResolutionState): boolean {
  if (file.conflictCount === 0) return true;
  if (!state) return false;
  if (file.kind === 'delete-modify-local' || file.kind === 'delete-modify-remote') {
    return state.deleteDecision !== null;
  }
  if (state.manualOverrideText !== null) return true;
  const conflictHunks = file.hunks.filter((h) => h.kind === 'conflict');
  return conflictHunks.every((h) => Boolean(state.choices[h.id]));
}

function countResolvedHunks(file: ThreeWayFileEntry, state?: FileResolutionState): number {
  if (file.conflictCount === 0) return 0;
  if (!state) return 0;
  if (file.kind === 'delete-modify-local' || file.kind === 'delete-modify-remote') {
    return state.deleteDecision !== null ? 1 : 0;
  }
  if (state.manualOverrideText !== null) return file.conflictCount;
  return file.hunks.filter((h) => h.kind === 'conflict' && Boolean(state.choices[h.id])).length;
}

function buildFinalContentForFile(
  file: ThreeWayFileEntry,
  state?: FileResolutionState
): { action: 'write'; content: string } | { action: 'delete' } {
  if (file.kind === 'delete-modify-local') {
    if (state?.deleteDecision === 'delete') return { action: 'delete' };
    return { action: 'write', content: file.remoteContent ?? '' };
  }
  if (file.kind === 'delete-modify-remote') {
    if (state?.deleteDecision === 'delete') return { action: 'delete' };
    return { action: 'write', content: file.localContent ?? '' };
  }
  if (state?.manualOverrideText !== null && state?.manualOverrideText !== undefined) {
    return { action: 'write', content: state.manualOverrideText };
  }
  if (file.conflictCount === 0) {
    return { action: 'write', content: file.autoMergedContent };
  }
  return {
    action: 'write',
    content: renderMergedContent(file.hunks, state?.choices ?? {}, state?.customByHunk ?? {})
  };
}

export const GitConflictResolverModal: React.FC<GitConflictResolverModalProps> = ({
  open,
  repoLabel,
  branch,
  plan,
  onApply,
  onClose
}) => {
  const { pick } = useI18n();

  const allEntries = useMemo<ThreeWayFileEntry[]>(() => {
    if (!plan) return [];
    return [...plan.conflictedFiles, ...plan.autoMergedFiles];
  }, [plan]);

  const [selectedPath, setSelectedPath] = useState<string>('');
  const [resolutions, setResolutions] = useState<Record<string, FileResolutionState>>({});
  const [viewMode, setViewMode] = useState<'hunks' | 'result'>('hunks');
  const [expandedContextIds, setExpandedContextIds] = useState<Record<string, boolean>>({});
  const [applying, setApplying] = useState(false);

  // Reset state cleanly whenever a new plan opens
  useEffect(() => {
    if (!open || !plan) return;
    const first = plan.conflictedFiles[0] || plan.autoMergedFiles[0];
    setSelectedPath(first?.remotePath || '');
    setResolutions({});
    setViewMode('hunks');
    setExpandedContextIds({});
    setApplying(false);
  }, [open, plan]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !applying) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, applying, onClose]);

  const activeFile = useMemo(
    () => allEntries.find((f) => f.remotePath === selectedPath) || allEntries[0] || null,
    [allEntries, selectedPath]
  );

  const totals = useMemo(() => {
    if (!plan) return { totalConflicts: 0, resolvedConflicts: 0, allDone: true };
    let totalConflicts = 0;
    let resolvedConflicts = 0;
    for (const f of plan.conflictedFiles) {
      totalConflicts += f.conflictCount;
      resolvedConflicts += countResolvedHunks(f, resolutions[f.remotePath]);
    }
    const allDone = plan.conflictedFiles.every((f) =>
      isFileResolved(f, resolutions[f.remotePath])
    );
    return { totalConflicts, resolvedConflicts, allDone };
  }, [plan, resolutions]);

  if (!open || !plan) return null;

  const activeState = activeFile ? resolutions[activeFile.remotePath] || createEmptyResolution() : createEmptyResolution();

  const updateActiveResolution = (updater: (cur: FileResolutionState) => FileResolutionState) => {
    if (!activeFile) return;
    setResolutions((prev) => ({
      ...prev,
      [activeFile.remotePath]: updater(prev[activeFile.remotePath] || createEmptyResolution())
    }));
  };

  const handleChooseHunk = (hunk: MergeHunk, choice: MergeChoice) => {
    hapticSelection();
    updateActiveResolution((cur) => {
      const nextCustom = { ...cur.customByHunk };
      if (choice === 'custom' && nextCustom[hunk.id] === undefined) {
        nextCustom[hunk.id] = [...hunk.localLines, ...hunk.remoteLines].join('\n');
      }
      return {
        ...cur,
        manualOverrideText: null,
        choices: {
          ...cur.choices,
          [hunk.id]: choice
        },
        customByHunk: nextCustom
      };
    });
  };

  const handleBulkChooseFile = (choice: 'local' | 'remote') => {
    if (!activeFile) return;
    hapticMedium();
    if (activeFile.kind === 'delete-modify-local') {
      updateActiveResolution((cur) => ({
        ...cur,
        deleteDecision: choice === 'local' ? 'delete' : 'keep-remote'
      }));
      return;
    }
    if (activeFile.kind === 'delete-modify-remote') {
      updateActiveResolution((cur) => ({
        ...cur,
        deleteDecision: choice === 'local' ? 'keep-local' : 'delete'
      }));
      return;
    }
    const nextChoices: Record<string, MergeChoice> = {};
    for (const h of activeFile.hunks) {
      if (h.kind === 'conflict') nextChoices[h.id] = choice;
    }
    updateActiveResolution((cur) => ({
      ...cur,
      manualOverrideText: null,
      choices: nextChoices
    }));
  };

  const handleResetFile = () => {
    if (!activeFile) return;
    hapticLight();
    setResolutions((prev) => ({
      ...prev,
      [activeFile.remotePath]: createEmptyResolution()
    }));
  };

  const activePreviewResult = activeFile ? buildFinalContentForFile(activeFile, activeState) : null;

  const handleApplyAll = async () => {
    if (!totals.allDone || applying) return;
    setApplying(true);
    hapticSuccess();
    try {
      const mergedFiles: Array<{ localPath: string; content: string }> = [
        ...plan.cleanRemoteUpdates.map((u) => ({ localPath: u.localPath, content: u.content }))
      ];
      const deletedLocalPaths: string[] = [...plan.cleanRemoteDeletes];

      for (const f of allEntries) {
        const res = buildFinalContentForFile(f, resolutions[f.remotePath]);
        if (res.action === 'write') {
          mergedFiles.push({ localPath: f.localPath, content: res.content });
        } else {
          deletedLocalPaths.push(f.localPath);
        }
      }

      await onApply({
        mergedFiles,
        deletedLocalPaths,
        resolvedConflictFilesCount: plan.conflictedFiles.length,
        autoMergedCount: plan.autoMergedFiles.length
      });
      onClose();
    } finally {
      setApplying(false);
    }
  };

  const remainingConflicts = Math.max(0, totals.totalConflicts - totals.resolvedConflicts);

  return (
    <div
      onClick={() => !applying && onClose()}
      className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-md flex items-center justify-center p-0 sm:p-4 md:p-6 ios-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background:
            'radial-gradient(640px circle at 12% 0%, rgba(56, 189, 248, 0.13), transparent 62%), radial-gradient(560px circle at 92% 100%, rgba(168, 85, 247, 0.12), transparent 64%), var(--bg-panel)',
          color: 'var(--text-primary)',
          boxShadow: '0 36px 96px rgba(0, 0, 0, 0.58)'
        }}
        className="arena-modal-bloom w-full max-w-[1080px] h-full sm:h-[min(760px,90vh)] sm:rounded-[28px] flex flex-col overflow-hidden"
      >
        {/* ==================== BORDERLESS HEADER ==================== */}
        <header className="px-5 sm:px-7 pt-5 pb-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              style={{
                background: 'linear-gradient(135deg, #38BDF8 0%, #8B5CF6 100%)',
                boxShadow: '0 10px 26px -8px rgba(56, 189, 248, 0.5)'
              }}
              className="w-10 h-10 rounded-[14px] flex items-center justify-center text-white shrink-0"
            >
              <GitMerge size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-[16.5px] sm:text-[18px] font-bold tracking-tight truncate">
                  {pick('Giải quyết Conflict (3-Way)', '3-Way Merge Conflict Resolver')}
                </h2>
                <span
                  style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                  className="px-2.5 py-0.5 rounded-full font-mono text-[10.5px] font-semibold truncate max-w-[200px]"
                >
                  {repoLabel}@{branch}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11.5px] flex-wrap">
                {totals.totalConflicts > 0 ? (
                  <span
                    className={`inline-flex items-center gap-1 font-semibold ${
                      totals.allDone ? 'text-emerald-400' : 'text-amber-400'
                    }`}
                  >
                    {totals.allDone ? <CheckCircle2 size={12.5} /> : <AlertTriangle size={12.5} />}
                    <span>
                      {totals.allDone
                        ? pick(
                            `Đã xử lý xong ${totals.totalConflicts}/${totals.totalConflicts} xung đột`,
                            `Resolved all ${totals.totalConflicts}/${totals.totalConflicts} conflicts`
                          )
                        : pick(
                            `Đã chọn ${totals.resolvedConflicts}/${totals.totalConflicts} xung đột`,
                            `Resolved ${totals.resolvedConflicts}/${totals.totalConflicts} conflicts`
                          )}
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-400">
                    <Sparkles size={12.5} />
                    <span>
                      {pick(
                        `Tự gộp sạch ${plan.autoMergedFiles.length} tệp — không có xung đột!`,
                        `Cleanly auto-merged ${plan.autoMergedFiles.length} file(s) — zero conflicts!`
                      )}
                    </span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Segmented Mode Pill */}
            <div className="ios-segment-track p-0.5 rounded-full flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setViewMode('hunks');
                }}
                style={viewMode === 'hunks' ? undefined : { color: 'var(--text-secondary)' }}
                className={`h-7 px-3 rounded-full text-[11.5px] flex items-center gap-1.5 transition-all ${
                  viewMode === 'hunks' ? 'ios-segment-active font-semibold' : 'font-medium'
                }`}
              >
                <Layers size={12} />
                <span>{pick('Từng đoạn (3-Way)', 'Hunks (3-Way)')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setViewMode('result');
                }}
                style={viewMode === 'result' ? undefined : { color: 'var(--text-secondary)' }}
                className={`h-7 px-3 rounded-full text-[11.5px] flex items-center gap-1.5 transition-all ${
                  viewMode === 'result' ? 'ios-segment-active font-semibold' : 'font-medium'
                }`}
              >
                <FileCode2 size={12} />
                <span>{pick('Kết quả gộp', 'Merged Result')}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={applying}
              onClick={onClose}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-9 h-9 rounded-full hover:brightness-110 hover:text-[var(--text-primary)] flex items-center justify-center active:scale-95 transition-all shrink-0"
              title={pick('Đóng', 'Close')}
            >
              <X size={16} />
            </button>
          </div>
        </header>

        {/* ==================== BODY: FILE RAIL + 3-WAY STAGE ==================== */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row gap-3 px-4 sm:px-6 pb-3 overflow-hidden">
          {/* LEFT FILE LIST RAIL */}
          <aside
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="w-full md:w-[248px] shrink-0 rounded-[22px] p-2.5 flex md:flex-col gap-1.5 overflow-x-auto md:overflow-y-auto no-scrollbar max-h-[116px] md:max-h-none"
          >
            {plan.conflictedFiles.length > 0 && (
              <div className="hidden md:flex items-center justify-between px-2 pt-1 pb-0.5 text-[10.5px] font-bold uppercase tracking-wider opacity-55">
                <span>{pick('Cần xử lý', 'Conflicts')}</span>
                <span className="font-mono">{plan.conflictedFiles.length}</span>
              </div>
            )}

            {plan.conflictedFiles.map((entry) => {
              const selected = activeFile?.remotePath === entry.remotePath;
              const done = isFileResolved(entry, resolutions[entry.remotePath]);
              const resolvedCount = countResolvedHunks(entry, resolutions[entry.remotePath]);
              const baseName = entry.remotePath.split('/').pop() || entry.remotePath;
              return (
                <button
                  key={entry.remotePath}
                  type="button"
                  onClick={() => {
                    hapticSelection();
                    setSelectedPath(entry.remotePath);
                  }}
                  style={{
                    backgroundColor: selected ? 'var(--bg-panel)' : 'transparent',
                    boxShadow: selected ? '0 8px 20px -12px rgba(0, 0, 0, 0.5)' : 'none'
                  }}
                  className="shrink-0 md:shrink md:w-full px-3 py-2.5 rounded-[15px] text-left flex items-center gap-2.5 hover:bg-[var(--bg-panel)]/70 transition-all"
                >
                  <FileTypeIcon fileName={baseName} size={15} />
                  <div className="min-w-0 flex-1">
                    <div className="text-[12.5px] font-semibold truncate">{baseName}</div>
                    <div className="text-[10px] opacity-55 font-mono truncate hidden md:block">
                      {entry.remotePath}
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 tabular-nums ${
                      done
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-rose-500/15 text-rose-400'
                    }`}
                  >
                    {done ? '✓' : `${resolvedCount}/${entry.conflictCount}`}
                  </span>
                </button>
              );
            })}

            {plan.autoMergedFiles.length > 0 && (
              <>
                <div className="hidden md:flex items-center justify-between px-2 pt-2.5 pb-0.5 text-[10.5px] font-bold uppercase tracking-wider opacity-55">
                  <span>{pick('Tự gộp sạch', 'Auto-Merged')}</span>
                  <span className="font-mono">{plan.autoMergedFiles.length}</span>
                </div>
                {plan.autoMergedFiles.map((entry) => {
                  const selected = activeFile?.remotePath === entry.remotePath;
                  const baseName = entry.remotePath.split('/').pop() || entry.remotePath;
                  return (
                    <button
                      key={entry.remotePath}
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        setSelectedPath(entry.remotePath);
                      }}
                      style={{
                        backgroundColor: selected ? 'var(--bg-panel)' : 'transparent'
                      }}
                      className="shrink-0 md:shrink md:w-full px-3 py-2.5 rounded-[15px] text-left flex items-center gap-2.5 hover:bg-[var(--bg-panel)]/70 transition-all"
                    >
                      <FileTypeIcon fileName={baseName} size={15} />
                      <div className="min-w-0 flex-1">
                        <div className="text-[12.5px] font-semibold truncate">{baseName}</div>
                        <div className="text-[10px] opacity-55 font-mono truncate hidden md:block">
                          {entry.remotePath}
                        </div>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 text-[10px] font-bold shrink-0">
                        Auto
                      </span>
                    </button>
                  );
                })}
              </>
            )}
          </aside>

          {/* MAIN WORKSPACE STAGE */}
          {activeFile && (
            <section
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="flex-1 min-w-0 min-h-0 rounded-[22px] flex flex-col overflow-hidden"
            >
              {/* Active File Toolbar */}
              <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <FileTypeIcon
                    fileName={activeFile.remotePath.split('/').pop() || activeFile.remotePath}
                    size={16}
                  />
                  <span className="font-mono text-[12.5px] font-bold truncate">
                    {activeFile.remotePath}
                  </span>
                  {activeFile.autoMergedClean && (
                    <span className="px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 text-[10.5px] font-semibold shrink-0">
                      {pick('Đã tự gộp sạch', 'Auto-merged cleanly')}
                    </span>
                  )}
                </div>

                {activeFile.conflictCount > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleBulkChooseFile('local')}
                      className="h-7 px-3 rounded-full bg-sky-500/15 text-sky-400 text-[11px] font-semibold hover:bg-sky-500/25 active:scale-95 transition-all"
                    >
                      {activeFile.kind === 'delete-modify-local'
                        ? pick('Xác nhận xóa tệp', 'Confirm Delete')
                        : pick('Giữ toàn bộ bản máy', 'Keep All Local')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkChooseFile('remote')}
                      className="h-7 px-3 rounded-full bg-violet-500/15 text-violet-400 text-[11px] font-semibold hover:bg-violet-500/25 active:scale-95 transition-all"
                    >
                      {activeFile.kind === 'delete-modify-remote'
                        ? pick('Xóa theo GitHub', 'Delete (GitHub)')
                        : pick('Lấy toàn bộ GitHub', 'Take All GitHub')}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetFile}
                      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                      className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] flex items-center justify-center active:scale-95 transition-all"
                      title={pick('Đặt lại lựa chọn tệp này', 'Reset choices for this file')}
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                )}
              </div>

              {/* STAGE CONTENT */}
              <div
                key={`${activeFile.remotePath}-${viewMode}`}
                className="arena-problem-swap flex-1 min-h-0 overflow-y-auto no-scrollbar px-4 pb-4 space-y-3"
              >
                {/* Delete/Modify Conflict Card */}
                {activeFile.kind === 'delete-modify-local' ||
                activeFile.kind === 'delete-modify-remote' ? (
                  <div
                    style={{ backgroundColor: 'var(--bg-panel)' }}
                    className="rounded-[20px] p-5 space-y-4"
                  >
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                        <AlertTriangle size={18} />
                      </div>
                      <div className="space-y-1">
                        <h3 className="text-[14px] font-bold">
                          {activeFile.kind === 'delete-modify-local'
                            ? pick(
                                'Xung đột Xóa ↔ Sửa: Bạn đã xóa tệp này, nhưng GitHub có bản chỉnh sửa mới',
                                'Delete ↔ Modify Conflict: Deleted locally, modified on GitHub'
                              )
                            : pick(
                                'Xung đột Sửa ↔ Xóa: Bạn đã sửa tệp này, nhưng trên GitHub tệp đã bị xóa',
                                'Modify ↔ Delete Conflict: Modified locally, deleted on GitHub'
                              )}
                        </h3>
                        <p className="text-[12px] opacity-70">
                          {pick(
                            'Chọn giữ lại nội dung hay xóa tệp này khỏi Workspace:',
                            'Choose whether to preserve the modified file or delete it from Workspace:'
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          updateActiveResolution((cur) => ({
                            ...cur,
                            deleteDecision:
                              activeFile.kind === 'delete-modify-local' ? 'keep-remote' : 'keep-local'
                          }));
                        }}
                        style={{
                          background:
                            activeState.deleteDecision === 'keep-local' ||
                            activeState.deleteDecision === 'keep-remote'
                              ? 'radial-gradient(200px circle at 20% 0%, rgba(16, 185, 129, 0.2), transparent 72%), var(--bg-panel-alt)'
                              : 'var(--bg-panel-alt)'
                        }}
                        className="p-4 rounded-2xl text-left space-y-1.5 hover:brightness-105 active:scale-[0.98] transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[12.5px] font-bold text-emerald-400">
                            {activeFile.kind === 'delete-modify-local'
                              ? pick('Khôi phục bản trên GitHub', 'Restore GitHub Version')
                              : pick('Giữ lại bản trên máy', 'Keep Local Version')}
                          </span>
                          {(activeState.deleteDecision === 'keep-local' ||
                            activeState.deleteDecision === 'keep-remote') && (
                            <CheckCircle2 size={15} className="text-emerald-400" />
                          )}
                        </div>
                        <p className="text-[11px] opacity-65">
                          {pick(
                            'Giữ tệp với toàn bộ nội dung chỉnh sửa mới nhất.',
                            'Keep the file with the latest edited content.'
                          )}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          hapticSelection();
                          updateActiveResolution((cur) => ({
                            ...cur,
                            deleteDecision: 'delete'
                          }));
                        }}
                        style={{
                          background:
                            activeState.deleteDecision === 'delete'
                              ? 'radial-gradient(200px circle at 20% 0%, rgba(244, 63, 94, 0.2), transparent 72%), var(--bg-panel-alt)'
                              : 'var(--bg-panel-alt)'
                        }}
                        className="p-4 rounded-2xl text-left space-y-1.5 hover:brightness-105 active:scale-[0.98] transition-all"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[12.5px] font-bold text-rose-400 inline-flex items-center gap-1.5">
                            <Trash2 size={13} />
                            <span>{pick('Xóa tệp khỏi Workspace', 'Delete File')}</span>
                          </span>
                          {activeState.deleteDecision === 'delete' && (
                            <CheckCircle2 size={15} className="text-rose-400" />
                          )}
                        </div>
                        <p className="text-[11px] opacity-65">
                          {pick(
                            'Tự lưu Local Snapshot trước khi xóa để luôn khôi phục được.',
                            'Auto-saves a Local Snapshot before deleting so you can always restore.'
                          )}
                        </p>
                      </button>
                    </div>

                    <div
                      style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 65%, var(--bg-panel))' }}
                      className="rounded-2xl p-3.5 max-h-[260px] overflow-auto no-scrollbar"
                    >
                      <div className="text-[10px] font-mono uppercase tracking-wider opacity-55 mb-2">
                        {activeFile.kind === 'delete-modify-local'
                          ? pick('Nội dung bản GitHub', 'GitHub Content')
                          : pick('Nội dung bản trên máy', 'Local Content')}
                      </div>
                      <pre className="font-mono text-[12px] leading-relaxed whitespace-pre-wrap select-text">
                        {activeFile.remoteContent ?? activeFile.localContent ?? ''}
                      </pre>
                    </div>
                  </div>
                ) : viewMode === 'result' ? (
                  /* ==================== RESULT PREVIEW (EDITABLE) ==================== */
                  <div className="h-full flex flex-col gap-2.5 min-h-[360px]">
                    <div className="flex items-center justify-between gap-2 px-1">
                      <span className="text-[11.5px] opacity-70">
                        {activeState.manualOverrideText !== null
                          ? pick(
                              'Đang dùng bản chỉnh sửa trực tiếp của bạn.',
                              'Using your directly edited merged result.'
                            )
                          : isFileResolved(activeFile, activeState)
                            ? pick(
                                'Bản kết quả gộp đã sạch — bạn có thể chỉnh trực tiếp nếu muốn.',
                                'Merged output is clean — feel free to edit directly below.'
                              )
                            : pick(
                                'Còn đoạn chưa chọn (đánh dấu <<<<<<<). Hãy quay lại tab Từng đoạn hoặc sửa trực tiếp tại đây.',
                                'Unresolved hunks still show <<<<<<< markers. Resolve in Hunks tab or edit directly here.'
                              )}
                      </span>
                      {activeState.manualOverrideText !== null && (
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveResolution((cur) => ({ ...cur, manualOverrideText: null }))
                          }
                          style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--accent-primary)' }}
                          className="h-7 px-3 rounded-full text-[11px] font-semibold shrink-0"
                        >
                          {pick('Dùng lại lựa chọn Hunks', 'Revert to Hunk Choices')}
                        </button>
                      )}
                    </div>
                    <textarea
                      value={
                        activePreviewResult?.action === 'write' ? activePreviewResult.content : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        updateActiveResolution((cur) => ({
                          ...cur,
                          manualOverrideText: val
                        }));
                      }}
                      spellCheck={false}
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        color: 'var(--text-primary)'
                      }}
                      className="flex-1 min-h-[380px] w-full rounded-[18px] p-4 font-mono text-[12.5px] leading-relaxed outline-none resize-none select-text"
                    />
                  </div>
                ) : (
                  /* ==================== HUNK-BY-HUNK 3-WAY VIEW ==================== */
                  <div className="space-y-3">
                    {activeFile.hunks.map((hunk) => {
                      if (hunk.kind === 'common') {
                        const isLong = hunk.localLines.length > 6;
                        const expanded = Boolean(expandedContextIds[`${activeFile.remotePath}:${hunk.id}`]);
                        if (isLong && !expanded) {
                          return (
                            <button
                              key={hunk.id}
                              type="button"
                              onClick={() =>
                                setExpandedContextIds((prev) => ({
                                  ...prev,
                                  [`${activeFile.remotePath}:${hunk.id}`]: true
                                }))
                              }
                              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                              className="w-full py-2 px-3.5 rounded-xl text-[11px] font-mono flex items-center justify-center gap-1.5 opacity-75 hover:opacity-100 transition-opacity"
                            >
                              <ChevronRight size={12} />
                              <span>
                                {pick(
                                  `Hiện ${hunk.localLines.length} dòng trùng nhau (từ dòng ${hunk.baseStartLine})`,
                                  `Expand ${hunk.localLines.length} unchanged lines (line ${hunk.baseStartLine})`
                                )}
                              </span>
                            </button>
                          );
                        }
                        return (
                          <div
                            key={hunk.id}
                            style={{ backgroundColor: 'color-mix(in srgb, var(--bg-panel) 55%, transparent)' }}
                            className="rounded-xl px-3.5 py-2.5 font-mono text-[11.5px] leading-relaxed opacity-65 overflow-x-auto"
                          >
                            {isLong && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedContextIds((prev) => ({
                                    ...prev,
                                    [`${activeFile.remotePath}:${hunk.id}`]: false
                                  }))
                                }
                                className="mb-1.5 text-[10.5px] inline-flex items-center gap-1 opacity-80 hover:opacity-100"
                              >
                                <ChevronDown size={11} />
                                <span>{pick('Thu gọn', 'Collapse')}</span>
                              </button>
                            )}
                            <pre className="whitespace-pre-wrap">{hunk.localLines.join('\n')}</pre>
                          </div>
                        );
                      }

                      if (hunk.kind === 'local-only' || hunk.kind === 'remote-only') {
                        const isLocal = hunk.kind === 'local-only';
                        const lines = isLocal ? hunk.localLines : hunk.remoteLines;
                        return (
                          <div
                            key={hunk.id}
                            style={{
                              backgroundColor: isLocal
                                ? 'rgba(56, 189, 248, 0.09)'
                                : 'rgba(139, 92, 246, 0.1)'
                            }}
                            className="rounded-2xl p-3.5 space-y-2"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span
                                className={`font-bold ${
                                  isLocal ? 'text-sky-400' : 'text-violet-400'
                                }`}
                              >
                                {isLocal
                                  ? pick('✓ Tự gộp thay đổi từ Máy của bạn', '✓ Auto-merged Local change')
                                  : pick('✓ Tự gộp thay đổi từ GitHub', '✓ Auto-merged GitHub change')}
                              </span>
                              <span className="font-mono text-[10px] opacity-55">
                                L{hunk.baseStartLine}
                              </span>
                            </div>
                            <pre className="font-mono text-[12px] leading-relaxed whitespace-pre-wrap select-text overflow-x-auto">
                              {lines.length > 0 ? lines.join('\n') : pick('(đã xóa đoạn này)', '(deleted lines)')}
                            </pre>
                          </div>
                        );
                      }

                      // REAL CONFLICT HUNK
                      const choice = activeState.choices[hunk.id];
                      const resolved = Boolean(choice) || activeState.manualOverrideText !== null;

                      return (
                        <div
                          key={hunk.id}
                          style={{
                            backgroundColor: 'var(--bg-panel)',
                            boxShadow: resolved
                              ? '0 10px 28px -18px rgba(16, 185, 129, 0.45)'
                              : '0 14px 32px -16px rgba(244, 63, 94, 0.35)'
                          }}
                          className="rounded-[20px] p-4 space-y-3"
                        >
                          {/* Hunk Header */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 ${
                                  resolved
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-rose-500/15 text-rose-400'
                                }`}
                              >
                                {resolved ? <Check size={11} /> : <AlertTriangle size={11} />}
                                <span>
                                  {resolved
                                    ? choice === 'local'
                                      ? pick('Đã chọn: Bản máy', 'Chosen: Local')
                                      : choice === 'remote'
                                        ? pick('Đã chọn: GitHub', 'Chosen: GitHub')
                                        : choice === 'both'
                                          ? pick('Đã chọn: Giữ cả hai', 'Chosen: Keep Both')
                                          : pick('Đã sửa thủ công', 'Custom Edit')
                                    : pick('Xung đột tại dòng ' + hunk.baseStartLine, 'Conflict at line ' + hunk.baseStartLine)}
                                </span>
                              </span>
                            </div>

                            {/* 1-Click Resolution Action Pills */}
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <button
                                type="button"
                                onClick={() => handleChooseHunk(hunk, 'local')}
                                style={
                                  choice === 'local'
                                    ? { backgroundColor: '#0284C7', color: '#FFFFFF' }
                                    : { backgroundColor: 'rgba(56, 189, 248, 0.14)', color: '#38BDF8' }
                                }
                                className="h-7 px-3 rounded-full text-[11px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                              >
                                {pick('Giữ bản máy', 'Keep Local')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleChooseHunk(hunk, 'remote')}
                                style={
                                  choice === 'remote'
                                    ? { backgroundColor: '#7C3AED', color: '#FFFFFF' }
                                    : { backgroundColor: 'rgba(139, 92, 246, 0.15)', color: '#A78BFA' }
                                }
                                className="h-7 px-3 rounded-full text-[11px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                              >
                                {pick('Lấy GitHub', 'Take GitHub')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleChooseHunk(hunk, 'both')}
                                style={
                                  choice === 'both'
                                    ? { backgroundColor: '#10B981', color: '#FFFFFF' }
                                    : { backgroundColor: 'rgba(16, 185, 129, 0.14)', color: '#34D399' }
                                }
                                className="h-7 px-3 rounded-full text-[11px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                              >
                                {pick('Giữ cả hai', 'Keep Both')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleChooseHunk(hunk, 'custom')}
                                style={
                                  choice === 'custom'
                                    ? { backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }
                                    : { backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }
                                }
                                className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                              >
                                <Pencil size={10.5} />
                                <span>{pick('Sửa tay', 'Edit')}</span>
                              </button>
                            </div>
                          </div>

                          {/* Dual Side-by-Side Bento Cards: Local vs GitHub */}
                          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                            {/* LOCAL CARD */}
                            <div
                              style={{
                                background:
                                  choice === 'local' || choice === 'both'
                                    ? 'radial-gradient(240px circle at 0% 0%, rgba(56, 189, 248, 0.19), transparent 72%), var(--bg-panel-alt)'
                                    : 'radial-gradient(200px circle at 0% 0%, rgba(56, 189, 248, 0.09), transparent 72%), var(--bg-panel-alt)',
                                opacity: choice && choice !== 'local' && choice !== 'both' ? 0.52 : 1
                              }}
                              className="rounded-[16px] p-3.5 space-y-2 transition-opacity"
                            >
                              <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-sky-400">
                                <span>{pick('Bản trên máy (Local)', 'Local (Your Device)')}</span>
                                <span className="font-mono opacity-75">
                                  {hunk.localLines.length} {pick('dòng', 'lines')}
                                </span>
                              </div>
                              <pre className="font-mono text-[12px] leading-relaxed whitespace-pre-wrap select-text overflow-x-auto">
                                {hunk.localLines.length > 0
                                  ? hunk.localLines.join('\n')
                                  : pick('(trống / đã xóa)', '(empty / deleted)')}
                              </pre>
                            </div>

                            {/* REMOTE CARD */}
                            <div
                              style={{
                                background:
                                  choice === 'remote' || choice === 'both'
                                    ? 'radial-gradient(240px circle at 100% 0%, rgba(168, 85, 247, 0.2), transparent 72%), var(--bg-panel-alt)'
                                    : 'radial-gradient(200px circle at 100% 0%, rgba(168, 85, 247, 0.09), transparent 72%), var(--bg-panel-alt)',
                                opacity: choice && choice !== 'remote' && choice !== 'both' ? 0.52 : 1
                              }}
                              className="rounded-[16px] p-3.5 space-y-2 transition-opacity"
                            >
                              <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-wider text-violet-400">
                                <span>{pick('Bản trên GitHub (Remote)', 'GitHub (Remote)')}</span>
                                <span className="font-mono opacity-75">
                                  {hunk.remoteLines.length} {pick('dòng', 'lines')}
                                </span>
                              </div>
                              <pre className="font-mono text-[12px] leading-relaxed whitespace-pre-wrap select-text overflow-x-auto">
                                {hunk.remoteLines.length > 0
                                  ? hunk.remoteLines.join('\n')
                                  : pick('(trống / đã xóa)', '(empty / deleted)')}
                              </pre>
                            </div>
                          </div>

                          {/* Optional Inline Custom Editor */}
                          {choice === 'custom' && (
                            <div className="space-y-1.5 pt-1">
                              <span className="text-[10.5px] font-semibold opacity-65">
                                {pick('Nội dung tự chỉnh cho đoạn này:', 'Custom merged code for this hunk:')}
                              </span>
                              <textarea
                                value={activeState.customByHunk[hunk.id] ?? ''}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateActiveResolution((cur) => ({
                                    ...cur,
                                    customByHunk: {
                                      ...cur.customByHunk,
                                      [hunk.id]: val
                                    }
                                  }));
                                }}
                                rows={Math.max(4, Math.min(12, (activeState.customByHunk[hunk.id] || '').split('\n').length + 1))}
                                spellCheck={false}
                                style={{
                                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 68%, var(--bg-panel))',
                                  color: 'var(--text-primary)'
                                }}
                                className="w-full rounded-xl p-3 font-mono text-[12px] leading-relaxed outline-none resize-y select-text"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>
          )}
        </div>

        {/* ==================== BORDERLESS FOOTER ==================== */}
        <footer className="px-5 sm:px-7 py-3.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 text-[11.5px] opacity-75">
            <ShieldCheck size={14} className="text-emerald-400 shrink-0" />
            <span>
              {pick(
                `Tự lưu Snapshot an toàn trước khi gộp${
                  plan.cleanRemoteUpdates.length > 0
                    ? ` · kèm ${plan.cleanRemoteUpdates.length} tệp cập nhật sạch từ GitHub`
                    : ''
                }`,
                `Auto-saves Local Snapshots before merging${
                  plan.cleanRemoteUpdates.length > 0
                    ? ` · +${plan.cleanRemoteUpdates.length} clean remote update(s)`
                    : ''
                }`
              )}
            </span>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={applying}
              onClick={onClose}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="h-9 px-4 rounded-full text-[12px] font-semibold hover:brightness-110 active:scale-95 transition-all"
            >
              {pick('Hủy', 'Cancel')}
            </button>
            <button
              type="button"
              disabled={!totals.allDone || applying}
              onClick={() => void handleApplyAll()}
              style={{
                background: totals.allDone
                  ? 'linear-gradient(135deg, var(--accent-primary) 0%, #8B5CF6 100%)'
                  : 'var(--bg-panel-alt)',
                color: totals.allDone ? '#FFFFFF' : 'var(--text-secondary)',
                boxShadow: totals.allDone
                  ? '0 10px 24px -10px color-mix(in srgb, var(--accent-primary) 65%, transparent)'
                  : 'none'
              }}
              className="arena-sheen-card h-9 px-5 rounded-full text-[12.5px] font-bold inline-flex items-center gap-2 hover:brightness-110 active:scale-95 disabled:opacity-55 transition-all"
            >
              <GitMerge size={14} />
              <span>
                {applying
                  ? pick('Đang áp dụng...', 'Applying...')
                  : totals.allDone
                    ? pick('Áp dụng bản gộp & Cập nhật mốc', 'Apply Merge & Update Baseline')
                    : pick(`Còn ${remainingConflicts} xung đột`, `${remainingConflicts} conflict(s) left`)}
              </span>
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};

export default GitConflictResolverModal;
