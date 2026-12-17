import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  Search,
  CheckCircle2,
  Circle,
  Shuffle,
  Play,
  Lightbulb,
  BookOpen,
  Flame,
  Clock,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Check,
  Copy,
  ArrowDownToLine,
  ArrowUpFromLine,
  Trophy,
  Lock
} from 'lucide-react';
import {
  DSA_ARENA_PROBLEMS,
  DSA_TOPICS,
  DsaArenaProblem,
  DsaDifficulty,
  DsaTopicId
} from '../../data/dsaArenaProblems';
import {
  CodingActivityState,
  computeCurrentStreak,
  loadActivityState
} from '../../services/activityTracker';
import {
  CONTEST_PRESETS,
  ContestHistoryEntry,
  ContestPresetId,
  ContestSession,
  loadContestHistory
} from '../../services/contestEngine';
import { SeasonalCardTopDecor } from '../SeasonalAmbient';
import type { ActiveSeason } from '../../utils/visualPrefs';
import { hapticLight, hapticMedium, hapticSelection } from '../../utils/iosNative';
import { useI18n } from '../../utils/i18n';

interface DsaArenaModalProps {
  open: boolean;
  onClose: () => void;
  onStartProblem: (problem: DsaArenaProblem, openAiTutor?: boolean) => Promise<void> | void;
  activeSeason?: ActiveSeason;
  activeContest?: ContestSession | null;
  examLocked?: boolean;
  initialProblemId?: string | null;
  onStartContest?: (presetId: ContestPresetId, examLockEnabled: boolean) => Promise<void> | void;
  onResumeContest?: () => void;
}

const DIFF_META: Record<
  DsaDifficulty,
  { labelVi: string; labelEn: string; dot: string; badgeBg: string; badgeText: string }
> = {
  easy: {
    labelVi: 'Cơ bản',
    labelEn: 'Easy',
    dot: '#10B981',
    badgeBg: 'rgba(16, 185, 129, 0.14)',
    badgeText: '#10B981'
  },
  medium: {
    labelVi: 'Trung bình',
    labelEn: 'Medium',
    dot: '#F59E0B',
    badgeBg: 'rgba(245, 158, 11, 0.15)',
    badgeText: '#F59E0B'
  },
  hard: {
    labelVi: 'Nâng cao',
    labelEn: 'Hard',
    dot: '#F43F5E',
    badgeBg: 'rgba(244, 63, 94, 0.14)',
    badgeText: '#F43F5E'
  }
};

const TOPIC_ACCENTS: Record<DsaTopicId, string> = {
  'two-pointers': '#38BDF8',
  'binary-search': '#A78BFA',
  'stack-queue': '#F59E0B',
  'recursion-math': '#FB7185',
  dp: '#10B981',
  graph: '#60A5FA',
  'tree-ds': '#34D399'
};

/** Handcrafted lively tech-cartoon SVG sticker for each DSA specialty track */
const TopicStickerSvg: React.FC<{ topicId: DsaTopicId; color: string; size?: 'md' | 'sm' }> = ({
  topicId,
  color,
  size = 'md'
}) => {
  const dim = size === 'sm' ? 'w-9 h-8' : 'w-12 h-10';
  switch (topicId) {
    case 'two-pointers':
      return (
        <svg viewBox="0 0 64 52" className={`${dim} arena-sticker-bob`} aria-hidden="true">
          <rect x="6" y="23" width="10" height="19" rx="3.5" fill={color} opacity="0.32" />
          <rect x="20" y="14" width="10" height="28" rx="3.5" fill={color} opacity="0.92" />
          <rect x="34" y="19" width="10" height="23" rx="3.5" fill={color} opacity="0.48" />
          <rect x="48" y="10" width="10" height="32" rx="3.5" fill={color} opacity="0.92" />
          <circle cx="25" cy="7" r="3" fill={color} className="arena-glow-pulse" />
          <circle cx="53" cy="5" r="3" fill={color} className="arena-glow-pulse" />
        </svg>
      );
    case 'binary-search':
      return (
        <svg viewBox="0 0 64 52" className={`${dim} arena-sticker-bob`} aria-hidden="true">
          <line x1="8" y1="30" x2="56" y2="30" stroke={color} strokeWidth="2.8" strokeLinecap="round" opacity="0.28" />
          <line x1="32" y1="11" x2="32" y2="43" stroke={color} strokeWidth="2" strokeDasharray="3 3" opacity="0.68" />
          <circle cx="32" cy="30" r="10" fill={color} opacity="0.18" className="arena-glow-pulse" />
          <circle cx="32" cy="30" r="6" fill={color} />
          <circle cx="14" cy="30" r="3.4" fill={color} opacity="0.45" />
          <circle cx="50" cy="30" r="3.4" fill={color} opacity="0.45" />
        </svg>
      );
    case 'stack-queue':
      return (
        <svg viewBox="0 0 64 52" className={`${dim} arena-sticker-bob`} aria-hidden="true">
          <rect x="12" y="34" width="40" height="9" rx="4" fill={color} opacity="0.32" />
          <rect x="12" y="22" width="40" height="9" rx="4" fill={color} opacity="0.62" />
          <rect x="12" y="10" width="40" height="9" rx="4" fill={color} opacity="0.95" />
          <circle cx="46" cy="14.5" r="2.2" fill="#FFFFFF" opacity="0.85" />
        </svg>
      );
    case 'recursion-math':
      return (
        <svg viewBox="0 0 64 52" className={dim} aria-hidden="true">
          <circle cx="32" cy="26" r="18" fill="none" stroke={color} strokeWidth="2" opacity="0.28" />
          <g className="arena-orbit-spin">
            <circle cx="32" cy="26" r="18" fill="none" stroke={color} strokeWidth="2" strokeDasharray="7 9" opacity="0.65" />
            <circle cx="50" cy="26" r="3.2" fill={color} />
          </g>
          <circle cx="32" cy="26" r="10.5" fill="none" stroke={color} strokeWidth="2" opacity="0.58" />
          <circle cx="32" cy="26" r="5" fill={color} className="arena-glow-pulse" />
        </svg>
      );
    case 'dp':
      return (
        <svg viewBox="0 0 64 52" className={`${dim} arena-sticker-bob`} aria-hidden="true">
          {[0, 1, 2].map((r) =>
            [0, 1, 2].map((c) => {
              const active = r === 2 && c === 2;
              const op = active ? 0.98 : 0.22 + (r + c) * 0.14;
              return (
                <rect
                  key={`${r}-${c}`}
                  x={11 + c * 15}
                  y={7 + r * 13.5}
                  width="11.5"
                  height="10.5"
                  rx="3.2"
                  fill={color}
                  opacity={op}
                  className={active ? 'arena-glow-pulse' : undefined}
                />
              );
            })
          )}
        </svg>
      );
    case 'graph':
      return (
        <svg viewBox="0 0 64 52" className={`${dim} arena-sticker-bob`} aria-hidden="true">
          <line x1="15" y1="36" x2="32" y2="12" stroke={color} strokeWidth="2.4" opacity="0.45" />
          <line x1="32" y1="12" x2="50" y2="34" stroke={color} strokeWidth="2.4" opacity="0.8" />
          <line x1="15" y1="36" x2="50" y2="34" stroke={color} strokeWidth="2" strokeDasharray="3 3" opacity="0.38" />
          <circle cx="32" cy="12" r="9" fill={color} opacity="0.18" className="arena-glow-pulse" />
          <circle cx="32" cy="12" r="5.5" fill={color} />
          <circle cx="15" cy="36" r="5" fill={color} opacity="0.62" />
          <circle cx="50" cy="34" r="5.5" fill={color} opacity="0.92" />
        </svg>
      );
    case 'tree-ds':
    default:
      return (
        <svg viewBox="0 0 64 52" className={`${dim} arena-sticker-bob`} aria-hidden="true">
          <line x1="32" y1="11" x2="17" y2="28" stroke={color} strokeWidth="2.3" opacity="0.55" />
          <line x1="32" y1="11" x2="47" y2="28" stroke={color} strokeWidth="2.3" opacity="0.55" />
          <line x1="17" y1="28" x2="10" y2="42" stroke={color} strokeWidth="2" opacity="0.4" />
          <line x1="17" y1="28" x2="25" y2="42" stroke={color} strokeWidth="2" opacity="0.4" />
          <circle cx="32" cy="11" r="9" fill={color} opacity="0.18" className="arena-glow-pulse" />
          <circle cx="32" cy="11" r="5.5" fill={color} />
          <circle cx="17" cy="28" r="4.8" fill={color} opacity="0.82" />
          <circle cx="47" cy="28" r="4.8" fill={color} opacity="0.82" />
          <circle cx="10" cy="42" r="3.6" fill={color} opacity="0.5" />
          <circle cx="25" cy="42" r="3.6" fill={color} opacity="0.5" />
        </svg>
      );
  }
};

