import { useSyncExternalStore } from 'react';
import type { IslandDropSlot } from '../components/DynamicIslandLive';

export interface IslandDragStoreState {
  dragActive: boolean;
  dragLabel: string | null;
  hoverSlot: IslandDropSlot | null;
  nativeHoverSlot: IslandDropSlot | null;
  workspaceDragOver: boolean;
}

export interface WorkspaceDropOverlaySnapshot {
  visible: boolean;
  dimmed: boolean;
}

let state: IslandDragStoreState = {
  dragActive: false,
  dragLabel: null,
  hoverSlot: null,
  nativeHoverSlot: null,
  workspaceDragOver: false
};

let overlaySnapshot: WorkspaceDropOverlaySnapshot = {
  visible: false,
  dimmed: false
};

const listeners = new Set<() => void>();

function syncOverlaySnapshot(): void {
  const nextVisible = state.workspaceDragOver;
  const nextDimmed = state.hoverSlot !== null || state.nativeHoverSlot !== null;
  if (overlaySnapshot.visible !== nextVisible || overlaySnapshot.dimmed !== nextDimmed) {
    overlaySnapshot = { visible: nextVisible, dimmed: nextDimmed };
  }
}

function setState(patch: Partial<IslandDragStoreState>): void {
  const next: IslandDragStoreState = { ...state, ...patch };
  if (
    next.dragActive === state.dragActive &&
    next.dragLabel === state.dragLabel &&
    next.hoverSlot === state.hoverSlot &&
    next.nativeHoverSlot === state.nativeHoverSlot &&
    next.workspaceDragOver === state.workspaceDragOver
  ) {
    return;
  }
  state = next;
  syncOverlaySnapshot();
  listeners.forEach((listener) => listener());
}

export const islandDragActions = {
  getState(): IslandDragStoreState {
    return state;
  },
  /** Atomic activation for external OS file drag (triggers Notch + Workspace DropZone in 1 render). */
  startExternalDrag(): void {
    setState({
      dragActive: true,
      dragLabel: null,
      workspaceDragOver: true
    });
  },
  /** Atomic activation for internal workspace tab/file drag (Notch only, no workspace overlay). */
  startInternalDrag(fileName: string | null): void {
    setState({
      dragActive: true,
      dragLabel: fileName,
      workspaceDragOver: false
    });
  },
  setWorkspaceDragOver(over: boolean): void {
    setState({ workspaceDragOver: over });
  },
  setHoverSlot(slot: IslandDropSlot | null): void {
    setState({ hoverSlot: slot });
  },
  setNativeDropHover(active: boolean, slot: IslandDropSlot | null): void {
    setState({
      dragActive: active,
      nativeHoverSlot: active ? slot : null,
      hoverSlot: active ? state.hoverSlot : null
    });
  },
  reset(): void {
    setState({
      dragActive: false,
      dragLabel: null,
      hoverSlot: null,
      nativeHoverSlot: null,
      workspaceDragOver: false
    });
  }
};

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot(): IslandDragStoreState {
  return state;
}

function getDragActiveSnapshot(): boolean {
  return state.dragActive;
}

function getOverlaySnapshot(): WorkspaceDropOverlaySnapshot {
  return overlaySnapshot;
}

export function useIslandDrag(): IslandDragStoreState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Primitive boolean selector for tiny chrome elements (e.g. Spotlight pill hide on drag). */
export function useIslandDragActive(): boolean {
  return useSyncExternalStore(subscribe, getDragActiveSnapshot, getDragActiveSnapshot);
}

/** Cached shallow snapshot selector for DropZoneOverlay (zero App.tsx re-renders). */
export function useWorkspaceDropOverlayState(): WorkspaceDropOverlaySnapshot {
  return useSyncExternalStore(subscribe, getOverlaySnapshot, getOverlaySnapshot);
}
