import React, { useEffect, useRef, useState } from 'react';
import { Timer, Play, Pause, RotateCcw, Bell } from 'lucide-react';
import { useI18n } from '../utils/i18n';

type TimerMode = 'countdown' | 'stopwatch';

const PRESET_MINUTES = [15, 25, 45, 60];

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

  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [customMinInput, setCustomMinInput] = useState<string>(() => String(targetMinutes));

  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    localStorage.setItem('codeide_timer_mode', mode);
  }, [mode]);

  useEffect(() => {
    localStorage.setItem('codeide_timer_minutes', String(targetMinutes));
  }, [targetMinutes]);

  useEffect(() => {
    if (!popoverOpen) return;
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
          playTimerFinishChime();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode]);

  const handleSelectMode = (nextMode: TimerMode) => {
    setRunning(false);
    setFinished(false);
    setMode(nextMode);
    setSeconds(nextMode === 'countdown' ? targetMinutes * 60 : 0);
  };

  const handleApplyMinutes = (mins: number) => {
    const clamped = Math.min(240, Math.max(1, Math.round(mins)));
    setRunning(false);
    setFinished(false);
    setMode('countdown');
    setTargetMinutes(clamped);
    setCustomMinInput(String(clamped));
    setSeconds(clamped * 60);
  };

  const handleToggleRun = (e?: React.MouseEvent) => {
    e?.stopPropagation();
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
    setRunning(false);
    setFinished(false);
    setSeconds(mode === 'countdown' ? targetMinutes * 60 : 0);
  };

  const totalTargetSec = Math.max(1, targetMinutes * 60);
  const progressPct =
    mode === 'countdown'
      ? Math.min(100, Math.max(0, ((totalTargetSec - seconds) / totalTargetSec) * 100))
      : 0;

  // Vòng tiến độ thu nhỏ quanh biểu tượng khi đang chạy đếm ngược
  const ringRadius = 6;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - progressPct / 100);

  return (
    <div className="relative shrink-0" ref={containerRef}>
      {/* VIÊN THUỐC ĐỒNG HỒ PHONG CÁCH APPLE SEQUOIA (KHÔNG Ô ĐEN LỒNG NHAU) */}
      <div
        onClick={() => setPopoverOpen((v) => !v)}
        style={{
          backgroundColor:
            running || finished
              ? 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel))'
              : 'var(--bg-panel)',
          boxShadow: 'var(--shadow-card)',
          color: 'var(--text-primary)'
        }}
        className="h-8 pl-2.5 pr-1 rounded-full flex items-center gap-2 text-xs cursor-pointer hover:bg-[var(--bg-panel-alt)] transition-all"
        title={pick('Đồng hồ bấm giờ luyện tập (Bấm để chỉnh giờ)', 'Practice Timer (Click to configure)')}
      >
        {/* Trạng thái: Chuông / Vòng tiến độ sống / Biểu tượng mảnh */}
        <span className="w-4 h-4 flex items-center justify-center shrink-0">
          {finished ? (
            <Bell size={13.5} style={{ color: 'var(--accent-primary)' }} className="animate-bounce" />
          ) : running && mode === 'countdown' ? (
            <svg viewBox="0 0 16 16" className="w-4 h-4 -rotate-90">
              <circle
                cx="8"
                cy="8"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="opacity-20"
                style={{ color: 'var(--accent-primary)' }}
              />
              <circle
                cx="8"
                cy="8"
                r={ringRadius}
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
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

        {/* Số giờ gọn, mảnh, không bị thô */}
        <span
          style={{
            color: running || finished ? 'var(--accent-primary)' : 'var(--text-primary)'
          }}
          className="font-mono text-[12px] font-semibold tabular-nums tracking-[-0.02em] leading-none"
        >
          {formatDuration(seconds)}
        </span>

        {/* Nút Play / Pause tròn mềm tích hợp liền mạch */}
        <button
          type="button"
          onClick={handleToggleRun}
          style={{
            backgroundColor: running
              ? 'var(--accent-primary)'
              : 'color-mix(in srgb, var(--text-primary) 8%, transparent)',
            color: running ? '#FFFFFF' : 'var(--text-primary)'
          }}
          className="w-6 h-6 rounded-full flex items-center justify-center hover:brightness-110 active:scale-90 transition-all shrink-0"
          title={running ? pick('Tạm dừng', 'Pause') : pick('Bắt đầu đếm', 'Start timer')}
        >
          {running ? (
            <Pause size={10} fill="currentColor" />
          ) : (
            <Play size={10} fill="currentColor" className="translate-x-[0.5px]" />
          )}
        </button>
      </div>

      {/* POPOVER CHỈNH GIỜ APPLE LIQUID GLASS KHÔNG VIỀN */}
      {popoverOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            backgroundColor: 'color-mix(in srgb, var(--bg-panel) 88%, transparent)',
            backdropFilter: 'blur(36px) saturate(190%)',
            WebkitBackdropFilter: 'blur(36px) saturate(190%)',
            color: 'var(--text-primary)',
            boxShadow:
              '0 24px 60px -16px rgba(0, 0, 0, 0.52), 0 6px 18px -6px rgba(0, 0, 0, 0.24), inset 0 1px 0.5px rgba(255, 255, 255, 0.14)'
          }}
          className={`absolute ${
            align === 'left' ? 'left-0 origin-top-left' : 'right-0 origin-top-right'
          } mt-2.5 w-[276px] max-w-[calc(100vw-2rem)] rounded-[22px] p-3.5 z-50 ios-popover-enter space-y-3`}
        >
          {/* Segmented Control đồng bộ Dark/Light */}
          <div className="ios-segment-track p-0.5 rounded-full grid grid-cols-2 gap-0.5">
            <button
              type="button"
              onClick={() => handleSelectMode('countdown')}
              style={mode === 'countdown' ? undefined : { color: 'var(--text-secondary)' }}
              className={`h-7 rounded-full text-[11.5px] transition-all ${
                mode === 'countdown'
                  ? 'ios-segment-active font-semibold'
                  : 'font-medium hover:text-[var(--text-primary)]'
              }`}
            >
              {pick('Đếm ngược', 'Countdown')}
            </button>
            <button
              type="button"
              onClick={() => handleSelectMode('stopwatch')}
              style={mode === 'stopwatch' ? undefined : { color: 'var(--text-secondary)' }}
              className={`h-7 rounded-full text-[11.5px] transition-all ${
                mode === 'stopwatch'
                  ? 'ios-segment-active font-semibold'
                  : 'font-medium hover:text-[var(--text-primary)]'
              }`}
            >
              {pick('Bấm giờ tăng', 'Stopwatch')}
            </button>
          </div>

          {/* Màn hình hiển thị số lớn thanh thoát */}
          <div
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="p-3.5 rounded-[16px] flex flex-col items-center justify-center gap-2.5"
          >
            <div
              style={{ color: finished || running ? 'var(--accent-primary)' : 'var(--text-primary)' }}
              className="text-[32px] font-mono font-bold tabular-nums tracking-tight leading-none"
            >
              {formatDuration(seconds)}
            </div>

            {mode === 'countdown' && (
              <div
                style={{ backgroundColor: 'var(--bg-canvas)' }}
                className="w-full h-1.5 rounded-full overflow-hidden opacity-85"
              >
                <div
                  style={{
                    width: `${progressPct}%`,
                    background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))'
                  }}
                  className="h-full rounded-full transition-all duration-500"
                />
              </div>
            )}

            <div className="flex items-center gap-2 pt-0.5 w-full">
              <button
                type="button"
                onClick={() => handleToggleRun()}
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  boxShadow: '0 6px 16px -6px var(--accent-glow)'
                }}
                className="flex-1 h-8 rounded-full text-white text-[12px] font-semibold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
              >
                {running ? <Pause size={12} fill="currentColor" /> : <Play size={12} fill="currentColor" />}
                <span>
                  {running
                    ? pick('Tạm dừng', 'Pause')
                    : finished
                      ? pick('Chạy lại', 'Restart')
                      : pick('Bắt đầu', 'Start')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleReset()}
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--text-primary) 7%, transparent)',
                  color: 'var(--text-secondary)'
                }}
                className="h-8 px-3 rounded-full text-[12px] font-medium flex items-center justify-center gap-1 hover:text-[var(--text-primary)] active:scale-95 transition-all"
                title={pick('Đặt lại về ban đầu', 'Reset timer')}
              >
                <RotateCcw size={12} />
                <span>{pick('Đặt lại', 'Reset')}</span>
              </button>
            </div>
          </div>

          {/* Cài đặt mốc phút nhanh */}
          {mode === 'countdown' && (
            <div className="space-y-2">
              <span
                className="block px-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] opacity-65"
                style={{ color: 'var(--text-secondary)' }}
              >
                {pick('Mốc nhanh (phút)', 'Quick presets (min)')}
              </span>

              <div className="grid grid-cols-4 gap-1.5">
                {PRESET_MINUTES.map((m) => {
                  const active = targetMinutes === m && seconds === m * 60;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => handleApplyMinutes(m)}
                      style={{
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))'
                          : 'var(--bg-panel-alt)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-secondary)'
                      }}
                      className={`h-8 rounded-full text-[12px] font-mono transition-all active:scale-95 ${
                        active ? 'font-semibold' : 'font-medium hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {m}{pick('p', 'm')}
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
                className="flex items-center gap-1.5 pt-0.5"
              >
                <input
                  type="number"
                  min={1}
                  max={240}
                  value={customMinInput}
                  onChange={(e) => setCustomMinInput(e.target.value)}
                  placeholder={pick('Số phút...', 'Minutes...')}
                  style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                  className="flex-1 h-8 px-3 rounded-full text-[12px] font-mono font-medium outline-none focus:ring-2 focus:ring-[var(--accent-primary)]/40"
                />
                <button
                  type="submit"
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                    color: 'var(--accent-primary)'
                  }}
                  className="h-8 px-3.5 rounded-full text-[11.5px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                >
                  {pick('Đặt giờ', 'Set')}
                </button>
              </form>
            </div>
          )}
        </div>
      )}
    </div>
  );
});
