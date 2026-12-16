import { WorkspaceFile } from '../types/ide';
import { mapLocalFilesForScope, remotePathToLocalPath } from '../services/githubSync';

export type MergeChoice = 'local' | 'remote' | 'both' | 'both-remote-first' | 'custom';

export interface MergeHunk {
  id: string;
  kind: 'common' | 'local-only' | 'remote-only' | 'conflict';
  baseStartLine: number; // 1-based line number in base
  baseLines: string[];
  localLines: string[];
  remoteLines: string[];
}

export interface ThreeWayMergeResult {
  hunks: MergeHunk[];
  conflictCount: number;
  autoMergedClean: boolean;
  autoMergedContent: string;
}

export interface ThreeWayFileEntry {
  remotePath: string;
  localPath: string;
  kind: 'both-modified' | 'both-added' | 'delete-modify-local' | 'delete-modify-remote';
  baseContent: string | null;
  localContent: string | null;
  remoteContent: string | null;
  hunks: MergeHunk[];
  conflictCount: number;
  autoMergedClean: boolean;
  autoMergedContent: string;
}

export interface GitThreeWayPlan {
  conflictedFiles: ThreeWayFileEntry[];
  autoMergedFiles: ThreeWayFileEntry[];
  cleanRemoteUpdates: Array<{ remotePath: string; localPath: string; content: string }>;
  cleanRemoteDeletes: string[];
  localOnlyKeptCount: number;
}

interface EditSpan {
  baseStart: number;
  baseEnd: number;
  replacement: string[];
}

function normalizeNewlines(text: string): string {
  return text.replace(/\r\n/g, '\n');
}

