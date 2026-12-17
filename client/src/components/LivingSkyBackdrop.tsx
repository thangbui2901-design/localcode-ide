import React, { useEffect, useState } from 'react';
import { ActiveSkyPhase, LivingSkyMode, resolveLivingSkyPhase } from '../utils/visualPrefs';

interface LivingSkyBackdropProps {
  mode?: LivingSkyMode;
  performanceMode?: boolean;
  /** Stronger presence on Home Screen, whisper-subtle inside Code Editor */
  subtle?: boolean;
}

// 26 deterministic handcrafted night stars so SSR/re-renders never flicker
const NIGHT_STARS: Array<{ x: number; y: number; size: number; dur: string; delay: string }> = [
  { x: 7, y: 11, size: 2, dur: '3.6s', delay: '0.2s' },
  { x: 14, y: 22, size: 1.5, dur: '4.4s', delay: '1.1s' },
  { x: 21, y: 8, size: 2.4, dur: '5.1s', delay: '0.6s' },
  { x: 28, y: 18, size: 1.5, dur: '3.8s', delay: '2.0s' },
  { x: 35, y: 9, size: 2, dur: '4.6s', delay: '0.9s' },
  { x: 43, y: 15, size: 1.6, dur: '3.2s', delay: '1.7s' },
  { x: 52, y: 7, size: 2.6, dur: '5.4s', delay: '0.3s' },
  { x: 60, y: 19, size: 1.5, dur: '4.1s', delay: '2.5s' },
  { x: 67, y: 10, size: 2.2, dur: '3.7s', delay: '1.4s' },
  { x: 75, y: 24, size: 1.6, dur: '4.8s', delay: '0.5s' },
  { x: 83, y: 12, size: 2.5, dur: '4.0s', delay: '1.9s' },
  { x: 91, y: 17, size: 1.8, dur: '3.5s', delay: '0.8s' },
  { x: 12, y: 38, size: 1.5, dur: '4.9s', delay: '2.2s' },
  { x: 24, y: 31, size: 1.8, dur: '3.9s', delay: '1.2s' },
  { x: 39, y: 29, size: 1.4, dur: '5.2s', delay: '2.8s' },
  { x: 56, y: 27, size: 1.9, dur: '4.2s', delay: '0.4s' },
  { x: 71, y: 34, size: 1.5, dur: '3.4s', delay: '1.6s' },
  { x: 87, y: 30, size: 2.1, dur: '4.7s', delay: '2.1s' },
  { x: 5, y: 26, size: 1.4, dur: '5.0s', delay: '1.3s' },
  { x: 48, y: 21, size: 1.5, dur: '3.8s', delay: '0.7s' },
  { x: 64, y: 6, size: 1.8, dur: '4.3s', delay: '2.4s' },
  { x: 79, y: 6, size: 2.1, dur: '3.6s', delay: '1.0s' },
  { x: 95, y: 9, size: 1.5, dur: '4.5s', delay: '1.8s' },
  { x: 17, y: 4, size: 1.7, dur: '4.1s', delay: '0.1s' }
];

const SKY_GRADIENTS: Record<Exclude<ActiveSkyPhase, 'off'>, string> = {
  dawn: 'radial-gradient(920px circle at 78% 18%, rgba(251, 146, 60, 0.24), transparent 62%), radial-gradient(760px circle at 18% 85%, rgba(244, 114, 182, 0.18), transparent 64%), radial-gradient(640px circle at 50% 0%, rgba(125, 211, 252, 0.14), transparent 66%)',
  day: 'radial-gradient(960px circle at 75% 8%, rgba(56, 189, 248, 0.18), transparent 62%), radial-gradient(780px circle at 15% 88%, rgba(16, 185, 129, 0.11), transparent 64%)',
  sunset: 'radial-gradient(920px circle at 82% 24%, rgba(249, 115, 22, 0.24), transparent 60%), radial-gradient(840px circle at 22% 14%, rgba(139, 92, 246, 0.22), transparent 62%), radial-gradient(760px circle at 52% 95%, rgba(236, 72, 153, 0.16), transparent 64%)',
  night: 'radial-gradient(960px circle at 78% 12%, rgba(56, 189, 248, 0.14), transparent 58%), radial-gradient(860px circle at 18% 22%, rgba(139, 92, 246, 0.15), transparent 62%), radial-gradient(720px circle at 55% 92%, rgba(16, 185, 129, 0.09), transparent 64%)'
};

/**
 * #3 Living Sky Circadian Backdrop
 * Naturally shifts across Dawn -> Daylight -> Sunset -> Starry Night (with twinkling stars
 * and an occasional diagonal shooting star) while staying ultra-lightweight for iPadOS 60/120Hz.
 */
