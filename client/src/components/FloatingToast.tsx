import React, { useEffect, useState } from 'react';
import { Check, Sparkles, AlertCircle } from 'lucide-react';
import { playNativeConfettiBurst } from '../utils/nativeMotion';

export type ToastTone = 'success' | 'info' | 'error';

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface FloatingToastProps {
  toast: ToastItem | null;
  isMobile?: boolean;
  isRunning?: boolean;
  runningLabel?: string;
  celebrateKey?: number;
}

const CONFETTI_PARTICLES = [
  { cx: -92, cy: 18, cr: -140, color: '#34D399', w: 6, h: 6, round: true },
  { cx: -68, cy: 36, cr: 120, color: '#38BDF8', w: 7, h: 4, round: false },
  { cx: -46, cy: 14, cr: -95, color: '#A78BFA', w: 5, h: 5, round: true },
  { cx: -26, cy: 42, cr: 160, color: '#FBBF24', w: 6, h: 3.5, round: false },
  { cx: -8, cy: 26, cr: -110, color: '#34D399', w: 5, h: 5, round: true },
  { cx: 12, cy: 38, cr: 135, color: '#60A5FA', w: 7, h: 4, round: false },
  { cx: 34, cy: 18, cr: -150, color: '#F472B6', w: 5, h: 5, round: true },
  { cx: 58, cy: 34, cr: 145, color: '#34D399', w: 6, h: 3.5, round: false },
  { cx: 82, cy: 20, cr: -125, color: '#38BDF8', w: 6, h: 6, round: true },
  { cx: 102, cy: 32, cr: 170, color: '#FDE047', w: 5, h: 3.5, round: false },
  { cx: -78, cy: -6, cr: -180, color: '#F472B6', w: 4.5, h: 4.5, round: true },
  { cx: 74, cy: -8, cr: 165, color: '#A78BFA', w: 4.5, h: 4.5, round: true }
];

function splitToastPrefix(message: string): { prefix: string | null; body: string } {
  const colonIdx = message.indexOf(':');
  if (colonIdx > 1 && colonIdx <= 14) {
    const prefix = message.slice(0, colonIdx).trim();
    const body = message.slice(colonIdx + 1).trim();
    if (prefix && body && !prefix.includes(' ')) {
      return { prefix, body };
    }
  }
  return { prefix: null, body: message };
}

