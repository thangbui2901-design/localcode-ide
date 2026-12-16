import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Play,
  Square,
  Plus,
  CheckCircle2,
  XCircle,
  Clock,
  AlertTriangle,
  FlaskConical,
  ChevronDown,
  Shuffle,
  ShieldCheck,
  Cpu,
  Copy,
  Check,
  Sparkles,
  ArrowRight
} from 'lucide-react';
import { CompilerSettings, WorkspaceFile } from '../../types/ide';
import { executeWithPiston, terminateCloudExecution } from '../../services/pistonRunner';
import { computeLineDiff } from '../../utils/ojSampleParser';
import { hapticError, hapticLight, hapticSuccess } from '../../utils/iosNative';
import { useI18n } from '../../utils/i18n';

interface StressTesterModalProps {
  open: boolean;
  onClose: () => void;
  files: WorkspaceFile[];
  activeFile: WorkspaceFile | null;
  compilerSettings: CompilerSettings;
  onCreateTemplateFile: (relPath: string, content: string) => Promise<void>;
  onSaveCounterExampleToTests: (input: string, expectedOutput: string, name?: string) => void;
}

interface CounterExample {
  iteration: number;
  seed: number;
  verdict: 'wa' | 'tle' | 're' | 'ce';
  input: string;
  expected: string;
  actual: string;
  stderr?: string;
  elapsedMs: number;
}

const DEFAULT_GEN_CPP = `#include <bits/stdc++.h>
using namespace std;

// Nhận seed từ stdin để mỗi lần Stress Test sinh 1 bộ test ngẫu nhiên khác nhau
int main() {
    unsigned int seed = 1;
    if (!(cin >> seed)) seed = 1;
    mt19937 rng(seed);

    auto randInt = [&](int l, int r) {
        return uniform_int_distribution<int>(l, r)(rng);
    };

    int n = randInt(1, 10);
    cout << n << '\\n';
    for (int i = 0; i < n; ++i) {
        if (i) cout << ' ';
        cout << randInt(-20, 20);
    }
    cout << '\\n';
    return 0;
}
`;

const DEFAULT_BRUTE_CPP = `#include <bits/stdc++.h>
using namespace std;

// Lời giải trâu (đơn giản, chắc chắn đúng) để đối chiếu với code tối ưu của bạn
int main() {
    int n;
    if (!(cin >> n)) return 0;
    vector<long long> a(n);
    for (int i = 0; i < n; ++i) cin >> a[i];

    long long ans = 0;
    for (long long x : a) ans += x;
    cout << ans << '\\n';
    return 0;
}
`;

function normalizeOut(s: string): string {
  return s
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .trim();
}

