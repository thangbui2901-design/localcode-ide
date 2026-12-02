export type SnapshotSource = 'manual' | 'auto' | 'pre-ai';

export interface FileSnapshot {
  id: string;
  filePath: string;
  content: string;
  label: string;
  createdAt: number;
  source: SnapshotSource;
}

export type SnapshotsStoreMap = Record<string, FileSnapshot[]>;

const STORAGE_KEY = 'codeide_local_snapshots_v1';
const MAX_SNAPSHOTS_PER_FILE = 20;
const MAX_TOTAL_CHARS = 1_800_000;

function persistStore(store: SnapshotsStoreMap): SnapshotsStoreMap {
  // Cắt gọn nhẹ nếu tổng dung lượng vượt ngưỡng an toàn của localStorage
  const trimmed: SnapshotsStoreMap = {};
  let totalChars = 0;

  const entries = Object.entries(store);
  for (const [path, list] of entries) {
    const kept: FileSnapshot[] = [];
    for (const snap of list.slice(0, MAX_SNAPSHOTS_PER_FILE)) {
      if (totalChars + snap.content.length > MAX_TOTAL_CHARS && kept.length >= 2) break;
      kept.push(snap);
      totalChars += snap.content.length;
    }
    if (kept.length > 0) trimmed[path] = kept;
  }

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Fallback: giữ tối đa 5 mốc mới nhất mỗi file khi bộ nhớ chật
    const compact: SnapshotsStoreMap = {};
    for (const [path, list] of Object.entries(trimmed)) {
      compact[path] = list.slice(0, 5);
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(compact));
      return compact;
    } catch {
      // Ignore storage quota overflow
    }
  }
  return trimmed;
}

export function loadSnapshotsStore(): SnapshotsStoreMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      return parsed as SnapshotsStoreMap;
    }
  } catch {
    // Ignore parse error
  }
  return {};
}

export function addSnapshotToStore(
  store: SnapshotsStoreMap,
  filePath: string,
  content: string,
  label: string,
  source: SnapshotSource = 'manual'
): { nextStore: SnapshotsStoreMap; snapshot: FileSnapshot; skippedDuplicate: boolean } {
  const existing = store[filePath] || [];
  const latest = existing[0];

  // Tránh lưu trùng nội dung y hệt liên tiếp với auto/pre-ai snapshot
  if (latest && latest.content === content && source !== 'manual') {
    return { nextStore: store, snapshot: latest, skippedDuplicate: true };
  }

  const snapshot: FileSnapshot = {
    id: `snap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    filePath,
    content,
    label: label.trim() || (source === 'pre-ai' ? 'Trước khi AI áp dụng' : 'Mốc thủ công'),
    createdAt: Date.now(),
    source
  };

  const nextList = [snapshot, ...existing].slice(0, MAX_SNAPSHOTS_PER_FILE);
  const nextStore = persistStore({ ...store, [filePath]: nextList });
  return { nextStore, snapshot, skippedDuplicate: false };
}

export function removeSnapshotFromStore(
  store: SnapshotsStoreMap,
  filePath: string,
  snapshotId: string
): SnapshotsStoreMap {
  const existing = store[filePath] || [];
  const nextList = existing.filter((s) => s.id !== snapshotId);
  const nextStore = { ...store };
  if (nextList.length === 0) {
    delete nextStore[filePath];
  } else {
    nextStore[filePath] = nextList;
  }
  return persistStore(nextStore);
}

export function clearFileSnapshotsInStore(
  store: SnapshotsStoreMap,
  filePath: string
): SnapshotsStoreMap {
  const nextStore = { ...store };
  delete nextStore[filePath];
  return persistStore(nextStore);
}

export function replaceSnapshotsStore(rawStore: unknown): SnapshotsStoreMap {
  if (!rawStore || typeof rawStore !== 'object') return {};
  const sanitized: SnapshotsStoreMap = {};
  for (const [filePath, list] of Object.entries(rawStore as Record<string, unknown>)) {
    if (!filePath || !Array.isArray(list)) continue;
    const validItems: FileSnapshot[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const snap = item as Partial<FileSnapshot>;
      if (typeof snap.content !== 'string') continue;
      validItems.push({
        id: typeof snap.id === 'string' && snap.id ? snap.id : `snap_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        filePath,
        content: snap.content,
        label: typeof snap.label === 'string' && snap.label.trim() ? snap.label.trim() : 'Snapshot',
        createdAt: typeof snap.createdAt === 'number' ? snap.createdAt : Date.now(),
        source: snap.source === 'pre-ai' || snap.source === 'auto' ? snap.source : 'manual'
      });
    }
    if (validItems.length > 0) {
      sanitized[filePath] = validItems.slice(0, MAX_SNAPSHOTS_PER_FILE);
    }
  }
  return persistStore(sanitized);
}
