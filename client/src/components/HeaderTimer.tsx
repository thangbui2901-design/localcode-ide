import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Timer,
  Play,
  Pause,
  RotateCcw,
  Bell,
  BellOff,
  Clock,
  Flag,
  Check
} from 'lucide-react';
import { hapticLight, hapticSuccess } from '../utils/iosNative';
import { useI18n } from '../utils/i18n';

type TimerMode = 'countdown' | 'stopwatch';

interface LapEntry {
  lapNo: number;
  totalSec: number;
  splitSec: number;
}

const FOCUS_PRESETS: Array<{ mins: number; labelVi: string; labelEn: string }> = [
  { mins: 15, labelVi: 'Nhanh', labelEn: 'Sprint' },
  { mins: 25, labelVi: 'Pomo', labelEn: 'Pomo' },
  { mins: 45, labelVi: 'Luyện', labelEn: 'Deep' },
  { mins: 60, labelVi: 'Đề thi', labelEn: 'Contest' }
];

const DIAL_TICKS = Array.from({ length: 60 }, (_, i) => {
  const angle = -Math.PI / 2 + (i / 60) * Math.PI * 2;
  const isMajor = i % 5 === 0;
  const r1 = isMajor ? 80.5 : 83.5;
  const r2 = 87;
  return {
    i,
    isMajor,
    frac: i / 60,
    x1: 92 + Math.cos(angle) * r1,
    y1: 92 + Math.sin(angle) * r1,
    x2: 92 + Math.cos(angle) * r2,
    y2: 92 + Math.sin(angle) * r2
  };
});

function playTimerFinishChime() {
  try {
    const Ctx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [587.33, 783.99, 1046.5]; // D5 -> G5 -> C6 êm dịu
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
    // Bỏ qua nếu trình duyệt chặn audio
  }
}

