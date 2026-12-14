import React, { useEffect, useRef, useState } from 'react';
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
  Sparkles
} from 'lucide-react';
import { ExecutionMode, IdeDiagnostic, TestCaseItem, TestCaseResult } from '../types/ide';
import { useI18n } from '../utils/i18n';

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
  requestedTab?: { tab: 'terminal' | 'input' | 'tests' | 'problems'; seq: number } | null;
  hideVirtualKeyboard?: boolean;
  onAskAiError?: () => void;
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
  requestedTab = null,
  hideVirtualKeyboard = false,
  onAskAiError
}) => {
  const { pick } = useI18n();
  const [activeTab, setActiveTab] = useState<'terminal' | 'input' | 'tests' | 'problems'>('terminal');
  const [stdinText, setStdinText] = useState('');
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const stdinInputRef = useRef<HTMLInputElement>(null);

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
        type="button"
        onClick={() => setActiveTab(id)}
        style={{
          backgroundColor: active ? 'var(--bg-panel-alt)' : 'transparent',
          color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
        }}
        className={`h-7 px-2.5 rounded-[9px] flex items-center gap-1.5 text-[11.5px] transition-colors shrink-0 ${
          active
            ? 'font-semibold'
            : 'font-medium hover:bg-[var(--bg-panel-alt)]/55 hover:text-[var(--text-primary)]'
        }`}
      >
        <span>{label}</span>
        {badge}
      </button>
    );
  };

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-panel)',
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
      {/* Unified Borderless Pill Header */}
      <div
        style={{ backgroundColor: 'var(--bg-panel)' }}
        className="h-10 px-2.5 flex items-center justify-between select-none shrink-0 gap-2"
      >
        <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
          {tabBtn('terminal', 'Console')}
          {tabBtn(
            'input',
            'Input',
            hasPresetInput && (
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title={pick('Đang có dữ liệu Input', 'Has preset input')} />
            )
          )}
          {onChangeTestCases &&
            tabBtn(
              'tests',
              'Tests',
              judgedCount > 0 ? (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${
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
                  className="px-1.5 rounded-full text-[10px]"
                >
                  {testCases.length}
                </span>
              ) : null
            )}
          {tabBtn(
            'problems',
            'Problems',
            diagnostics.length > 0 && (
              <span className="px-1.5 rounded-full bg-rose-500/20 text-rose-400 text-[10px] font-bold">
                {diagnostics.length}
              </span>
            )
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {onAskAiError &&
            !isRunning &&
            (diagnostics.some((d) => d.severity === 'error') ||
              logs.some((l) => l.type === 'stderr' && l.text.trim().length > 0)) && (
              <button
                type="button"
                onClick={onAskAiError}
                style={{
                  backgroundColor: 'var(--bg-active)',
                  color: 'var(--accent-primary)'
                }}
                className="h-6 px-2.5 rounded-full text-[10px] font-bold flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all shrink-0"
                title={pick('Mở Trợ lý AI Gemini để giải thích và gợi ý sửa lỗi này', 'Ask Gemini AI to explain & fix this error')}
              >
                <Sparkles size={11} />
                <span>{pick('Hỏi AI', 'Ask AI')}</span>
              </button>
            )}

          {(isRunning || isWaitingForInput || lastElapsedMs !== null) && (
            <span
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: isWaitingForInput
                  ? '#10B981'
                  : isRunning
                    ? 'var(--accent-secondary)'
                    : 'var(--text-secondary)'
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold"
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
              {isWaitingForInput ? pick('Đang chờ nhập...', 'Waiting for input...') : isRunning ? 'Running...' : `${lastElapsedMs}ms`}
            </span>
          )}

          {(isRunning || isWaitingForInput) && (
            <button
              onClick={onKill}
              title={pick('Dừng tiến trình', 'Stop process')}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-rose-500/15 text-rose-400 transition-colors"
            >
              <Square size={12} fill="currentColor" />
            </button>
          )}
          <button
            onClick={handleCopy}
            title={pick('Chép đầu ra', 'Copy Output')}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors"
          >
            {copied ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
          </button>
          <button
            onClick={onClear}
            title={pick('Xóa Console', 'Clear Console')}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors"
          >
            <Trash2 size={13} />
          </button>
          {onToggleDockPosition && !isSheet && (
            <button
              onClick={onToggleDockPosition}
              title={
                dockPosition === 'right'
                  ? pick('Chuyển Console xuống Dưới đáy (⌘⌥J)', 'Dock Console to Bottom (⌘⌥J)')
                  : pick('Gắn Console sang Bên phải (⌘⌥J)', 'Dock Console to Right (⌘⌥J)')
              }
              style={{ color: 'var(--text-secondary)' }}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors"
            >
              {dockPosition === 'right' ? <PanelBottom size={13} /> : <PanelRight size={13} />}
            </button>
          )}
          {isSheet && (
            <button
              onClick={() => setExpanded((v) => !v)}
              style={{ color: 'var(--text-secondary)' }}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors"
            >
              {expanded ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
            </button>
          )}
          {onClose && (
            <button
              onClick={onClose}
              style={{ color: 'var(--text-secondary)' }}
              className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition-colors"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* TAB: MULTI TEST CASES AUTO-JUDGE */}
      {activeTab === 'tests' && onChangeTestCases && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div
            style={{ backgroundColor: 'var(--bg-panel)' }}
            className="px-3.5 pb-2 flex items-center justify-between gap-2 text-xs shrink-0"
          >
            <div className="flex items-center gap-2 min-w-0">
              <FlaskConical size={13} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
              <span className="font-semibold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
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
                  {pick('Đạt', 'Passed')} {passedCount}/{testCases.length}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleAddTestCase}
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  color: 'var(--text-primary)',
                  boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 7%, transparent)'
                }}
                className="h-7 px-2.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 hover:brightness-105 active:scale-95 transition-all"
              >
                <Plus size={11.5} />
                <span>{pick('Thêm', 'Add')}</span>
              </button>
              {onRunAllTests && (
                <button
                  type="button"
                  onClick={onRunAllTests}
                  disabled={isRunningTests || isRunning || testCases.length === 0}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))',
                    color: 'var(--accent-primary)'
                  }}
                  className="h-7 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
                >
                  <Play size={10} fill="currentColor" />
                  <span>{isRunningTests ? pick('Đang chấm...', 'Judging...') : 'Run All'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pb-3 space-y-2">
            {testCases.length === 0 ? (
              <div
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent)'
                }}
                className="py-7 px-4 rounded-2xl text-center space-y-2.5"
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
                      backgroundColor: 'var(--bg-panel-alt)',
                      boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent)'
                    }}
                    className="rounded-2xl p-3 space-y-2.5"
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
                        {status === 'err' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-400 inline-flex items-center gap-1">
                            <AlertTriangle size={11} />
                            ERR
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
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

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <label
                          className="block text-[10px] font-medium uppercase tracking-wider mb-1 opacity-75"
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
                            backgroundColor: 'var(--bg-panel)',
                            color: 'var(--text-primary)',
                            boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent)'
                          }}
                          className="w-full px-2.5 py-2 rounded-xl font-mono text-xs resize-y outline-none"
                        />
                      </div>
                      <div>
                        <label
                          className="block text-[10px] font-medium uppercase tracking-wider mb-1 opacity-75"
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
                            backgroundColor: 'var(--bg-panel)',
                            color: 'var(--text-primary)',
                            boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent)'
                          }}
                          className="w-full px-2.5 py-2 rounded-xl font-mono text-xs resize-y outline-none"
                        />
                      </div>
                    </div>

                    {res && res.status !== 'idle' && res.status !== 'running' && (
                      <div
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent)'
                        }}
                        className="rounded-xl px-2.5 py-2 text-xs font-mono space-y-1"
                      >
                        <div className="text-[10px] font-sans font-medium uppercase tracking-wider opacity-75" style={{ color: 'var(--text-secondary)' }}>
                          Actual Output
                        </div>
                        <pre className="whitespace-pre-wrap break-words" style={{ color: 'var(--text-primary)' }}>
                          {res.actualOutput || pick('(trống)', '(empty)')}
                        </pre>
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

      {/* TAB: INPUT */}
      {activeTab === 'input' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <div
            style={{ backgroundColor: 'var(--bg-panel)' }}
            className="px-3.5 pb-2 flex items-center justify-between gap-2 text-xs shrink-0"
          >
            <label
              className="flex items-center gap-2 cursor-pointer select-none text-[11.5px]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <input
                type="checkbox"
                checked={autoEof}
                onChange={(e) => onChangeAutoEof(e.target.checked)}
                style={{ accentColor: 'var(--accent-primary)' }}
              />
              <span>{pick('Tự gửi EOF', 'Auto-send EOF')}</span>
            </label>

            <div className="flex items-center gap-1.5 shrink-0">
              {hasPresetInput && (
                <button
                  type="button"
                  onClick={() => onChangeStdinPreset('')}
                  style={{ color: 'var(--text-secondary)' }}
                  className="h-7 px-2.5 rounded-full text-[11px] font-medium hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] transition-colors"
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
                  backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))',
                  color: 'var(--accent-primary)'
                }}
                className="h-7 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
              >
                <Play size={10} fill="currentColor" />
                <span>{pick('Chạy với Input', 'Run with Input')}</span>
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 px-3 pb-3 flex">
            <textarea
              value={stdinPreset}
              onChange={(e) => onChangeStdinPreset(e.target.value)}
              placeholder={pick(
                'Dán dữ liệu đầu vào (stdin) tại đây...\nVí dụ:\n5\n42 17 8 99 23',
                'Paste program input (stdin) here...\nExample:\n5\n42 17 8 99 23'
              )}
              style={{
                backgroundColor: 'var(--bg-panel-alt)',
                color: 'var(--text-primary)',
                boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent)'
              }}
              className="flex-1 w-full p-3 rounded-2xl font-mono text-[13px] leading-relaxed resize-none outline-none placeholder:font-sans placeholder:opacity-50"
            />
          </div>
        </div>
      )}

      {/* TAB: PROBLEMS */}
      {activeTab === 'problems' && (
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3 pb-3 text-xs">
          {diagnostics.length === 0 ? (
            <div className="py-8 px-4 text-center space-y-1.5">
              <CheckCircle2 size={20} className="mx-auto text-emerald-400 opacity-85" />
              <div className="text-[12px] font-medium" style={{ color: 'var(--text-primary)' }}>
                {pick('Không có lỗi nào', 'No problems detected')}
              </div>
              <p className="text-[11px] opacity-70" style={{ color: 'var(--text-secondary)' }}>
                {pick('Không phát hiện lỗi cú pháp hoặc cảnh báo trong mã nguồn.', 'Your workspace has no syntax errors or linter warnings.')}
              </p>
            </div>
          ) : (
            <div
              style={{
                backgroundColor: 'var(--bg-panel-alt)',
                boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent)'
              }}
              className="rounded-2xl overflow-hidden"
            >
              {diagnostics.map((d, idx) => (
                <button
                  key={`${d.fileName}:${d.line}:${d.column}:${idx}`}
                  type="button"
                  onClick={() => onJumpToDiagnostic(d)}
                  style={{
                    borderTop:
                      idx > 0
                        ? '1px solid color-mix(in srgb, var(--text-primary) 5%, transparent)'
                        : undefined
                  }}
                  className="w-full text-left px-3 py-2.5 hover:bg-[color-mix(in_srgb,var(--text-primary)_4%,transparent)] cursor-pointer flex items-start justify-between gap-3 transition-colors"
                >
                  <div className="flex items-start gap-2 min-w-0">
                    {d.severity === 'error' ? (
                      <XCircle size={13.5} className="text-rose-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle size={13.5} className="text-amber-400 shrink-0 mt-0.5" />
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
                    className="shrink-0 px-2 py-0.5 rounded-md font-mono text-[10px] tabular-nums"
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
        <>
          <div
            ref={scrollRef}
            onClick={() => {
              if (!window.getSelection()?.toString()) {
                stdinInputRef.current?.focus();
              }
            }}
            className="flex-1 overflow-y-auto px-3.5 py-2 font-mono text-[13px] leading-relaxed whitespace-pre-wrap break-words select-text cursor-text"
          >
            {logs.length === 0 ? (
              <div
                style={{ color: 'var(--text-secondary)' }}
                className="font-sans text-[12.5px] leading-relaxed opacity-75 flex flex-wrap items-center gap-1.5"
              >
                {hasPresetInput ? (
                  <>
                    <span>{pick('Đã có sẵn dữ liệu trong tab Input. Bấm Run', 'Input preset is ready. Press Run')}</span>
                    <kbd
                      style={{
                        backgroundColor: 'var(--bg-panel-alt)',
                        color: 'var(--text-primary)'
                      }}
                      className="px-1.5 py-0.5 rounded-md font-mono text-[11px] font-medium"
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
                      className="px-1.5 py-0.5 rounded-md font-mono text-[11px] font-medium"
                    >
                      {runShortcutLabel}
                    </kbd>
                    <span>{pick('để biên dịch và xem kết quả tại đây...', 'to compile and view output here...')}</span>
                  </>
                )}
              </div>
            ) : (
              <>
                {logs.map((chunk, i) => (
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
                ))}
                {(isRunning || isWaitingForInput) && (
                  <span
                    style={{
                      backgroundColor: isWaitingForInput ? '#10B981' : 'var(--accent-primary)'
                    }}
                    className="inline-block w-2 h-4 ml-1 align-middle animate-pulse rounded-xs"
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

          <div className="px-2.5 pb-2.5 pt-1 shrink-0">
            <form
              onSubmit={submitStdin}
              style={{
                backgroundColor: 'var(--bg-panel-alt)',
                boxShadow: isWaitingForInput
                  ? '0 0 0 1.5px rgba(16, 185, 129, 0.5)'
                  : undefined
              }}
              className="h-9 pl-3 pr-1.5 rounded-[10px] flex items-center gap-2 transition-all"
            >
              <span
                className={`text-[11.5px] font-mono font-semibold shrink-0 ${
                  isWaitingForInput ? 'text-emerald-400 animate-pulse' : 'text-emerald-500/85'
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
                className="flex-1 bg-transparent text-[12.5px] font-mono outline-none placeholder:font-sans placeholder:opacity-55 disabled:opacity-50"
              />
              {((isRunning && mode === 'local') || isWaitingForInput) && (
                <button
                  type="button"
                  onClick={onSendEof}
                  title={pick('Gửi tín hiệu kết thúc nhập (EOF / Ctrl+D)', 'Send End-Of-File (EOF / Ctrl+D)')}
                  style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
                  className="h-6 px-2 rounded-md text-[10.5px] font-mono shrink-0 hover:bg-[var(--bg-hover)] transition-colors"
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
                      : 'var(--bg-elevated)',
                  color:
                    stdinText.trim() || isWaitingForInput ? '#FFFFFF' : 'var(--text-secondary)'
                }}
                className="w-7 h-6 rounded-md flex items-center justify-center shrink-0 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
                title={pick('Gửi dữ liệu (Enter)', 'Send input (Enter)')}
              >
                <Send size={11.5} />
              </button>
            </form>
          </div>
        </>
      )}
    </div>
  );
};
