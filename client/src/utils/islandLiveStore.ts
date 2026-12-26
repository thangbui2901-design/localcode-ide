import { useSyncExternalStore } from 'react';

export interface IslandAiActivityState {
  status: 'thinking' | 'done' | 'error';
  label: string;
  detail?: string;
  startedAt: number;
  onStop?: () => void;
}

export interface IslandSyncActivityState {
  provider: 'github' | 'drive';
  status: 'syncing' | 'done' | 'error';
  label: string;
  percent?: number | null;
  metaTag?: string;
  actionUrl?: string;
  startedAt: number;
  onCancel?: () => void;
}

export interface IslandLiveSnapshot {
  aiActivity: IslandAiActivityState | null;
  syncActivity: IslandSyncActivityState | null;
}

let state: IslandLiveSnapshot = {
  aiActivity: null,
  syncActivity: null
};

const listeners = new Set<() => void>();
let aiDismissTimer: number | null = null;
let syncDismissTimer: number | null = null;

function emit() {
  listeners.forEach((fn) => fn());
}

function clearAiTimer() {
  if (aiDismissTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(aiDismissTimer);
    aiDismissTimer = null;
  }
}

function clearSyncTimer() {
  if (syncDismissTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(syncDismissTimer);
    syncDismissTimer = null;
  }
}

function setState(patch: Partial<IslandLiveSnapshot>) {
  state = { ...state, ...patch };
  emit();
}

export const islandLiveActions = {
  startAi(label: string, detail?: string, onStop?: () => void) {
    clearAiTimer();
    setState({
      aiActivity: {
        status: 'thinking',
        label,
        detail,
        startedAt: Date.now(),
        onStop
      }
    });
  },

  updateAi(patch: Partial<Pick<IslandAiActivityState, 'label' | 'detail'>>) {
    if (!state.aiActivity || state.aiActivity.status !== 'thinking') return;
    setState({
      aiActivity: {
        ...state.aiActivity,
        ...patch
      }
    });
  },

  finishAi(label: string, detail?: string) {
    clearAiTimer();
    setState({
      aiActivity: {
        status: 'done',
        label,
        detail,
        startedAt: Date.now()
      }
    });
    if (typeof window !== 'undefined') {
      aiDismissTimer = window.setTimeout(() => {
        aiDismissTimer = null;
        if (state.aiActivity?.status === 'done') {
          setState({ aiActivity: null });
        }
      }, 9500);
    }
  },

  failAi(label: string) {
    clearAiTimer();
    setState({
      aiActivity: {
        status: 'error',
        label,
        startedAt: Date.now()
      }
    });
    if (typeof window !== 'undefined') {
      aiDismissTimer = window.setTimeout(() => {
        aiDismissTimer = null;
        if (state.aiActivity?.status === 'error') {
          setState({ aiActivity: null });
        }
      }, 5500);
    }
  },

  clearAi() {
    clearAiTimer();
    if (state.aiActivity !== null) {
      setState({ aiActivity: null });
    }
  },

  startSync(payload: {
    provider: 'github' | 'drive';
    label: string;
    percent?: number | null;
    metaTag?: string;
    onCancel?: () => void;
  }) {
    clearSyncTimer();
    setState({
      syncActivity: {
        provider: payload.provider,
        status: 'syncing',
        label: payload.label,
        percent: payload.percent ?? null,
        metaTag: payload.metaTag,
        startedAt: Date.now(),
        onCancel: payload.onCancel
      }
    });
  },

  updateSync(
    patch: Partial<Pick<IslandSyncActivityState, 'label' | 'percent' | 'metaTag'>>
  ) {
    if (!state.syncActivity || state.syncActivity.status !== 'syncing') return;
    setState({
      syncActivity: {
        ...state.syncActivity,
        ...patch
      }
    });
  },

  finishSync(payload: {
    provider: 'github' | 'drive';
    label: string;
    metaTag?: string;
    actionUrl?: string;
  }) {
    clearSyncTimer();
    setState({
      syncActivity: {
        provider: payload.provider,
        status: 'done',
        label: payload.label,
        percent: 100,
        metaTag: payload.metaTag,
        actionUrl: payload.actionUrl,
        startedAt: Date.now()
      }
    });
    if (typeof window !== 'undefined') {
      syncDismissTimer = window.setTimeout(() => {
        syncDismissTimer = null;
        if (state.syncActivity?.status === 'done') {
          setState({ syncActivity: null });
        }
      }, 6000);
    }
  },

  failSync(provider: 'github' | 'drive', label: string) {
    clearSyncTimer();
    setState({
      syncActivity: {
        provider,
        status: 'error',
        label,
        startedAt: Date.now()
      }
    });
    if (typeof window !== 'undefined') {
      syncDismissTimer = window.setTimeout(() => {
        syncDismissTimer = null;
        if (state.syncActivity?.status === 'error') {
          setState({ syncActivity: null });
        }
      }, 5500);
    }
  },

  clearSyncIfSyncing(provider?: 'github' | 'drive') {
    if (
      state.syncActivity &&
      state.syncActivity.status === 'syncing' &&
      (!provider || state.syncActivity.provider === provider)
    ) {
      clearSyncTimer();
      setState({ syncActivity: null });
    }
  },

  clearSync() {
    clearSyncTimer();
    if (state.syncActivity !== null) {
      setState({ syncActivity: null });
    }
  }
};

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): IslandLiveSnapshot {
  return state;
}

export function useIslandLive(): IslandLiveSnapshot {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
