import { DSA_ARENA_PROBLEMS, DsaArenaProblem, DsaDifficulty } from '../data/dsaArenaProblems';
import { CodingActivityState } from './activityTracker';

export type ContestPresetId = 'sprint-45' | 'standard-60' | 'olympiad-90';

export interface ContestPreset {
  id: ContestPresetId;
  titleVi: string;
  titleEn: string;
  subtitleVi: string;
  subtitleEn: string;
  durationSec: number;
  slots: DsaDifficulty[];
  accent: string;
}

export const CONTEST_PRESETS: ContestPreset[] = [
  {
    id: 'sprint-45',
    titleVi: 'Tốc độ 45p',
    titleEn: '45m Sprint',
    subtitleVi: '3 bài · 1 Dễ · 2 Trung bình',
    subtitleEn: '3 problems · 1 Easy · 2 Med',
    durationSec: 45 * 60,
    slots: ['easy', 'medium', 'medium'],
    accent: '#38BDF8'
  },
  {
    id: 'standard-60',
    titleVi: 'Chuẩn 60p',
    titleEn: '60m Standard',
    subtitleVi: '3 bài · 1 Dễ · 1 TB · 1 Khó',
    subtitleEn: '3 problems · 1 Easy · 1 Med · 1 Hard',
    durationSec: 60 * 60,
    slots: ['easy', 'medium', 'hard'],
    accent: '#F59E0B'
  },
  {
    id: 'olympiad-90',
    titleVi: 'Olympic 90p',
    titleEn: '90m Olympiad',
    subtitleVi: '4 bài · 1 Dễ · 2 TB · 1 Khó',
    subtitleEn: '4 problems · 1 Easy · 2 Med · 1 Hard',
    durationSec: 90 * 60,
    slots: ['easy', 'medium', 'medium', 'hard'],
    accent: '#F43F5E'
  }
];

export const DIFFICULTY_POINTS: Record<DsaDifficulty, number> = {
  easy: 100,
  medium: 200,
  hard: 300
};

export interface ContestProblemEntry {
  slotLabel: 'A' | 'B' | 'C' | 'D';
  problemId: string;
  code: string;
  title: string;
  fileName: string;
  difficulty: DsaDifficulty;
  points: number;
  attempts: number;
  solved: boolean;
  solvedAtSec: number | null;
  bestMaxMs: number | null;
}

export interface ContestSession {
  id: string;
  presetId: ContestPresetId;
  titleVi: string;
  titleEn: string;
  durationSec: number;
  startedAt: number;
  finishedAt: number | null;
  examLockEnabled: boolean;
  problems: ContestProblemEntry[];
  activeIndex: number;
}

export type ContestRank = 'S' | 'A' | 'B' | 'C';

export interface ContestSummary {
  totalScore: number;
  maxScore: number;
  solvedCount: number;
  totalCount: number;
  totalAttempts: number;
  accuracyPct: number;
  elapsedSec: number;
  penaltyMin: number;
  rank: ContestRank;
}

export interface ContestHistoryEntry {
  id: string;
  presetId: ContestPresetId;
  titleVi: string;
  titleEn: string;
  finishedAt: number;
  summary: ContestSummary;
}

const ACTIVE_CONTEST_KEY = 'codeide_active_contest_v1';
const CONTEST_HISTORY_KEY = 'codeide_contest_history_v1';

const SLOT_LABELS: Array<'A' | 'B' | 'C' | 'D'> = ['A', 'B', 'C', 'D'];

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Pick a balanced set of distinct-topic DSA problems prioritizing unsolved items.
 */
