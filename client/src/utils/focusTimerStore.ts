import { useSyncExternalStore } from 'react';
import { hapticLight, hapticSuccess } from './iosNative';
import {
  cancelNativeLocalNotifications,
  scheduleNativeLocalNotification
} from './nativeIpadBridge';

const FOCUS_NOTIF_ID = 'cwy_focus_timer_done';

export type FocusTimerMode = 'countdown' | 'stopwatch';

export interface FocusTimerLap {
  lapNo: number;
  totalSec: number;
  splitSec: number;
}

export interface FocusTimerState {
  mode: FocusTimerMode;
  targetMinutes: number;
  seconds: number;
  running: boolean;
  finished: boolean;
  soundEnabled: boolean;
  laps: FocusTimerLap[];
}

function playFocusTimerFinishChime(): void {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [587.33, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const start = ctx.currentTime + idx * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.48);
    });
  } catch {
    // Ignore audio errors
  }
}

export function formatFocusTimerDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function createInitialState(): FocusTimerState {
  try {
    const savedMode = localStorage.getItem('codeide_timer_mode');
    const mode: FocusTimerMode = savedMode === 'stopwatch' ? 'stopwatch' : 'countdown';
    const savedMin = Number(localStorage.getItem('codeide_timer_minutes'));
    const targetMinutes = savedMin >= 1 && savedMin <= 240 ? savedMin : 25;
    const soundEnabled = localStorage.getItem('codeide_timer_sound') !== '0';
    return {
      mode,
      targetMinutes,
      seconds: mode === 'stopwatch' ? 0 : targetMinutes * 60,
      running: false,
      finished: false,
      soundEnabled,
      laps: []
    };
  } catch {
    return {
      mode: 'countdown',
      targetMinutes: 25,
      seconds: 25 * 60,
      running: false,
      finished: false,
      soundEnabled: true,
      laps: []
    };
  }
}

let state: FocusTimerState = createInitialState();
let tickInterval: number | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  listeners.forEach((fn) => fn());
}

function syncNativeNotif(): void {
  if (state.running && state.mode === 'countdown' && state.seconds > 1) {
    void scheduleNativeLocalNotification({
      id: FOCUS_NOTIF_ID,
      title: 'Hết phiên Tập trung · Focus Complete',
      body: `Bạn đã hoàn thành phiên ${state.targetMinutes} phút. Nghỉ ngắn rồi code tiếp nhé!`,
      delaySeconds: state.seconds,
      sound: state.soundEnabled
    });
  } else {
    void cancelNativeLocalNotifications([FOCUS_NOTIF_ID]);
  }
}

function ensureTicker(): void {
  if (state.running) {
    if (tickInterval === null && typeof window !== 'undefined') {
      tickInterval = window.setInterval(() => {
        if (!state.running) return;
        if (state.mode === 'stopwatch') {
          state = { ...state, seconds: state.seconds + 1 };
          emit();
          return;
        }
        if (state.seconds <= 1) {
          state = { ...state, seconds: 0, running: false, finished: true };
          stopTicker();
          hapticSuccess();
          if (state.soundEnabled) playFocusTimerFinishChime();
          void cancelNativeLocalNotifications([FOCUS_NOTIF_ID]);
          emit();
          return;
        }
        state = { ...state, seconds: state.seconds - 1 };
        emit();
      }, 1000);
    }
  } else {
    stopTicker();
  }
}

function stopTicker(): void {
  if (tickInterval !== null && typeof window !== 'undefined') {
    window.clearInterval(tickInterval);
    tickInterval = null;
  }
}

function updateState(patch: Partial<FocusTimerState>, resyncNotif = false): void {
  state = { ...state, ...patch };
  try {
    localStorage.setItem('codeide_timer_mode', state.mode);
    localStorage.setItem('codeide_timer_minutes', String(state.targetMinutes));
    localStorage.setItem('codeide_timer_sound', state.soundEnabled ? '1' : '0');
  } catch {
    // Ignore storage error
  }
  ensureTicker();
  if (resyncNotif) syncNativeNotif();
  emit();
}

export const focusTimerActions = {
  getState(): FocusTimerState {
    return state;
  },
  selectMode(nextMode: FocusTimerMode): void {
    hapticLight();
    updateState(
      {
        mode: nextMode,
        running: false,
        finished: false,
        laps: [],
        seconds: nextMode === 'countdown' ? state.targetMinutes * 60 : 0
      },
      true
    );
  },
  applyMinutes(mins: number): void {
    hapticLight();
    const clamped = Math.min(240, Math.max(1, Math.round(mins)));
    updateState(
      {
        mode: 'countdown',
        targetMinutes: clamped,
        seconds: clamped * 60,
        running: false,
        finished: false
      },
      true
    );
  },
  nudgeMinutes(delta: number): void {
    hapticLight();
    const next = Math.min(240, Math.max(1, state.targetMinutes + delta));
    if (state.running) {
      updateState(
        {
          targetMinutes: next,
          seconds: Math.max(60, state.seconds + delta * 60)
        },
        true
      );
    } else {
      updateState(
        {
          targetMinutes: next,
          finished: false,
          seconds: next * 60
        },
        true
      );
    }
  },
  toggleRun(): void {
    hapticLight();
    if (state.finished && state.mode === 'countdown') {
      updateState(
        {
          finished: false,
          seconds: state.targetMinutes * 60,
          running: true
        },
        true
      );
      return;
    }
    updateState({ running: !state.running }, true);
  },
  reset(): void {
    hapticLight();
    updateState(
      {
        running: false,
        finished: false,
        laps: [],
        seconds: state.mode === 'countdown' ? state.targetMinutes * 60 : 0
      },
      true
    );
  },
  toggleSound(): void {
    hapticLight();
    updateState({ soundEnabled: !state.soundEnabled }, true);
  },
  recordLap(): void {
    if (state.mode !== 'stopwatch' || state.seconds <= 0) return;
    hapticLight();
    const lastTotal = state.laps[0]?.totalSec ?? 0;
    const entry: FocusTimerLap = {
      lapNo: state.laps.length + 1,
      totalSec: state.seconds,
      splitSec: Math.max(0, state.seconds - lastTotal)
    };
    updateState({ laps: [entry, ...state.laps].slice(0, 12) }, false);
  }
};

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

function getSnapshot(): FocusTimerState {
  return state;
}

function getActiveSnapshot(): boolean {
  return Boolean(state.running || state.finished);
}

export function useFocusTimer(): FocusTimerState {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/**
 * Lightweight boolean selector: only triggers a re-render when the timer
 * transitions between idle and active/finished (never on every 1-second tick).
 */
export function useFocusTimerActive(): boolean {
  return useSyncExternalStore(subscribe, getActiveSnapshot, getActiveSnapshot);
}
