import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import {
  GitCompare,
  ArrowLeftRight,
  Columns,
  AlignJustify,
  X,
  Camera,
  History,
  RotateCcw,
  Trash2,
  Sparkles,
  Check,
  Clock,
  GitBranch
} from 'lucide-react';
import { SupportedLanguage, WorkspaceFile } from '../../types/ide';
import { FileSnapshot, SnapshotsStoreMap } from '../../services/localSnapshots';
import { useI18n } from '../../utils/i18n';
import { CustomSelect } from '../CustomSelect';

export interface AiDiffProposal {
  filePath: string;
  fileName: string;
  originalContent: string;
  proposedContent: string;
  language?: SupportedLanguage;
}

export interface GitDiffPreview {
  remotePath: string;
  status: 'added' | 'modified' | 'deleted';
  remoteContent: string;
  localContent: string;
  language?: SupportedLanguage;
  branchLabel?: string;
}

export type DiffModalMode = 'snapshots' | 'files' | 'ai-proposal' | 'git-diff';

interface DiffViewerModalProps {
  open: boolean;
  initialMode?: DiffModalMode;
  files: WorkspaceFile[];
  activeFile: WorkspaceFile | null;
  snapshotsStore: SnapshotsStoreMap;
  aiProposal?: AiDiffProposal | null;
  gitDiff?: GitDiffPreview | null;
  monacoTheme: string;
  fontSize: number;
  onSaveSnapshot: (file: WorkspaceFile, label?: string) => void;
  onRestoreSnapshot?: (filePath: string, snapshot: FileSnapshot) => void;
  onDeleteSnapshot?: (filePath: string, snapshotId: string) => void;
  onAcceptAiProposal?: (proposal: AiDiffProposal) => void;
  onClose: () => void;
}

function mapLang(lang?: SupportedLanguage): string {
  switch (lang) {
    case 'c':
      return 'c';
    case 'python':
      return 'python';
    case 'html':
      return 'html';
    case 'css':
      return 'css';
    case 'javascript':
      return 'javascript';
    case 'json':
      return 'json';
    case 'markdown':
      return 'markdown';
    default:
      return 'cpp';
  }
}