export function createContestSession(
  presetId: ContestPresetId,
  examLockEnabled: boolean,
  activity?: CodingActivityState
): ContestSession {
  const preset = CONTEST_PRESETS.find((p) => p.id === presetId) || CONTEST_PRESETS[0];
  const usedIds = new Set<string>();
  const usedTopics = new Set<string>();
  const chosen: DsaArenaProblem[] = [];

  for (const diff of preset.slots) {
    const candidates = shuffleArray(
      DSA_ARENA_PROBLEMS.filter((p) => p.difficulty === diff && !usedIds.has(p.id))
    );

    const pickBest = (list: DsaArenaProblem[]) =>
      list.find((p) => !activity?.arena?.[p.id]?.solved && !usedTopics.has(p.topic)) ||
      list.find((p) => !activity?.arena?.[p.id]?.solved) ||
      list.find((p) => !usedTopics.has(p.topic)) ||
      list[0];

    const picked =
      pickBest(candidates) ||
      DSA_ARENA_PROBLEMS.find((p) => !usedIds.has(p.id)) ||
      DSA_ARENA_PROBLEMS[0];

    usedIds.add(picked.id);
    usedTopics.add(picked.topic);
    chosen.push(picked);
  }

  return {
    id: `contest_${Date.now()}`,
    presetId: preset.id,
    titleVi: preset.titleVi,
    titleEn: preset.titleEn,
    durationSec: preset.durationSec,
    startedAt: Date.now(),
    finishedAt: null,
    examLockEnabled,
    activeIndex: 0,
    problems: chosen.map((p, idx) => ({
      slotLabel: SLOT_LABELS[idx] || 'D',
      problemId: p.id,
      code: p.code,
      title: p.title,
      fileName: p.fileName,
      difficulty: p.difficulty,
      points: DIFFICULTY_POINTS[p.difficulty],
      attempts: 0,
      solved: false,
      solvedAtSec: null,
      bestMaxMs: null
    }))
  };
}

export function computeContestSummary(session: ContestSession, nowMs = Date.now()): ContestSummary {
  const endMs = session.finishedAt ?? nowMs;
  const elapsedSec = Math.max(0, Math.min(session.durationSec, Math.floor((endMs - session.startedAt) / 1000)));
  let totalScore = 0;
  let maxScore = 0;
  let solvedCount = 0;
  let totalAttempts = 0;
  let penaltyMin = 0;

  for (const p of session.problems) {
    maxScore += p.points;
    totalAttempts += p.attempts;
    if (p.solved) {
      solvedCount++;
      totalScore += p.points;
      const solveMin = Math.floor((p.solvedAtSec ?? elapsedSec) / 60);
      const wrongBeforeAc = Math.max(0, p.attempts - 1);
      penaltyMin += solveMin + wrongBeforeAc * 10;
    }
  }

  const totalCount = session.problems.length;
  const accuracyPct =
    totalAttempts > 0 ? Math.min(100, Math.round((solvedCount / totalAttempts) * 100)) : 0;
  const ratio = maxScore > 0 ? totalScore / maxScore : 0;

  let rank: ContestRank = 'C';
  if (solvedCount === totalCount && totalCount > 0) {
    rank = 'S';
  } else if (ratio >= 0.65) {
    rank = 'A';
  } else if (ratio >= 0.3) {
    rank = 'B';
  }

  return {
    totalScore,
    maxScore,
    solvedCount,
    totalCount,
    totalAttempts,
    accuracyPct,
    elapsedSec,
    penaltyMin,
    rank
  };
}

export function formatContestClock(totalSec: number): string {
  const clamped = Math.max(0, Math.floor(totalSec));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function loadActiveContest(): ContestSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_CONTEST_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ContestSession;
    if (!parsed || !Array.isArray(parsed.problems) || parsed.problems.length === 0) return null;
    if (parsed.finishedAt !== null) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveContest(session: ContestSession | null): void {
  try {
    if (!session || session.finishedAt !== null) {
      localStorage.removeItem(ACTIVE_CONTEST_KEY);
    } else {
      localStorage.setItem(ACTIVE_CONTEST_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore quota errors
  }
}

export function loadContestHistory(): ContestHistoryEntry[] {
  try {
    const raw = localStorage.getItem(CONTEST_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
  } catch {
    return [];
  }
}

export function appendContestHistory(session: ContestSession): ContestHistoryEntry {
  const summary = computeContestSummary(session, session.finishedAt ?? Date.now());
  const entry: ContestHistoryEntry = {
    id: session.id,
    presetId: session.presetId,
    titleVi: session.titleVi,
    titleEn: session.titleEn,
    finishedAt: session.finishedAt ?? Date.now(),
    summary
  };
  try {
    const prev = loadContestHistory().filter((e) => e.id !== entry.id);
    const next = [entry, ...prev].slice(0, 20);
    localStorage.setItem(CONTEST_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return entry;
}

export function getArenaProblemById(id: string): DsaArenaProblem | undefined {
  return DSA_ARENA_PROBLEMS.find((p) => p.id === id);
}
