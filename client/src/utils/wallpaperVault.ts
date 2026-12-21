/**
 * Dedicated IndexedDB vault for full-resolution 4K wallpapers (bypasses localStorage 5MB limit).
 * Used when `visualPrefs.customWallpaper === 'idb://active_hd'`.
 */

const DB_NAME = 'CodeWithYouWallpaperVault';
const DB_VERSION = 1;
const STORE = 'wallpapers';
const ACTIVE_KEY = 'active_hd';

export const IDB_HD_WALLPAPER_REF = 'idb://active_hd';

function openVault(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveHdWallpaperBlob(blob: Blob, name?: string): Promise<void> {
  const db = await openVault();
  try {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put({ blob, name: name || 'wallpaper.jpg', savedAt: Date.now() }, ACTIVE_KEY);
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function loadHdWallpaperBlob(): Promise<{ blob: Blob; name?: string } | null> {
  try {
    const db = await openVault();
    try {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(ACTIVE_KEY);
      const record = await new Promise<{ blob?: Blob; name?: string } | undefined>((resolve, reject) => {
        req.onsuccess = () => resolve(req.result as { blob?: Blob; name?: string } | undefined);
        req.onerror = () => reject(req.error);
      });
      if (record?.blob instanceof Blob) {
        return { blob: record.blob, name: record.name };
      }
      return null;
    } finally {
      db.close();
    }
  } catch {
    return null;
  }
}

export async function clearHdWallpaperBlob(): Promise<void> {
  try {
    const db = await openVault();
    try {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(ACTIVE_KEY);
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
