import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Copy,
  Check,
  Trash2,
  Square,
  Send,
  ChevronDown,
  ChevronUp,
  X,
  Play,
  Plus,
  FlaskConical,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  PanelRight,
  PanelBottom,
  Sparkles,
  Bug,
  Clock,
  ClipboardPaste,
  BookOpen,
  Zap,
  Activity,
  ShieldAlert,
  PictureInPicture2,
  Terminal as TerminalIcon
} from 'lucide-react';
import { ExecutionMode, IdeDiagnostic, TestCaseItem, TestCaseResult } from '../types/ide';
import { useI18n } from '../utils/i18n';
import { computeLineDiff, parseSamplesFromText } from '../utils/ojSampleParser';

export interface TerminalChunk {
  type: 'status' | 'stdout' | 'stderr' | 'stdin';
  text: string;
}

interface BottomPanelProps {
  mode: ExecutionMode;
  logs: TerminalChunk[];
  diagnostics: IdeDiagnostic[];
  isRunning: boolean;
  isWaitingForInput?: boolean;
  lastElapsedMs?: number | null;
  stdinPreset: string;
  autoEof: boolean;
  testCases?: TestCaseItem[];
  testResults?: Record<string, TestCaseResult>;
  isRunningTests?: boolean;
  onChangeTestCases?: (next: TestCaseItem[]) => void;
  onRunAllTests?: () => void;
  onRunSingleTest?: (testCase: TestCaseItem) => void;
  onChangeStdinPreset: (val: string) => void;
  onChangeAutoEof: (val: boolean) => void;
  onRunWithInput: () => void;
  onSendStdin: (line: string) => void;
  onSendEof: () => void;
  onKill: () => void;
  onClear: () => void;
  onJumpToDiagnostic: (diag: IdeDiagnostic) => void;
  onClose?: () => void;
  isSheet?: boolean;
  dockPosition?: 'bottom' | 'right';
  onToggleDockPosition?: () => void;
  onPopOutPip?: () => void;
  requestedTab?: { tab: 'terminal' | 'input' | 'tests' | 'problems'; seq: number } | null;
  hideVirtualKeyboard?: boolean;
  onAskAiError?: () => void;
  isCppOrC?: boolean;
  debugLocal?: boolean;
  onToggleDebugLocal?: () => void;
  sanitizer?: boolean;
  onToggleSanitizer?: () => void;
  timeLimitMs?: number;
  onChangeTimeLimitMs?: (ms: number) => void;
  onOpenStressTester?: () => void;
  onOpenStlCheatSheet?: () => void;
  vizFrameCount?: number;
  onOpenVisualizer?: () => void;
  onAskAiEdgeTests?: () => void;
  onExplainFailedTest?: (testCase: TestCaseItem, result: TestCaseResult) => void;
}