export const LivingSkyBackdrop: React.FC<LivingSkyBackdropProps> = React.memo(
  ({ mode = 'auto', performanceMode = false, subtle = false }) => {
    const [phase, setPhase] = useState<ActiveSkyPhase>(() => resolveLivingSkyPhase(mode));

    useEffect(() => {
      setPhase(resolveLivingSkyPhase(mode));
      if (mode !== 'auto') return;
      const id = window.setInterval(() => {
        setPhase(resolveLivingSkyPhase('auto'));
      }, 5 * 60 * 1000);
      return () => window.clearInterval(id);
    }, [mode]);

    if (phase === 'off' || performanceMode) return null;

    return (
      <div
        aria-hidden="true"
        style={{
          background: SKY_GRADIENTS[phase],
          opacity: subtle ? 0.52 : 0.92
        }}
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden transition-all duration-1000"
      >
        {/* DAWN / SUNSET SOLAR HALO + DRIFTING CLOUDS */}
        {(phase === 'dawn' || phase === 'sunset') && (
          <>
            <div
              style={{
                background:
                  phase === 'dawn'
                    ? 'radial-gradient(circle, rgba(253, 186, 116, 0.42) 0%, rgba(251, 113, 133, 0.14) 48%, transparent 72%)'
                    : 'radial-gradient(circle, rgba(251, 146, 60, 0.42) 0%, rgba(236, 72, 153, 0.16) 46%, transparent 72%)'
              }}
              className="absolute top-[6%] right-[10%] w-[260px] h-[260px] rounded-full blur-2xl opacity-75"
            />
            {!subtle && (
              <>
                <div
                  style={{
                    background:
                      phase === 'dawn'
                        ? 'radial-gradient(ellipse, rgba(255, 237, 213, 0.16) 0%, transparent 70%)'
                        : 'radial-gradient(ellipse, rgba(251, 191, 36, 0.13) 0%, transparent 70%)'
                  }}
                  className="sky-cloud-drift absolute top-[14%] left-[12%] w-[360px] h-[90px] rounded-full blur-2xl"
                />
                <div
                  style={{
                    background:
                      phase === 'dawn'
                        ? 'radial-gradient(ellipse, rgba(244, 114, 182, 0.13) 0%, transparent 70%)'
                        : 'radial-gradient(ellipse, rgba(167, 139, 250, 0.16) 0%, transparent 70%)',
                    animationDelay: '-8s'
                  }}
                  className="sky-cloud-drift absolute top-[26%] right-[22%] w-[420px] h-[110px] rounded-full blur-2xl"
                />
              </>
            )}
          </>
        )}

        {/* DAYLIGHT SOFT DRIFTING CLOUDS */}
        {phase === 'day' && !subtle && (
          <>
            <div
              style={{
                background: 'radial-gradient(ellipse, rgba(186, 230, 253, 0.22) 0%, transparent 70%)'
              }}
              className="sky-cloud-drift absolute top-[10%] left-[18%] w-[380px] h-[100px] rounded-full blur-2xl"
            />
            <div
              style={{
                background: 'radial-gradient(ellipse, rgba(125, 211, 252, 0.16) 0%, transparent 70%)',
                animationDelay: '-11s'
              }}
              className="sky-cloud-drift absolute top-[22%] right-[14%] w-[440px] h-[120px] rounded-full blur-2xl"
            />
          </>
        )}

        {/* STARRY NIGHT: TWINKLING STARS + PERIODIC SHOOTING STAR */}
        {phase === 'night' && !subtle && (
          <>
            {NIGHT_STARS.map((st, idx) => (
              <span
                key={idx}
                style={
                  {
                    left: `${st.x}%`,
                    top: `${st.y}%`,
                    width: `${st.size}px`,
                    height: `${st.size}px`,
                    '--twinkle-dur': st.dur,
                    '--twinkle-delay': st.delay,
                    boxShadow:
                      st.size >= 2.2
                        ? '0 0 8px rgba(186, 230, 253, 0.8)'
                        : '0 0 4px rgba(255, 255, 255, 0.5)'
                  } as React.CSSProperties
                }
                className="sky-star-twinkle absolute rounded-full bg-white/90"
              />
            ))}

            {/* Shooting star streaking delicately across upper-right sky */}
            <span
              style={{
                top: '13%',
                right: '14%',
                width: '120px',
                height: '1.75px',
                background:
                  'linear-gradient(90deg, rgba(255, 255, 255, 0.95) 0%, rgba(125, 211, 252, 0.65) 35%, transparent 100%)',
                boxShadow: '0 0 12px rgba(186, 230, 253, 0.85)'
              }}
              className="sky-shooting-star absolute rounded-full"
            />
          </>
        )}
      </div>
    );
  }
);
