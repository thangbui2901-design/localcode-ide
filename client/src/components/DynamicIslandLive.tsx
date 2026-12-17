import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Info,
  AlertCircle,
  Square,
  Trophy,
  Play,
  Sparkles,
  CheckCircle2,
  Clock,
  ChevronDown,
  ChevronUp,
  Minimize2
} from 'lucide-react';
import { ContestSession, formatContestClock } from '../services/contestEngine';
import { hapticLight, hapticSelection } from '../utils/iosNative';
import { useI18n } from '../utils/i18n';

export interface IslandToastState {
  message: string;
  tone: 'success' | 'info' | 'error';
  seq: number;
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
}

function splitToastTag(raw: string): { prefix: string | null; body: string } {
  const idx = raw.indexOf(': ');
  if (idx > 0 && idx <= 24) {
    return { prefix: raw.slice(0, idx), body: raw.slice(idx + 2) };
  }
  return { prefix: null, body: raw };
}

/**
 * #1 Interactive Dynamic Island Live Activity
 * Sits cleanly at top-center, smoothly morphing across:
 * Toast bursts · Live C++/Python Run · Test Judging · Active Contest HUD · Zen Controls.
 * Retracts completely when idle so the top Search Bar is never obstructed.
 */
export const DynamicIslandLive: React.FC<DynamicIslandLiveProps> = ({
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
  onFinishContest
}) => {
  const { pick } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const [runSec, setRunSec] = useState(0);
  const [sparkSeq, setSparkSeq] = useState<number>(0);

  // #5 Pure-CSS GPU radial spark burst when AC 100% celebrateKey increments
  useEffect(() => {
    if (!celebrateKey) return;
    setSparkSeq(celebrateKey);
    const t = window.setTimeout(() => setSparkSeq(0), 820);
    return () => window.clearTimeout(t);
  }, [celebrateKey]);

  // Live timer while executing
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

  // Collapse expanded card when toast fires or mode clears
  useEffect(() => {
    if (toast) setExpanded(false);
  }, [toast?.seq]);

  if (!enabled) return null;

  const isContestLive = Boolean(activeContest && activeContest.finishedAt === null);
  const mode: 'toast' | 'running' | 'contest-zen' | 'zen' | 'hidden' = toast
    ? 'toast'
    : isRunning || isRunningTests
      ? 'running'
      : zenMode && isContestLive
        ? 'contest-zen'
        : zenMode
          ? 'zen'
          : 'hidden';

  if (mode === 'hidden') return null;

  const tone = toast?.tone || 'info';
  const toastParts = toast ? splitToastTag(toast.message) : null;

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

  const ambientTint =
    mode === 'toast'
      ? tone === 'success'
        ? 'rgba(16, 185, 129, 0.22)'
        : tone === 'error'
          ? 'rgba(244, 63, 94, 0.24)'
          : 'color-mix(in srgb, var(--accent-primary) 22%, transparent)'
      : mode === 'running'
        ? 'rgba(56, 189, 248, 0.24)'
        : 'rgba(245, 158, 11, 0.2)';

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

  const island = (
    <div
      style={{ position: 'fixed', top: 'max(10px, env(safe-area-inset-top))', left: '50%', transform: 'translateX(-50%)', zIndex: 150 }}
      className="pointer-events-none flex flex-col items-center px-3 max-w-[94vw]"
    >
      {/* #5 AC 100% Radial Spark Burst around Dynamic Island */}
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
        key={mode === 'toast' ? `toast-${toast?.seq}` : `live-${mode}`}
        style={{
          background: `radial-gradient(200px circle at 14% 50%, ${ambientTint}, transparent 70%), rgba(10, 12, 16, 0.92)`,
          backdropFilter: 'blur(34px) saturate(210%)',
          WebkitBackdropFilter: 'blur(34px) saturate(210%)',
          boxShadow:
            '0 22px 54px -10px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.11), inset 0 1px 0 rgba(255, 255, 255, 0.18)',
          color: '#F8FAFC'
        }}
        className={`pointer-events-auto relative overflow-hidden transition-all duration-300 ios-toast-enter ${
          expanded ? 'rounded-[26px] w-[330px] max-w-[92vw] p-3.5' : 'rounded-full'
        }`}
      >
        {/* Top optical specular glass glint */}
        <span
          aria-hidden="true"
          style={{
            background:
              'linear-gradient(90deg, transparent 8%, rgba(255, 255, 255, 0.28) 50%, transparent 92%)'
          }}
          className="pointer-events-none absolute top-0 inset-x-6 h-[1px]"
        />

        {/* ==================== MODE 1: TOAST BURST ==================== */}
        {mode === 'toast' && toast && toastParts && (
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
                      backgroundColor: 'rgba(255, 255, 255, 0.11)',
                      color: 'rgba(248, 250, 252, 0.78)'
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
              aria-hidden="true"
              style={{ background: toneGradient }}
              className="island-life-drain pointer-events-none absolute bottom-0 left-4 right-4 h-[2px] rounded-full opacity-85"
            />
          </>
        )}

        {/* ==================== MODE 2: LIVE COMPILING / JUDGING ==================== */}
        {mode === 'running' && (
          <div className="pl-3 pr-1.5 py-1.5 flex items-center gap-2.5">
            {/* Animated Equalizer Wave Bars */}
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
                  ? pick('Đang chấm bộ Test...', 'Judging Tests...')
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
                className="h-6 px-2.5 rounded-full bg-rose-500/25 hover:bg-rose-500 text-rose-200 hover:text-white text-[10.5px] font-bold inline-flex items-center gap-1 active:scale-95 transition-all shrink-0"
              >
                <Square size={8.5} fill="currentColor" />
                <span>Stop</span>
              </button>
            )}
          </div>
        )}

        {/* ==================== MODE 3: ZEN + LIVE CONTEST ISLAND ==================== */}
        {mode === 'contest-zen' && activeContest && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2.5 px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => {
                  hapticSelection();
                  setExpanded((v) => !v);
                }}
                className="flex items-center gap-2 text-[12px] font-semibold"
              >
                <Trophy size={13} className="text-amber-400" />
                <span className="font-mono tabular-nums text-amber-300">
                  {activeContest.problems.filter((p) => p.solved).length}/{activeContest.problems.length} AC
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white/10 font-mono text-[11px] tabular-nums inline-flex items-center gap-1">
                  <Clock size={10} />
                  {formatContestClock(contestRemainingSec)}
                </span>
                {expanded ? <ChevronUp size={12} className="opacity-65" /> : <ChevronDown size={12} className="opacity-65" />}
              </button>

              {onRun && (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    onRun();
                  }}
                  className="h-6 px-2.5 rounded-full bg-emerald-500 text-white text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                >
                  <Play size={9.5} fill="currentColor" />
                  <span>Run</span>
                </button>
              )}
            </div>

            {expanded && (
              <div className="space-y-2 pt-1">
                <div className="grid grid-cols-2 gap-1.5">
                  {activeContest.problems.map((p, idx) => (
                    <button
                      key={p.problemId}
                      type="button"
                      onClick={() => {
                        hapticSelection();
                        onSelectContestProblem?.(idx);
                        setExpanded(false);
                      }}
                      className="px-2.5 py-2 rounded-2xl bg-white/10 hover:bg-white/15 text-left flex items-center justify-between gap-1.5 transition-colors"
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
                        setExpanded(false);
                        onExitZen();
                      }}
                      className="h-7 px-3 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Minimize2 size={11} />
                      <span>{pick('Thoát Zen', 'Exit Zen')}</span>
                    </button>
                  )}
                  {onFinishContest && (
                    <button
                      type="button"
                      onClick={() => {
                        setExpanded(false);
                        onFinishContest();
                      }}
                      className="h-7 px-3 rounded-full bg-rose-500/25 hover:bg-rose-500 text-rose-200 hover:text-white text-[11px] font-bold ml-auto"
                    >
                      {pick('Nộp bài thi', 'Submit Exam')}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ==================== MODE 4: ZEN FOCUS MINI ISLAND ==================== */}
        {mode === 'zen' && (
          <div className="pl-3 pr-1.5 py-1 flex items-center gap-2.5 text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-white/90">
              <Sparkles size={12} style={{ color: 'var(--accent-primary)' }} />
              <span className="truncate max-w-[160px]">{activeFileName || 'Zen Focus'}</span>
            </span>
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
                className="h-6 px-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white/85 text-[10.5px] font-semibold inline-flex items-center gap-1 active:scale-95 transition-all"
              >
                <Minimize2 size={10} />
                <span>{pick('Thoát', 'Exit')}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );

  if (typeof document === 'undefined') return island;
  return createPortal(island, document.body);
};