function splitLines(text: string): string[] {
  if (!text) return [];
  return normalizeNewlines(text).split('\n');
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Compute minimal line-based edit spans transforming `base` into `target`.
 * Trims common prefix/suffix first and uses DP LCS on the differing middle
 * (with a safe fast-path for very large diffs so iPad stays responsive).
 */
function computeEditSpans(base: string[], target: string[]): EditSpan[] {
  let prefix = 0;
  const minLen = Math.min(base.length, target.length);
  while (prefix < minLen && base[prefix] === target[prefix]) {
    prefix++;
  }

  let baseEnd = base.length;
  let targetEnd = target.length;
  while (
    baseEnd > prefix &&
    targetEnd > prefix &&
    base[baseEnd - 1] === target[targetEnd - 1]
  ) {
    baseEnd--;
    targetEnd--;
  }

  const bMid = base.slice(prefix, baseEnd);
  const tMid = target.slice(prefix, targetEnd);
  const n = bMid.length;
  const m = tMid.length;

  if (n === 0 && m === 0) return [];
  if (n === 0) {
    return [{ baseStart: prefix, baseEnd: prefix, replacement: tMid }];
  }
  if (m === 0) {
    return [{ baseStart: prefix, baseEnd, replacement: [] }];
  }

  // Memory-safe cap (~1.2M cells -> ~2.4MB Uint16/Int32, <15ms on iPad A14/A16)
  if (n * m > 1_200_000) {
    return [{ baseStart: prefix, baseEnd, replacement: tMid }];
  }

  // Build LCS DP table bottom-up in flat Int32Array
  const cols = m + 1;
  const dp = new Int32Array((n + 1) * cols);
  for (let i = n - 1; i >= 0; i--) {
    const rowOff = i * cols;
    const nextOff = (i + 1) * cols;
    const bi = bMid[i];
    for (let j = m - 1; j >= 0; j--) {
      if (bi === tMid[j]) {
        dp[rowOff + j] = dp[nextOff + j + 1] + 1;
      } else {
        const down = dp[nextOff + j];
        const right = dp[rowOff + j + 1];
        dp[rowOff + j] = down >= right ? down : right;
      }
    }
  }

  // Trace matching pairs
  const spans: EditSpan[] = [];
  let i = 0;
  let j = 0;
  let curBaseStart = -1;
  let curRep: string[] = [];

  const flush = (bIdx: number) => {
    if (curBaseStart !== -1) {
      spans.push({
        baseStart: prefix + curBaseStart,
        baseEnd: prefix + bIdx,
        replacement: curRep
      });
      curBaseStart = -1;
      curRep = [];
    }
  };

  while (i < n || j < m) {
    if (i < n && j < m && bMid[i] === tMid[j]) {
      flush(i);
      i++;
      j++;
    } else if (i < n && (j === m || dp[(i + 1) * cols + j] >= dp[i * cols + (j + 1)])) {
      if (curBaseStart === -1) curBaseStart = i;
      i++;
    } else {
      if (curBaseStart === -1) curBaseStart = i;
      curRep.push(tMid[j]);
      j++;
    }
  }
  flush(i);

  return spans;
}

/**
 * Apply a slice of edits covering [regionStart, regionEnd) in `base`.
 */
function reconstructSide(
  base: string[],
  regionStart: number,
  regionEnd: number,
  edits: EditSpan[]
): string[] {
  const out: string[] = [];
  let cursor = regionStart;
  for (const e of edits) {
    if (e.baseStart > cursor) {
      out.push(...base.slice(cursor, e.baseStart));
    }
    out.push(...e.replacement);
    cursor = Math.max(cursor, e.baseEnd);
  }
  if (cursor < regionEnd) {
    out.push(...base.slice(cursor, regionEnd));
  }
  return out;
}

/**
 * Pure 3-way merge of text strings `(base, local, remote)` into structured hunks.
 */
export function computeThreeWayMerge(
  baseText: string,
  localText: string,
  remoteText: string
): ThreeWayMergeResult {
  const normBase = normalizeNewlines(baseText);
  const normLocal = normalizeNewlines(localText);
  const normRemote = normalizeNewlines(remoteText);

  if (normLocal === normRemote) {
    const lines = splitLines(normLocal);
    return {
      hunks: [
        {
          id: 'h0',
          kind: 'common',
          baseStartLine: 1,
          baseLines: lines,
          localLines: lines,
          remoteLines: lines
        }
      ],
      conflictCount: 0,
      autoMergedClean: true,
      autoMergedContent: normLocal
    };
  }

  const base = splitLines(normBase);
  const local = splitLines(normLocal);
  const remote = splitLines(normRemote);

  const localEdits = computeEditSpans(base, local);
  const remoteEdits = computeEditSpans(base, remote);

  type TaggedEdit = EditSpan & { side: 'local' | 'remote' };
  const allEdits: TaggedEdit[] = [
    ...localEdits.map((e) => ({ ...e, side: 'local' as const })),
    ...remoteEdits.map((e) => ({ ...e, side: 'remote' as const }))
  ].sort((a, b) => a.baseStart - b.baseStart || a.baseEnd - b.baseEnd);

  const hunks: MergeHunk[] = [];
  let hunkSeq = 0;
  let baseCursor = 0;
  let idx = 0;

  while (idx < allEdits.length) {
    // Start a cluster of overlapping / same-point edits
    let clusterStart = allEdits[idx].baseStart;
    let clusterEnd = allEdits[idx].baseEnd;
    const clusterLocal: EditSpan[] = [];
    const clusterRemote: EditSpan[] = [];

    const pushEdit = (e: TaggedEdit) => {
      if (e.side === 'local') clusterLocal.push(e);
      else clusterRemote.push(e);
    };
    pushEdit(allEdits[idx]);
    idx++;

    while (idx < allEdits.length) {
      const next = allEdits[idx];
      // Overlap or identical insertion point
      const overlaps =
        next.baseStart < clusterEnd ||
        (next.baseStart === clusterEnd &&
          (clusterStart === clusterEnd || next.baseStart === next.baseEnd));
      if (!overlaps) break;
      clusterEnd = Math.max(clusterEnd, next.baseEnd);
      pushEdit(next);
      idx++;
    }

    // Emit common context before this cluster
    if (clusterStart > baseCursor) {
      const commonLines = base.slice(baseCursor, clusterStart);
      hunks.push({
        id: `h${hunkSeq++}`,
        kind: 'common',
        baseStartLine: baseCursor + 1,
        baseLines: commonLines,
        localLines: commonLines,
        remoteLines: commonLines
      });
    }

    const baseSlice = base.slice(clusterStart, clusterEnd);
    const localSlice = reconstructSide(base, clusterStart, clusterEnd, clusterLocal);
    const remoteSlice = reconstructSide(base, clusterStart, clusterEnd, clusterRemote);

    if (clusterLocal.length > 0 && clusterRemote.length === 0) {
      hunks.push({
        id: `h${hunkSeq++}`,
        kind: 'local-only',
        baseStartLine: clusterStart + 1,
        baseLines: baseSlice,
        localLines: localSlice,
        remoteLines: baseSlice
      });
    } else if (clusterRemote.length > 0 && clusterLocal.length === 0) {
      hunks.push({
        id: `h${hunkSeq++}`,
        kind: 'remote-only',
        baseStartLine: clusterStart + 1,
        baseLines: baseSlice,
        localLines: baseSlice,
        remoteLines: remoteSlice
      });
    } else if (arraysEqual(localSlice, remoteSlice)) {
      // Both sides made the exact same change — no conflict!
      hunks.push({
        id: `h${hunkSeq++}`,
        kind: 'common',
        baseStartLine: clusterStart + 1,
        baseLines: baseSlice,
        localLines: localSlice,
        remoteLines: remoteSlice
      });
    } else {
      hunks.push({
        id: `h${hunkSeq++}`,
        kind: 'conflict',
        baseStartLine: clusterStart + 1,
        baseLines: baseSlice,
        localLines: localSlice,
        remoteLines: remoteSlice
      });
    }

    baseCursor = clusterEnd;
  }

  // Remaining trailing common lines
  if (baseCursor < base.length) {
    const tail = base.slice(baseCursor);
    hunks.push({
      id: `h${hunkSeq++}`,
      kind: 'common',
      baseStartLine: baseCursor + 1,
      baseLines: tail,
      localLines: tail,
      remoteLines: tail
    });
  }

  const conflictCount = hunks.filter((h) => h.kind === 'conflict').length;
  const autoMergedClean = conflictCount === 0;
  const autoMergedContent = renderMergedContent(hunks, {}, {});

  return {
    hunks,
    conflictCount,
    autoMergedClean,
    autoMergedContent
  };
}

/**
 * Render final text from hunks + per-hunk resolution choices.
 * Unresolved conflicts render standard git conflict markers so preview stays clear.
 */
export function renderMergedContent(
  hunks: MergeHunk[],
  choices: Record<string, MergeChoice>,
  customTextByHunk: Record<string, string>
): string {
  const outLines: string[] = [];

  for (const hunk of hunks) {
    if (hunk.kind === 'common' || hunk.kind === 'local-only') {
      outLines.push(...hunk.localLines);
    } else if (hunk.kind === 'remote-only') {
      outLines.push(...hunk.remoteLines);
    } else {
      const choice = choices[hunk.id];
      if (choice === 'local') {
        outLines.push(...hunk.localLines);
      } else if (choice === 'remote') {
        outLines.push(...hunk.remoteLines);
      } else if (choice === 'both') {
        outLines.push(...hunk.localLines, ...hunk.remoteLines);
      } else if (choice === 'both-remote-first') {
        outLines.push(...hunk.remoteLines, ...hunk.localLines);
      } else if (choice === 'custom') {
        const custom = customTextByHunk[hunk.id] ?? '';
        if (custom.length > 0) {
          outLines.push(...normalizeNewlines(custom).split('\n'));
        }
      } else {
        outLines.push(
          '<<<<<<< LOCAL (Máy của bạn)',
          ...hunk.localLines,
          '=======',
          ...hunk.remoteLines,
          '>>>>>>> GITHUB (Remote)'
        );
      }
    }
  }

  return outLines.join('\n');
}

/**
 * Compare (baseline, localWorkspace, latestRemote) inside `scopeFolder`
 * to separate clean fast-forward remote updates from real 3-way merge candidates.
 */
export function buildGitThreeWayPlan(
  localFiles: WorkspaceFile[],
  baselineFiles: Record<string, string>,
  latestRemoteFiles: Record<string, string>,
  scopeFolder: string
): GitThreeWayPlan {
  const localByRemotePath = mapLocalFilesForScope(localFiles, scopeFolder);

  const allRemotePaths = new Set<string>([
    ...Object.keys(baselineFiles),
    ...Object.keys(latestRemoteFiles),
    ...localByRemotePath.keys()
  ]);

  const conflictedFiles: ThreeWayFileEntry[] = [];
  const autoMergedFiles: ThreeWayFileEntry[] = [];
  const cleanRemoteUpdates: Array<{ remotePath: string; localPath: string; content: string }> = [];
  const cleanRemoteDeletes: string[] = [];
  let localOnlyKeptCount = 0;

  const sortedPaths = Array.from(allRemotePaths).sort((a, b) => a.localeCompare(b));

  for (const remotePath of sortedPaths) {
    const localPath =
      localByRemotePath.get(remotePath)?.localPath ??
      remotePathToLocalPath(remotePath, scopeFolder);

    const hasBase = Object.prototype.hasOwnProperty.call(baselineFiles, remotePath);
    const hasLocal = localByRemotePath.has(remotePath);
    const hasRemote = Object.prototype.hasOwnProperty.call(latestRemoteFiles, remotePath);

    const baseVal = hasBase ? baselineFiles[remotePath] : null;
    const localVal = hasLocal ? localByRemotePath.get(remotePath)!.content : null;
    const remoteVal = hasRemote ? latestRemoteFiles[remotePath] : null;

    const normBase = baseVal !== null ? normalizeNewlines(baseVal) : null;
    const normLocal = localVal !== null ? normalizeNewlines(localVal) : null;
    const normRemote = remoteVal !== null ? normalizeNewlines(remoteVal) : null;

    // 1. Local & Remote already identical
    if (normLocal === normRemote) continue;

    // 2. Remote unchanged since baseline -> keep local edit (will remain staged for next Push)
    if (normRemote === normBase) {
      localOnlyKeptCount++;
      continue;
    }

    // 3. Local unchanged since baseline -> clean fast-forward from GitHub
    if (normLocal === normBase) {
      if (remoteVal !== null) {
        cleanRemoteUpdates.push({ remotePath, localPath, content: remoteVal });
      } else if (hasLocal) {
        cleanRemoteDeletes.push(localPath);
      }
      continue;
    }

    // 4. Both sides diverged relative to baseline!
    if (localVal !== null && remoteVal !== null) {
      const merged = computeThreeWayMerge(baseVal ?? '', localVal, remoteVal);
      const entry: ThreeWayFileEntry = {
        remotePath,
        localPath,
        kind: baseVal === null ? 'both-added' : 'both-modified',
        baseContent: baseVal,
        localContent: localVal,
        remoteContent: remoteVal,
        hunks: merged.hunks,
        conflictCount: merged.conflictCount,
        autoMergedClean: merged.autoMergedClean,
        autoMergedContent: merged.autoMergedContent
      };
      if (merged.conflictCount > 0) {
        conflictedFiles.push(entry);
      } else {
        autoMergedFiles.push(entry);
      }
    } else if (localVal === null && remoteVal !== null) {
      // Local deleted, Remote modified
      const remoteLines = splitLines(remoteVal);
      const baseLines = baseVal !== null ? splitLines(baseVal) : [];
      conflictedFiles.push({
        remotePath,
        localPath,
        kind: 'delete-modify-local',
        baseContent: baseVal,
        localContent: null,
        remoteContent: remoteVal,
        hunks: [
          {
            id: 'h0',
            kind: 'conflict',
            baseStartLine: 1,
            baseLines,
            localLines: [],
            remoteLines
          }
        ],
        conflictCount: 1,
        autoMergedClean: false,
        autoMergedContent: remoteVal
      });
    } else if (localVal !== null && remoteVal === null) {
      // Remote deleted, Local modified
      const localLines = splitLines(localVal);
      const baseLines = baseVal !== null ? splitLines(baseVal) : [];
      conflictedFiles.push({
        remotePath,
        localPath,
        kind: 'delete-modify-remote',
        baseContent: baseVal,
        localContent: localVal,
        remoteContent: null,
        hunks: [
          {
            id: 'h0',
            kind: 'conflict',
            baseStartLine: 1,
            baseLines,
            localLines,
            remoteLines: []
          }
        ],
        conflictCount: 1,
        autoMergedClean: false,
        autoMergedContent: localVal
      });
    }
  }

  return {
    conflictedFiles,
    autoMergedFiles,
    cleanRemoteUpdates,
    cleanRemoteDeletes,
    localOnlyKeptCount
  };
}
