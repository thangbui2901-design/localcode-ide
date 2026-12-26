import type * as monaco from 'monaco-editor';

export type MonacoNamespace = typeof monaco;

let loadedMonaco: MonacoNamespace | null = null;
const readyListeners = new Set<(m: MonacoNamespace) => void>();

/**
 * Registers the loaded Monaco namespace once the lazy CodeEditor / DiffViewer chunk evaluates.
 * Immediately notifies any waiting theme or LSP hooks.
 */
export function registerLoadedMonaco(m: MonacoNamespace): void {
  if (typeof window !== 'undefined' && !(window as any).monaco) {
    (window as any).monaco = m;
  }
  if (loadedMonaco === m) return;
  loadedMonaco = m;
  readyListeners.forEach((cb) => {
    try {
      cb(m);
    } catch {
      // Ignore individual listener errors
    }
  });
}

export function getLoadedMonaco(): MonacoNamespace | null {
  if (loadedMonaco) return loadedMonaco;
  if (typeof window !== 'undefined') {
    const winMonaco = (window as any).monaco;
    if (winMonaco?.languages && winMonaco?.editor) {
      loadedMonaco = winMonaco;
      return winMonaco;
    }
  }
  return null;
}

export function onMonacoReady(cb: (m: MonacoNamespace) => void): () => void {
  const existing = getLoadedMonaco();
  if (existing) {
    cb(existing);
    return () => {};
  }
  readyListeners.add(cb);
  return () => {
    readyListeners.delete(cb);
  };
}