export const StressTesterModal: React.FC<StressTesterModalProps> = ({
  open,
  onClose,
  files,
  activeFile,
  compilerSettings,
  onCreateTemplateFile,
  onSaveCounterExampleToTests
}) => {
  const { pick } = useI18n();
  const cppFiles = useMemo(
    () => files.filter((f) => f.language === 'cpp' || f.language === 'c'),
    [files]
  );

  const [genPath, setGenPath] = useState('');
  const [brutePath, setBrutePath] = useState('');
  const [targetPath, setTargetPath] = useState('');
  const [iterations, setIterations] = useState(50);
  const [timeLimitMs, setTimeLimitMs] = useState(2000);

  const [isRunning, setIsRunning] = useState(false);
  const [currentIter, setCurrentIter] = useState(0);
  const [passedCount, setPassedCount] = useState(0);
  const [avgMs, setAvgMs] = useState(0);
  const [counterExample, setCounterExample] = useState<CounterExample | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedInput, setCopiedInput] = useState(false);

  const cancelRef = useRef(false);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        cancelRef.current = true;
        terminateCloudExecution();
        setIsRunning(false);
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Auto-select gen.cpp, brute.cpp, and activeFile when modal opens
  useEffect(() => {
    if (!open) return;
    setSavedNotice(false);

    const findByPattern = (re: RegExp) => cppFiles.find((f) => re.test(f.name))?.path || '';

    setTargetPath((prev) => {
      if (prev && cppFiles.some((f) => f.path === prev)) return prev;
      if (activeFile && (activeFile.language === 'cpp' || activeFile.language === 'c')) {
        return activeFile.path;
      }
      return cppFiles[0]?.path || '';
    });
    setGenPath((prev) => {
      if (prev && cppFiles.some((f) => f.path === prev)) return prev;
      return findByPattern(/gen|sinh|random/i);
    });
    setBrutePath((prev) => {
      if (prev && cppFiles.some((f) => f.path === prev)) return prev;
      return findByPattern(/brute|trau|naive|slow/i);
    });
  }, [open, cppFiles, activeFile]);

  if (!open) return null;

  const runProgramOnce = async (
    file: WorkspaceFile,
    stdin: string,
    timeoutMs: number
  ): Promise<{
    stdout: string;
    stderr: string;
    exitCode: number;
    elapsedMs: number;
    compileError: boolean;
    timedOut: boolean;
  }> => {
    let stdout = '';
    let stderr = '';
    let exitCode = 0;
    let elapsedMs = 0;
    let compileError = false;
    let timedOut = false;

    await executeWithPiston(
      file,
      files,
      { ...compilerSettings, cppEngine: compilerSettings.cppEngine || 'offline-wasm' },
      stdin,
      {
        onChunk: (type, text) => {
          if (type === 'stdout') stdout += text;
          if (type === 'stderr') stderr += text;
        },
        onFinish: (code, ms, _wait, meta) => {
          exitCode = code;
          elapsedMs = meta?.execMs ?? ms;
          compileError = Boolean(meta?.compileError);
          timedOut = Boolean(meta?.timedOut);
        }
      },
      {
        suppressHeader: true,
        debugLocal: false,
        timeoutMs
      }
    );

    return { stdout, stderr, exitCode, elapsedMs, compileError, timedOut };
  };

  const handleStop = () => {
    cancelRef.current = true;
    terminateCloudExecution();
    setIsRunning(false);
    setStatusMessage(pick('Đã dừng Stress Test.', 'Stress Test stopped.'));
  };

  const handleStart = async () => {
    const genFile = cppFiles.find((f) => f.path === genPath);
    const bruteFile = cppFiles.find((f) => f.path === brutePath);
    const targetFile = cppFiles.find((f) => f.path === targetPath);

    if (!genFile || !bruteFile || !targetFile) {
      setStatusMessage(
        pick(
          'Vui lòng chọn đủ 3 tệp: Generator, Brute-force và Code cần kiểm tra.',
          'Please select all 3 files: Generator, Brute-force, and Target Solution.'
        )
      );
      return;
    }

    cancelRef.current = false;
    setIsRunning(true);
    setCurrentIter(0);
    setPassedCount(0);
    setAvgMs(0);
    setCounterExample(null);
    setSavedNotice(false);
    setStatusMessage(
      pick(
        'Đang biên dịch 3 chương trình (chỉ biên dịch 1 lần đầu tiên)...',
        'Compiling all 3 programs (compiled once & cached)...'
      )
    );

    let totalTargetMs = 0;
    const baseSeed = Math.floor(Date.now() % 100000);

    try {
      for (let i = 1; i <= iterations; i++) {
        if (cancelRef.current) return;
        setCurrentIter(i);
        const seed = baseSeed + i * 31;

        const genRes = await runProgramOnce(genFile, `${seed}\n`, 3000);
        if (cancelRef.current) return;
        if (genRes.compileError || genRes.exitCode !== 0) {
          hapticError();
          setStatusMessage(
            pick(
              `Lỗi chạy Generator (${genFile.name}): ${genRes.stderr.trim() || `exit ${genRes.exitCode}`}`,
              `Generator error (${genFile.name}): ${genRes.stderr.trim() || `exit ${genRes.exitCode}`}`
            )
          );
          return;
        }

        const testInput = genRes.stdout;

        const bruteRes = await runProgramOnce(bruteFile, testInput, Math.max(timeLimitMs, 3000));
        if (cancelRef.current) return;
        if (bruteRes.compileError || bruteRes.exitCode !== 0 || bruteRes.timedOut) {
          hapticError();
          setStatusMessage(
            pick(
              `Lỗi chạy Brute-force (${bruteFile.name}): ${bruteRes.stderr.trim() || `exit ${bruteRes.exitCode}`}`,
              `Brute-force error (${bruteFile.name}): ${bruteRes.stderr.trim() || `exit ${bruteRes.exitCode}`}`
            )
          );
          return;
        }

        const targetRes = await runProgramOnce(targetFile, testInput, timeLimitMs);
        if (cancelRef.current) return;
        totalTargetMs += targetRes.elapsedMs;
        setAvgMs(Math.round(totalTargetMs / i));

        if (targetRes.compileError) {
          hapticError();
          setCounterExample({
            iteration: i,
            seed,
            verdict: 'ce',
            input: testInput.trimEnd(),
            expected: bruteRes.stdout.trimEnd(),
            actual: '',
            stderr: targetRes.stderr.trim(),
            elapsedMs: 0
          });
          setStatusMessage(pick(`Lỗi biên dịch ở ${targetFile.name}`, `Compile error in ${targetFile.name}`));
          return;
        }

        if (targetRes.timedOut) {
          hapticError();
          setCounterExample({
            iteration: i,
            seed,
            verdict: 'tle',
            input: testInput.trimEnd(),
            expected: bruteRes.stdout.trimEnd(),
            actual: targetRes.stdout.trimEnd(),
            stderr: targetRes.stderr.trim(),
            elapsedMs: targetRes.elapsedMs
          });
          setStatusMessage(pick(`Bắt được test gây TLE tại lần #${i}!`, `Found TLE counter-example on test #${i}!`));
          return;
        }

        if (targetRes.exitCode !== 0) {
          hapticError();
          setCounterExample({
            iteration: i,
            seed,
            verdict: 're',
            input: testInput.trimEnd(),
            expected: bruteRes.stdout.trimEnd(),
            actual: targetRes.stdout.trimEnd(),
            stderr: targetRes.stderr.trim() || `Exit code ${targetRes.exitCode}`,
            elapsedMs: targetRes.elapsedMs
          });
          setStatusMessage(pick(`Bắt được test gây Runtime Error tại lần #${i}!`, `Found RE counter-example on test #${i}!`));
          return;
        }

        if (normalizeOut(targetRes.stdout) !== normalizeOut(bruteRes.stdout)) {
          hapticError();
          setCounterExample({
            iteration: i,
            seed,
            verdict: 'wa',
            input: testInput.trimEnd(),
            expected: bruteRes.stdout.trimEnd(),
            actual: targetRes.stdout.trimEnd(),
            stderr: targetRes.stderr.trim() || undefined,
            elapsedMs: targetRes.elapsedMs
          });
          setStatusMessage(
            pick(
              `Bắt được test làm sai (WA) tại lần #${i}!`,
              `Found Wrong Answer counter-example on test #${i}!`
            )
          );
          return;
        }

        setPassedCount(i);
        setStatusMessage(
          pick(`Đang đối chiếu test ngẫu nhiên #${i}/${iterations}...`, `Stress testing #${i}/${iterations}...`)
        );
      }

      hapticSuccess();
      setStatusMessage(
        pick(
          `Xuất sắc! Vượt qua trọn vẹn ${iterations}/${iterations} bộ test ngẫu nhiên (TB ${Math.round(totalTargetMs / Math.max(1, iterations))}ms/test).`,
          `Awesome! Passed all ${iterations}/${iterations} random tests (avg ${Math.round(totalTargetMs / Math.max(1, iterations))}ms/test).`
        )
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleQuickCreateFile = async (kind: 'gen' | 'brute') => {
    hapticLight();
    const targetName = kind === 'gen' ? 'gen.cpp' : 'brute.cpp';
    const content = kind === 'gen' ? DEFAULT_GEN_CPP : DEFAULT_BRUTE_CPP;
    await onCreateTemplateFile(targetName, content);
    if (kind === 'gen') setGenPath(targetName);
    else setBrutePath(targetName);
  };

  const progressPct = iterations > 0 ? Math.min(100, Math.round((currentIter / iterations) * 100)) : 0;
  const hasGenTemplate = cppFiles.some((f) => /gen\.cpp$/i.test(f.name));
  const hasBruteTemplate = cppFiles.some((f) => /brute\.cpp$/i.test(f.name));
  const hasDuplicateSelection =
    Boolean(genPath && brutePath && genPath === brutePath) ||
    Boolean(genPath && targetPath && genPath === targetPath) ||
    Boolean(brutePath && targetPath && brutePath === targetPath);
  const allPassed = !isRunning && !counterExample && passedCount === iterations && iterations > 0 && currentIter > 0;

  const handleCopyCounterInput = async () => {
    if (!counterExample) return;
    try {
      await navigator.clipboard.writeText(counterExample.input);
      setCopiedInput(true);
      hapticLight();
      window.setTimeout(() => setCopiedInput(false), 1800);
    } catch {
      // Ignore clipboard permission issues
    }
  };

  return (
    <div
      onClick={() => {
        if (isRunning) handleStop();
        onClose();
      }}
      className="fixed inset-0 z-[110] bg-black/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 ios-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background:
            'radial-gradient(420px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 14%, transparent), transparent 68%), radial-gradient(340px circle at 92% 4%, rgba(56, 189, 248, 0.1), transparent 66%), var(--bg-panel)',
          color: 'var(--text-primary)',
          boxShadow: '0 34px 90px -20px rgba(0, 0, 0, 0.65)'
        }}
        className="w-full max-w-[740px] max-h-[88vh] rounded-[28px] flex flex-col overflow-hidden arena-modal-bloom"
      >
        {/* Borderless Sculpted Header */}
        <div className="px-5 pt-5 pb-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              style={{
                background:
                  'radial-gradient(36px circle at 30% 20%, color-mix(in srgb, var(--accent-primary) 30%, transparent), transparent 75%), var(--bg-panel-alt)',
                color: 'var(--accent-primary)',
                boxShadow: '0 10px 24px -12px rgba(0, 0, 0, 0.45)'
              }}
              className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 ${
                isRunning ? 'animate-pulse' : ''
              }`}
            >
              <FlaskConical size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h3 className="text-[16px] font-bold tracking-[-0.02em] truncate">
                  C++ Stress Tester
                </h3>
                {isRunning && (
                  <span
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                      color: 'var(--accent-primary)'
                    }}
                    className="px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <span
                      className="w-1.5 h-1.5 rounded-full animate-pulse"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    />
                    LIVE
                  </span>
                )}
              </div>
              <div
                className="hidden sm:flex items-center gap-1.5 mt-0.5 text-[11px]"
                style={{ color: 'var(--text-secondary)' }}
              >
                <span className="font-mono text-sky-400">gen</span>
                <ArrowRight size={10} className="opacity-50" />
                <span className="font-mono text-amber-400">brute</span>
                <span className="opacity-50">vs</span>
                <span className="font-mono" style={{ color: 'var(--accent-primary)' }}>
                  solution
                </span>
                <span className="opacity-35 mx-1">·</span>
                <span className="opacity-75 truncate">
                  {pick('Tự động săn test làm sai (WA / TLE / RE)', 'Auto-hunt failing edge cases')}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (isRunning) handleStop();
              onClose();
            }}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-8 h-8 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center shrink-0 transition-all"
            aria-label={pick('Đóng', 'Close')}
          >
            <X size={15} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-5 pb-5 pt-1 space-y-3.5">
          {/* 3-Stage Borderless Bento Pipeline Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {/* Stage 1: Generator */}
            <div
              style={{
                background:
                  'radial-gradient(160px circle at 10% 0%, rgba(56, 189, 248, 0.14), transparent 72%), var(--bg-panel-alt)',
                boxShadow: '0 12px 28px -18px rgba(0, 0, 0, 0.45)'
              }}
              className="rounded-[20px] p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{ backgroundColor: 'rgba(56, 189, 248, 0.16)', color: '#38BDF8' }}
                    className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                  >
                    <Shuffle size={13.5} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold tracking-tight truncate">
                      1. Generator
                    </div>
                    <div
                      className="text-[10px] truncate opacity-70"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {pick('Sinh test ngẫu nhiên', 'Random test maker')}
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative">
                <select
                  value={genPath}
                  disabled={isRunning}
                  onChange={(e) => setGenPath(e.target.value)}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                    color: genPath ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                  className="w-full h-9 pl-3 pr-8 rounded-xl text-[12px] font-mono outline-none appearance-none cursor-pointer disabled:opacity-60 truncate transition-colors"
                >
                  <option value="">{pick('Chọn file sinh test...', 'Pick generator...')}</option>
                  {cppFiles.map((f) => (
                    <option key={f.path} value={f.path}>
                      {f.path}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={13}
                  style={{ color: 'var(--text-secondary)' }}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 opacity-70"
                />
              </div>

              {!hasGenTemplate && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => void handleQuickCreateFile('gen')}
                  style={{
                    backgroundColor: 'rgba(56, 189, 248, 0.12)',
                    color: '#38BDF8'
                  }}
                  className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
                >
                  <Plus size={11} />
                  <span>{pick('Tạo gen.cpp mẫu', 'Create gen.cpp')}</span>
                </button>
              )}
            </div>

            {/* Stage 2: Brute-force */}
            <div
              style={{
                background:
                  'radial-gradient(160px circle at 10% 0%, rgba(245, 158, 11, 0.14), transparent 72%), var(--bg-panel-alt)',
                boxShadow: '0 12px 28px -18px rgba(0, 0, 0, 0.45)'
              }}
              className="rounded-[20px] p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{ backgroundColor: 'rgba(245, 158, 11, 0.16)', color: '#F59E0B' }}
                    className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                  >
                    <ShieldCheck size={14} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold tracking-tight truncate">
                      2. Brute-force
                    </div>
                    <div
                      className="text-[10px] truncate opacity-70"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {pick('Code trâu chuẩn đáp án', 'Verified naive oracle')}
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative">
                <select
                  value={brutePath}
                  disabled={isRunning}
                  onChange={(e) => setBrutePath(e.target.value)}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                    color: brutePath ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                  className="w-full h-9 pl-3 pr-8 rounded-xl text-[12px] font-mono outline-none appearance-none cursor-pointer disabled:opacity-60 truncate transition-colors"
                >
                  <option value="">{pick('Chọn code trâu...', 'Pick brute-force...')}</option>
                  {cppFiles.map((f) => (
                    <option key={f.path} value={f.path}>
                      {f.path}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={13}
                  style={{ color: 'var(--text-secondary)' }}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 opacity-70"
                />
              </div>

              {!hasBruteTemplate && (
                <button
                  type="button"
                  disabled={isRunning}
                  onClick={() => void handleQuickCreateFile('brute')}
                  style={{
                    backgroundColor: 'rgba(245, 158, 11, 0.13)',
                    color: '#F59E0B'
                  }}
                  className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
                >
                  <Plus size={11} />
                  <span>{pick('Tạo brute.cpp mẫu', 'Create brute.cpp')}</span>
                </button>
              )}
            </div>

            {/* Stage 3: Solution */}
            <div
              style={{
                background:
                  'radial-gradient(160px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), var(--bg-panel-alt)',
                boxShadow: '0 12px 28px -18px rgba(0, 0, 0, 0.45)'
              }}
              className="rounded-[20px] p-3.5 flex flex-col justify-between gap-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    style={{
                      backgroundColor:
                        'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                      color: 'var(--accent-primary)'
                    }}
                    className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                  >
                    <Cpu size={14} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12px] font-bold tracking-tight truncate">
                      3. {pick('Code của bạn', 'Your Solution')}
                    </div>
                    <div
                      className="text-[10px] truncate opacity-70"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {pick('Code tối ưu cần test', 'Optimized candidate')}
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative">
                <select
                  value={targetPath}
                  disabled={isRunning}
                  onChange={(e) => setTargetPath(e.target.value)}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))',
                    color: targetPath ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                  className="w-full h-9 pl-3 pr-8 rounded-xl text-[12px] font-mono outline-none appearance-none cursor-pointer disabled:opacity-60 truncate transition-colors"
                >
                  <option value="">{pick('Chọn bài làm...', 'Pick solution...')}</option>
                  {cppFiles.map((f) => (
                    <option key={f.path} value={f.path}>
                      {f.path}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  size={13}
                  style={{ color: 'var(--text-secondary)' }}
                  className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 opacity-70"
                />
              </div>

              {activeFile && targetPath === activeFile.path && (
                <div
                  style={{
                    backgroundColor:
                      'color-mix(in srgb, var(--accent-primary) 12%, transparent)',
                    color: 'var(--accent-primary)'
                  }}
                  className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center justify-center gap-1"
                >
                  <Sparkles size={10.5} />
                  <span>{pick('Tệp đang mở', 'Active editor file')}</span>
                </div>
              )}
            </div>
          </div>

          {/* Gentle hint when user selects the same file across roles */}
          {hasDuplicateSelection && (
            <div
              style={{
                backgroundColor: 'rgba(245, 158, 11, 0.1)',
                color: '#FBBF24'
              }}
              className="px-3.5 py-2.5 rounded-[16px] text-[11.5px] flex items-center gap-2 leading-snug"
            >
              <AlertTriangle size={14} className="shrink-0" />
              <span>
                {pick(
                  'Mẹo: Bạn đang chọn trùng cùng 1 tệp. Để bắt lỗi WA chính xác, hãy dùng 3 tệp riêng: gen.cpp sinh input, brute.cpp giải trâu và tệp code tối ưu của bạn.',
                  'Tip: Multiple slots use the same file. Use 3 separate files (gen.cpp, brute.cpp, and your solution) to catch real WA bugs.'
                )}
              </span>
            </div>
          )}

          {/* Sculpted Borderless Control Dock */}
          <div
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="rounded-[20px] px-3.5 py-2.5 flex items-center justify-between gap-3 flex-wrap"
          >
            <div className="flex items-center gap-3 flex-wrap">
              {/* Iterations Segmented Pill */}
              <div className="flex items-center gap-2">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {pick('Số test', 'Tests')}
                </span>
                <div
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
                  }}
                  className="p-0.5 rounded-full inline-flex items-center gap-0.5"
                >
                  {[20, 50, 100].map((n) => {
                    const active = iterations === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        disabled={isRunning}
                        onClick={() => {
                          hapticLight();
                          setIterations(n);
                        }}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--accent-primary)',
                                color: '#FFFFFF',
                                boxShadow: '0 4px 12px -4px var(--accent-glow)'
                              }
                            : { color: 'var(--text-secondary)' }
                        }
                        className="h-7 px-2.5 rounded-full text-[11px] font-mono font-bold transition-all disabled:opacity-55"
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* TLE Segmented Pill */}
              <div className="flex items-center gap-2">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  TLE
                </span>
                <div
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
                  }}
                  className="p-0.5 rounded-full inline-flex items-center gap-0.5"
                >
                  {[1000, 2000, 3000].map((ms) => {
                    const active = timeLimitMs === ms;
                    return (
                      <button
                        key={ms}
                        type="button"
                        disabled={isRunning}
                        onClick={() => {
                          hapticLight();
                          setTimeLimitMs(ms);
                        }}
                        style={
                          active
                            ? {
                                backgroundColor: 'var(--accent-primary)',
                                color: '#FFFFFF',
                                boxShadow: '0 4px 12px -4px var(--accent-glow)'
                              }
                            : { color: 'var(--text-secondary)' }
                        }
                        className="h-7 px-2.5 rounded-full text-[11px] font-mono font-bold transition-all disabled:opacity-55"
                      >
                        {ms / 1000}s
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {isRunning ? (
              <button
                type="button"
                onClick={handleStop}
                style={{ boxShadow: '0 10px 24px -10px rgba(244, 63, 94, 0.7)' }}
                className="h-9 px-5 rounded-full bg-rose-500 text-white text-[12.5px] font-bold inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all"
              >
                <Square size={11} fill="currentColor" />
                <span>{pick('Dừng', 'Stop')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void handleStart()}
                disabled={!genPath || !brutePath || !targetPath}
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: '#FFFFFF',
                  boxShadow: '0 10px 26px -10px var(--accent-glow)'
                }}
                className="arena-sheen-card h-9 px-5 rounded-full text-[12.5px] font-bold inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all disabled:opacity-40 overflow-hidden"
              >
                <Play size={11.5} fill="currentColor" />
                <span>{pick('Chạy Stress Test', 'Run Stress Test')}</span>
              </button>
            )}
          </div>

          {/* Live Telemetry & Progress Card */}
          {(isRunning || currentIter > 0 || statusMessage) && (
            <div
              style={{
                background: counterExample
                  ? 'radial-gradient(240px circle at 0% 0%, rgba(244, 63, 94, 0.16), transparent 72%), var(--bg-panel-alt)'
                  : allPassed
                    ? 'radial-gradient(240px circle at 0% 0%, rgba(16, 185, 129, 0.18), transparent 72%), var(--bg-panel-alt)'
                    : 'radial-gradient(240px circle at 0% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), var(--bg-panel-alt)'
              }}
              className="rounded-[20px] p-4 space-y-3 arena-stage-enter"
            >
              <div className="flex items-center justify-between gap-2.5 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    style={{
                      backgroundColor: counterExample
                        ? 'rgba(244, 63, 94, 0.15)'
                        : allPassed
                          ? 'rgba(16, 185, 129, 0.16)'
                          : 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                      color: counterExample
                        ? '#FB7185'
                        : allPassed
                          ? '#34D399'
                          : 'var(--accent-primary)'
                    }}
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                  >
                    {counterExample ? (
                      <XCircle size={16} />
                    ) : allPassed ? (
                      <CheckCircle2 size={16} />
                    ) : (
                      <Clock size={16} className={isRunning ? 'animate-spin' : ''} />
                    )}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-semibold leading-snug">
                      {statusMessage}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {currentIter > 0 && (
                    <span
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))',
                        color: 'var(--text-primary)'
                      }}
                      className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold tabular-nums"
                    >
                      {passedCount}/{iterations} AC
                    </span>
                  )}
                  {avgMs > 0 && (
                    <span
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))',
                        color: 'var(--text-secondary)'
                      }}
                      className="px-2.5 py-1 rounded-full text-[11px] font-mono tabular-nums"
                    >
                      ~{avgMs}ms
                    </span>
                  )}
                </div>
              </div>

              {/* Glowing Smooth Progress Track */}
              <div
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 65%, transparent)'
                }}
                className="w-full h-2.5 rounded-full overflow-hidden p-0.5"
              >
                <div
                  style={{
                    width: `${progressPct}%`,
                    background: counterExample
                      ? 'linear-gradient(90deg, #F43F5E 0%, #FB7185 100%)'
                      : allPassed
                        ? 'linear-gradient(90deg, #10B981 0%, #34D399 100%)'
                        : 'linear-gradient(90deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)',
                    boxShadow: counterExample
                      ? '0 0 12px rgba(244, 63, 94, 0.55)'
                      : '0 0 12px var(--accent-glow)'
                  }}
                  className="h-full rounded-full transition-all duration-200"
                />
              </div>
            </div>
          )}

          {/* Borderless Counter-Example Result Card */}
          {counterExample && (
            <div
              style={{
                background:
                  'radial-gradient(280px circle at 10% 0%, rgba(244, 63, 94, 0.16), transparent 72%), var(--bg-panel-alt)'
              }}
              className="rounded-[22px] p-4 space-y-3.5 arena-stage-enter"
            >
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-1 rounded-full text-[10.5px] font-bold uppercase bg-rose-500/15 text-rose-400 inline-flex items-center gap-1.5">
                    <AlertTriangle size={11.5} />
                    {counterExample.verdict} · Test #{counterExample.iteration}
                  </span>
                  <span
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))',
                      color: 'var(--text-secondary)'
                    }}
                    className="px-2.5 py-1 rounded-full text-[10.5px] font-mono"
                  >
                    seed={counterExample.seed} · {counterExample.elapsedMs}ms
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleCopyCounterInput()}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: copiedInput ? '#34D399' : 'var(--text-secondary)'
                    }}
                    className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:text-[var(--text-primary)] active:scale-95 transition-all"
                  >
                    {copiedInput ? <Check size={11.5} /> : <Copy size={11.5} />}
                    <span>{copiedInput ? pick('Đã chép', 'Copied') : 'Input'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={savedNotice}
                    onClick={() => {
                      onSaveCounterExampleToTests(
                        counterExample.input,
                        counterExample.expected,
                        `Stress #${counterExample.iteration} (${counterExample.verdict.toUpperCase()})`
                      );
                      setSavedNotice(true);
                      hapticSuccess();
                    }}
                    style={{
                      backgroundColor: savedNotice
                        ? 'rgba(16, 185, 129, 0.16)'
                        : 'var(--accent-primary)',
                      color: savedNotice ? '#34D399' : '#FFFFFF'
                    }}
                    className="arena-sheen-card h-7 px-3 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
                  >
                    <FlaskConical size={11.5} />
                    <span>
                      {savedNotice
                        ? pick('Đã lưu vào Tests', 'Saved to Tests')
                        : pick('Lưu vào tab Tests', 'Save to Tests')}
                    </span>
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div
                  className="text-[10.5px] font-semibold uppercase tracking-wider px-0.5 opacity-70"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {pick('Input làm sai (Counter-example)', 'Failing Input (Counter-example)')}
                </div>
                <pre
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 65%, var(--bg-panel))'
                  }}
                  className="p-3 rounded-[16px] font-mono text-[11.5px] max-h-36 overflow-auto whitespace-pre-wrap select-text"
                >
                  {counterExample.input || '(empty)'}
                </pre>
              </div>

              {counterExample.verdict === 'wa' ? (
                <div
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 65%, var(--bg-panel))'
                  }}
                  className="rounded-[16px] p-3 space-y-2 font-mono text-[11.5px]"
                >
                  <div className="flex items-center justify-between text-[10.5px] font-sans font-semibold">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {pick('Đối chiếu đáp án Brute vs Code của bạn', 'Brute vs Your Output Diff')}
                    </span>
                    <span className="flex items-center gap-2.5">
                      <span className="inline-flex items-center gap-1 text-emerald-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        Brute
                      </span>
                      <span className="inline-flex items-center gap-1 text-rose-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-400" />
                        Yours
                      </span>
                    </span>
                  </div>
                  <div className="space-y-0.5 max-h-44 overflow-auto">
                    {computeLineDiff(counterExample.expected, counterExample.actual)
                      .slice(0, 30)
                      .map((row) => (
                        <div
                          key={row.lineNo}
                          style={{
                            backgroundColor:
                              row.status === 'same'
                                ? 'transparent'
                                : 'rgba(244, 63, 94, 0.1)'
                          }}
                          className={`grid grid-cols-[28px_1fr_1fr] gap-2 px-2 py-1 rounded-lg ${
                            row.status === 'same' ? 'opacity-65' : ''
                          }`}
                        >
                          <span className="text-[10px] opacity-55">L{row.lineNo}</span>
                          <span className={row.status !== 'same' ? 'text-emerald-400 font-semibold' : ''}>
                            {row.expected === null ? '∅' : row.expected || '↵'}
                          </span>
                          <span className={row.status !== 'same' ? 'text-rose-400 font-semibold' : ''}>
                            {row.actual === null ? '∅' : row.actual || '↵'}
                          </span>
                        </div>
                      ))}
                  </div>
                </div>
              ) : (
                counterExample.stderr && (
                  <pre
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 65%, var(--bg-panel))'
                    }}
                    className="p-3 rounded-[16px] font-mono text-[11.5px] text-rose-400 max-h-40 overflow-auto whitespace-pre-wrap select-text"
                  >
                    {counterExample.stderr}
                  </pre>
                )
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default StressTesterModal;
