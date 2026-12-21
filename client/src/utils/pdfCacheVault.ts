/**
 * Bounded LRU IndexedDB cache for recently opened Google Drive PDFs (offline lecture reading on iPad/PC).
 * Caps at 10 files and 220 MB total to stay friendly to Safari/iPadOS storage quotas.
 */

const DB_NAME = 'CodeWithYouPdfCacheVault';
const DB_VERSION = 1;
const STORE = 'pdfs';
const PAGE_MAP_KEY = 'codeide_pdf_last_pages_v1';

const MAX_CACHED_FILES = 10;
const MAX_TOTAL_BYTES = 220 * 1024 * 1024;
const MAX_SINGLE_FILE_BYTES = 80 * 1024 * 1024;

export interface CachedPdfMeta {
  id: string;
  name: string;
  size: number;
  modifiedTime?: string;
  cachedAt: number;
  lastAccessedAt: number;
}

interface CachedPdfRecord extends CachedPdfMeta {
  blob: Blob;
}

function openPdfVault(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function readAllRecords(db: IDBDatabase): Promise<CachedPdfRecord[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => resolve((req.result as CachedPdfRecord[]) || []);
    req.onerror = () => reject(req.error);
  });
}

export async function listCachedPdfMetas(): Promise<CachedPdfMeta[]> {
  try {
    const db = await openPdfVault();
    try {
      const all = await readAllRecords(db);
      return all
        .map(({ id, name, size, modifiedTime, cachedAt, lastAccessedAt }) => ({
          id,
          name,
          size,
          modifiedTime,
          cachedAt,
          lastAccessedAt
        }))
        .sort((a, b) => (b.lastAccessedAt || b.cachedAt) - (a.lastAccessedAt || a.cachedAt));
    } finally {
      db.close();
    }
  } catch {
    return [];
  }
}

export async function getCachedPdfRecord(
  id: string,
  expectedModifiedTime?: string
): Promise<{ blob: Blob; meta: CachedPdfMeta } | null> {
  try {
    const db = await openPdfVault();
    try {
      const record = await new Promise<CachedPdfRecord | undefined>((resolve, reject) => {
        const tx = db.transaction(STORE, 'readonly');
        const req = tx.objectStore(STORE).get(id);
        req.onsuccess = () => resolve(req.result as CachedPdfRecord | undefined);
        req.onerror = () => reject(req.error);
      });
      if (!record || !(record.blob instanceof Blob)) return null;
      if (expectedModifiedTime && record.modifiedTime && record.modifiedTime !== expectedModifiedTime) {
        return null;
      }
      // Refresh LRU timestamp asynchronously
      const now = Date.now();
      const updated: CachedPdfRecord = { ...record, lastAccessedAt: now };
      const wtx = db.transaction(STORE, 'readwrite');
      wtx.objectStore(STORE).put(updated);
      const { blob, ...meta } = updated;
      return { blob, meta };
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function saveCachedPdfBlob(params: {
  id: string;
  name: string;
  blob: Blob;
  modifiedTime?: string;
}): Promise<boolean> {
  if (!params.id || params.blob.size > MAX_SINGLE_FILE_BYTES) return false;
  try {
    const db = await openPdfVault();
    try {
      const existing = await readAllRecords(db);
      const now = Date.now();
      const others = existing
        .filter((r) => r.id !== params.id)
        .sort((a, b) => (a.lastAccessedAt || a.cachedAt) - (b.lastAccessedAt || b.cachedAt));

      let totalBytes = others.reduce((sum, r) => sum + (r.size || r.blob.size || 0), 0) + params.blob.size;
      const toEvict: string[] = [];

      while (others.length >= MAX_CACHED_FILES || (totalBytes > MAX_TOTAL_BYTES && others.length > 0)) {
        const oldest = others.shift();
        if (!oldest) break;
        toEvict.push(oldest.id);
        totalBytes -= oldest.size || oldest.blob.size || 0;
      }

      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const evictId of toEvict) {
        store.delete(evictId);
      }
      const next: CachedPdfRecord = {
        id: params.id,
        name: params.name,
        size: params.blob.size,
        modifiedTime: params.modifiedTime,
        cachedAt: now,
        lastAccessedAt: now,
        blob: params.blob.type === 'application/pdf' ? params.blob : params.blob.slice(0, params.blob.size, 'application/pdf')
      };
      store.put(next);
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

export async function removeCachedPdf(id: string): Promise<void> {
  try {
    const db = await openPdfVault();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(id);
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  } catch {
    // ignore
  }
}

export async function clearPdfCache(): Promise<void> {
  try {
    const db = await openPdfVault();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).clear();
      await new Promise<void>((resolve) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  } catch {
    // ignore
  }
}

export function getSavedPdfPage(docKey?: string): number {
  if (!docKey) return 1;
  try {
    const raw = localStorage.getItem(PAGE_MAP_KEY);
    if (!raw) return 1;
    const map = JSON.parse(raw) as Record<string, number>;
    const p = Number(map?.[docKey]);
    return Number.isFinite(p) && p >= 1 ? Math.floor(p) : 1;
  } catch {
    return 1;
  }
}

export function savePdfPage(docKey: string | undefined, page: number): void {
  if (!docKey || !Number.isFinite(page) || page < 1) return;
  try {
    const raw = localStorage.getItem(PAGE_MAP_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
    map[docKey] = Math.floor(page);
    // Keep at most 80 recent entries
    const keys = Object.keys(map);
    if (keys.length > 80) {
      delete map[keys[0]];
    }
    localStorage.setItem(PAGE_MAP_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}
