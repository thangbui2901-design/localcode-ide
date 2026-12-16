// Coding Streak, Daily Activity Heatmap & DSA Arena Progress Store (100% local offline)

export interface DailyActivityEntry {
  runs: number;
  acCount: number;
  commits: number;
}

export interface ArenaProblemProgress {
  solved: boolean;
  attempts: number;
  bestMs?: number;
  solvedAt?: number;
  filePath?: string;
}

export interface CodingActivityState {
  days: Record<string, DailyActivityEntry>; // YYYY-MM-DD -> stats
  arena: Record<string, ArenaProblemProgress>; // problemId -> progress
  fileToArenaId: Record<string, string>; // workspace file path -> problemId
  bestStreak: number;
}

const STORAGE_KEY = 'localcode_v3_activity_v1';

export function getTodayDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function loadActivityState(): CodingActivityState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return { days: {}, arena: {}, fileToArenaId: {}, bestStreak: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<CodingActivityState>;
    return {
      days: parsed.days && typeof parsed.days === 'object' ? parsed.days : {},
      arena: parsed.arena && typeof parsed.arena === 'object' ? parsed.arena : {},
      fileToArenaId:
        parsed.fileToArenaId && typeof parsed.fileToArenaId === 'object'
          ? parsed.fileToArenaId
          : {},
      bestStreak: typeof parsed.bestStreak === 'number' ? parsed.bestStreak : 0
    };
  } catch {
    return { days: {}, arena: {}, fileToArenaId: {}, bestStreak: 0 };
  }
}

function saveActivityState(state: CodingActivityState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    window.dispatchEvent(new CustomEvent('lci:activity-updated'));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeCurrentStreak(days: Record<string, DailyActivityEntry>): number {
  const hasActivity = (key: string) => {
    const e = days[key];
    return Boolean(e && (e.runs > 0 || e.acCount > 0 || e.commits > 0));
  };

  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const todayKey = getTodayDateKey(today);

  // Allow streak to stay alive if user solved yesterday and hasn't coded yet today
  const cursor = new Date(today);
  if (!hasActivity(todayKey)) {
    cursor.setDate(cursor.getDate() - 1);
    if (!hasActivity(getTodayDateKey(cursor))) return 0;
  }

  let streak = 0;
  for (let i = 0; i < 400; i++) {
    const k = getTodayDateKey(cursor);
    if (hasActivity(k)) {
      streak++;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export function recordCodingActivity(kind: 'run' | 'ac' | 'commit'): CodingActivityState {
  const state = loadActivityState();
  const key = getTodayDateKey();
  const cur = state.days[key] || { runs: 0, acCount: 0, commits: 0 };
  if (kind === 'run') cur.runs += 1;
  if (kind === 'ac') cur.acCount += 1;
  if (kind === 'commit') cur.commits += 1;
  state.days[key] = cur;

  const curStreak = computeCurrentStreak(state.days);
  if (curStreak > state.bestStreak) {
    state.bestStreak = curStreak;
  }
  saveActivityState(state);
  return state;
}

export function linkFileToArenaProblem(filePath: string, problemId: string): CodingActivityState {
  const state = loadActivityState();
  state.fileToArenaId[filePath] = problemId;
  const existing = state.arena[problemId] || { solved: false, attempts: 0 };
  state.arena[problemId] = { ...existing, filePath };
  saveActivityState(state);
  return state;
}

export function recordArenaSubmission(
  problemId: string,
  allPassed: boolean,
  maxElapsedMs?: number
): CodingActivityState {
  const state = loadActivityState();
  const existing = state.arena[problemId] || { solved: false, attempts: 0 };
  const next: ArenaProblemProgress = {
    ...existing,
    attempts: existing.attempts + 1,
    solved: existing.solved || allPassed
  };
  if (allPassed) {
    if (!existing.solvedAt) next.solvedAt = Date.now();
    if (typeof maxElapsedMs === 'number') {
      next.bestMs =
        typeof existing.bestMs === 'number'
          ? Math.min(existing.bestMs, maxElapsedMs)
          : maxElapsedMs;
    }
  }
  state.arena[problemId] = next;

  const key = getTodayDateKey();
  const cur = state.days[key] || { runs: 0, acCount: 0, commits: 0 };
  cur.runs += 1;
  if (allPassed) cur.acCount += 1;
  state.days[key] = cur;

  const curStreak = computeCurrentStreak(state.days);
  if (curStreak > state.bestStreak) {
    state.bestStreak = curStreak;
  }

  saveActivityState(state);
  return state;
}

export interface HeatmapCell {
  dateKey: string;
  score: number;
  level: 0 | 1 | 2 | 3 | 4;
  runs: number;
  acCount: number;
  commits: number;
}

/**
 * Build a 16-week (112-day) GitHub-style activity heatmap grid aligned to weeks.
 */
export function buildActivityHeatmap(
  days: Record<string, DailyActivityEntry>,
  weeks = 16
): HeatmapCell[][] {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const totalDays = weeks * 7;

  // Align end to Saturday of current week so columns are clean Mon/Sun-aligned weeks
  const end = new Date(today);
  const dayOfWeek = end.getDay(); // 0=Sun..6=Sat
  const start = new Date(today);
  start.setDate(today.getDate() - (totalDays - 1) - dayOfWeek);

  const columns: HeatmapCell[][] = [];
  const cursor = new Date(start);

  for (let w = 0; w < weeks; w++) {
    const col: HeatmapCell[] = [];
    for (let d = 0; d < 7; d++) {
      const dateKey = getTodayDateKey(cursor);
      const entry = days[dateKey] || { runs: 0, acCount: 0, commits: 0 };
      const score = entry.runs + entry.acCount * 3 + entry.commits * 2;
      const level: 0 | 1 | 2 | 3 | 4 =
        score === 0 ? 0 : score <= 2 ? 1 : score <= 6 ? 2 : score <= 14 ? 3 : 4;
      col.push({
        dateKey,
        score,
        level,
        runs: entry.runs,
        acCount: entry.acCount,
        commits: entry.commits
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    columns.push(col);
  }

  return columns;
}