export const FloatingToast: React.FC<FloatingToastProps> = ({
  toast,
  isRunning = false,
  runningLabel = 'Đang chạy mã nguồn...',
  celebrateKey = 0
}) => {
  const [activeBurstId, setActiveBurstId] = useState(0);
  const [useDomConfetti, setUseDomConfetti] = useState(true);

  useEffect(() => {
    if (!celebrateKey) return;
    // Trên iPad/iPhone (.ipa), dùng Apple Metal CAEmitterLayer Confetti 120Hz (0 DOM node)
    const firedNative = playNativeConfettiBurst();
    setUseDomConfetti(!firedNative);
    setActiveBurstId(celebrateKey);
    const timer = window.setTimeout(() => {
      setActiveBurstId(0);
    }, 1050);
    return () => window.clearTimeout(timer);
  }, [celebrateKey]);

  const visible = Boolean(toast) || isRunning || activeBurstId > 0;
  if (!visible) return null;

  const isLiveRunning = !toast && isRunning;

  const toneMeta =
    toast?.tone === 'error'
      ? {
          icon: AlertCircle,
          badgeBg: 'linear-gradient(135deg, #F43F5E 0%, #FB7185 100%)',
          aura: 'rgba(244, 63, 94, 0.28)',
          glow: 'rgba(244, 63, 94, 0.45)',
          bar: 'linear-gradient(90deg, #F43F5E, #FB7185)'
        }
      : toast?.tone === 'info'
        ? {
            icon: Sparkles,
            badgeBg: 'linear-gradient(135deg, #38BDF8 0%, #6366F1 100%)',
            aura: 'rgba(56, 189, 248, 0.26)',
            glow: 'rgba(56, 189, 248, 0.42)',
            bar: 'linear-gradient(90deg, #38BDF8, #818CF8)'
          }
        : {
            icon: Check,
            badgeBg: 'linear-gradient(135deg, #10B981 0%, #34D399 100%)',
            aura: 'rgba(16, 185, 129, 0.28)',
            glow: 'rgba(16, 185, 129, 0.48)',
            bar: 'linear-gradient(90deg, #10B981, #34D399)'
          };

  const Icon = toneMeta.icon;
  const parsed = toast ? splitToastPrefix(toast.message) : null;

  return (
    <div
      style={{
        top: 'max(12px, env(safe-area-inset-top))'
      }}
      className="fixed left-1/2 -translate-x-1/2 z-[90] pointer-events-none flex justify-center px-3 max-w-[92vw]"
    >
      {/* Subtle Micro-Confetti Burst khi đạt 100% AC (chỉ dùng DOM trên Web; trên iPad dùng Metal CAEmitterLayer) */}
      {activeBurstId > 0 && useDomConfetti && (
        <div key={`burst-${activeBurstId}`} className="absolute top-3 left-1/2 pointer-events-none">
          {CONFETTI_PARTICLES.map((p, idx) => (
            <span
              key={idx}
              className="island-confetti-dot absolute block"
              style={{
                width: `${p.w}px`,
                height: `${p.h}px`,
                borderRadius: p.round ? '9999px' : '2px',
                backgroundColor: p.color,
                boxShadow: `0 0 8px ${p.color}`,
                ['--cx' as string]: `${p.cx}px`,
                ['--cy' as string]: `${p.cy}px`,
                ['--cr' as string]: `${p.cr}deg`
              }}
            />
          ))}
        </div>
      )}

      {(toast || isLiveRunning) && (
        <div
          key={toast ? `toast-${toast.id}` : 'live-running'}
          style={{
            background: isLiveRunning
              ? 'radial-gradient(130px circle at 12% 50%, rgba(56, 189, 248, 0.26), transparent 72%), rgba(12, 16, 24, 0.92)'
              : `radial-gradient(135px circle at 10% 50%, ${toneMeta.aura}, transparent 72%), rgba(12, 16, 24, 0.92)`,
            backdropFilter: 'blur(34px) saturate(190%)',
            WebkitBackdropFilter: 'blur(34px) saturate(190%)',
            boxShadow:
              activeBurstId > 0
                ? '0 20px 48px -10px rgba(16, 185, 129, 0.5), 0 8px 20px -6px rgba(0, 0, 0, 0.45)'
                : `0 18px 44px -12px rgba(0, 0, 0, 0.58), 0 0 26px -12px ${isLiveRunning ? 'rgba(56, 189, 248, 0.45)' : toneMeta.glow}`,
            color: '#F8FAFC'
          }}
          className="ios-island-enter relative pl-2 pr-4 py-2 rounded-full flex items-center gap-2.5 text-[12.5px] font-semibold max-w-full overflow-hidden"
        >
          {/* Subtle Optical Specular Top Glint */}
          <span
            aria-hidden="true"
            style={{
              background:
                'linear-gradient(90deg, transparent 10%, rgba(255, 255, 255, 0.2) 50%, transparent 90%)'
            }}
            className="pointer-events-none absolute inset-x-4 top-0 h-px"
          />

          {isLiveRunning ? (
            <>
              <span
                style={{
                  backgroundColor: 'rgba(56, 189, 248, 0.16)'
                }}
                className="w-6 h-6 rounded-full flex items-center justify-center shrink-0"
              >
                <span className="flex items-end gap-[2px] h-3" aria-hidden="true">
                  <span
                    className="w-[2.5px] h-full rounded-full bg-sky-400 island-wave-bar"
                    style={{ animationDelay: '0ms' }}
                  />
                  <span
                    className="w-[2.5px] h-full rounded-full bg-emerald-400 island-wave-bar"
                    style={{ animationDelay: '180ms' }}
                  />
                  <span
                    className="w-[2.5px] h-full rounded-full bg-violet-400 island-wave-bar"
                    style={{ animationDelay: '340ms' }}
                  />
                </span>
              </span>
              <span className="truncate tracking-[-0.01em] text-white/95">{runningLabel}</span>
            </>
          ) : (
            toast &&
            parsed && (
              <>
                <span
                  style={{
                    background: toneMeta.badgeBg,
                    boxShadow: `0 4px 14px -2px ${toneMeta.glow}`
                  }}
                  className="w-6 h-6 rounded-full flex items-center justify-center text-white shrink-0"
                >
                  <Icon size={12.5} strokeWidth={toast.tone === 'success' ? 3 : 2.3} />
                </span>

                <div className="flex items-center gap-1.5 min-w-0">
                  {parsed.prefix && (
                    <span
                      style={{
                        backgroundColor: 'rgba(255, 255, 255, 0.11)',
                        color: 'rgba(226, 232, 240, 0.85)'
                      }}
                      className="px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wider shrink-0"
                    >
                      {parsed.prefix}
                    </span>
                  )}
                  <span className="truncate tracking-[-0.01em] text-white font-semibold">
                    {parsed.body}
                  </span>
                </div>

                {/* Hairline Luminous Life-Drain Bar */}
                <span
                  aria-hidden="true"
                  style={{ background: toneMeta.bar }}
                  className="island-life-drain pointer-events-none absolute left-5 right-5 bottom-0 h-[2px] rounded-full opacity-75"
                />
              </>
            )
          )}
        </div>
      )}
    </div>
  );
};
