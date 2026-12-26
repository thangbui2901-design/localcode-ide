import { useSyncExternalStore } from 'react';

export interface CursorPosState {
  line: number;
  column: number;
}

let state: CursorPosState = { line: 1, column: 1 };
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((listener) => listener());
}

export const cursorPosActions = {
  set(line: number, column: number): void {
    const safeLine = Math.max(1, Math.floor(line) || 1);
    const safeCol = Math.max(1, Math.floor(column) || 1);
    if (state.line === safeLine && state.column === safeCol) return;
    state = { line: safeLine, column: safeCol };
    emit();
  },
  get(): CursorPosState {
    return state;
  }
};

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot(): CursorPosState {
  return state;
}

function getLineSnapshot(): number {
  return state.line;
}

/** Subscribes to both line & column updates (for StatusBar readout only). */
export function useCursorPos(): CursorPosState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Line-only selector: horizontal typing within the same line will NOT
 * trigger re-renders in OutlinePanel or ActiveBreadcrumbSymbolPill.
 */
export function useCursorLine(): number {
  return useSyncExternalStore(subscribe, getLineSnapshot, getLineSnapshot);
}