function handleCardSpotMove(e: React.PointerEvent<HTMLElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--spot-x', `${e.clientX - rect.left}px`);
  e.currentTarget.style.setProperty('--spot-y', `${e.clientY - rect.top}px`);
  e.currentTarget.style.setProperty('--spot-opacity', '1');
}

function handleCardSpotLeave(e: React.PointerEvent<HTMLElement>) {
  e.currentTarget.style.setProperty('--spot-opacity', '0');
}

/** Soft editorial inline code highlight (borderless & clean) */
function renderInlineCode(text: string): React.ReactNode[] {
  const parts = text.split(/(`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <code
          key={idx}
          style={{
            color: 'var(--accent-primary)',
            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 11%, transparent)'
          }}
          className="px-1.5 py-[1px] rounded-md font-mono text-[12.5px] font-medium"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export const DsaArenaModal: React.FC<DsaArenaModalProps> = ({
  open,
  onClose,
  onStartProblem,
  activeSeason = 'none',
  activeContest = null,
  examLocked = false,
  initialProblemId = null,
  onStartContest,
  onResumeContest
}) => {
  const { pick } = useI18n();
  const [activity, setActivity] = useState<CodingActivityState>(() => loadActivityState());
  const [contestHistory, setContestHistory] = useState<ContestHistoryEntry[]>(() =>
    loadContestHistory()
  );
  const [contestPresetId, setContestPresetId] = useState<ContestPresetId>('sprint-45');
  const [contestExamLock, setContestExamLock] = useState<boolean>(true);
  const [startingContest, setStartingContest] = useState(false);
  const [stage, setStage] = useState<'hub' | 'track'>('hub');
  const [activeTopicId, setActiveTopicId] = useState<DsaTopicId>('two-pointers');
  const [selectedId, setSelectedId] = useState<string>(DSA_ARENA_PROBLEMS[0].id);
  const [query, setQuery] = useState('');
  const [diffFilter, setDiffFilter] = useState<'all' | DsaDifficulty>('all');
  const [readerTab, setReaderTab] = useState<'statement' | 'hints' | 'editorial'>('statement');
  const [revealedHints, setRevealedHints] = useState<number>(1);
  const [copiedSampleIdx, setCopiedSampleIdx] = useState<number | null>(null);
  const [launching, setLaunching] = useState(false);
  const [mobileReaderOpen, setMobileReaderOpen] = useState(false);
  const readerTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [readerPill, setReaderPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false
  });

  useLayoutEffect(() => {
    if (!open || stage !== 'track') return;
    const measure = () => {
      const el = readerTabRefs.current[readerTab];
      if (!el) return;
      setReaderPill({
        left: el.offsetLeft,
        width: el.offsetWidth,
        ready: true
      });
    };
    measure();
    const raf = window.requestAnimationFrame(measure);
    return () => window.cancelAnimationFrame(raf);
  }, [open, stage, readerTab, selectedId, examLocked]);

  useEffect(() => {
    if (!open) return;
    setActivity(loadActivityState());
    setContestHistory(loadContestHistory());
    if (initialProblemId) {
      const target = DSA_ARENA_PROBLEMS.find((p) => p.id === initialProblemId);
      if (target) {
        setActiveTopicId(target.topic);
        setSelectedId(target.id);
        setDiffFilter('all');
        setStage('track');
        setReaderTab(examLocked ? 'statement' : 'editorial');
        setMobileReaderOpen(true);
      }
    }
    const onUpdated = () => setActivity(loadActivityState());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (stage === 'track' && !query.trim()) {
          setStage('hub');
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('lci:activity-updated', onUpdated);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('lci:activity-updated', onUpdated);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose, stage, query, initialProblemId, examLocked]);

  useEffect(() => {
    if (examLocked && readerTab !== 'statement') {
      setReaderTab('statement');
    }
  }, [examLocked, readerTab]);

  useEffect(() => {
    setReaderTab('statement');
    setRevealedHints(1);
    setCopiedSampleIdx(null);
  }, [selectedId]);

  const stats = useMemo(() => {
    let totalSolved = 0;
    let easySolved = 0;
    let easyTotal = 0;
    let medSolved = 0;
    let medTotal = 0;
    let hardSolved = 0;
    let hardTotal = 0;

    for (const p of DSA_ARENA_PROBLEMS) {
      const solved = Boolean(activity.arena[p.id]?.solved);
      if (solved) totalSolved++;
      if (p.difficulty === 'easy') {
        easyTotal++;
        if (solved) easySolved++;
      } else if (p.difficulty === 'medium') {
        medTotal++;
        if (solved) medSolved++;
      } else {
        hardTotal++;
        if (solved) hardSolved++;
      }
    }

    return {
      total: DSA_ARENA_PROBLEMS.length,
      totalSolved,
      easySolved,
      easyTotal,
      medSolved,
      medTotal,
      hardSolved,
      hardTotal,
      streak: computeCurrentStreak(activity.days)
    };
  }, [activity]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return DSA_ARENA_PROBLEMS.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        p.statement.toLowerCase().includes(q)
    );
  }, [query]);

  const trackProblems = useMemo(() => {
    return DSA_ARENA_PROBLEMS.filter((p) => {
      if (p.topic !== activeTopicId) return false;
      if (diffFilter !== 'all' && p.difficulty !== diffFilter) return false;
      return true;
    });
  }, [activeTopicId, diffFilter]);

  const activeTopic = useMemo(
    () => DSA_TOPICS.find((t) => t.id === activeTopicId) || DSA_TOPICS[0],
    [activeTopicId]
  );

  const activeTopicAccent = TOPIC_ACCENTS[activeTopic.id];
  const activeTopicAllCount = useMemo(
    () => DSA_ARENA_PROBLEMS.filter((p) => p.topic === activeTopic.id).length,
    [activeTopic.id]
  );
  const activeTopicSolvedCount = useMemo(
    () =>
      DSA_ARENA_PROBLEMS.filter(
        (p) => p.topic === activeTopic.id && Boolean(activity.arena[p.id]?.solved)
      ).length,
    [activeTopic.id, activity]
  );

  const activeProblem = useMemo(() => {
    return (
      trackProblems.find((p) => p.id === selectedId) ||
      DSA_ARENA_PROBLEMS.find((p) => p.id === selectedId) ||
      trackProblems[0] ||
      DSA_ARENA_PROBLEMS[0]
    );
  }, [trackProblems, selectedId]);

  const activeIndexInTrack = trackProblems.findIndex((p) => p.id === activeProblem.id);

  if (!open) return null;

  const activeProgress = activity.arena[activeProblem.id];
  const activeDiff = DIFF_META[activeProblem.difficulty];
  const visibleSamples = activeProblem.tests.filter((t) => !t.isEdgeCase);
  const hiddenEdgeCount = activeProblem.tests.length - visibleSamples.length;

  const ringRadius = 17;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference * (1 - (stats.total > 0 ? stats.totalSolved / stats.total : 0));

  const openTrack = (topicId: DsaTopicId, problemId?: string) => {
    hapticLight();
    setActiveTopicId(topicId);
    setDiffFilter('all');
    const firstInTopic =
      (problemId && DSA_ARENA_PROBLEMS.find((p) => p.id === problemId)) ||
      DSA_ARENA_PROBLEMS.find((p) => p.topic === topicId && !activity.arena[p.id]?.solved) ||
      DSA_ARENA_PROBLEMS.find((p) => p.topic === topicId);
    if (firstInTopic) setSelectedId(firstInTopic.id);
    setQuery('');
    setStage('track');
    setMobileReaderOpen(Boolean(problemId));
  };

  const handlePickRandom = () => {
    const unsolved = DSA_ARENA_PROBLEMS.filter((p) => !activity.arena[p.id]?.solved);
    const pool = unsolved.length > 0 ? unsolved : DSA_ARENA_PROBLEMS;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    openTrack(chosen.topic, chosen.id);
  };

  const handleStartContestNow = async () => {
    if (!onStartContest || startingContest) return;
    setStartingContest(true);
    hapticMedium();
    try {
      await onStartContest(contestPresetId, contestExamLock);
      onClose();
    } finally {
      setStartingContest(false);
    }
  };

  const latestContest = contestHistory[0] || null;
  const selectedPreset =
    CONTEST_PRESETS.find((p) => p.id === contestPresetId) || CONTEST_PRESETS[0];

  const handleLaunch = async (openAiTutor = false) => {
    if (launching) return;
    setLaunching(true);
    hapticMedium();
    try {
      await onStartProblem(activeProblem, openAiTutor);
      onClose();
    } finally {
      setLaunching(false);
    }
  };

  const handleCopySample = async (idx: number, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      hapticLight();
      setCopiedSampleIdx(idx);
      window.setTimeout(() => setCopiedSampleIdx((cur) => (cur === idx ? null : cur)), 1400);
    } catch {
      // ignore
    }
  };

  const modalAmbientBg =
    activeSeason === 'christmas'
      ? 'radial-gradient(660px circle at 85% 0%, rgba(56, 189, 248, 0.13), transparent 65%), radial-gradient(520px circle at 10% 100%, rgba(16, 185, 129, 0.11), transparent 62%), var(--bg-panel)'
      : activeSeason === 'tet'
        ? 'radial-gradient(660px circle at 85% 0%, rgba(244, 63, 94, 0.14), transparent 65%), radial-gradient(520px circle at 10% 100%, rgba(251, 191, 36, 0.11), transparent 62%), var(--bg-panel)'
        : 'radial-gradient(680px circle at 85% 0%, color-mix(in srgb, var(--accent-primary) 13%, transparent), transparent 65%), var(--bg-panel)';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[115] bg-black/60 backdrop-blur-md flex items-center justify-center p-0 sm:p-4 md:p-6 ios-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: modalAmbientBg,
          color: 'var(--text-primary)',
          boxShadow: '0 36px 96px rgba(0, 0, 0, 0.58)'
        }}
        className="arena-modal-bloom w-full max-w-[1060px] h-full sm:h-[min(740px,88vh)] sm:rounded-[28px] flex flex-col overflow-hidden relative"
      >
        {/* ==================== STAGE 1: BORDERLESS DECLUTTERED BENTO HUB ==================== */}
        {stage === 'hub' ? (
          <div className="arena-stage-enter flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Airy Borderless Top Bar */}
            <header className="px-6 sm:px-8 pt-5 pb-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3.5 min-w-0">
                {/* Radial Mastery Ring */}
                <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
                  <svg className="w-10 h-10 -rotate-90" viewBox="0 0 42 42">
                    <circle
                      cx="21"
                      cy="21"
                      r={ringRadius}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="3"
                      className="opacity-[0.12]"
                    />
                    <circle
                      cx="21"
                      cy="21"
                      r={ringRadius}
                      fill="none"
                      stroke="var(--accent-primary)"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={ringOffset}
                      className="transition-all duration-700"
                    />
                  </svg>
                  <span className="absolute text-[10.5px] font-mono font-bold tabular-nums">
                    {stats.totalSolved}
                  </span>
                </div>

                <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                  <h2 className="text-[18px] sm:text-[19px] font-bold tracking-tight truncate">
                    {pick('Phòng Luyện DSA', 'DSA Arena')}
                  </h2>
                  <span
                    style={{
                      backgroundColor: 'var(--bg-panel-alt)',
                      color: 'var(--text-secondary)'
                    }}
                    className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-semibold tabular-nums"
                  >
                    {stats.totalSolved}/{stats.total} AC
                  </span>
                  {stats.streak > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 text-[11px] font-semibold inline-flex items-center gap-1 tabular-nums">
                      <Flame size={11} />
                      {stats.streak}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {/* Borderless Soft Search Pill */}
                <div
                  style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                  className="flex-1 sm:w-[220px] h-9 px-3.5 rounded-full flex items-center gap-2 focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/35 transition-shadow"
                >
                  <Search size={13.5} style={{ color: 'var(--text-secondary)' }} className="opacity-60 shrink-0" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={pick('Tìm bài (Kadane, BFS...)', 'Search problem...')}
                    style={{ color: 'var(--text-primary)' }}
                    className="flex-1 min-w-0 bg-transparent text-[12px] outline-none placeholder:opacity-50"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handlePickRandom}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--text-primary)'
                  }}
                  className="h-9 px-3.5 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
                  title={pick('Bốc ngẫu nhiên 1 bài chưa làm', 'Random unsolved problem')}
                >
                  <Shuffle size={13} style={{ color: 'var(--accent-primary)' }} />
                  <span className="hidden md:inline">{pick('Ngẫu nhiên', 'Random')}</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--text-secondary)'
                  }}
                  className="w-9 h-9 rounded-full hover:brightness-110 hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 transition-all active:scale-95"
                >
                  <X size={16} />
                </button>
              </div>
            </header>

            {/* Hub Body: Search Results OR Clean Borderless 8-Card Bento Grid */}
            <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-6 sm:px-8 py-4 pb-7">
              {query.trim().length > 0 ? (
                <div className="space-y-2.5 max-w-[720px] mx-auto">
                  <div className="text-[11.5px] font-medium opacity-55 px-1">
                    {pick(`${searchResults.length} kết quả`, `${searchResults.length} results`)}
                  </div>
                  {searchResults.length === 0 ? (
                    <div className="py-12 text-center text-[13px] opacity-55">
                      {pick('Không tìm thấy bài tập phù hợp.', 'No matching problems found.')}
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {searchResults.map((p, idx) => {
                        const dm = DIFF_META[p.difficulty];
                        const solved = Boolean(activity.arena[p.id]?.solved);
                        return (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => openTrack(p.topic, p.id)}
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              animationDelay: `${Math.min(idx, 8) * 30}ms`
                            }}
                            className="arena-card-rise w-full px-4 py-3 rounded-2xl text-left flex items-center justify-between gap-3 hover:brightness-110 hover:translate-x-0.5 transition-all"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {solved ? (
                                <CheckCircle2 size={15} className="text-emerald-400 shrink-0" />
                              ) : (
                                <span className="text-[11px] font-mono opacity-45 w-5 shrink-0">
                                  {p.code.replace('DSA-', '')}
                                </span>
                              )}
                              <div className="min-w-0">
                                <div className="text-[13.5px] font-semibold truncate">{p.title}</div>
                                <div className="text-[11px] opacity-55 font-mono truncate">
                                  {p.tags.slice(0, 2).join(' · ')} · {p.targetComplexity}
                                </div>
                              </div>
                            </div>
                            <span
                              style={{ backgroundColor: dm.badgeBg, color: dm.badgeText }}
                              className="px-2.5 py-0.5 rounded-full text-[10.5px] font-semibold shrink-0"
                            >
                              {pick(dm.labelVi, dm.labelEn)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  {/* BORDERLESS MOCK CONTEST LAUNCHER CARD */}
                  {onStartContest && (
                    <div
                      style={{
                        background: activeContest
                          ? 'radial-gradient(360px circle at 10% 0%, rgba(244, 63, 94, 0.2), transparent 68%), radial-gradient(300px circle at 92% 100%, rgba(245, 158, 11, 0.16), transparent 68%), var(--bg-panel-alt)'
                          : `radial-gradient(360px circle at 8% 0%, color-mix(in srgb, ${selectedPreset.accent} 20%, transparent), transparent 68%), radial-gradient(320px circle at 94% 100%, rgba(245, 158, 11, 0.14), transparent 70%), var(--bg-panel-alt)`,
                        boxShadow: '0 16px 36px -20px rgba(0, 0, 0, 0.5)'
                      }}
                      className="arena-card-rise rounded-[24px] p-4 sm:p-5 flex flex-col gap-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            style={{
                              background: 'linear-gradient(135deg, #F59E0B 0%, #F43F5E 100%)',
                              boxShadow: '0 10px 24px -8px rgba(245, 158, 11, 0.5)'
                            }}
                            className="w-11 h-11 rounded-[16px] flex items-center justify-center text-white shrink-0"
                          >
                            <Trophy size={20} />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="text-[15px] sm:text-[16px] font-bold tracking-tight">
                                {pick('Chế độ Thi thử (Contest Mode)', 'DSA Mock Contest Mode')}
                              </h3>
                              {activeContest ? (
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-400 text-[10px] font-bold uppercase tracking-wider animate-pulse">
                                  {pick('Đang diễn ra', 'Live')}
                                </span>
                              ) : latestContest ? (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 text-[10.5px] font-mono font-bold">
                                  {pick(
                                    `Gần nhất: Hạng ${latestContest.summary.rank} · ${latestContest.summary.totalScore}đ`,
                                    `Last: Rank ${latestContest.summary.rank} · ${latestContest.summary.totalScore}pts`
                                  )}
                                </span>
                              ) : null}
                            </div>
                            <p className="text-[11.5px] opacity-70 truncate">
                              {activeContest
                                ? pick(
                                    `${activeContest.titleVi} · ${activeContest.problems.filter((p) => p.solved).length}/${activeContest.problems.length} bài AC`,
                                    `${activeContest.titleEn} · ${activeContest.problems.filter((p) => p.solved).length}/${activeContest.problems.length} AC`
                                  )
                                : pick(
                                    'Bốc đề ngẫu nhiên cân bằng chủ đề · Đếm ngược · Chấm điểm & Xếp hạng S/A/B/C',
                                    'Balanced multi-topic draw · Live countdown · Auto-grading & Rank S/A/B/C'
                                  )}
                            </p>
                          </div>
                        </div>

                        {activeContest ? (
                          <button
                            type="button"
                            onClick={() => {
                              hapticMedium();
                              onResumeContest?.();
                              onClose();
                            }}
                            style={{
                              background: 'linear-gradient(135deg, #F59E0B 0%, #F43F5E 100%)',
                              color: '#FFFFFF'
                            }}
                            className="arena-sheen-card h-9 px-4 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
                          >
                            <Play size={12} fill="currentColor" />
                            <span>{pick('Quay lại phòng thi', 'Resume Contest')}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={startingContest}
                            onClick={() => void handleStartContestNow()}
                            style={{
                              background: 'linear-gradient(135deg, #F59E0B 0%, #F43F5E 100%)',
                              color: '#FFFFFF',
                              boxShadow: '0 10px 26px -10px rgba(244, 63, 94, 0.6)'
                            }}
                            className="arena-sheen-card h-9 px-4 rounded-full text-[12px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 disabled:opacity-50 transition-all shrink-0"
                          >
                            <Play size={12} fill="currentColor" />
                            <span>
                              {startingContest
                                ? pick('Đang phát đề...', 'Preparing...')
                                : pick('Bắt đầu thi ngay', 'Start Contest')}
                            </span>
                          </button>
                        )}
                      </div>

                      {!activeContest && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {CONTEST_PRESETS.map((preset) => {
                              const selected = contestPresetId === preset.id;
                              return (
                                <button
                                  key={preset.id}
                                  type="button"
                                  onClick={() => {
                                    hapticSelection();
                                    setContestPresetId(preset.id);
                                  }}
                                  style={
                                    selected
                                      ? {
                                          backgroundColor: 'var(--bg-panel)',
                                          color: 'var(--text-primary)',
                                          boxShadow: '0 6px 16px -8px rgba(0,0,0,0.45)'
                                        }
                                      : {
                                          backgroundColor: 'color-mix(in srgb, var(--bg-panel) 48%, transparent)',
                                          color: 'var(--text-secondary)'
                                        }
                                  }
                                  className="px-3 py-1.5 rounded-full text-[11px] flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                                >
                                  <span
                                    className="w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: preset.accent }}
                                  />
                                  <span className={selected ? 'font-bold' : 'font-medium'}>
                                    {pick(preset.titleVi, preset.titleEn)}
                                  </span>
                                  <span className="hidden sm:inline opacity-60 text-[10px]">
                                    · {pick(preset.subtitleVi, preset.subtitleEn)}
                                  </span>
                                </button>
                              );
                            })}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              hapticSelection();
                              setContestExamLock((v) => !v);
                            }}
                            style={{
                              backgroundColor: contestExamLock
                                ? 'rgba(244, 63, 94, 0.14)'
                                : 'color-mix(in srgb, var(--bg-panel) 55%, transparent)',
                              color: contestExamLock ? '#FB7185' : 'var(--text-secondary)'
                            }}
                            className="h-7 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
                            title={pick(
                              'Tạm khóa Trợ lý AI, Gợi ý và Phân tích lời giải cho tới khi nộp bài',
                              'Lock AI Assistant, Hints, and Editorial until you submit'
                            )}
                          >
                            <Lock size={11} />
                            <span>
                              {contestExamLock
                                ? pick('Khóa AI & Gợi ý: Bật', 'Exam Lock: ON')
                                : pick('Khóa AI & Gợi ý: Tắt', 'Exam Lock: OFF')}
                            </span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {DSA_TOPICS.map((topic, idx) => {
                    const topicItems = DSA_ARENA_PROBLEMS.filter((p) => p.topic === topic.id);
                    const solved = topicItems.filter((p) => activity.arena[p.id]?.solved).length;
                    const pct = Math.round((solved / Math.max(1, topicItems.length)) * 100);
                    const accent = TOPIC_ACCENTS[topic.id];
                    const isWideCard = idx === DSA_TOPICS.length - 1;

                    return (
                      <button
                        key={topic.id}
                        type="button"
                        onPointerMove={handleCardSpotMove}
                        onPointerLeave={handleCardSpotLeave}
                        onClick={() => openTrack(topic.id)}
                        style={{
                          background: `radial-gradient(190px circle at 15% 15%, color-mix(in srgb, ${accent} 17%, transparent), transparent 72%), var(--bg-panel-alt)`,
                          boxShadow: '0 14px 32px -18px rgba(0, 0, 0, 0.45)',
                          animationDelay: `${idx * 48}ms`
                        }}
                        className={`arena-card-rise arena-sheen-card group spotlight-card relative rounded-[22px] p-5 text-left overflow-hidden flex flex-col justify-between gap-5 hover:-translate-y-1.5 hover:shadow-xl active:scale-[0.98] transition-all duration-300 ${
                          isWideCard ? 'lg:col-span-2' : ''
                        }`}
                      >
                        {/* Festive Seasonal Corner Sticker (Noel / Tết) */}
                        <SeasonalCardTopDecor season={activeSeason} cardIndex={idx} />

                        {/* Card Top: Floating Borderless Sticker + Clean Title ONLY */}
                        <div
                          className={`relative z-10 flex items-center gap-3.5 ${
                            activeSeason !== 'none' ? 'pr-8' : ''
                          }`}
                        >
                          <div
                            style={{
                              backgroundColor: `color-mix(in srgb, ${accent} 14%, var(--bg-panel))`
                            }}
                            className="w-[54px] h-[48px] rounded-[16px] flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-300"
                          >
                            <TopicStickerSvg topicId={topic.id} color={accent} />
                          </div>

                          <div className="min-w-0 flex-1 space-y-1">
                            <h3 className="text-[15.5px] font-bold tracking-tight leading-snug">
                              {pick(topic.titleVi, topic.titleEn)}
                            </h3>
                            <div className="flex items-center gap-2 text-[11.5px] font-mono tabular-nums">
                              <span style={{ color: solved > 0 ? '#10B981' : accent }} className="font-semibold">
                                {solved}/{topicItems.length} {pick('bài', 'items')}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Card Bottom: Sleek Progress Bar + Glowing Dots + Hover Arrow */}
                        <div className="relative z-10 space-y-2.5">
                          <div className="w-full h-1.5 rounded-full bg-black/20 dark:bg-white/10 overflow-hidden">
                            <div
                              style={{
                                width: `${pct}%`,
                                backgroundColor: solved === topicItems.length ? '#10B981' : accent
                              }}
                              className="h-full rounded-full transition-all duration-700"
                            />
                          </div>

                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5">
                              {topicItems.map((item) => {
                                const isAc = Boolean(activity.arena[item.id]?.solved);
                                return (
                                  <span
                                    key={item.id}
                                    style={{
                                      backgroundColor: isAc ? '#10B981' : DIFF_META[item.difficulty].dot,
                                      opacity: isAc ? 1 : 0.48
                                    }}
                                    className="w-2 h-2 rounded-full transition-transform duration-200 group-hover:scale-110"
                                    title={item.title}
                                  />
                                );
                              })}
                            </div>
                            <ArrowRight
                              size={14}
                              style={{ color: accent }}
                              className="opacity-65 group-hover:opacity-100 group-hover:translate-x-1 transition-all duration-300"
                            />
                          </div>
                        </div>
                      </button>
                    );
                  })}

                  {/* 8th Balanced Bento Card: Borderless Quick Random Drill */}
                  <button
                    type="button"
                    onPointerMove={handleCardSpotMove}
                    onPointerLeave={handleCardSpotLeave}
                    onClick={handlePickRandom}
                    style={{
                      background:
                        'radial-gradient(200px circle at 18% 18%, color-mix(in srgb, var(--accent-primary) 24%, transparent), transparent 72%), var(--bg-panel-alt)',
                      boxShadow: '0 14px 32px -18px rgba(0, 0, 0, 0.45)',
                      animationDelay: `${DSA_TOPICS.length * 48}ms`
                    }}
                    className="arena-card-rise arena-sheen-card group spotlight-card relative rounded-[22px] p-5 text-left overflow-hidden flex flex-col justify-between gap-5 hover:-translate-y-1.5 hover:shadow-xl active:scale-[0.98] transition-all duration-300"
                  >
                    <SeasonalCardTopDecor season={activeSeason} cardIndex={3} />

                    <div
                      className={`relative z-10 flex items-center gap-3.5 ${
                        activeSeason !== 'none' ? 'pr-8' : ''
                      }`}
                    >
                      <div
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel))'
                        }}
                        className="w-[54px] h-[48px] rounded-[16px] flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:rotate-12 transition-transform duration-300"
                      >
                        <svg viewBox="0 0 44 44" className="w-9 h-9 arena-sticker-bob" aria-hidden="true">
                          <rect
                            x="6"
                            y="6"
                            width="32"
                            height="32"
                            rx="9"
                            fill="var(--accent-primary)"
                            opacity="0.24"
                          />
                          <circle cx="15" cy="15" r="2.8" fill="var(--accent-primary)" />
                          <circle cx="29" cy="15" r="2.8" fill="var(--accent-primary)" />
                          <circle cx="22" cy="22" r="3" fill="var(--accent-primary)" />
                          <circle cx="15" cy="29" r="2.8" fill="var(--accent-primary)" />
                          <circle cx="29" cy="29" r="2.8" fill="var(--accent-primary)" />
                        </svg>
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <h3 className="text-[15.5px] font-bold tracking-tight leading-snug">
                          {pick('Thử thách ngẫu nhiên', 'Random Drill')}
                        </h3>
                        <span
                          style={{ color: 'var(--accent-primary)' }}
                          className="text-[11.5px] font-semibold inline-block"
                        >
                          {pick('Bốc nhanh 1 bài chưa AC', 'Roll an unsolved problem')}
                        </span>
                      </div>
                    </div>

                    <div className="relative z-10 flex items-center justify-between">
                      <div className="flex items-center gap-3 text-[11.5px] font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-400" />
                          <span className="text-emerald-400 font-semibold">{stats.easySolved}</span>
                          <span className="opacity-40">/{stats.easyTotal}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-amber-400" />
                          <span className="text-amber-400 font-semibold">{stats.medSolved}</span>
                          <span className="opacity-40">/{stats.medTotal}</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-rose-400" />
                          <span className="text-rose-400 font-semibold">{stats.hardSolved}</span>
                          <span className="opacity-40">/{stats.hardTotal}</span>
                        </span>
                      </div>
                      <ArrowRight
                        size={14}
                        style={{ color: 'var(--accent-primary)' }}
                        className="opacity-75 group-hover:opacity-100 group-hover:translate-x-1 transition-all duration-300"
                      />
                    </div>
                  </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* ==================== STAGE 2: BORDERLESS VISUAL EDITORIAL WORKSPACE ==================== */
          <div className="arena-stage-enter flex-1 min-h-0 flex flex-col sm:flex-row overflow-hidden">
            {/* LEFT BORDERLESS TONAL SIDEBAR (ONLY 4–7 ITEMS OF ACTIVE TRACK) */}
            <aside
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 52%, var(--bg-panel))'
              }}
              className={`${
                mobileReaderOpen ? 'hidden sm:flex' : 'flex'
              } w-full sm:w-[276px] shrink-0 flex-col min-h-0 p-4 gap-3.5`}
            >
              {/* Clean Back + Track Emblem Card (borderless) */}
              <div className="space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      hapticLight();
                      setStage('hub');
                      setMobileReaderOpen(false);
                    }}
                    style={{
                      backgroundColor: 'var(--bg-panel-alt)',
                      color: 'var(--text-primary)'
                    }}
                    className="h-8 px-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <ArrowLeft size={13} />
                    <span>{pick('7 Chuyên đề', 'All Tracks')}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    style={{ color: 'var(--text-secondary)' }}
                    className="sm:hidden w-8 h-8 rounded-full hover:bg-[var(--bg-panel-alt)] flex items-center justify-center"
                  >
                    <X size={15} />
                  </button>
                </div>

                {/* Soft Tinted Track Summary Card */}
                <div
                  style={{
                    background: `radial-gradient(140px circle at 92% 18%, color-mix(in srgb, ${activeTopicAccent} 22%, transparent), transparent 72%), var(--bg-panel-alt)`
                  }}
                  className="rounded-2xl p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[14.5px] font-bold tracking-tight truncate">
                        {pick(activeTopic.titleVi, activeTopic.titleEn)}
                      </h3>
                      <div
                        className="text-[11px] font-mono font-semibold mt-0.5 tabular-nums"
                        style={{ color: activeTopicAccent }}
                      >
                        {activeTopicSolvedCount}/{activeTopicAllCount} AC
                      </div>
                    </div>
                    <TopicStickerSvg topicId={activeTopic.id} color={activeTopicAccent} size="sm" />
                  </div>
                  <div className="w-full h-1.5 rounded-full bg-black/20 overflow-hidden">
                    <div
                      style={{
                        width: `${Math.round((activeTopicSolvedCount / Math.max(1, activeTopicAllCount)) * 100)}%`,
                        backgroundColor: activeTopicAccent
                      }}
                      className="h-full rounded-full transition-all duration-500"
                    />
                  </div>
                </div>

                {/* Borderless Difficulty Filter Strip with Elastic Sliding Pill */}
                {(() => {
                  const diffOptions: Array<['all' | DsaDifficulty, string]> = [
                    ['all', pick('Tất cả', 'All')],
                    ['easy', pick('Dễ', 'Easy')],
                    ['medium', pick('TB', 'Med')],
                    ['hard', pick('Khó', 'Hard')]
                  ];
                  const activeDiffIdx = Math.max(
                    0,
                    diffOptions.findIndex(([id]) => id === diffFilter)
                  );
                  return (
                    <div
                      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                      className="relative p-0.5 rounded-full grid grid-cols-4"
                    >
                      <div
                        aria-hidden="true"
                        style={{
                          left: 2,
                          width: 'calc((100% - 4px) / 4)',
                          backgroundColor: 'var(--bg-panel)',
                          boxShadow:
                            '0 4px 12px -4px rgba(0, 0, 0, 0.35), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 7%, transparent)',
                          transform: `translate3d(${activeDiffIdx * 100}%, 0, 0)`,
                          transition: 'transform 0.34s cubic-bezier(0.32, 1.18, 0.38, 1)',
                          willChange: 'transform'
                        }}
                        className="pointer-events-none absolute top-0.5 bottom-0.5 rounded-full z-0"
                      />
                      {diffOptions.map(([id, label]) => {
                        const active = diffFilter === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              hapticSelection();
                              setDiffFilter(id);
                            }}
                            style={{
                              color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                            }}
                            className={`relative z-10 h-7 rounded-full text-[11px] transition-colors ${
                              active ? 'font-semibold' : 'font-medium opacity-75 hover:opacity-100'
                            }`}
                          >
                            {label}
                          </button>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Clean Borderless Problem Pills */}
              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-1.5 pr-0.5">
                {trackProblems.map((p, idx) => {
                  const isSelected = p.id === activeProblem.id;
                  const prog = activity.arena[p.id];
                  const dm = DIFF_META[p.difficulty];
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setSelectedId(p.id);
                        setMobileReaderOpen(true);
                      }}
                      style={
                        isSelected
                          ? {
                              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                              color: 'var(--text-primary)'
                            }
                          : { color: 'var(--text-secondary)' }
                      }
                      className={`relative w-full px-3.5 py-2.5 rounded-2xl text-left flex items-start gap-2.5 transition-all duration-200 ${
                        isSelected
                          ? 'translate-x-0.5'
                          : 'hover:bg-[var(--bg-panel-alt)] hover:translate-x-0.5'
                      }`}
                    >
                      {/* Glowing Active Left Accent Pill */}
                      {isSelected && (
                        <span
                          style={{ backgroundColor: 'var(--accent-primary)' }}
                          className="absolute left-1 top-2.5 bottom-2.5 w-[3px] rounded-full"
                        />
                      )}

                      <span className="mt-0.5 shrink-0 pl-0.5">
                        {prog?.solved ? (
                          <CheckCircle2 size={14.5} className="text-emerald-400" />
                        ) : prog?.attempts ? (
                          <Circle size={14.5} className="text-amber-400" />
                        ) : (
                          <span className="text-[11px] font-mono opacity-45 tabular-nums">
                            0{idx + 1}
                          </span>
                        )}
                      </span>

                      <div className="flex-1 min-w-0 space-y-1">
                        <div
                          style={{ color: isSelected ? 'var(--text-primary)' : undefined }}
                          className={`text-[12.5px] leading-snug ${
                            isSelected ? 'font-semibold' : 'font-medium'
                          }`}
                        >
                          {p.title}
                        </div>
                        <div className="flex items-center gap-2 text-[10px] font-mono opacity-65">
                          <span className="inline-flex items-center gap-1">
                            <span style={{ backgroundColor: dm.dot }} className="w-1.5 h-1.5 rounded-full" />
                            {pick(dm.labelVi, dm.labelEn)}
                          </span>
                          <span>·</span>
                          <span>{p.targetComplexity}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>

            {/* RIGHT VISUAL EDITORIAL READER (COMPLETELY BORDERLESS & INTUITIVE) */}
            <main
              className={`${
                mobileReaderOpen ? 'flex' : 'hidden sm:flex'
              } flex-1 min-w-0 min-h-0 flex-col`}
            >
              {/* Floating Top Action Header (zero border lines) */}
              <div className="px-6 sm:px-8 pt-5 pb-3 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobileReaderOpen(false)}
                    style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                    className="sm:hidden h-8 px-3 rounded-full text-[11.5px] font-semibold shrink-0"
                  >
                    ← {pick('Bài tập', 'Problems')}
                  </button>
                  <span
                    style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold shrink-0"
                  >
                    {activeProblem.code}
                  </span>
                  <span
                    style={{ backgroundColor: activeDiff.badgeBg, color: activeDiff.badgeText }}
                    className="px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0"
                  >
                    {pick(activeDiff.labelVi, activeDiff.labelEn)}
                  </span>
                  <span className="hidden md:inline-flex items-center gap-1 text-[11px] font-mono opacity-55 shrink-0 pl-1">
                    <Clock size={11.5} />
                    {activeProblem.timeLimitMs / 1000}s · {activeProblem.targetComplexity}
                  </span>
                  {activeProgress?.solved && (
                    <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-semibold inline-flex items-center gap-1 shrink-0">
                      <Check size={11} strokeWidth={2.5} />
                      AC {activeProgress.bestMs !== undefined ? `· ${activeProgress.bestMs}ms` : ''}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!examLocked && (
                    <button
                      type="button"
                      disabled={launching}
                      onClick={() => void handleLaunch(true)}
                      style={{
                        backgroundColor: 'var(--bg-panel-alt)',
                        color: 'var(--text-primary)'
                      }}
                      className="hidden sm:inline-flex h-9 px-3.5 rounded-full text-[12px] font-semibold items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <Sparkles size={13} style={{ color: 'var(--accent-primary)' }} />
                      <span>{pick('Học cùng AI', 'AI Tutor')}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={launching}
                    onClick={() => void handleLaunch(false)}
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: '#FFFFFF',
                      boxShadow:
                        '0 8px 22px -6px color-mix(in srgb, var(--accent-primary) 70%, transparent)'
                    }}
                    className="h-9 px-4 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 hover:scale-[1.02] active:scale-95 transition-all disabled:opacity-50"
                  >
                    <Play size={11.5} fill="currentColor" />
                    <span>
                      {activeProgress?.filePath
                        ? pick('Mở tiếp bài làm', 'Continue')
                        : pick('Làm bài ngay', 'Solve Now')}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    style={{
                      backgroundColor: 'var(--bg-panel-alt)',
                      color: 'var(--text-secondary)'
                    }}
                    className="hidden sm:flex w-9 h-9 rounded-full hover:brightness-110 hover:text-[var(--text-primary)] items-center justify-center transition-all active:scale-95"
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>

              {/* Clean Segmented Tabs + Prev/Next */}
              <div className="px-6 sm:px-8 pb-3 flex items-center justify-between gap-2 shrink-0">
                <div
                  style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                  className="relative p-1 rounded-full inline-flex items-center gap-0.5"
                >
                  {/* Elastic Sliding Pill for Reader Segmented Tabs */}
                  {readerPill.ready && readerPill.width > 0 && (
                    <div
                      aria-hidden="true"
                      style={{
                        backgroundColor: 'var(--bg-panel)',
                        boxShadow:
                          '0 4px 14px -5px rgba(0, 0, 0, 0.38), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 7%, transparent)',
                        transform: `translate3d(${readerPill.left}px, 0, 0)`,
                        width: readerPill.width,
                        transition:
                          'transform 0.36s cubic-bezier(0.32, 1.18, 0.38, 1), width 0.32s cubic-bezier(0.22, 1, 0.36, 1)',
                        willChange: 'transform, width'
                      }}
                      className="pointer-events-none absolute left-0 top-1 bottom-1 rounded-full z-0"
                    />
                  )}
                  {(
                    [
                      ['statement', pick('Đề bài & Ví dụ', 'Problem')],
                      ['hints', pick(`Gợi ý (${activeProblem.hints.length})`, `Hints (${activeProblem.hints.length})`)],
                      ['editorial', pick('Phân tích', 'Editorial')]
                    ] as const
                  ).map(([id, label]) => {
                    const active = readerTab === id;
                    const locked = examLocked && id !== 'statement';
                    return (
                      <button
                        key={id}
                        ref={(el) => {
                          readerTabRefs.current[id] = el;
                        }}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          if (locked) return;
                          hapticLight();
                          setReaderTab(id);
                        }}
                        style={{
                          color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                        }}
                        className={`relative z-10 h-7 px-3.5 rounded-full text-[11.5px] inline-flex items-center gap-1 transition-colors ${
                          locked
                            ? 'opacity-40 cursor-not-allowed'
                            : active
                              ? 'font-semibold'
                              : 'font-medium opacity-75 hover:opacity-100'
                        }`}
                        title={
                          locked
                            ? pick('Đang khóa trong giờ thi thử', 'Locked during active contest')
                            : undefined
                        }
                      >
                        {locked && <Lock size={10} />}
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                {trackProblems.length > 1 && (
                  <div className="hidden sm:flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activeIndexInTrack <= 0}
                      onClick={() => {
                        const prev = trackProblems[activeIndexInTrack - 1];
                        if (prev) setSelectedId(prev.id);
                      }}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:brightness-110 hover:text-[var(--text-primary)] disabled:opacity-30 active:scale-95 transition-all"
                      title={pick('Bài trước', 'Previous')}
                    >
                      <ArrowLeft size={13} />
                    </button>
                    <button
                      type="button"
                      disabled={activeIndexInTrack < 0 || activeIndexInTrack >= trackProblems.length - 1}
                      onClick={() => {
                        const next = trackProblems[activeIndexInTrack + 1];
                        if (next) setSelectedId(next.id);
                      }}
                      style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                      className="w-8 h-8 rounded-full flex items-center justify-center hover:brightness-110 hover:text-[var(--text-primary)] disabled:opacity-30 active:scale-95 transition-all"
                      title={pick('Bài tiếp theo', 'Next')}
                    >
                      <ArrowRight size={13} />
                    </button>
                  </div>
                )}
              </div>

              {/* Animated Visual Content Pane */}
              <div
                key={`${activeProblem.id}-${readerTab}`}
                className="arena-problem-swap flex-1 min-h-0 overflow-y-auto no-scrollbar px-6 sm:px-8 py-3 pb-8 space-y-6"
              >
                {/* Clean Title + Tag Chips */}
                <div className="space-y-2">
                  <h1 className="text-[22px] sm:text-[24px] font-bold tracking-[-0.025em] leading-snug">
                    {activeProblem.title}
                  </h1>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeProblem.tags.map((tag) => (
                      <span
                        key={tag}
                        style={{
                          backgroundColor: 'var(--bg-panel-alt)',
                          color: 'var(--text-secondary)'
                        }}
                        className="px-2.5 py-0.5 rounded-full text-[11px] font-medium"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {readerTab === 'statement' && (
                  <>
                    {/* Crisp Flowing Statement */}
                    <p className="text-[14px] leading-[1.8] whitespace-pre-line">
                      {renderInlineCode(activeProblem.statement)}
                    </p>

                    {/* Visual Borderless Input → Output Flow */}
                    <div className="relative grid grid-cols-1 md:grid-cols-2 gap-3.5">
                      <div
                        style={{
                          background:
                            'radial-gradient(160px circle at 0% 0%, rgba(56, 189, 248, 0.12), transparent 72%), var(--bg-panel-alt)'
                        }}
                        className="rounded-2xl p-4 space-y-2"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-400">
                          <ArrowDownToLine size={12.5} />
                          <span>{pick('Dữ liệu vào', 'Input')}</span>
                        </div>
                        <div className="text-[13px] leading-relaxed whitespace-pre-line opacity-90">
                          {renderInlineCode(activeProblem.inputFormat)}
                        </div>
                      </div>

                      <div
                        style={{
                          background:
                            'radial-gradient(160px circle at 100% 0%, rgba(16, 185, 129, 0.13), transparent 72%), var(--bg-panel-alt)'
                        }}
                        className="rounded-2xl p-4 space-y-2"
                      >
                        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                          <ArrowUpFromLine size={12.5} />
                          <span>{pick('Kết quả ra', 'Output')}</span>
                        </div>
                        <div className="text-[13px] leading-relaxed whitespace-pre-line opacity-90">
                          {renderInlineCode(activeProblem.outputFormat)}
                        </div>
                      </div>
                    </div>

                    {/* Soft Tinted Constraints Ribbon (No Harsh Black Boxes) */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-semibold uppercase tracking-wider opacity-50 mr-0.5">
                        {pick('Giới hạn', 'Limits')}
                      </span>
                      {activeProblem.constraints.map((c, idx) => (
                        <span
                          key={idx}
                          style={{
                            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 10%, var(--bg-panel-alt))',
                            color: 'var(--text-primary)'
                          }}
                          className="px-3 py-1 rounded-full font-mono text-[11.5px]"
                        >
                          {c}
                        </span>
                      ))}
                    </div>

                    {/* Visual Input → Output Sample Flow Cards (Borderless & Soft) */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11.5px] font-bold uppercase tracking-wider opacity-55">
                          {pick('Ví dụ minh họa', 'Examples')}
                        </span>
                        {hiddenEdgeCount > 0 && (
                          <span
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 12%, transparent)',
                              color: 'var(--accent-primary)'
                            }}
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold"
                          >
                            {pick(
                              `+${hiddenEdgeCount} test biên tự nạp`,
                              `+${hiddenEdgeCount} hidden edge tests`
                            )}
                          </span>
                        )}
                      </div>

                      <div className="space-y-3">
                        {visibleSamples.map((sample, idx) => (
                          <div
                            key={idx}
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)'
                            }}
                            className="rounded-2xl p-4 space-y-2.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-semibold opacity-65">
                                {sample.name}
                              </span>
                              <button
                                type="button"
                                onClick={() => void handleCopySample(idx, sample.input)}
                                style={{
                                  backgroundColor: 'var(--bg-panel)',
                                  color: copiedSampleIdx === idx ? '#10B981' : 'var(--text-secondary)'
                                }}
                                className="h-6 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1 hover:text-[var(--text-primary)] active:scale-95 transition-all"
                              >
                                {copiedSampleIdx === idx ? <Check size={11} /> : <Copy size={11} />}
                                <span>{copiedSampleIdx === idx ? pick('Đã chép', 'Copied') : pick('Chép Input', 'Copy Input')}</span>
                              </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-stretch gap-2.5">
                              {/* Input Flow Box */}
                              <div
                                style={{
                                  backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
                                }}
                                className="rounded-xl p-3 space-y-1"
                              >
                                <span className="block text-[10px] font-mono uppercase tracking-wider text-sky-400/80">
                                  Input
                                </span>
                                <pre className="font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap select-text">
                                  {sample.input}
                                </pre>
                              </div>

                              {/* Visual Flow Arrow */}
                              <div className="hidden sm:flex items-center justify-center px-0.5 opacity-45">
                                <ArrowRight size={15} />
                              </div>

                              {/* Output Flow Box */}
                              <div
                                style={{
                                  backgroundColor: 'color-mix(in srgb, #10B981 7%, color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel)))'
                                }}
                                className="rounded-xl p-3 space-y-1"
                              >
                                <span className="block text-[10px] font-mono uppercase tracking-wider text-emerald-400/85">
                                  Output
                                </span>
                                <pre className="font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap select-text text-emerald-400 font-semibold">
                                  {sample.expectedOutput}
                                </pre>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}

                {readerTab === 'hints' && (
                  <div className="space-y-3.5 max-w-[660px]">
                    <div className="space-y-2.5">
                      {activeProblem.hints.slice(0, revealedHints).map((hint, idx) => (
                        <div
                          key={idx}
                          style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                          className="arena-card-rise rounded-2xl p-4 flex items-start gap-3"
                        >
                          <span
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, transparent)',
                              color: 'var(--accent-primary)'
                            }}
                            className="w-6 h-6 rounded-full font-mono text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5"
                          >
                            {idx + 1}
                          </span>
                          <p className="text-[13.5px] leading-relaxed">{renderInlineCode(hint)}</p>
                        </div>
                      ))}
                    </div>

                    {revealedHints < activeProblem.hints.length && (
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          setRevealedHints((h) => Math.min(activeProblem.hints.length, h + 1));
                        }}
                        style={{
                          backgroundColor: 'var(--bg-panel-alt)',
                          color: 'var(--accent-primary)'
                        }}
                        className="h-9 px-4 rounded-full text-[12px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                      >
                        <Lightbulb size={14} />
                        <span>
                          {pick(
                            `Mở gợi ý tiếp theo (${revealedHints + 1}/${activeProblem.hints.length})`,
                            `Reveal hint (${revealedHints + 1}/${activeProblem.hints.length})`
                          )}
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {readerTab === 'editorial' && (
                  <div className="space-y-4 max-w-[680px]">
                    <div
                      style={{
                        background:
                          'radial-gradient(220px circle at 100% 0%, color-mix(in srgb, var(--accent-primary) 14%, transparent), transparent 70%), var(--bg-panel-alt)'
                      }}
                      className="rounded-2xl p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-[12px] font-bold inline-flex items-center gap-1.5"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          <BookOpen size={14} />
                          <span>{pick('Ý tưởng tối ưu', 'Optimal Approach')}</span>
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 font-mono text-[11.5px] font-semibold text-emerald-400">
                          {activeProblem.targetComplexity}
                        </span>
                      </div>
                      <p className="text-[13.5px] leading-[1.8]">
                        {renderInlineCode(activeProblem.editorial)}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={launching}
                      onClick={() => void handleLaunch(true)}
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))',
                        color: 'var(--accent-primary)'
                      }}
                      className="h-9 px-4 rounded-full text-[12px] font-semibold inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <Sparkles size={14} />
                      <span>{pick('Mở IDE & nhờ AI phân tích chi tiết hơn', 'Open IDE with AI Tutor')}</span>
                    </button>
                  </div>
                )}
              </div>
            </main>
          </div>
        )}
      </div>
    </div>
  );
};

export default DsaArenaModal;
