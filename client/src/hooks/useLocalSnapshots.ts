import { useCallback, useMemo, useState } from 'react';
import {
  addSnapshotToStore,
  clearFileSnapshotsInStore,
  FileSnapshot,
  loadSnapshotsStore,
  removeSnapshotFromStore,
  SnapshotsStoreMap,
  SnapshotSource
} from '../services/localSnapshots';

export function useLocalSnapshots() {
  const [store, setStore] = useState<SnapshotsStoreMap>(() => loadSnapshotsStore());

  const saveSnapshot = useCallback(
    (filePath: string, content: string, label?: string, source: SnapshotSource = 'manual') => {
      let created: FileSnapshot | null = null;
      setStore((prev) => {
        const res = addSnapshotToStore(
          prev,
          filePath,
          content,
          label ||
            (source === 'pre-ai'
              ? 'Trước khi AI sửa'
              : source === 'auto'
                ? 'Tự động lưu mốc'
                : 'Mốc thủ công'),
          source
        );
        created = res.snapshot;
        return res.nextStore;
      });
      return created;
    },
    []
  );

  const deleteSnapshot = useCallback((filePath: string, snapshotId: string) => {
    setStore((prev) => removeSnapshotFromStore(prev, filePath, snapshotId));
  }, []);

  const clearSnapshotsForFile = useCallback((filePath: string) => {
    setStore((prev) => clearFileSnapshotsInStore(prev, filePath));
  }, []);

  const reloadSnapshots = useCallback(() => {
    setStore(loadSnapshotsStore());
  }, []);

  const latestContentMap = useMemo<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const [path, list] of Object.entries(store)) {
      if (list.length > 0) map[path] = list[0].content;
    }
    return map;
  }, [store]);

  return {
    snapshotsStore: store,
    latestContentMap,
    saveSnapshot,
    deleteSnapshot,
    clearSnapshotsForFile,
    reloadSnapshots
  };
}