function formatDuration(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${pad(hrs)}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

interface HeaderTimerProps {
  align?: 'left' | 'right';
}

export const HeaderTimer: React.FC<HeaderTimerProps> = React.memo(({ align = 'right' }) => {
  const { pick } = useI18n();
  const [mode, setMode] = useState<TimerMode>(() => {
    const saved = localStorage.getItem('codeide_timer_mode');
    return saved === 'stopwatch' ? 'stopwatch' : 'countdown';
  });

  const [targetMinutes, setTargetMinutes] = useState<number>(() => {
    const saved = Number(localStorage.getItem('codeide_timer_minutes'));
    return saved >= 1 && saved <= 240 ? saved : 25;
  });

  const [seconds, setSeconds] = useState<number>(() => {
    const savedMode = localStorage.getItem('codeide_timer_mode');
    if (savedMode === 'stopwatch') return 0;
    const savedMin = Number(localStorage.getItem('codeide_timer_minutes'));
    return (savedMin >= 1 && savedMin <= 240 ? savedMin : 25) * 60;
  });

  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    return localStorage.getItem('codeide_timer_sound') !== '0';
  });

  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [popoverMounted, setPopoverMounted] = useState(false);
  const [popoverExpanded, setPopoverExpanded] = useState(false);
  const [morphPulse, setMorphPulse] = useState(false);
  const [pillSize, setPillSize] = useState<{ w: number; h: number }>({ w: 118, h: 36 });
  const [contentHeight, setContentHeight] = useState<number>(436);
  const [customMinInput, setCustomMinInput] = useState<string>(() => String(targetMinutes));
  const [laps, setLaps] = useState<LapEntry[]>([]);
  const [clockTick, setClockTick] = useState(() => Date.now());

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const soundEnabledRef = useRef(soundEnabled);
  soundEnabledRef.current = soundEnabled;

  useEffect(() => {
    localStorage.setItem('codeide_timer_mode', mode);
  }, [mode]);

  useEffect(() => {
    localStorage.setItem('codeide_timer_minutes', String(targetMinutes));
  }, [targetMinutes]);

  useEffect(() => {
    localStorage.setItem('codeide_timer_sound', soundEnabled ? '1' : '0');
  }, [soundEnabled]);

  useEffect(() => {
    const triggerPulse = () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      setMorphPulse(true);
      pulseTimerRef.current = window.setTimeout(() => setMorphPulse(false), 420);
    };

    if (popoverOpen) {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
      if (pillRef.current) {
        setPillSize({
          w: Math.max(96, Math.round(pillRef.current.offsetWidth)),
          h: Math.max(32, Math.round(pillRef.current.offsetHeight))
        });
      }
      setPopoverMounted(true);
      triggerPulse();
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (innerRef.current && innerRef.current.scrollHeight > 120) {
          setContentHeight(innerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => {
          setPopoverExpanded(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (popoverMounted) {
      triggerPulse();
      setPopoverExpanded(false);
      unmountTimerRef.current = window.setTimeout(() => {
        unmountTimerRef.current = null;
        setPopoverMounted(false);
      }, 360);
    }

    return () => {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
    };
  }, [popoverOpen]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  // Keep Chronograph height smoothly synced when switching Countdown <-> Stopwatch or adding Laps
  useEffect(() => {
    if (!popoverMounted) return;
    const el = innerRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.scrollHeight;
      if (h > 120) setContentHeight(h);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [popoverMounted, mode, laps.length]);

  useEffect(() => {
    if (!popoverOpen) return;
    setClockTick(Date.now());
    const id = window.setInterval(() => setClockTick(Date.now()), 15000);
    const onClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    window.addEventListener('mousedown', onClickOutside);
    window.addEventListener('keydown', onEscape);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('mousedown', onClickOutside);
      window.removeEventListener('keydown', onEscape);
    };
  }, [popoverOpen]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSeconds((prev) => {
        if (mode === 'stopwatch') {
          return prev + 1;
        }
        if (prev <= 1) {
          setRunning(false);
          setFinished(true);
          hapticSuccess();
          if (soundEnabledRef.current) {
            playTimerFinishChime();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode]);

  const handleSelectMode = (nextMode: TimerMode) => {
    hapticLight();
    setRunning(false);
    setFinished(false);
    setMode(nextMode);
    setLaps([]);
    setSeconds(nextMode === 'countdown' ? targetMinutes * 60 : 0);
  };

  const handleApplyMinutes = (mins: number) => {
    hapticLight();
    const clamped = Math.min(240, Math.max(1, Math.round(mins)));
    setRunning(false);
    setFinished(false);
    setMode('countdown');
    setTargetMinutes(clamped);
    setCustomMinInput(String(clamped));
    setSeconds(clamped * 60);
  };

  const handleNudgeMinutes = (delta: number) => {
    hapticLight();
    const next = Math.min(240, Math.max(1, targetMinutes + delta));
    setTargetMinutes(next);
    setCustomMinInput(String(next));
    if (running) {
      setSeconds((s) => Math.max(60, s + delta * 60));
    } else {
      setFinished(false);
      setSeconds(next * 60);
    }
  };

  const handleToggleRun = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    hapticLight();
    if (finished && mode === 'countdown') {
      setFinished(false);
      setSeconds(targetMinutes * 60);
      setRunning(true);
      return;
    }
    setRunning((r) => !r);
  };

  const handleReset = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    hapticLight();
    setRunning(false);
    setFinished(false);
    setLaps([]);
    setSeconds(mode === 'countdown' ? targetMinutes * 60 : 0);
  };

  const handleRecordLap = () => {
    if (mode !== 'stopwatch' || seconds <= 0) return;
    hapticLight();
    setLaps((prev) => {
      const lastTotal = prev[0]?.totalSec ?? 0;
      const entry: LapEntry = {
        lapNo: prev.length + 1,
        totalSec: seconds,
        splitSec: Math.max(0, seconds - lastTotal)
      };
      return [entry, ...prev].slice(0, 12);
    });
  };

  const totalTargetSec = Math.max(1, targetMinutes * 60);
  const remainingFraction =
    mode === 'countdown'
      ? Math.min(1, Math.max(0, seconds / totalTargetSec))
      : running || seconds > 0
        ? (seconds % 60) / 60 || 1
        : 0;
  const elapsedPct =
    mode === 'countdown'
      ? Math.min(100, Math.max(0, ((totalTargetSec - seconds) / totalTargetSec) * 100))
      : 0;

  // Header mini ring
  const ringRadius = 6;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - elapsedPct / 100);

  // Luxury Chronograph Dial math (viewBox 184x184, center 92,92)
  const dialRadius = 70;
  const dialCircumference = 2 * Math.PI * dialRadius;
  const dialProgress = finished ? 0 : remainingFraction;
  const dialOffset = dialCircumference * (1 - dialProgress);

  const tipAngle = -Math.PI / 2 + dialProgress * Math.PI * 2;
  const tipX = 92 + Math.cos(tipAngle) * dialRadius;
  const tipY = 92 + Math.sin(tipAngle) * dialRadius;
  const showTipBead = !finished && dialProgress > 0.015;

  const endTimeLabel = useMemo(() => {
    if (mode !== 'countdown' || seconds <= 0) return null;
    const endDate = new Date(clockTick + seconds * 1000);
    return endDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }, [mode, seconds, clockTick]);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      {/* SCULPTED HEADER TIMER PILL */}
      <div
        ref={pillRef}
        onClick={() => {
          hapticLight();
          setPopoverOpen((v) => !v);
        }}
        style={{
          background:
            finished
              ? 'radial-gradient(90px circle at 15% 50%, rgba(16, 185, 129, 0.28), transparent 72%), var(--bg-panel)'
              : running
                ? 'radial-gradient(90px circle at 15% 50%, color-mix(in srgb, var(--accent-primary) 26%, transparent), transparent 72%), var(--bg-panel)'
                : 'var(--bg-panel)',
          boxShadow: popoverOpen
            ? '0 0 0 1px color-mix(in srgb, var(--accent-primary) 34%, transparent), var(--shadow-card)'
            : 'var(--shadow-card), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 6%, transparent)',
          color: 'var(--text-primary)',
          transform: morphPulse ? 'scale(0.96)' : 'scale(1)',
          transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.26s ease'
        }}
        className={`vscode-chrome-pill h-9 pl-3 pr-1 rounded-full flex items-center gap-2 text-xs cursor-pointer hover:brightness-105 active:scale-[0.98] overflow-hidden relative z-10 ${
          running ? 'arena-sheen-card' : ''
        }`}
        title={pick('Đồng hồ tập trung (Bấm để mở Chronograph)', 'Focus Timer (Click to configure)')}
      >
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {finished ? (
            <Bell size={13.5} className="text-emerald-400 animate-bounce" />
          ) : running && mode === 'countdown' ? (
            <svg viewBox="0 0 16 16" className="w-4 h-4 -rotate-90">
              <circle
                cx="8"
                cy="8"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                className="opacity-20"
                style={{ color: 'var(--accent-primary)' }}
              />
              <circle
                cx="8"
                cy="8"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                style={{
                  color: 'var(--accent-primary)',
                  transition: 'stroke-dashoffset 0.5s ease'
                }}
              />
            </svg>
          ) : running ? (
            <span
              className="w-2 h-2 rounded-full animate-pulse"
              style={{
                backgroundColor: 'var(--accent-primary)',
                boxShadow: '0 0 8px var(--accent-primary)'
              }}
            />
          ) : (
            <Timer size={13.5} style={{ color: 'var(--text-secondary)' }} className="opacity-80" />
          )}
        </span>

        <span
          style={{
            color: finished
              ? '#34D399'
              : running
                ? 'var(--accent-primary)'
                : 'var(--text-primary)'
          }}
          className="font-mono text-[12.5px] font-bold tabular-nums tracking-[-0.02em] leading-none"
        >
          {formatDuration(seconds)}
        </span>

        <button
          type="button"
          onClick={handleToggleRun}
          style={{
            backgroundColor: running
              ? 'var(--accent-primary)'
              : 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))',
            color: running ? '#FFFFFF' : 'var(--accent-primary)',
            boxShadow: running ? '0 4px 12px -4px var(--accent-glow)' : undefined
          }}
          className="w-7 h-7 rounded-full flex items-center justify-center hover:brightness-110 active:scale-90 transition-all shrink-0"
          title={running ? pick('Tạm dừng', 'Pause') : pick('Bắt đầu đếm', 'Start timer')}
        >
          {running ? (
            <Pause size={10.5} fill="currentColor" />
          ) : (
            <Play size={10.5} fill="currentColor" className="translate-x-[0.5px]" />
          )}
        </button>
      </div>

      {/* LUXURY FOCUS CHRONOGRAPH POPOVER — FLUID 2-WAY ELASTIC SPRING MORPH FROM PILL */}
      {popoverMounted && (() => {
        const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
        const expandedW = Math.min(312, Math.max(264, vw - 24));
        const maxH = Math.max(280, vh - 96);
        const expandedH = Math.min(contentHeight, maxH);
        const needsScroll = contentHeight > maxH;

        return (
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'absolute',
              top: popoverExpanded ? `${pillSize.h + 10}px` : '0px',
              left: align === 'left' ? 0 : undefined,
              right: align === 'left' ? undefined : 0,
              width: popoverExpanded ? `${expandedW}px` : `${pillSize.w}px`,
              height: popoverExpanded ? `${expandedH}px` : `${pillSize.h}px`,
              borderRadius: popoverExpanded ? '30px' : '18px',
              opacity: popoverExpanded ? 1 : 0,
              pointerEvents: popoverExpanded ? 'auto' : 'none',
              background: finished
                ? 'radial-gradient(280px circle at 50% 6%, rgba(16, 185, 129, 0.26), transparent 70%), radial-gradient(200px circle at 90% 95%, rgba(56, 189, 248, 0.12), transparent 68%), color-mix(in srgb, var(--bg-panel) 95%, transparent)'
                : running
                  ? 'radial-gradient(280px circle at 50% 6%, color-mix(in srgb, var(--accent-primary) 24%, transparent), transparent 70%), radial-gradient(200px circle at 10% 95%, color-mix(in srgb, var(--accent-secondary) 12%, transparent), transparent 68%), color-mix(in srgb, var(--bg-panel) 95%, transparent)'
                  : 'radial-gradient(260px circle at 50% 6%, color-mix(in srgb, var(--accent-primary) 15%, transparent), transparent 70%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
              backdropFilter: 'blur(38px) saturate(195%)',
              WebkitBackdropFilter: 'blur(38px) saturate(195%)',
              border: morphPulse
                ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
              color: 'var(--text-primary)',
              boxShadow: morphPulse
                ? '0 30px 76px -14px rgba(0, 0, 0, 0.78), 0 0 28px -8px color-mix(in srgb, var(--accent-primary) 42%, transparent), 0 0 0 1px rgba(255, 255, 255, 0.08) inset'
                : '0 34px 86px -18px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.06) inset',
              overflowX: 'hidden',
              overflowY: popoverExpanded && needsScroll ? 'auto' : 'hidden',
              transition: popoverExpanded
                ? [
                    'top 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                    'width 0.44s cubic-bezier(0.32, 1.16, 0.38, 1)',
                    'height 0.44s cubic-bezier(0.32, 1.12, 0.38, 1)',
                    'border-radius 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                    'opacity 0.18s ease',
                    'box-shadow 0.34s ease',
                    'border-color 0.34s ease'
                  ].join(', ')
                : [
                    'top 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
                    'width 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
                    'height 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
                    'border-radius 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                    'opacity 0.2s ease 0.12s',
                    'box-shadow 0.26s ease',
                    'border-color 0.26s ease'
                  ].join(', ')
            }}
            className="liquid-glass-surface absolute z-50 no-scrollbar"
          >
            <div
              ref={innerRef}
              style={{
                width: `${expandedW}px`,
                opacity: popoverExpanded ? 1 : 0,
                transform: popoverExpanded
                  ? 'scale(1) translate3d(0, 0, 0)'
                  : 'scale(0.88) translate3d(0, -12px, 0)',
                filter: popoverExpanded ? 'blur(0px)' : 'blur(6px)',
                transformOrigin: align === 'left' ? 'top left' : 'top right',
                transition: popoverExpanded
                  ? 'opacity 0.26s ease 0.08s, transform 0.38s cubic-bezier(0.22, 1, 0.36, 1) 0.04s, filter 0.26s ease 0.06s'
                  : 'opacity 0.14s ease, transform 0.26s cubic-bezier(0.32, 0.72, 0, 1), filter 0.16s ease'
              }}
              className="p-4 space-y-3.5"
            >
          {/* Top Row: Mode Switcher + Sound Chime Pill */}
          <div className="flex items-center gap-2">
            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="flex-1 p-0.5 rounded-full grid grid-cols-2 gap-0.5"
            >
              <button
                type="button"
                onClick={() => handleSelectMode('countdown')}
                style={
                  mode === 'countdown'
                    ? {
                        backgroundColor: 'var(--accent-primary)',
                        color: '#FFFFFF',
                        boxShadow: '0 4px 12px -4px var(--accent-glow)'
                      }
                    : { color: 'var(--text-secondary)' }
                }
                className="h-7 rounded-full text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all"
              >
                <Timer size={11.5} />
                <span>{pick('Đếm ngược', 'Countdown')}</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode('stopwatch')}
                style={
                  mode === 'stopwatch'
                    ? {
                        backgroundColor: 'var(--accent-primary)',
                        color: '#FFFFFF',
                        boxShadow: '0 4px 12px -4px var(--accent-glow)'
                      }
                    : { color: 'var(--text-secondary)' }
                }
                className="h-7 rounded-full text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all"
              >
                <Clock size={11.5} />
                <span>{pick('Bấm giờ', 'Stopwatch')}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                hapticLight();
                setSoundEnabled((v) => !v);
              }}
              style={{
                backgroundColor: soundEnabled
                  ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                  : 'var(--bg-panel-alt)',
                color: soundEnabled ? 'var(--accent-primary)' : 'var(--text-secondary)'
              }}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:brightness-110 active:scale-90 transition-all shrink-0"
              title={
                soundEnabled
                  ? pick('Chuông báo hết giờ: Đang bật', 'Finish chime: On')
                  : pick('Chuông báo hết giờ: Đang tắt', 'Finish chime: Muted')
              }
            >
              {soundEnabled ? <Bell size={13.5} /> : <BellOff size={13.5} className="opacity-65" />}
            </button>
          </div>

          {/* HERO CHRONOGRAPH STAGE */}
          <div
            style={{
              background:
                'radial-gradient(200px circle at 50% 42%, color-mix(in srgb, var(--accent-primary) 12%, transparent), transparent 72%), color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel-alt))',
              boxShadow: 'inset 0 2px 14px rgba(0, 0, 0, 0.22)'
            }}
            className="relative rounded-[24px] pt-4 pb-3.5 px-3 flex flex-col items-center gap-3 overflow-hidden"
          >
            {/* Ambient Breathing Halo when Running or Finished */}
            {(running || finished) && (
              <div
                aria-hidden="true"
                style={{
                  background: finished
                    ? 'radial-gradient(circle, rgba(16, 185, 129, 0.22) 0%, transparent 68%)'
                    : 'radial-gradient(circle, color-mix(in srgb, var(--accent-primary) 22%, transparent) 0%, transparent 68%)'
                }}
                className="arena-glow-pulse pointer-events-none absolute top-3 w-44 h-44 rounded-full blur-xl"
              />
            )}

            {/* 60-Tick Sapphire Glass Chronograph Dial */}
            <div className="relative w-[176px] h-[176px] flex items-center justify-center">
              <svg viewBox="0 0 184 184" className="w-full h-full">
                <defs>
                  <linearGradient id="focusChronoArc" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--accent-primary)" />
                    <stop offset="100%" stopColor="var(--accent-secondary)" />
                  </linearGradient>
                  <radialGradient id="timerCrystalFace" cx="50%" cy="30%" r="70%">
                    <stop offset="0%" stopColor="var(--bg-panel-alt)" stopOpacity="0.88" />
                    <stop offset="100%" stopColor="var(--bg-canvas)" stopOpacity="0.96" />
                  </radialGradient>
                </defs>

                {/* 60 Precision Chronograph Bezel Ticks */}
                <g>
                  {DIAL_TICKS.map((t) => {
                    const lit = !finished && dialProgress > 0 && t.frac <= dialProgress;
                    return (
                      <line
                        key={t.i}
                        x1={t.x1}
                        y1={t.y1}
                        x2={t.x2}
                        y2={t.y2}
                        stroke={
                          finished
                            ? '#34D399'
                            : lit
                              ? 'var(--accent-primary)'
                              : 'var(--text-secondary)'
                        }
                        strokeWidth={t.isMajor ? 1.8 : 1.1}
                        strokeLinecap="round"
                        strokeOpacity={
                          finished
                            ? t.isMajor
                              ? 0.9
                              : 0.4
                            : lit
                              ? t.isMajor
                                ? 0.92
                                : 0.48
                              : t.isMajor
                                ? 0.28
                                : 0.14
                        }
                      />
                    );
                  })}
                </g>

                {/* Smoked Sapphire Inner Crystal Face */}
                <circle cx="92" cy="92" r="61" fill="url(#timerCrystalFace)" />

                {/* Recessed Progress Track */}
                <circle
                  cx="92"
                  cy="92"
                  r={dialRadius}
                  fill="none"
                  stroke="color-mix(in srgb, var(--text-primary) 7%, transparent)"
                  strokeWidth="6.5"
                />

                {/* Luminous Active Arc */}
                <circle
                  cx="92"
                  cy="92"
                  r={dialRadius}
                  fill="none"
                  stroke={finished ? '#10B981' : 'url(#focusChronoArc)'}
                  strokeWidth="6.5"
                  strokeLinecap="round"
                  strokeDasharray={dialCircumference}
                  strokeDashoffset={dialOffset}
                  transform="rotate(-90 92 92)"
                  style={{
                    transition: 'stroke-dashoffset 0.55s cubic-bezier(0.22, 1, 0.36, 1)',
                    filter: running
                      ? 'drop-shadow(0 0 8px var(--accent-glow))'
                      : finished
                        ? 'drop-shadow(0 0 10px rgba(16, 185, 129, 0.55))'
                        : undefined
                  }}
                />

                {/* Glowing Orbiting Comet Tip Bead */}
                {showTipBead && (
                  <g>
                    <circle
                      cx={tipX}
                      cy={tipY}
                      r={running ? 9 : 7}
                      fill="var(--accent-primary)"
                      fillOpacity={running ? 0.34 : 0.2}
                    />
                    <circle
                      cx={tipX}
                      cy={tipY}
                      r={4}
                      fill="#FFFFFF"
                      stroke="var(--accent-primary)"
                      strokeWidth="2"
                    />
                  </g>
                )}
              </svg>

              {/* Center Digital Readout + Status + End-Time Forecast */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-6 text-center">
                <span
                  style={{
                    color: finished
                      ? '#34D399'
                      : running
                        ? 'var(--accent-primary)'
                        : 'var(--text-secondary)'
                  }}
                  className="text-[9.5px] font-bold uppercase tracking-[0.14em] inline-flex items-center gap-1 opacity-90"
                >
                  {running && (
                    <span
                      className="w-1.5 h-1.5 rounded-full animate-pulse"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    />
                  )}
                  {finished
                    ? pick('Hoàn thành', 'Complete')
                    : running
                      ? mode === 'countdown'
                        ? 'FOCUS'
                        : 'LIVE'
                      : mode === 'countdown'
                        ? pick('Sẵn sàng', 'Ready')
                        : 'CHRONO'}
                </span>

                <div
                  style={{
                    color: finished ? '#34D399' : 'var(--text-primary)',
                    textShadow: running
                      ? '0 0 22px color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                      : undefined
                  }}
                  className="text-[31px] font-mono font-extrabold tabular-nums tracking-[-0.03em] leading-none"
                >
                  {formatDuration(seconds)}
                </div>

                {mode === 'countdown' && endTimeLabel && !finished ? (
                  <span
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--bg-panel-alt) 85%, transparent)',
                      color: 'var(--text-secondary)'
                    }}
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold inline-flex items-center gap-1"
                  >
                    <Bell size={9} style={{ color: 'var(--accent-primary)' }} />
                    <span>{endTimeLabel}</span>
                  </span>
                ) : mode === 'stopwatch' && laps.length > 0 ? (
                  <span
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel))',
                      color: 'var(--accent-primary)'
                    }}
                    className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold"
                  >
                    {laps.length} {pick('vòng', 'laps')}
                  </span>
                ) : (
                  <span
                    className="text-[10px] font-mono opacity-55"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {finished
                      ? pick('Giỏi lắm!', 'Great work!')
                      : mode === 'countdown'
                        ? `${targetMinutes} ${pick('phút', 'min')}`
                        : '00:00'}
                  </span>
                )}
              </div>

              {/* Subtle Flanking -5 / +5 Orbital Micro-Chips in Countdown Mode */}
              {mode === 'countdown' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleNudgeMinutes(-5)}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: 'var(--text-secondary)'
                    }}
                    className="absolute -left-5 bottom-2 h-6 px-2 rounded-full font-mono text-[10px] font-bold hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all shadow-md"
                    title={pick('Giảm 5 phút', 'Subtract 5 min')}
                  >
                    -5
                  </button>
                  <button
                    type="button"
                    onClick={() => handleNudgeMinutes(5)}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: 'var(--accent-primary)'
                    }}
                    className="absolute -right-5 bottom-2 h-6 px-2 rounded-full font-mono text-[10px] font-bold hover:brightness-110 active:scale-90 transition-all shadow-md"
                    title={pick('Thêm 5 phút', 'Add 5 min')}
                  >
                    +5
                  </button>
                </>
              )}
            </div>

            {/* Tactile Primary Controls Row */}
            <div className="flex items-center gap-2 w-full">
              <button
                type="button"
                onClick={() => handleToggleRun()}
                style={{
                  background: running
                    ? 'linear-gradient(135deg, #F59E0B 0%, #EA580C 100%)'
                    : 'linear-gradient(135deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)',
                  boxShadow: running
                    ? '0 10px 26px -10px rgba(245, 158, 11, 0.7)'
                    : '0 10px 26px -10px var(--accent-glow)'
                }}
                className="arena-sheen-card flex-1 h-10 rounded-full text-white text-[12.5px] font-bold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
              >
                {running ? <Pause size={13} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                <span>
                  {running
                    ? pick('Tạm dừng', 'Pause')
                    : finished
                      ? pick('Chạy lại', 'Restart')
                      : pick('Bắt đầu', 'Start')}
                </span>
              </button>

              {mode === 'stopwatch' && (running || seconds > 0) && (
                <button
                  type="button"
                  onClick={handleRecordLap}
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))',
                    color: 'var(--accent-primary)'
                  }}
                  className="w-10 h-10 rounded-full flex items-center justify-center hover:brightness-110 active:scale-90 transition-all shrink-0"
                  title={pick('Ghi mốc vòng (Lap)', 'Record Lap')}
                >
                  <Flag size={13.5} />
                </button>
              )}

              <button
                type="button"
                onClick={() => handleReset()}
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  color: 'var(--text-secondary)'
                }}
                className="w-10 h-10 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all shrink-0"
                title={pick('Đặt lại về ban đầu', 'Reset timer')}
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          {/* COUNTDOWN: 4 NAMED FOCUS PRESET CARDS + SLEEK CUSTOM INPUT */}
          {mode === 'countdown' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-4 gap-1.5">
                {FOCUS_PRESETS.map((preset) => {
                  const active = targetMinutes === preset.mins && seconds === preset.mins * 60;
                  return (
                    <button
                      key={preset.mins}
                      type="button"
                      onClick={() => handleApplyMinutes(preset.mins)}
                      style={{
                        background: active
                          ? 'radial-gradient(64px circle at 50% 0%, color-mix(in srgb, var(--accent-primary) 28%, transparent), transparent 76%), var(--bg-panel-alt)'
                          : 'var(--bg-panel-alt)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                        boxShadow: active ? '0 8px 20px -12px var(--accent-glow)' : undefined
                      }}
                      className="py-2 px-1 rounded-[15px] flex flex-col items-center justify-center gap-0.5 hover:-translate-y-0.5 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <span className="font-mono text-[12.5px] font-bold leading-none">
                        {preset.mins}{pick('p', 'm')}
                      </span>
                      <span
                        className="text-[9.5px] font-medium opacity-65 leading-none"
                        style={{ color: active ? 'var(--accent-primary)' : 'var(--text-secondary)' }}
                      >
                        {pick(preset.labelVi, preset.labelEn)}
                      </span>
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = Number(customMinInput);
                  if (Number.isFinite(val) && val >= 1) {
                    handleApplyMinutes(val);
                  }
                }}
                style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                className="pl-3.5 pr-1 py-1 rounded-full flex items-center gap-2"
              >
                <span
                  className="text-[11px] font-medium opacity-65 shrink-0"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {pick('Tùy chỉnh', 'Custom')}
                </span>
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={customMinInput}
                  onChange={(e) => setCustomMinInput(e.target.value)}
                  placeholder="25"
                  style={{ color: 'var(--text-primary)' }}
                  className="no-number-spin flex-1 min-w-0 h-7 bg-transparent text-right text-[12.5px] font-mono font-bold outline-none"
                />
                <span
                  className="text-[10.5px] font-mono opacity-55 shrink-0"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {pick('phút', 'min')}
                </span>
                <button
                  type="submit"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel))',
                    color: 'var(--accent-primary)'
                  }}
                  className="w-7 h-7 rounded-full flex items-center justify-center hover:brightness-110 active:scale-90 transition-all shrink-0"
                  title={pick('Áp dụng số phút', 'Apply custom minutes')}
                >
                  <Check size={13} strokeWidth={2.5} />
                </button>
              </form>
            </div>
          )}

          {/* STOPWATCH: SLEEK BORDERLESS LAP HISTORY */}
          {mode === 'stopwatch' && laps.length > 0 && (
            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="rounded-[18px] p-2.5 space-y-1 max-h-[124px] overflow-y-auto no-scrollbar arena-stage-enter"
            >
              {laps.map((lap) => (
                <div
                  key={lap.lapNo}
                  style={{
                    backgroundColor:
                      lap.lapNo === laps[0].lapNo
                        ? 'color-mix(in srgb, var(--accent-primary) 12%, var(--bg-panel))'
                        : 'transparent'
                  }}
                  className="px-2.5 py-1.5 rounded-xl flex items-center justify-between text-[11px] font-mono tabular-nums"
                >
                  <span style={{ color: 'var(--text-secondary)' }} className="font-semibold">
                    Lap #{lap.lapNo}
                  </span>
                  <span style={{ color: 'var(--accent-primary)' }} className="font-bold">
                    +{formatDuration(lap.splitSec)}
                  </span>
                  <span style={{ color: 'var(--text-primary)' }} className="opacity-80">
                    {formatDuration(lap.totalSec)}
                  </span>
                </div>
              ))}
            </div>
          )}
            </div>
          </div>
        );
      })()}
    </div>
  );
});