export const BottomPanel: React.FC<BottomPanelProps> = ({
  mode,
  logs,
  diagnostics,
  isRunning,
  isWaitingForInput = false,
  lastElapsedMs = null,
  stdinPreset,
  autoEof,
  testCases = [],
  testResults = {},
  isRunningTests = false,
  onChangeTestCases,
  onRunAllTests,
  onRunSingleTest,
  onChangeStdinPreset,
  onChangeAutoEof,
  onRunWithInput,
  onSendStdin,
  onSendEof,
  onKill,
  onClear,
  onJumpToDiagnostic,
  onClose,
  isSheet = false,
  dockPosition = 'bottom',
  onToggleDockPosition,
  onPopOutPip,
  requestedTab = null,
  hideVirtualKeyboard = false,
  onAskAiError,
  isCppOrC = false,
  debugLocal = false,
  onToggleDebugLocal,
  sanitizer = false,
  onToggleSanitizer,
  timeLimitMs = 2000,
  onChangeTimeLimitMs,
  onOpenStressTester,
  onOpenStlCheatSheet,
  vizFrameCount = 0,
  onOpenVisualizer,
  onAskAiEdgeTests,
  onExplainFailedTest
}) => {
  const { pick } = useI18n();
  const [activeTab, setActiveTab] = useState<'terminal' | 'input' | 'tests' | 'problems'>('terminal');
  const [stdinText, setStdinText] = useState('');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [pasteParserOpen, setPasteParserOpen] = useState(false);
  const [rawPasteSample, setRawPasteSample] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);
  const stdinInputRef = useRef<HTMLInputElement>(null);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [tabPill, setTabPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false
  });

  const parsedPastedSamples = pasteParserOpen ? parseSamplesFromText(rawPasteSample) : [];

  const handleImportPastedSamples = () => {
    if (!onChangeTestCases || parsedPastedSamples.length === 0) return;
    const base = testCases.length;
    const created: TestCaseItem[] = parsedPastedSamples.map((s, idx) => ({
      id: `tc_parse_${Date.now()}_${idx}`,
      name: `Test #${base + idx + 1}`,
      input: s.input,
      expectedOutput: s.expectedOutput
    }));
    onChangeTestCases([...testCases, ...created]);
    setRawPasteSample('');
    setPasteParserOpen(false);
  };

  useEffect(() => {
    if (requestedTab?.tab) {
      setActiveTab(requestedTab.tab);
    }
  }, [requestedTab?.seq]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, isRunning, isWaitingForInput]);

  useEffect(() => {
    if (activeTab === 'terminal' && (isWaitingForInput || (isRunning && mode === 'local'))) {
      stdinInputRef.current?.focus();
    }
  }, [isRunning, isWaitingForInput, activeTab, mode]);

  const handleCopy = async () => {
    const plain = logs.map((l) => l.text).join('');
    await navigator.clipboard.writeText(plain);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  const submitStdin = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'standalone' && !isWaitingForInput) {
      const nextPreset = stdinPreset ? `${stdinPreset}\n${stdinText}` : stdinText;
      onChangeStdinPreset(nextPreset);
      setStdinText('');
      return;
    }
    onSendStdin(stdinText + '\n');
    setStdinText('');
  };

  const hasPresetInput = stdinPreset.trim().length > 0;

  const passedCount = testCases.filter((tc) => testResults[tc.id]?.status === 'ac').length;
  const judgedCount = testCases.filter((tc) => {
    const st = testResults[tc.id]?.status;
    return st === 'ac' || st === 'wa' || st === 'err';
  }).length;

  useLayoutEffect(() => {
    const measure = () => {
      const btn = tabBtnRefs.current[activeTab];
      if (!btn) return;
      setTabPill({
        left: btn.offsetLeft,
        width: btn.offsetWidth,
        ready: true
      });
    };
    measure();
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [activeTab, hasPresetInput, judgedCount, passedCount, testCases.length, diagnostics.length, Boolean(onChangeTestCases), dockPosition]);

  const handleAddTestCase = () => {
    if (!onChangeTestCases) return;
    const nextIdx = testCases.length + 1;
    onChangeTestCases([
      ...testCases,
      {
        id: `tc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `Test #${nextIdx}`,
        input: '',
        expectedOutput: ''
      }
    ]);
  };

  const handleUpdateTestCase = (id: string, patch: Partial<TestCaseItem>) => {
    if (!onChangeTestCases) return;
    onChangeTestCases(testCases.map((tc) => (tc.id === id ? { ...tc, ...patch } : tc)));
  };

  const handleDeleteTestCase = (id: string) => {
    if (!onChangeTestCases) return;
    onChangeTestCases(testCases.filter((tc) => tc.id !== id));
  };

  const isApplePlatform =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const runShortcutLabel = isApplePlatform ? '⌘Enter' : 'Ctrl+Enter';

  const tabBtn = (
    id: 'terminal' | 'input' | 'tests' | 'problems',
    label: string,
    badge?: React.ReactNode
  ) => {
    const active = activeTab === id;
    return (
      <button
        key={id}
        ref={(el) => {
          tabBtnRefs.current[id] = el;
        }}
        type="button"
        onClick={() => setActiveTab(id)}
        style={{
          color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
        }}
        className={`relative z-10 h-7 px-3 rounded-full flex items-center gap-1.5 text-[11.5px] transition-colors shrink-0 ${
          active
            ? 'font-semibold'
            : 'font-medium opacity-75 hover:opacity-100 hover:text-[var(--text-primary)]'
        }`}
      >
        <span>{label}</span>
        {badge}
      </button>
    );
  };

  const handlePasteToStdin = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) onChangeStdinPreset(text);
    } catch {
      // Clipboard read not permitted in current context
    }
  };

  const stdinLineCount = stdinPreset ? stdinPreset.replace(/\r/g, '').split('\n').length : 0;

  return (
    <div
      style={{
        background:
          'radial-gradient(300px circle at 8% 0%, color-mix(in srgb, var(--accent-primary) 7%, transparent), transparent 68%), var(--bg-panel)',
        color: 'var(--text-primary)'
      }}
      className={`flex flex-col ${
        isSheet
          ? expanded
            ? 'h-[78dvh] max-h-[calc(100dvh-56px)]'
            : 'h-[54dvh] max-h-[calc(100dvh-64px)]'
          : 'h-full min-h-0'
      }`}
    >
      {/* Unified Apple Sequoia Segmented Pill Header with Elastic Sliding Pill */}
      <div className="h-12 px-3 flex items-center justify-between select-none shrink-0 gap-2">
        <div className="min-w-0 flex-1 overflow-x-auto no-scrollbar py-0.5">
          <div
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="relative inline-flex items-center p-[3px] rounded-full"
          >
            {tabPill.ready && tabPill.width > 0 && (
              <div
                aria-hidden="true"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  boxShadow:
                    '0 4px 14px -5px rgba(0, 0, 0, 0.42), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 8%, transparent)',
                  transform: `translate3d(${tabPill.left}px, 0, 0)`,
                  width: tabPill.width,
                  transition:
                    'transform 0.34s cubic-bezier(0.32, 1.18, 0.38, 1), width 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'transform, width'
                }}
                className="pointer-events-none absolute left-0 top-[3px] bottom-[3px] rounded-full z-0"
              />
            )}
            {tabBtn('terminal', 'Console')}
            {tabBtn(
              'input',
              'Input',
              hasPresetInput && (
                <span
                  style={{ boxShadow: '0 0 8px rgba(52, 211, 153, 0.7)' }}
                  className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                  title={pick('Đang có dữ liệu Input', 'Has preset input')}
                />
              )
            )}
            {onChangeTestCases &&
              tabBtn(
                'tests',
                'Tests',
                judgedCount > 0 ? (
                  <span
                    className={`px-1.5 py-[1px] rounded-full text-[9.5px] font-bold tabular-nums ${
                      passedCount === testCases.length
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : 'bg-rose-500/20 text-rose-400'
                    }`}
                  >
                    {passedCount}/{testCases.length}
                  </span>
                ) : testCases.length > 0 ? (
                  <span
                    style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
                    className="px-1.5 rounded-full text-[9.5px] font-semibold tabular-nums"
                  >
                    {testCases.length}
                  </span>
                ) : null
              )}
            {tabBtn(
              'problems',
              'Problems',
              diagnostics.length > 0 && (
                <span className="px-1.5 rounded-full bg-rose-500/20 text-rose-400 text-[9.5px] font-bold tabular-nums">
                  {diagnostics.length}
                </span>
              )
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onAskAiError &&
            !isRunning &&
            (diagnostics.some((d) => d.severity === 'error') ||
              logs.some(
                (l) =>
                  l.type === 'stderr' &&
                  l.text
                    .split('\n')
                    .some((line) => line.trim().length > 0 && !line.trim().startsWith('[DBG]'))
              )) && (
              <button
                type="button"
                onClick={onAskAiError}
                style={{
                  background:
                    'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 22%, var(--bg-panel-alt)) 0%, color-mix(in srgb, var(--accent-secondary) 18%, var(--bg-panel-alt)) 100%)',
                  color: 'var(--accent-primary)',
                  boxShadow: '0 6px 16px -8px var(--accent-glow)'
                }}
                className="h-7 px-3 rounded-full text-[11px] font-bold flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
                title={pick('Mở Trợ lý AI Gemini để giải thích và gợi ý sửa lỗi này', 'Ask Gemini AI to explain & fix this error')}
              >
                <Sparkles size={11.5} />
                <span>{pick('Hỏi AI', 'Ask AI')}</span>
              </button>
            )}

          {(isRunning || isWaitingForInput || lastElapsedMs !== null) && (
            <span
              style={{
                backgroundColor: 'var(--bg-panel-alt)',
                color: isWaitingForInput
                  ? '#10B981'
                  : isRunning
                    ? 'var(--accent-secondary)'
                    : 'var(--text-secondary)'
              }}
              className="hidden md:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[10.5px] font-mono font-semibold tabular-nums"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isWaitingForInput
                    ? 'bg-emerald-400 animate-pulse'
                    : isRunning
                      ? 'bg-sky-400 animate-pulse'
                      : 'bg-emerald-400'
                }`}
              />
              {isWaitingForInput ? pick('Đang chờ...', 'Waiting...') : isRunning ? 'Running...' : `${lastElapsedMs}ms`}
            </span>
          )}

          {(isRunning || isWaitingForInput) && (
            <button
              onClick={onKill}
              title={pick('Dừng tiến trình', 'Stop process')}
              className="w-7 h-7 flex items-center justify-center rounded-full bg-rose-500/15 hover:bg-rose-500/25 text-rose-400 active:scale-90 transition-all"
            >
              <Square size={11} fill="currentColor" />
            </button>
          )}

          {/* Sculpted Utility Pill Cluster */}
          <div
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="flex items-center gap-0.5 p-[3px] rounded-full"
          >
            <button
              onClick={handleCopy}
              title={pick('Chép đầu ra', 'Copy Output')}
              style={{ color: 'var(--text-secondary)' }}
              className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
            >
              {copied ? <Check size={12} className="text-emerald-400" /> : <Copy size={12} />}
            </button>
            <button
              onClick={onClear}
              title={pick('Xóa Console', 'Clear Console')}
              style={{ color: 'var(--text-secondary)' }}
              className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
            >
              <Trash2 size={12} />
            </button>
            {onPopOutPip && !isSheet && (
              <button
                onClick={onPopOutPip}
                title={pick('Tách nổi Console thành cửa sổ PiP kéo thả tự do', 'Pop out Console as Floating PiP Window')}
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--accent-primary)] active:scale-90 transition-all"
              >
                <PictureInPicture2 size={12} />
              </button>
            )}
            {onToggleDockPosition && !isSheet && (
              <button
                onClick={onToggleDockPosition}
                title={
                  dockPosition === 'right'
                    ? pick('Chuyển Console xuống Dưới đáy (⌘⌥J)', 'Dock Console to Bottom (⌘⌥J)')
                    : pick('Gắn Console sang Bên phải (⌘⌥J)', 'Dock Console to Right (⌘⌥J)')
                }
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
              >
                {dockPosition === 'right' ? <PanelBottom size={12} /> : <PanelRight size={12} />}
              </button>
            )}
            {isSheet && (
              <button
                onClick={() => setExpanded((v) => !v)}
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
              >
                {expanded ? <ChevronDown size={13.5} /> : <ChevronUp size={13.5} />}
              </button>
            )}
            {onClose && (
              <button
                onClick={onClose}
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-rose-500/15 hover:text-rose-400 active:scale-90 transition-all"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dedicated C++ Tools Micro-Bar — Shown ONLY on Console tab so Input/Problems stay clean & uncluttered */}
      {isCppOrC && activeTab === 'terminal' && (onToggleDebugLocal || onToggleSanitizer || onOpenStlCheatSheet || onOpenVisualizer) && (
        <div className="px-3 pb-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
          {onToggleDebugLocal && (
            <button
              type="button"
              onClick={onToggleDebugLocal}
              style={{
                backgroundColor: debugLocal
                  ? 'rgba(139, 92, 246, 0.16)'
                  : 'var(--bg-panel-alt)',
                color: debugLocal ? '#C4B5FD' : 'var(--text-secondary)'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-mono font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
              title={pick(
                'Bật/tắt cờ -DLOCAL cho #include "debug.h" (dbg(...)) khi chạy thử',
                'Toggle -DLOCAL flag for #include "debug.h" (dbg(...)) output'
              )}
            >
              {debugLocal ? (
                <span className="w-1.5 h-1.5 rounded-full bg-violet-400 shadow-[0_0_8px_#a78bfa]" />
              ) : (
                <Bug size={10.5} />
              )}
              <span>-DLOCAL</span>
            </button>
          )}

          {onToggleSanitizer && (
            <button
              type="button"
              onClick={onToggleSanitizer}
              style={{
                backgroundColor: sanitizer
                  ? 'rgba(244, 63, 94, 0.16)'
                  : 'var(--bg-panel-alt)',
                color: sanitizer ? '#FDA4AF' : 'var(--text-secondary)'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-mono font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
              title={pick(
                'Bật/tắt AddressSanitizer + UBSan (-fsanitize=address,undefined) để bắt tràn mảng & tràn số int trên Cloud GCC',
                'Toggle ASan + UBSan (-fsanitize=address,undefined) to catch out-of-bounds & int overflow on Cloud GCC'
              )}
            >
              {sanitizer ? (
                <span className="w-1.5 h-1.5 rounded-full bg-rose-400 shadow-[0_0_8px_#fb7185]" />
              ) : (
                <ShieldAlert size={10.5} />
              )}
              <span>ASan</span>
            </button>
          )}

          {(onToggleDebugLocal || onToggleSanitizer) && (onOpenStlCheatSheet || onOpenVisualizer) && (
            <span
              style={{ backgroundColor: 'var(--text-secondary)' }}
              className="w-1 h-1 rounded-full opacity-25 mx-0.5 shrink-0"
              aria-hidden="true"
            />
          )}

          {onOpenStlCheatSheet && (
            <button
              type="button"
              onClick={onOpenStlCheatSheet}
              style={{
                backgroundColor: 'var(--bg-panel-alt)',
                color: 'var(--text-secondary)'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all shrink-0"
              title={pick('Tra nhanh C++ STL & độ phức tạp O(...) offline', 'Offline C++ STL Cheat Sheet')}
            >
              <BookOpen size={10.5} />
              <span>STL</span>
            </button>
          )}

          {onOpenVisualizer && (
            <button
              type="button"
              onClick={onOpenVisualizer}
              style={{
                backgroundColor:
                  vizFrameCount > 0
                    ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                    : 'var(--bg-panel-alt)',
                color: vizFrameCount > 0 ? 'var(--accent-primary)' : 'var(--text-secondary)'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all shrink-0"
              title={pick('Mở C++ Algorithm Visualizer (#include "viz.h")', 'Open C++ Algorithm Visualizer')}
            >
              <Activity size={10.5} />
              <span>{vizFrameCount > 0 ? `Viz · ${vizFrameCount}` : 'Visualizer'}</span>
            </button>
          )}
        </div>
      )}

      {/* TAB: MULTI TEST CASES AUTO-JUDGE */}
      {activeTab === 'tests' && onChangeTestCases && (
        <div className="flex-1 min-h-0 flex flex-col">
          {/* Spacious 2-Row Borderless Tests Toolbar (Works Cleanly in Both Narrow Right Dock & Wide Bottom Dock!) */}
          <div className="px-3.5 pb-2.5 space-y-2 shrink-0">
            {/* Row A: Title + Primary Actions */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FlaskConical size={13.5} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
                <span className="text-[12.5px] font-semibold tracking-tight whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                  Test Cases
                </span>
                {judgedCount > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums shrink-0 ${
                      passedCount === testCases.length
                        ? 'bg-emerald-500/15 text-emerald-400'
                        : 'bg-amber-500/15 text-amber-400'
                    }`}
                  >
                    {passedCount}/{testCases.length} AC
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleAddTestCase}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--text-primary)'
                  }}
                  className="h-7 px-3 rounded-full text-[11px] font-medium inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                >
                  <Plus size={12} />
                  <span>{pick('Thêm', 'Add')}</span>
                </button>
                {onRunAllTests && (
                  <button
                    type="button"
                    onClick={onRunAllTests}
                    disabled={isRunningTests || isRunning || testCases.length === 0}
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: '#FFFFFF'
                    }}
                    className="h-7 px-3.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
                  >
                    <Play size={10} fill="currentColor" />
                    <span>{isRunningTests ? pick('Đang chấm...', 'Judging...') : 'Run All'}</span>
                  </button>
                )}
              </div>
            </div>

            {/* Row B: Calm Scrollable Utility Strip (Zero Cramping, Zero Clashing Borders) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {onChangeTimeLimitMs && (
                <button
                  type="button"
                  onClick={() => {
                    const presets = [1000, 2000, 3000, 5000];
                    const nextIdx = (presets.indexOf(timeLimitMs) + 1) % presets.length;
                    onChangeTimeLimitMs(presets[nextIdx]);
                  }}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--text-secondary)'
                  }}
                  className="h-7 px-2.5 rounded-full text-[11px] font-mono font-semibold inline-flex items-center gap-1 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all shrink-0"
                  title={pick('Bấm để đổi giới hạn thời gian TLE mỗi test (1s / 2s / 3s / 5s)', 'Click to cycle per-test TLE limit (1s / 2s / 3s / 5s)')}
                >
                  <Clock size={11} />
                  <span>{timeLimitMs / 1000}s</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setPasteParserOpen((v) => !v)}
                style={{
                  backgroundColor: pasteParserOpen
                    ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                    : 'var(--bg-panel-alt)',
                  color: pasteParserOpen ? 'var(--accent-primary)' : 'var(--text-secondary)'
                }}
                className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all shrink-0"
                title={pick('Dán đề từ VNOJ / Codeforces / CSES / LeetCode để tự tách nhiều test', 'Paste VNOJ / Codeforces / CSES / LeetCode text to auto-extract samples')}
              >
                <ClipboardPaste size={11.5} />
                <span>{pick('Dán đề', 'Parse')}</span>
              </button>

              {isCppOrC && onAskAiEdgeTests && (
                <button
                  type="button"
                  onClick={onAskAiEdgeTests}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--accent-primary)'
                  }}
                  className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
                  title={pick('Nhờ AI DSA Coach tự sinh 5 test biên hiểm nạp vào đây', 'Ask AI DSA Coach to generate 5 edge-case tests')}
                >
                  <Sparkles size={11.5} />
                  <span>{pick('AI Test', 'AI Tests')}</span>
                </button>
              )}

              {isCppOrC && onOpenStressTester && (
                <button
                  type="button"
                  onClick={onOpenStressTester}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: '#F59E0B'
                  }}
                  className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0"
                  title={pick('Mở C++ Stress Tester (gen + brute + main) tìm test làm sai tự động', 'Open C++ Stress Tester (gen + brute + main)')}
                >
                  <Zap size={11.5} />
                  <span>Stress</span>
                </button>
              )}

              {isCppOrC && onOpenStlCheatSheet && (
                <button
                  type="button"
                  onClick={onOpenStlCheatSheet}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--text-secondary)'
                  }}
                  className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all shrink-0"
                  title={pick('Tra nhanh C++ STL offline', 'Offline C++ STL Cheat Sheet')}
                >
                  <BookOpen size={11} />
                  <span>STL</span>
                </button>
              )}

              {isCppOrC && onOpenVisualizer && (
                <button
                  type="button"
                  onClick={onOpenVisualizer}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: vizFrameCount > 0 ? 'var(--accent-primary)' : 'var(--text-secondary)'
                  }}
                  className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all shrink-0"
                  title={pick('Mở Algorithm Visualizer (#include "viz.h")', 'Open Algorithm Visualizer')}
                >
                  <Activity size={11} />
                  <span>{vizFrameCount > 0 ? `Viz · ${vizFrameCount}` : 'Viz'}</span>
                </button>
              )}
            </div>
          </div>

          {pasteParserOpen && (
            <div className="px-3 pb-2.5 shrink-0">
              <div
                style={{
                  background:
                    'radial-gradient(220px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 14%, transparent), transparent 72%), var(--bg-panel-alt)'
                }}
                className="rounded-[18px] p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {pick(
                      'Dán đề bài từ Codeforces / VNOJ / CSES / LeetCode',
                      'Paste raw samples from Codeforces / VNOJ / CSES / LeetCode'
                    )}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={parsedPastedSamples.length === 0}
                      onClick={handleImportPastedSamples}
                      style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                      className="h-6 px-2.5 rounded-full text-[10.5px] font-bold disabled:opacity-40"
                    >
                      {parsedPastedSamples.length > 0
                        ? pick(`Nhập ${parsedPastedSamples.length} Test`, `Import ${parsedPastedSamples.length} Tests`)
                        : pick('Chưa thấy cặp Input/Output', 'No samples detected')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPasteParserOpen(false)}
                      style={{ color: 'var(--text-secondary)' }}
                      className="w-6 h-6 rounded-full hover:bg-[var(--bg-panel)] flex items-center justify-center"
                    >
                      <X size={12} />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={3}
                  value={rawPasteSample}
                  onChange={(e) => setRawPasteSample(e.target.value)}
                  placeholder={pick(
                    'Dán thẳng khối Input / Copy / Output / Copy từ trang đề bài...',
                    'Paste Input / Output blocks directly from the problem statement...'
                  )}
                  style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                  className="w-full px-2.5 py-2 rounded-xl font-mono text-[11px] outline-none resize-y"
                />
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pb-3 space-y-2">
            {testCases.length === 0 ? (
              <div
                style={{
                  background:
                    'radial-gradient(220px circle at 50% 0%, color-mix(in srgb, var(--accent-primary) 12%, transparent), transparent 70%), var(--bg-panel-alt)'
                }}
                className="py-7 px-4 rounded-[20px] text-center space-y-2.5"
              >
                <p className="text-[12px] leading-relaxed max-w-sm mx-auto" style={{ color: 'var(--text-secondary)' }}>
                  {pick(
                    'Thêm Input & Expected Output để tự động chấm AC / WA cho C++ và Python.',
                    'Add Input & Expected Output to auto-judge AC / WA for C++ and Python.'
                  )}
                </p>
                <button
                  type="button"
                  onClick={handleAddTestCase}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel))',
                    color: 'var(--accent-primary)'
                  }}
                  className="h-7 px-3.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                >
                  <Plus size={12.5} />
                  <span>{pick('Tạo Test #1', 'Create Test #1')}</span>
                </button>
              </div>
            ) : (
              testCases.map((tc, index) => {
                const res = testResults[tc.id];
                const status = res?.status || 'idle';
                return (
                  <div
                    key={tc.id}
                    style={{
                      backgroundColor: 'var(--bg-panel-alt)'
                    }}
                    className="rounded-2xl p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[12px] font-semibold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                          {tc.name || `Test #${index + 1}`}
                        </span>
                        {status === 'running' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-500/15 text-sky-400 animate-pulse">
                            {pick('Đang chạy...', 'Running...')}
                          </span>
                        )}
                        {status === 'ac' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-400 inline-flex items-center gap-1 tabular-nums">
                            <CheckCircle2 size={11} />
                            AC {res?.elapsedMs !== undefined ? `· ${res.elapsedMs}ms` : ''}
                          </span>
                        )}
                        {status === 'wa' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-400 inline-flex items-center gap-1 tabular-nums">
                            <XCircle size={11} />
                            WA {res?.elapsedMs !== undefined ? `· ${res.elapsedMs}ms` : ''}
                          </span>
                        )}
                        {status === 'tle' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-orange-500/15 text-orange-400 inline-flex items-center gap-1 tabular-nums">
                            <Clock size={11} />
                            TLE {res?.elapsedMs !== undefined ? `> ${res.elapsedMs}ms` : ''}
                          </span>
                        )}
                        {status === 'ce' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-500/15 text-rose-400 inline-flex items-center gap-1">
                            <AlertTriangle size={11} />
                            CE
                          </span>
                        )}
                        {status === 're' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-400 inline-flex items-center gap-1 tabular-nums">
                            <AlertTriangle size={11} />
                            RE {res?.elapsedMs !== undefined ? `· ${res.elapsedMs}ms` : ''}
                          </span>
                        )}
                        {status === 'err' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-400 inline-flex items-center gap-1">
                            <AlertTriangle size={11} />
                            ERR
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {onExplainFailedTest &&
                          res &&
                          (status === 'wa' ||
                            status === 'tle' ||
                            status === 're' ||
                            status === 'ce' ||
                            status === 'err') && (
                            <button
                              type="button"
                              onClick={() => onExplainFailedTest(tc, res)}
                              style={{
                                backgroundColor:
                                  'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                                color: 'var(--accent-primary)'
                              }}
                              className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                              title={pick(
                                'Nhờ AI chạy tay đúng test này để chỉ rõ dòng code sai',
                                'Ask AI to dry-run this exact failing test'
                              )}
                            >
                              <Sparkles size={10} />
                              <span>{pick('Soi lỗi', 'Explain')}</span>
                            </button>
                          )}
                        {onRunSingleTest && (
                          <button
                            type="button"
                            onClick={() => onRunSingleTest(tc)}
                            disabled={isRunningTests || isRunning}
                            style={{
                              backgroundColor: 'var(--bg-panel)',
                              color: 'var(--text-primary)'
                            }}
                            className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 hover:text-[var(--accent-primary)] active:scale-95 transition-all disabled:opacity-45"
                          >
                            <Play size={9.5} fill="currentColor" />
                            <span>{pick('Chạy', 'Run')}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteTestCase(tc.id)}
                          style={{ color: 'var(--text-secondary)' }}
                          className="w-6 h-6 rounded-full hover:bg-rose-500/15 hover:text-rose-400 flex items-center justify-center transition-colors"
                          title={pick('Xóa test case', 'Delete test case')}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label
                          className="block text-[10px] font-semibold uppercase tracking-wider mb-1 opacity-65"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          Input (stdin)
                        </label>
                        <textarea
                          rows={2}
                          value={tc.input}
                          onChange={(e) => handleUpdateTestCase(tc.id, { input: e.target.value })}
                          placeholder={pick('VD: 5\n3 1 4 1 5', 'e.g. 5\n3 1 4 1 5')}
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                            color: 'var(--text-primary)'
                          }}
                          className="w-full px-3 py-2 rounded-xl font-mono text-xs resize-y outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/35 transition-shadow"
                        />
                      </div>
                      <div>
                        <label
                          className="block text-[10px] font-semibold uppercase tracking-wider mb-1 opacity-65"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          Expected Output
                        </label>
                        <textarea
                          rows={2}
                          value={tc.expectedOutput}
                          onChange={(e) =>
                            handleUpdateTestCase(tc.id, { expectedOutput: e.target.value })
                          }
                          placeholder={pick('VD: 1 1 3 4 5', 'e.g. 1 1 3 4 5')}
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                            color: 'var(--text-primary)'
                          }}
                          className="w-full px-3 py-2 rounded-xl font-mono text-xs resize-y outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/35 transition-shadow"
                        />
                      </div>
                    </div>

                    {res && res.status !== 'idle' && res.status !== 'running' && (
                      <div
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
                        }}
                        className="rounded-xl px-3 py-2 text-xs font-mono space-y-1.5"
                      >
                        {res.status === 'wa' && tc.expectedOutput.trim().length > 0 ? (
                          <div className="space-y-1">
                            <div
                              className="text-[10px] font-sans font-semibold uppercase tracking-wider flex items-center justify-between"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <span>{pick('So sánh từng dòng (Diff)', 'Line-by-Line Diff')}</span>
                              <span className="flex items-center gap-2 font-normal normal-case text-[10px]">
                                <span className="text-emerald-400">Expected</span>
                                <span className="text-rose-400">Actual</span>
                              </span>
                            </div>
                            <div className="rounded-lg overflow-hidden divide-y divide-white/5 text-[11.5px]">
                              {computeLineDiff(tc.expectedOutput, res.actualOutput)
                                .slice(0, 40)
                                .map((row) => (
                                  <div
                                    key={row.lineNo}
                                    className={`grid grid-cols-[26px_1fr_1fr] gap-2 px-2 py-1 ${
                                      row.status === 'same' ? 'opacity-70' : 'bg-rose-500/8'
                                    }`}
                                  >
                                    <span className="text-[10px] opacity-55 select-none tabular-nums">
                                      L{row.lineNo}
                                    </span>
                                    <span
                                      className={`whitespace-pre-wrap break-all ${
                                        row.status !== 'same' ? 'text-emerald-400 font-semibold' : ''
                                      }`}
                                    >
                                      {row.expected === null ? '∅' : row.expected || '↵'}
                                    </span>
                                    <span
                                      className={`whitespace-pre-wrap break-all ${
                                        row.status !== 'same' ? 'text-rose-400 font-semibold' : ''
                                      }`}
                                    >
                                      {row.actual === null ? '∅' : row.actual || '↵'}
                                    </span>
                                  </div>
                                ))}
                            </div>
                          </div>
                        ) : (
                          <>
                            <div
                              className="text-[10px] font-sans font-medium uppercase tracking-wider opacity-75"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              Actual Output
                            </div>
                            <pre className="whitespace-pre-wrap break-words" style={{ color: 'var(--text-primary)' }}>
                              {res.actualOutput || pick('(trống)', '(empty)')}
                            </pre>
                          </>
                        )}
                        {res.stderr && (
                          <pre
                            style={{ borderTop: '1px solid color-mix(in srgb, var(--text-primary) 6%, transparent)' }}
                            className="whitespace-pre-wrap break-words text-rose-400 pt-1.5"
                          >
                            {res.stderr}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB: INPUT — BORDERLESS SCULPTED SEQUOIA STDIN WELL */}
      {activeTab === 'input' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="px-3 pb-2.5 flex items-center justify-between gap-2 text-xs shrink-0">
            {/* Custom Apple iOS Pill Switch (replaces harsh native checkbox) */}
            <button
              type="button"
              role="switch"
              aria-checked={autoEof}
              onClick={() => onChangeAutoEof(!autoEof)}
              style={{
                backgroundColor: autoEof
                  ? 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-panel-alt))'
                  : 'var(--bg-panel-alt)',
                color: autoEof ? 'var(--text-primary)' : 'var(--text-secondary)'
              }}
              className="h-7 pl-1.5 pr-3 rounded-full inline-flex items-center gap-2 text-[11.5px] font-medium hover:brightness-110 active:scale-95 transition-all select-none"
            >
              <span
                style={{
                  backgroundColor: autoEof ? 'var(--accent-primary)' : 'rgba(148, 163, 184, 0.28)'
                }}
                className="relative w-7 h-4 rounded-full transition-colors shrink-0"
              >
                <span
                  style={{
                    transform: autoEof ? 'translate3d(13px, 0, 0)' : 'translate3d(2px, 0, 0)',
                    transition: 'transform 0.26s cubic-bezier(0.32, 1.18, 0.38, 1)'
                  }}
                  className="absolute top-[2px] left-0 w-3 h-3 rounded-full bg-white shadow-sm"
                />
              </span>
              <span>{pick('Tự gửi EOF', 'Auto EOF')}</span>
            </button>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handlePasteToStdin}
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  color: 'var(--text-secondary)'
                }}
                className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all"
                title={pick('Dán nhanh từ Clipboard', 'Paste from clipboard')}
              >
                <ClipboardPaste size={11.5} />
                <span className="hidden sm:inline">{pick('Dán', 'Paste')}</span>
              </button>

              {hasPresetInput && (
                <button
                  type="button"
                  onClick={() => onChangeStdinPreset('')}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--text-secondary)'
                  }}
                  className="h-7 px-2.5 rounded-full text-[11px] font-medium hover:text-rose-400 hover:bg-rose-500/15 active:scale-95 transition-all"
                >
                  {pick('Xóa', 'Clear')}
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setActiveTab('terminal');
                  onRunWithInput();
                }}
                disabled={isRunning}
                style={{
                  background:
                    'linear-gradient(135deg, var(--accent-primary) 0%, color-mix(in srgb, var(--accent-secondary) 76%, var(--accent-primary)) 100%)',
                  color: '#FFFFFF',
                  boxShadow: '0 8px 20px -8px var(--accent-glow)'
                }}
                className="h-7 px-3.5 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
              >
                <Play size={10} fill="currentColor" />
                <span>{pick('Chạy với Input', 'Run with Input')}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 px-3 pb-3 flex relative">
            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 66%, var(--bg-panel))'
              }}
              className="relative flex-1 flex rounded-[18px] overflow-hidden focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/30 transition-shadow"
            >
              <textarea
                value={stdinPreset}
                onChange={(e) => onChangeStdinPreset(e.target.value)}
                placeholder={pick(
                  'Dán dữ liệu đầu vào (stdin) tại đây...\nVí dụ:\n5\n42 17 8 99 23',
                  'Paste program input (stdin) here...\nExample:\n5\n42 17 8 99 23'
                )}
                style={{ color: 'var(--text-primary)' }}
                className="flex-1 w-full bg-transparent px-4 py-3 font-mono text-[13px] leading-relaxed resize-none outline-none placeholder:font-sans placeholder:opacity-45"
              />
              {hasPresetInput && (
                <span
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-panel) 84%, transparent)',
                    color: 'var(--text-secondary)'
                  }}
                  className="pointer-events-none absolute right-2.5 bottom-2 px-2 py-0.5 rounded-full text-[10px] font-mono opacity-75 tabular-nums backdrop-blur-md"
                >
                  {stdinLineCount} {pick('dòng', 'ln')} · {stdinPreset.length} {pick('ký tự', 'ch')}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB: PROBLEMS */}
      {activeTab === 'problems' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pb-3 text-xs">
          {diagnostics.length === 0 ? (
            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))'
              }}
              className="h-full min-h-[120px] rounded-[18px] py-8 px-4 flex flex-col items-center justify-center text-center space-y-1.5"
            >
              <div className="w-9 h-9 rounded-2xl bg-emerald-500/15 flex items-center justify-center mb-0.5">
                <CheckCircle2 size={18} className="text-emerald-400" />
              </div>
              <div className="text-[12.5px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                {pick('Không có lỗi nào', 'No problems detected')}
              </div>
              <p className="text-[11px] opacity-65" style={{ color: 'var(--text-secondary)' }}>
                {pick('Không phát hiện lỗi cú pháp hoặc cảnh báo trong mã nguồn.', 'Your workspace has no syntax errors or linter warnings.')}
              </p>
            </div>
          ) : (
            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 58%, var(--bg-panel))'
              }}
              className="rounded-[18px] overflow-hidden p-1 space-y-0.5"
            >
              {diagnostics.map((d, idx) => (
                <button
                  key={`${d.fileName}:${d.line}:${d.column}:${idx}`}
                  type="button"
                  onClick={() => onJumpToDiagnostic(d)}
                  className="w-full text-left px-3 py-2.5 rounded-[14px] hover:bg-[var(--bg-panel-alt)] cursor-pointer flex items-start justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {d.severity === 'error' ? (
                      <XCircle size={14} className="text-rose-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <span className="text-[12px] leading-snug break-words" style={{ color: 'var(--text-primary)' }}>
                      {d.message}
                    </span>
                  </div>
                  <span
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: 'var(--text-secondary)'
                    }}
                    className="shrink-0 px-2 py-0.5 rounded-full font-mono text-[10px] tabular-nums"
                  >
                    {d.fileName}:{d.line}:{d.column}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: CONSOLE / TERMINAL */}
      {activeTab === 'terminal' && (
        <div className="flex-1 min-h-0 flex flex-col px-3 pb-3 gap-2">
          <div
            ref={scrollRef}
            onClick={() => {
              if (!window.getSelection()?.toString()) {
                stdinInputRef.current?.focus();
              }
            }}
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 66%, var(--bg-panel))'
            }}
            className="flex-1 min-h-0 overflow-y-auto rounded-[18px] px-4 py-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-words select-text cursor-text"
          >
            {logs.length === 0 ? (
              <div
                style={{ color: 'var(--text-secondary)' }}
                className="h-full min-h-[72px] font-sans text-[12.5px] leading-relaxed flex items-center gap-2.5 opacity-75"
              >
                <span
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--accent-primary)'
                  }}
                  className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                >
                  <TerminalIcon size={13.5} />
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {hasPresetInput ? (
                    <>
                      <span>{pick('Đã có sẵn dữ liệu trong tab Input. Bấm Run', 'Input preset is ready. Press Run')}</span>
                      <kbd
                        style={{
                          backgroundColor: 'var(--bg-panel-alt)',
                          color: 'var(--text-primary)'
                        }}
                        className="px-2 py-0.5 rounded-full font-mono text-[10.5px] font-semibold"
                      >
                        {runShortcutLabel}
                      </kbd>
                      <span>{pick('để chạy...', 'to execute...')}</span>
                    </>
                  ) : (
                    <>
                      <span>{pick('Bấm nút Run', 'Press Run')}</span>
                      <kbd
                        style={{
                          backgroundColor: 'var(--bg-panel-alt)',
                          color: 'var(--text-primary)'
                        }}
                        className="px-2 py-0.5 rounded-full font-mono text-[10.5px] font-semibold"
                      >
                        {runShortcutLabel}
                      </kbd>
                      <span>{pick('để biên dịch và xem kết quả tại đây...', 'to compile and view output here...')}</span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <>
                {logs.map((chunk, i) => {
                  if (chunk.type === 'stderr' && chunk.text.includes('[DBG]')) {
                    const lines = chunk.text.split('\n');
                    return (
                      <React.Fragment key={i}>
                        {lines.map((line, li) => {
                          const isLastEmpty = li === lines.length - 1 && line === '';
                          if (isLastEmpty) return null;
                          if (line.trimStart().startsWith('[DBG]')) {
                            const body = line.replace(/^\s*\[DBG\]\s*/, '');
                            return (
                              <div
                                key={`${i}-${li}`}
                                style={{
                                  backgroundColor: 'rgba(139, 92, 246, 0.11)',
                                  borderLeft: '2px solid #A78BFA'
                                }}
                                className="my-0.5 px-2.5 py-0.5 rounded-r-lg text-[12px] text-violet-300"
                              >
                                <span className="font-bold text-violet-400 mr-1.5">DBG</span>
                                <span>{body}</span>
                              </div>
                            );
                          }
                          return (
                            <span key={`${i}-${li}`} className="text-rose-400">
                              {line}
                              {li < lines.length - 1 ? '\n' : ''}
                            </span>
                          );
                        })}
                      </React.Fragment>
                    );
                  }
                  return (
                    <span
                      key={i}
                      style={chunk.type === 'stdout' ? { color: 'var(--text-primary)' } : undefined}
                      className={
                        chunk.type === 'stderr'
                          ? 'text-rose-400'
                          : chunk.type === 'status'
                            ? 'text-sky-400'
                            : chunk.type === 'stdin'
                              ? 'text-emerald-400'
                              : ''
                      }
                    >
                      {chunk.text}
                    </span>
                  );
                })}
                {(isRunning || isWaitingForInput) && (
                  <span
                    style={{
                      backgroundColor: isWaitingForInput ? '#10B981' : 'var(--accent-primary)'
                    }}
                    className="inline-block w-2 h-4 ml-1 align-middle animate-pulse rounded-sm"
                    title={
                      isWaitingForInput
                        ? pick('Đang chờ bạn nhập dữ liệu ở ô dưới...', 'Waiting for stdin input below...')
                        : pick('Đang xử lý...', 'Running...')
                    }
                  />
                )}
              </>
            )}
          </div>

          <div className="shrink-0">
            <form
              onSubmit={submitStdin}
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 66%, var(--bg-panel))',
                boxShadow: isWaitingForInput
                  ? '0 0 0 1.5px rgba(16, 185, 129, 0.5), 0 8px 20px -10px rgba(16, 185, 129, 0.4)'
                  : undefined
              }}
              className="h-9 pl-2 pr-1.5 rounded-full flex items-center gap-2 transition-all focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/30"
            >
              <span
                style={{
                  backgroundColor: isWaitingForInput
                    ? 'rgba(16, 185, 129, 0.16)'
                    : 'var(--bg-panel-alt)'
                }}
                className={`h-6 px-2.5 rounded-full inline-flex items-center text-[11px] font-mono font-semibold shrink-0 ${
                  isWaitingForInput ? 'text-emerald-400 animate-pulse' : 'text-emerald-400/90'
                }`}
              >
                {isWaitingForInput ? pick('nhập >', 'input >') : 'stdin >'}
              </span>
              <input
                ref={stdinInputRef}
                value={stdinText}
                onChange={(e) => setStdinText(e.target.value)}
                inputMode={hideVirtualKeyboard ? 'none' : undefined}
                disabled={isRunning && mode === 'standalone'}
                placeholder={
                  isWaitingForInput
                    ? pick('Gõ giá trị rồi nhấn Enter để chạy tiếp...', 'Type value and press Enter to continue...')
                    : mode === 'standalone'
                      ? pick('Bấm Run để nhập từng dòng, hoặc gõ sẵn vào Input...', 'Press Run for interactive input, or pre-fill Input tab...')
                      : isRunning
                        ? pick('Nhập dữ liệu rồi nhấn Enter...', 'Type input and press Enter...')
                        : pick('Nhập stdin hoặc mở tab Input / Tests...', 'Type stdin or open Input / Tests tab...')
                }
                style={{ color: 'var(--text-primary)' }}
                className="flex-1 min-w-0 bg-transparent text-[12.5px] font-mono outline-none placeholder:font-sans placeholder:opacity-50 disabled:opacity-50"
              />
              {((isRunning && mode === 'local') || isWaitingForInput) && (
                <button
                  type="button"
                  onClick={onSendEof}
                  title={pick('Gửi tín hiệu kết thúc nhập (EOF / Ctrl+D)', 'Send End-Of-File (EOF / Ctrl+D)')}
                  style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                  className="h-6 px-2.5 rounded-full text-[10.5px] font-mono font-semibold shrink-0 hover:brightness-110 active:scale-95 transition-all"
                >
                  EOF
                </button>
              )}
              <button
                type="submit"
                disabled={isRunning && mode === 'standalone'}
                style={{
                  backgroundColor:
                    stdinText.trim() || isWaitingForInput
                      ? 'var(--accent-primary)'
                      : 'var(--bg-panel-alt)',
                  color:
                    stdinText.trim() || isWaitingForInput ? '#FFFFFF' : 'var(--text-secondary)',
                  boxShadow:
                    stdinText.trim() || isWaitingForInput
                      ? '0 4px 12px -4px var(--accent-glow)'
                      : undefined
                }}
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 hover:brightness-110 active:scale-90 transition-all disabled:opacity-45"
                title={pick('Gửi dữ liệu (Enter)', 'Send input (Enter)')}
              >
                <Send size={11} />
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