function formatSnapTime(ts: number, isEn: boolean): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return isEn ? 'Just now' : 'Vừa xong';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isEn ? `${mins}m ago` : `${mins} phút trước`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isEn ? `${hrs}h ago` : `${hrs} giờ trước`;
  return new Date(ts).toLocaleString(isEn ? 'en-US' : 'vi-VN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

export const DiffViewerModal: React.FC<DiffViewerModalProps> = ({
  open,
  initialMode = 'snapshots',
  files,
  activeFile,
  snapshotsStore,
  aiProposal = null,
  gitDiff = null,
  monacoTheme,
  fontSize,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  onAcceptAiProposal,
  onClose
}) => {
  const { pick, isEn } = useI18n();
  const editableFiles = useMemo(() => files.filter((f) => f.language !== 'asset'), [files]);

  const [mode, setMode] = useState<DiffModalMode>(initialMode);
  const [leftPath, setLeftPath] = useState<string>('');
  const [rightPath, setRightPath] = useState<string>('');
  const [selectedSnapshotId, setSelectedSnapshotId] = useState<string | null>(null);
  const [snapshotLabelDraft, setSnapshotLabelDraft] = useState('');
  const [sideBySide, setSideBySide] = useState<boolean>(true);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setVisible(true));
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = window.setTimeout(() => setMounted(false), 260);
    return () => window.clearTimeout(t);
  }, [open]);

  const hostRef = useRef<HTMLDivElement | null>(null);
  const diffEditorRef = useRef<monaco.editor.IStandaloneDiffEditor | null>(null);
  const modelsRef = useRef<{
    original: monaco.editor.ITextModel | null;
    modified: monaco.editor.ITextModel | null;
  }>({ original: null, modified: null });

  const targetFile = useMemo(
    () => editableFiles.find((f) => f.path === rightPath) || activeFile || editableFiles[0] || null,
    [editableFiles, rightPath, activeFile]
  );

  const fileSnapshots = useMemo<FileSnapshot[]>(() => {
    if (!targetFile) return [];
    return snapshotsStore[targetFile.path] || [];
  }, [snapshotsStore, targetFile]);

  // Sync defaults whenever modal opens or aiProposal / gitDiff changes
  useEffect(() => {
    if (!open) return;
    if (aiProposal) {
      setMode('ai-proposal');
      return;
    }
    if (gitDiff) {
      setMode('git-diff');
      return;
    }
    const current = activeFile && activeFile.language !== 'asset' ? activeFile : editableFiles[0];
    if (current) {
      setRightPath(current.path);
      const other = editableFiles.find((f) => f.path !== current.path);
      setLeftPath(other ? other.path : current.path);
      const list = snapshotsStore[current.path] || [];
      setSelectedSnapshotId(list[0]?.id || null);
      setMode(initialMode === 'files' ? 'files' : 'snapshots');
    } else {
      setMode('files');
    }
  }, [open, aiProposal, gitDiff, activeFile?.path, initialMode]);

  // Keep selectedSnapshotId valid when snapshots update
  useEffect(() => {
    if (fileSnapshots.length === 0) {
      setSelectedSnapshotId(null);
      return;
    }
    if (!selectedSnapshotId || !fileSnapshots.some((s) => s.id === selectedSnapshotId)) {
      setSelectedSnapshotId(fileSnapshots[0].id);
    }
  }, [fileSnapshots, selectedSnapshotId]);

  const activeSnapshot = useMemo(
    () => fileSnapshots.find((s) => s.id === selectedSnapshotId) || fileSnapshots[0] || null,
    [fileSnapshots, selectedSnapshotId]
  );

  const { leftContent, rightContent, lang } = useMemo(() => {
    if (mode === 'git-diff' && gitDiff) {
      return {
        leftContent: gitDiff.remoteContent,
        rightContent: gitDiff.localContent,
        lang: mapLang(gitDiff.language || targetFile?.language)
      };
    }
    if (mode === 'ai-proposal' && aiProposal) {
      return {
        leftContent: aiProposal.originalContent,
        rightContent: aiProposal.proposedContent,
        lang: mapLang(aiProposal.language || targetFile?.language)
      };
    }
    if (mode === 'snapshots') {
      return {
        leftContent: activeSnapshot ? activeSnapshot.content : targetFile?.content || '',
        rightContent: targetFile?.content || '',
        lang: mapLang(targetFile?.language)
      };
    }
    const leftFile = editableFiles.find((f) => f.path === leftPath);
    return {
      leftContent: leftFile?.content || '',
      rightContent: targetFile?.content || '',
      lang: mapLang(targetFile?.language || leftFile?.language)
    };
  }, [mode, gitDiff, aiProposal, activeSnapshot, targetFile, editableFiles, leftPath]);

  useEffect(() => {
    if (!mounted || !hostRef.current) return;

    const diffEditor = monaco.editor.createDiffEditor(hostRef.current, {
      theme: monacoTheme,
      automaticLayout: true,
      readOnly: true,
      renderSideBySide: sideBySide,
      renderOverviewRuler: false,
      overviewRulerBorder: false,
      hideCursorInOverviewRuler: true,
      fontSize,
      fontFamily: "'JetBrains Mono', monospace",
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      smoothScrolling: true,
      scrollbar: {
        verticalScrollbarSize: 6,
        horizontalScrollbarSize: 6,
        verticalSliderSize: 4,
        horizontalSliderSize: 4,
        useShadows: false,
        alwaysConsumeMouseWheel: false
      },
      padding: { top: 12, bottom: 12 }
    });
    diffEditorRef.current = diffEditor;

    const origModel = monaco.editor.createModel(leftContent, lang);
    const modModel = monaco.editor.createModel(rightContent, lang);
    modelsRef.current = { original: origModel, modified: modModel };
    diffEditor.setModel({ original: origModel, modified: modModel });

    return () => {
      diffEditor.setModel(null);
      origModel.dispose();
      modModel.dispose();
      diffEditor.dispose();
      diffEditorRef.current = null;
      modelsRef.current = { original: null, modified: null };
    };
  }, [mounted]);

  useEffect(() => {
    const diffEditor = diffEditorRef.current;
    if (!diffEditor || !mounted) return;

    diffEditor.updateOptions({
      renderSideBySide: sideBySide,
      fontSize
    });
    monaco.editor.setTheme(monacoTheme);

    const prevOrig = modelsRef.current.original;
    const prevMod = modelsRef.current.modified;

    const nextOrig = monaco.editor.createModel(leftContent, lang);
    const nextMod = monaco.editor.createModel(rightContent, lang);
    modelsRef.current = { original: nextOrig, modified: nextMod };
    diffEditor.setModel({ original: nextOrig, modified: nextMod });

    prevOrig?.dispose();
    prevMod?.dispose();
  }, [leftContent, rightContent, lang, sideBySide, monacoTheme, fontSize, mounted]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!mounted) return null;

  const isAiMode = mode === 'ai-proposal' && Boolean(aiProposal);
  const isGitMode = mode === 'git-diff' && Boolean(gitDiff);
  const isSnapshotsMode = mode === 'snapshots';

  return (
    <div
      style={{
        opacity: visible ? 1 : 0,
        transition: 'opacity 0.24s cubic-bezier(0.22, 1, 0.36, 1)',
        paddingTop: 'max(14px, env(safe-area-inset-top))',
        paddingRight: 'max(14px, env(safe-area-inset-right))',
        paddingBottom: 'max(14px, env(safe-area-inset-bottom))',
        paddingLeft: 'max(14px, env(safe-area-inset-left))'
      }}
      className={`fixed inset-0 z-50 bg-black/55 backdrop-blur-md flex items-center justify-center ${
        visible ? '' : 'pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-panel) 92%, transparent)',
          backdropFilter: 'blur(36px) saturate(185%)',
          WebkitBackdropFilter: 'blur(36px) saturate(185%)',
          boxShadow: '0 32px 84px -20px rgba(0, 0, 0, 0.62)',
          color: 'var(--text-primary)',
          opacity: visible ? 1 : 0,
          transform: visible
            ? 'translate3d(0, 0, 0) scale(1)'
            : 'translate3d(0, 18px, 0) scale(0.95)',
          transition: 'transform 0.34s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.22s ease'
        }}
        className="w-full max-w-6xl h-[86vh] rounded-[24px] overflow-hidden flex flex-col"
      >
        {/* BORDERLESS APPLE HEADER */}
        <div
          style={{ backgroundColor: 'color-mix(in srgb, var(--bg-panel-alt) 55%, transparent)' }}
          className="px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 shrink-0"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              style={{
                backgroundColor: isAiMode
                  ? 'rgba(16, 185, 129, 0.16)'
                  : 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                color: isAiMode ? '#10B981' : 'var(--accent-primary)'
              }}
              className="w-8 h-8 rounded-[10px] flex items-center justify-center shrink-0"
            >
              {isAiMode ? (
                <Sparkles size={15} />
              ) : isGitMode ? (
                <GitBranch size={15} />
              ) : isSnapshotsMode ? (
                <History size={15} />
              ) : (
                <GitCompare size={15} />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-bold tracking-tight truncate">
                {isAiMode
                  ? pick(`Xem trước bản sửa AI · ${aiProposal?.fileName}`, `AI Diff Preview · ${aiProposal?.fileName}`)
                  : isGitMode
                    ? pick(`GitHub Diff · ${gitDiff?.remotePath}`, `GitHub Diff · ${gitDiff?.remotePath}`)
                    : isSnapshotsMode
                      ? pick('Lịch sử mốc (Local Snapshots)', 'Local Snapshots History')
                      : pick('So sánh mã nguồn (Diff)', 'Compare Files (Diff)')}
              </div>
              {isAiMode && (
                <div className="text-[11px] opacity-70 truncate" style={{ color: 'var(--text-secondary)' }}>
                  {pick(
                    'Trái: mã hiện tại · Phải: đề xuất từ Gemini (tự lưu mốc trước khi áp dụng)',
                    'Left: current code · Right: Gemini proposal (auto-saves snapshot before apply)'
                  )}
                </div>
              )}
              {isGitMode && gitDiff && (
                <div className="text-[11px] opacity-70 truncate" style={{ color: 'var(--text-secondary)' }}>
                  {pick(
                    `Trái: GitHub (${gitDiff.branchLabel || 'remote'}) · Phải: Workspace hiện tại`,
                    `Left: GitHub (${gitDiff.branchLabel || 'remote'}) · Right: Local Workspace`
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Mode Switcher (when not reviewing an AI proposal or Git Diff) */}
          {!isAiMode && !isGitMode && (
            <div className="flex items-center gap-2 flex-wrap">
              <div className="ios-segment-track p-0.5 rounded-full flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => setMode('snapshots')}
                  style={isSnapshotsMode ? undefined : { color: 'var(--text-secondary)' }}
                  className={`h-7 px-3 rounded-full text-[11.5px] flex items-center gap-1.5 transition-all ${
                    isSnapshotsMode
                      ? 'ios-segment-active font-semibold'
                      : 'font-medium hover:text-[var(--text-primary)]'
                  }`}
                >
                  <History size={12} />
                  <span>{pick('Lịch sử mốc', 'Snapshots')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('files')}
                  style={!isSnapshotsMode ? undefined : { color: 'var(--text-secondary)' }}
                  className={`h-7 px-3 rounded-full text-[11.5px] flex items-center gap-1.5 transition-all ${
                    !isSnapshotsMode
                      ? 'ios-segment-active font-semibold'
                      : 'font-medium hover:text-[var(--text-primary)]'
                  }`}
                >
                  <GitCompare size={12} />
                  <span>{pick('So sánh 2 tệp', 'Compare Files')}</span>
                </button>
              </div>

              {mode === 'files' && (
                <div className="flex items-center gap-1.5">
                  <CustomSelect
                    value={leftPath}
                    onChange={(val) => setLeftPath(val)}
                    align="left"
                    maxMenuWidth={240}
                    className="max-w-[175px]"
                    options={editableFiles.map((f) => ({ value: f.path, label: f.path }))}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!targetFile) return;
                      const prevL = leftPath;
                      setLeftPath(targetFile.path);
                      setRightPath(prevL);
                    }}
                    style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                    className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 transition-colors"
                    title={pick('Đổi chỗ Trái ↔ Phải', 'Swap Left ↔ Right')}
                  >
                    <ArrowLeftRight size={12.5} />
                  </button>
                  <CustomSelect
                    value={targetFile?.path || ''}
                    onChange={(val) => setRightPath(val)}
                    align="left"
                    maxMenuWidth={240}
                    className="max-w-[175px]"
                    options={editableFiles.map((f) => ({ value: f.path, label: f.path }))}
                  />
                </div>
              )}
            </div>
          )}

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setSideBySide((v) => !v)}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
              className="h-8 px-3 rounded-full hover:bg-[var(--bg-elevated)] text-[11.5px] font-medium flex items-center gap-1.5 transition-colors"
              title={pick('Chuyển chế độ Song song / Gộp dòng', 'Toggle Side-by-side / Inline')}
            >
              {sideBySide ? <Columns size={13} /> : <AlignJustify size={13} />}
              <span className="hidden sm:inline">
                {sideBySide ? pick('Song song', 'Side-by-side') : pick('Gộp dòng', 'Inline')}
              </span>
            </button>

            {isAiMode && aiProposal && onAcceptAiProposal && (
              <button
                type="button"
                onClick={() => onAcceptAiProposal(aiProposal)}
                style={{
                  backgroundColor: '#10B981',
                  boxShadow: '0 8px 20px -8px rgba(16, 185, 129, 0.55)'
                }}
                className="h-8 px-4 rounded-full text-white text-[12px] font-semibold flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
              >
                <Check size={14} strokeWidth={2.5} />
                <span>{pick('Chấp nhận & Áp dụng', 'Accept & Apply')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-8 h-8 rounded-full hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
              title={pick('Đóng (Esc)', 'Close (Esc)')}
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* BODY: OPTIONAL SNAPSHOT TIMELINE RAIL + MONACO DIFF EDITOR */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden p-2.5 gap-2.5">
          {isSnapshotsMode && (
            <aside
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="w-full md:w-[256px] max-h-[190px] md:max-h-none rounded-[18px] p-3 flex flex-col gap-2.5 shrink-0 overflow-hidden"
            >
              {/* Select target file & save new named snapshot */}
              <div className="space-y-2 shrink-0">
                <CustomSelect
                  value={targetFile?.path || ''}
                  onChange={(val) => setRightPath(val)}
                  align="left"
                  maxMenuWidth={240}
                  options={editableFiles.map((f) => ({ value: f.path, label: f.name }))}
                />

                {targetFile && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onSaveSnapshot(
                        targetFile,
                        snapshotLabelDraft.trim() || pick('Mốc thủ công', 'Manual snapshot')
                      );
                      setSnapshotLabelDraft('');
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={snapshotLabelDraft}
                      onChange={(e) => setSnapshotLabelDraft(e.target.value)}
                      placeholder={pick('Tên mốc (tùy chọn)...', 'Snapshot label...')}
                      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-full text-[11.5px] outline-none placeholder:opacity-50"
                    />
                    <button
                      type="submit"
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        boxShadow: '0 6px 14px -6px var(--accent-glow)'
                      }}
                      className="h-8 px-2.5 rounded-full text-white text-[11px] font-semibold flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0"
                      title={pick('Lưu mốc hiện tại', 'Save snapshot')}
                    >
                      <Camera size={12} />
                      <span>{pick('Lưu', 'Save')}</span>
                    </button>
                  </form>
                )}
              </div>

              {/* Timeline List */}
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1">
                {fileSnapshots.length === 0 ? (
                  <div
                    className="py-6 px-2 text-center text-[11.5px] opacity-65 leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {pick(
                      'Chưa có mốc nào cho tệp này. Bấm "Lưu" để chụp phiên bản hiện tại.',
                      'No snapshots yet. Tap "Save" to bookmark current code.'
                    )}
                  </div>
                ) : (
                  fileSnapshots.map((snap) => {
                    const selected = activeSnapshot?.id === snap.id;
                    const linesCount = snap.content ? snap.content.split('\n').length : 0;
                    return (
                      <div
                        key={snap.id}
                        onClick={() => setSelectedSnapshotId(snap.id)}
                        style={{
                          backgroundColor: selected
                            ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))'
                            : 'transparent'
                        }}
                        className="group px-2.5 py-2 rounded-[12px] cursor-pointer hover:bg-[var(--bg-panel)] transition-colors flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            {snap.source === 'pre-ai' ? (
                              <Sparkles size={11} className="text-violet-400 shrink-0" />
                            ) : (
                              <Clock
                                size={11}
                                style={{
                                  color: selected ? 'var(--accent-primary)' : 'var(--text-secondary)'
                                }}
                                className="shrink-0"
                              />
                            )}
                            <span
                              className="text-[12px] font-semibold truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {snap.label}
                            </span>
                          </div>
                          <div
                            className="text-[10.5px] mt-0.5 opacity-65 flex items-center gap-1.5"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            <span>{formatSnapTime(snap.createdAt, isEn)}</span>
                            <span>·</span>
                            <span className="font-mono">{linesCount}L</span>
                          </div>
                        </div>

                        {onDeleteSnapshot && targetFile && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteSnapshot(targetFile.path, snap.id);
                            }}
                            style={{ color: 'var(--text-secondary)' }}
                            className="w-6 h-6 rounded-full opacity-0 group-hover:opacity-100 hover:bg-rose-500/15 hover:text-rose-400 flex items-center justify-center transition-all shrink-0"
                            title={pick('Xóa mốc này', 'Delete snapshot')}
                          >
                            <Trash2 size={11.5} />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Restore Selected Snapshot Button */}
              {activeSnapshot && targetFile && onRestoreSnapshot && (
                <button
                  type="button"
                  onClick={() => onRestoreSnapshot(targetFile.path, activeSnapshot)}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                    color: 'var(--accent-primary)'
                  }}
                  className="h-9 px-3 rounded-full text-[12px] font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
                >
                  <RotateCcw size={13} />
                  <span>{pick('Khôi phục mốc này', 'Restore this snapshot')}</span>
                </button>
              )}
            </aside>
          )}

          {/* MONACO DIFF VIEWER HOST */}
          <div
            style={{ backgroundColor: 'var(--editor-bg)' }}
            className="flex-1 min-h-0 rounded-[18px] overflow-hidden"
          >
            <div ref={hostRef} className="w-full h-full" />
          </div>
        </div>
      </div>
    </div>
  );
};
