import React from 'react';
import { useI18n } from '../utils/i18n';

interface SeasonalSplashSceneProps {
  isWindup: boolean;
  isWarping: boolean;
  logoWrapRef: React.RefObject<HTMLDivElement>;
  logoStageTransform: string;
  logoStageTransition: string;
  onSkip: () => void;
}

const SNOW_PARTICLES = [
  { x: 4, y: 12, s: 7, d: 6.5, delay: -1.2, o: 0.85 },
  { x: 9, y: 40, s: 11, d: 8.2, delay: -4.1, o: 0.65 },
  { x: 15, y: 20, s: 5, d: 5.8, delay: -2.4, o: 0.9 },
  { x: 21, y: 65, s: 9, d: 7.4, delay: -5.3, o: 0.72 },
  { x: 27, y: 15, s: 6, d: 6.1, delay: -0.9, o: 0.8 },
  { x: 33, y: 50, s: 13, d: 9.0, delay: -3.7, o: 0.52 },
  { x: 39, y: 8, s: 5, d: 5.5, delay: -2.9, o: 0.88 },
  { x: 45, y: 30, s: 8, d: 7.1, delay: -4.8, o: 0.75 },
  { x: 52, y: 18, s: 10, d: 8.0, delay: -1.5, o: 0.68 },
  { x: 58, y: 55, s: 6, d: 6.2, delay: -3.2, o: 0.84 },
  { x: 64, y: 10, s: 12, d: 8.6, delay: -5.8, o: 0.56 },
  { x: 70, y: 35, s: 5, d: 5.4, delay: -0.6, o: 0.92 },
  { x: 76, y: 22, s: 9, d: 7.5, delay: -4.2, o: 0.74 },
  { x: 82, y: 48, s: 7, d: 6.4, delay: -2.1, o: 0.82 },
  { x: 88, y: 14, s: 11, d: 8.4, delay: -3.9, o: 0.66 },
  { x: 94, y: 38, s: 6, d: 5.9, delay: -1.8, o: 0.86 },
  { x: 12, y: 78, s: 8, d: 7.8, delay: -6.1, o: 0.64 },
  { x: 48, y: 82, s: 7, d: 7.2, delay: -2.7, o: 0.7 },
  { x: 79, y: 74, s: 9, d: 8.1, delay: -5.1, o: 0.68 },
  { x: 91, y: 68, s: 5, d: 5.7, delay: -0.4, o: 0.85 }
];

const CHRISTMAS_RAYS = [
  { deg: 0, delay: 0, color: '#7DD3FC', h: 66 },
  { deg: 30, delay: 25, color: '#FDE047', h: 54 },
  { deg: 60, delay: 12, color: '#34D399', h: 68 },
  { deg: 90, delay: 40, color: '#F87171', h: 56 },
  { deg: 120, delay: 10, color: '#E0F2FE', h: 64 },
  { deg: 150, delay: 32, color: '#FBBF24', h: 52 },
  { deg: 180, delay: 18, color: '#34D399', h: 64 },
  { deg: 210, delay: 36, color: '#7DD3FC', h: 54 },
  { deg: 240, delay: 6, color: '#FDE047', h: 70 },
  { deg: 270, delay: 28, color: '#F87171', h: 54 },
  { deg: 300, delay: 15, color: '#E0F2FE', h: 62 },
  { deg: 330, delay: 38, color: '#34D399', h: 56 }
];

const TET_RAYS = [
  { deg: 0, delay: 0, color: '#FDE047', h: 70 },
  { deg: 30, delay: 25, color: '#FB7185', h: 56 },
  { deg: 60, delay: 12, color: '#FBBF24', h: 68 },
  { deg: 90, delay: 40, color: '#FDA4AF', h: 56 },
  { deg: 120, delay: 10, color: '#F59E0B', h: 66 },
  { deg: 150, delay: 32, color: '#F43F5E', h: 54 },
  { deg: 180, delay: 18, color: '#FDE047', h: 68 },
  { deg: 210, delay: 36, color: '#FDA4AF', h: 54 },
  { deg: 240, delay: 6, color: '#FBBF24', h: 72 },
  { deg: 270, delay: 28, color: '#FB7185', h: 56 },
  { deg: 300, delay: 15, color: '#FEF08A', h: 64 },
  { deg: 330, delay: 38, color: '#F43F5E', h: 58 }
];

/* Reusable Firework Burst SVG (pure vector radial starburst!) */
const FireworkShell: React.FC<{
  className: string;
  primary: string;
  secondary: string;
  delay: string;
  size: number;
}> = ({ className, primary, secondary, delay, size }) => {
  const spokes = Array.from({ length: 16 }, (_, i) => i * 22.5);
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 120 120"
        className="w-full h-full splash-firework-burst"
        style={{ animationDelay: delay }}
      >
        <circle
          cx="60"
          cy="60"
          r="20"
          fill={primary}
          opacity="0.35"
          className="splash-firework-core"
          style={{ transformOrigin: '60px 60px', animationDelay: delay }}
        />
        {spokes.map((deg, idx) => (
          <g key={deg} transform={`rotate(${deg} 60 60)`}>
            <line
              x1="60"
              y1="44"
              x2="60"
              y2={idx % 2 === 0 ? '14' : '22'}
              stroke={idx % 2 === 0 ? primary : secondary}
              strokeWidth={idx % 2 === 0 ? '2.4' : '1.7'}
              strokeLinecap="round"
            />
            <circle
              cx="60"
              cy={idx % 2 === 0 ? '10' : '19'}
              r={idx % 2 === 0 ? '2.4' : '1.7'}
              fill={idx % 2 === 0 ? '#FFFFFF' : primary}
            />
          </g>
        ))}
      </svg>
    </div>
  );
};

/* ============================================================================
   1. GRAND CHRISTMAS SPLASH SCREEN — AURORA BOREALIS, SANTA SLEIGH & SNOWFALL
   ============================================================================ */
export const ChristmasSplashScene: React.FC<SeasonalSplashSceneProps> = ({
  isWindup,
  isWarping,
  logoWrapRef,
  logoStageTransform,
  logoStageTransition,
  onSkip
}) => {
  const { pick } = useI18n();

  return (
    <div
      onClick={onSkip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer ${
        isWarping ? 'pointer-events-none' : ''
      }`}
    >
      {/* LAYER 1: ENCHANTED ARCTIC MIDNIGHT SKY */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 28%, #0E2B3E 0%, #071628 52%, #030916 100%)',
          opacity: isWarping ? 0 : 1,
          transition: 'opacity 0.58s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
        className="absolute inset-0"
      />

      {/* LAYER 2: ANIMATED NORTHERN LIGHTS (AURORA BOREALIS RIBBONS) */}
      <div
        aria-hidden="true"
        style={{
          opacity: isWarping ? 0 : 1,
          transition: 'opacity 0.45s ease'
        }}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="splash-aurora absolute -top-24 -left-24 w-[135vw] h-[58vh] blur-3xl"
          style={{
            background:
              'radial-gradient(ellipse 55% 45% at 28% 45%, rgba(16, 185, 129, 0.38), transparent 72%), radial-gradient(ellipse 50% 42% at 68% 35%, rgba(56, 189, 248, 0.34), transparent 70%), radial-gradient(ellipse 40% 35% at 50% 62%, rgba(251, 191, 36, 0.18), transparent 72%)'
          }}
        />

        {/* Twinkling Starfield */}
        {[
          { l: 8, t: 10, s: 2.5 },
          { l: 17, t: 18, s: 2 },
          { l: 26, t: 8, s: 3 },
          { l: 38, t: 14, s: 2 },
          { l: 62, t: 11, s: 2.8 },
          { l: 74, t: 16, s: 2 },
          { l: 86, t: 9, s: 3 },
          { l: 92, t: 22, s: 2.2 },
          { l: 14, t: 34, s: 2 },
          { l: 84, t: 36, s: 2.4 }
        ].map((st, idx) => (
          <span
            key={idx}
            className="seasonal-bulb-twinkle absolute rounded-full bg-white"
            style={{
              left: `${st.l}%`,
              top: `${st.t}%`,
              width: st.s,
              height: st.s,
              boxShadow: '0 0 8px rgba(255,255,255,0.9)',
              animationDelay: `${idx * 0.32}s`
            }}
          />
        ))}

        {/* Luminous Full Winter Moon (Upper Right) */}
        <div
          className="absolute top-10 right-10 sm:top-14 sm:right-20 w-16 h-16 sm:w-24 sm:h-24 rounded-full"
          style={{
            background:
              'radial-gradient(circle at 35% 35%, #FFFBEB 0%, #FEF3C7 55%, #FDE68A 100%)',
            boxShadow:
              '0 0 60px 14px rgba(254, 243, 199, 0.32), 0 0 120px 30px rgba(56, 189, 248, 0.16)'
          }}
        />

        {/* Santa's Sleigh & Reindeer Gliding Across the Night Sky with Golden Stardust! */}
        <svg
          viewBox="0 0 260 56"
          className="splash-sleigh absolute top-[14%] sm:top-[16%] left-0 w-44 sm:w-64 drop-shadow-[0_0_12px_rgba(253,224,71,0.55)]"
        >
          {/* Stardust trail */}
          <path
            d="M4 38 Q 48 34, 86 30"
            fill="none"
            stroke="url(#sleighTrailGrad)"
            strokeWidth="2.5"
            strokeDasharray="3 5"
            strokeLinecap="round"
          />
          <defs>
            <linearGradient id="sleighTrailGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#FDE047" stopOpacity="0" />
              <stop offset="100%" stopColor="#FEF08A" stopOpacity="0.95" />
            </linearGradient>
          </defs>
          <circle cx="28" cy="34" r="1.8" fill="#FEF08A" opacity="0.7" />
          <circle cx="52" cy="39" r="1.4" fill="#7DD3FC" opacity="0.8" />
          <circle cx="70" cy="27" r="2" fill="#FFFFFF" opacity="0.85" />
          {/* Sleigh */}
          <g fill="#FEF3C7" opacity="0.95">
            <path d="M88 30 L118 30 C123 30, 126 24, 128 20 L132 22 C129 29, 124 35, 116 35 L86 35 Z" />
            <path d="M92 28 C94 20, 102 18, 110 20 L120 28 Z" fill="#F87171" />
            <circle cx="104" cy="16" r="4.2" fill="#EF4444" />
            <circle cx="107" cy="13" r="1.8" fill="#FFFFFF" />
            {/* Reins */}
            <path d="M126 24 Q 158 26, 212 22" fill="none" stroke="#FDE047" strokeWidth="1" opacity="0.75" />
            {/* Reindeer 1 */}
            <path d="M158 24 C162 20, 170 20, 174 23 L178 17 L181 18 L178 25 L176 32 L173 32 L174 26 L164 27 L160 33 L157 32 Z" />
            {/* Reindeer 2 (Rudolph with glowing red nose!) */}
            <path d="M196 20 C200 16, 208 16, 212 19 L216 13 L219 14 L216 21 L214 28 L211 28 L212 22 L202 23 L198 29 L195 28 Z" />
            <circle cx="220" cy="14" r="2.2" fill="#EF4444" />
          </g>
        </svg>

        {/* Top-Left & Top-Right Lush Pine & Ornament Curtains */}
        <svg viewBox="0 0 260 150" className="hidden sm:block absolute top-0 left-0 w-56 md:w-72 opacity-90">
          <path d="M-10 0 Q 90 22, 230 10 C 175 38, 105 46, -10 66 Z" fill="#064E3B" />
          <path d="M-8 0 Q 70 36, 165 36 C 115 58, 60 66, -8 82 Z" fill="#047857" opacity="0.85" />
          <g className="splash-lantern-sway">
            <line x1="72" y1="26" x2="72" y2="74" stroke="#FDE047" strokeWidth="1.6" />
            <circle cx="72" cy="92" r="18" fill="#EF4444" />
            <path d="M56 90 Q 72 100, 88 90" fill="none" stroke="#FEF08A" strokeWidth="1.6" />
            <circle cx="66" cy="85" r="3.8" fill="#FFFFFF" opacity="0.45" />
          </g>
          <g className="splash-lantern-sway" style={{ animationDelay: '0.8s' }}>
            <line x1="154" y1="20" x2="154" y2="56" stroke="#FDE047" strokeWidth="1.4" />
            <circle cx="154" cy="70" r="13" fill="#FBBF24" />
            <circle cx="150" cy="65" r="2.8" fill="#FFFFFF" opacity="0.55" />
          </g>
        </svg>

        <svg viewBox="0 0 260 150" className="hidden sm:block absolute top-0 right-0 w-56 md:w-72 opacity-90">
          <path d="M270 0 Q 170 22, 30 10 C 85 38, 155 46, 270 66 Z" fill="#064E3B" />
          <path d="M268 0 Q 190 36, 95 36 C 145 58, 200 66, 268 82 Z" fill="#047857" opacity="0.85" />
          <g className="splash-lantern-sway" style={{ animationDelay: '0.4s' }}>
            <line x1="188" y1="26" x2="188" y2="72" stroke="#FDE047" strokeWidth="1.6" />
            <circle cx="188" cy="90" r="17" fill="#38BDF8" />
            <circle cx="182" cy="84" r="3.6" fill="#FFFFFF" opacity="0.5" />
          </g>
        </svg>

        {/* Enchanted Snowy Pine Forest Horizon along the Bottom Edge */}
        <svg
          viewBox="0 0 1440 200"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 w-full h-32 sm:h-44 opacity-95"
        >
          <defs>
            <linearGradient id="snowHillBack" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#163850" />
              <stop offset="100%" stopColor="#081726" />
            </linearGradient>
            <linearGradient id="snowHillFront" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#071321" stopOpacity="0.96" />
            </linearGradient>
          </defs>
          <path
            d="M0 135 Q 240 85, 520 128 T 1060 116 T 1440 132 L1440 200 L0 200 Z"
            fill="url(#snowHillBack)"
          />
          {/* Pine Trees Silhouette Cluster */}
          {[75, 130, 195, 290, 1130, 1210, 1280, 1355].map((x, i) => {
            const h = 48 + (i % 3) * 18;
            const yBase = 148 + (i % 2) * 10;
            return (
              <g key={x}>
                <polygon
                  points={`${x},${yBase - h} ${x - h * 0.36},${yBase} ${x + h * 0.36},${yBase}`}
                  fill="#062925"
                />
                <polygon
                  points={`${x},${yBase - h} ${x - h * 0.2},${yBase - h * 0.56} ${x + h * 0.2},${yBase - h * 0.56}`}
                  fill="#E0F2FE"
                  opacity="0.32"
                />
                <circle
                  cx={x}
                  cy={yBase - h - 2}
                  r="2.4"
                  fill="#FDE047"
                  className="seasonal-bulb-twinkle"
                  style={{ animationDelay: `${i * 0.35}s` }}
                />
              </g>
            );
          })}
          <path
            d="M0 164 Q 360 128, 720 156 T 1440 148 L1440 200 L0 200 Z"
            fill="url(#snowHillFront)"
          />
        </svg>

        {/* Falling Layered Snowflakes */}
        {SNOW_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="seasonal-snow-flake"
            style={
              {
                left: `${p.x}%`,
                width: `${p.s}px`,
                height: `${p.s}px`,
                backgroundColor: idx % 3 === 0 ? '#FFFFFF' : idx % 3 === 1 ? '#E0F2FE' : '#FEF3C7',
                opacity: p.o,
                boxShadow: `0 0 ${p.s * 2}px rgba(224,242,254,0.85)`,
                animationDuration: `${p.d}s`,
                animationDelay: `${p.delay}s`,
                '--seasonal-drift': `${idx % 2 === 0 ? 28 : -24}px`
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* WARP ZOOM SPEED RAYS & SNOW GLOW RING */}
      {isWarping && (
        <>
          <div
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(circle, transparent 30%, rgba(125, 211, 252, 0.52) 56%, transparent 74%)'
            }}
            className="warp-ring-rush pointer-events-none absolute w-48 h-48 rounded-full blur-xl"
          />
          <div
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(circle, transparent 34%, rgba(253, 224, 71, 0.36) 58%, transparent 76%)'
            }}
            className="warp-ring-rush-delay pointer-events-none absolute w-44 h-44 rounded-full blur-2xl"
          />
          {CHRISTMAS_RAYS.map((ray, i) => (
            <span
              key={i}
              aria-hidden="true"
              style={{
                width: '3.5px',
                height: `${ray.h}px`,
                background: `linear-gradient(180deg, ${ray.color}, transparent)`,
                ['--ray-deg' as string]: `${ray.deg}deg`,
                ['--ray-delay' as string]: `${ray.delay}ms`
              }}
              className="warp-speed-ray pointer-events-none absolute rounded-full"
            />
          ))}
        </>
      )}

      {/* LAYER 3: CENTERPIECE CHRISTMAS SQUIRCLE LOGO WITH ROTATING CRYSTAL SNOWFLAKE HALO */}
      <div
        ref={logoWrapRef}
        style={{
          transform: logoStageTransform,
          opacity: isWarping ? 0 : 1,
          filter: isWarping ? 'blur(12px)' : 'blur(0px)',
          transition: logoStageTransition,
          willChange: 'transform, opacity, filter'
        }}
        className="relative z-10 flex items-center justify-center"
      >
        {/* Spinning Crystal Snowflake Halo Behind Logo */}
        <svg
          viewBox="0 0 240 240"
          aria-hidden="true"
          className="splash-mandala-spin pointer-events-none absolute w-60 h-60 sm:w-72 sm:h-72 opacity-40"
        >
          <circle
            cx="120"
            cy="120"
            r="96"
            fill="none"
            stroke="#7DD3FC"
            strokeWidth="1.2"
            strokeDasharray="6 10"
          />
          <circle
            cx="120"
            cy="120"
            r="112"
            fill="none"
            stroke="#FDE047"
            strokeWidth="0.9"
            strokeDasharray="3 14"
            opacity="0.7"
          />
          {[0, 60, 120, 180, 240, 300].map((deg) => (
            <g key={deg} transform={`rotate(${deg} 120 120)`} stroke="#E0F2FE" strokeWidth="1.4" strokeLinecap="round" fill="none">
              <line x1="120" y1="14" x2="120" y2="44" />
              <path d="M113 24 L120 31 L127 24" />
            </g>
          ))}
        </svg>

        {/* Warm Emerald-Gold Radiant Glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute w-56 h-56 rounded-full blur-3xl opacity-75"
          style={{
            background:
              'radial-gradient(circle, rgba(56, 189, 248, 0.36) 0%, rgba(16, 185, 129, 0.24) 45%, transparent 74%)'
          }}
        />

        {/* Floating Mini Gift & Candy Cane Orbiting the Emblem */}
        <div className="splash-float-bob pointer-events-none absolute -left-14 sm:-left-20 top-4 opacity-95 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]">
          <svg width="36" height="36" viewBox="0 0 42 44">
            <rect x="8" y="17" width="26" height="21" rx="4" fill="#DC2626" />
            <rect x="6" y="13" width="30" height="7" rx="2.5" fill="#EF4444" />
            <rect x="18.5" y="13" width="5" height="25" fill="#FBBF24" />
            <rect x="8" y="24.5" width="26" height="4" fill="#FBBF24" />
            <ellipse cx="16.5" cy="10.5" rx="5.5" ry="3.6" transform="rotate(-24 16.5 10.5)" fill="#FDE047" />
            <ellipse cx="25.5" cy="10.5" rx="5.5" ry="3.6" transform="rotate(24 25.5 10.5)" fill="#FDE047" />
          </svg>
        </div>

        <div
          className="splash-float-bob pointer-events-none absolute -right-14 sm:-right-20 bottom-2 opacity-95 drop-shadow-[0_6px_14px_rgba(0,0,0,0.45)]"
          style={{ animationDelay: '1.1s' }}
        >
          <svg width="36" height="38" viewBox="0 0 44 46">
            <rect x="19" y="36" width="6" height="6" rx="1.5" fill="#92400E" />
            <path d="M22 10 L35 24 L29 24 L37 36 L7 36 L15 24 L9 24 Z" fill="#10B981" />
            <path d="M22 3 L24 8 L29.5 8 L25 11.2 L26.7 16.5 L22 13.3 L17.3 16.5 L19 11.2 L14.5 8 L20 8 Z" fill="#FDE047" />
            <circle cx="17" cy="24" r="2.2" fill="#EF4444" />
            <circle cx="26" cy="29" r="2.2" fill="#FBBF24" />
          </svg>
        </div>

        {/* Hero Christmas Squircle Icon + Plush 3D Santa Hat */}
        <div className="cartoon-squircle-drop relative w-32 h-32 sm:w-36 sm:h-36">
          <div
            style={{
              boxShadow:
                '0 30px 70px -12px rgba(56, 189, 248, 0.45), 0 0 0 1.5px rgba(224, 242, 254, 0.28), inset 0 2px 1px rgba(255, 255, 255, 0.3)'
            }}
            className="relative w-full h-full rounded-[34px] sm:rounded-[38px] overflow-hidden"
          >
            <svg viewBox="0 0 128 128" className="w-full h-full block">
              <defs>
                <linearGradient id="xmasBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#0E3A33" />
                  <stop offset="55%" stopColor="#092434" />
                  <stop offset="100%" stopColor="#061221" />
                </linearGradient>
                <linearGradient id="xmasLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#E0F2FE" />
                  <stop offset="50%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#10B981" />
                </linearGradient>
                <linearGradient id="xmasRight" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FCA5A5" />
                  <stop offset="50%" stopColor="#EF4444" />
                  <stop offset="100%" stopColor="#F59E0B" />
                </linearGradient>
                <linearGradient id="xmasPlay" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="100%" stopColor="#F59E0B" />
                </linearGradient>
              </defs>
              <rect width="128" height="128" fill="url(#xmasBg)" />
              <path d="M0 0 L74 0 C56 24 38 35 16 39 C7 41 0 49 0 62 Z" fill="#145A4E" opacity="0.55" />
              <g fill="#FFFFFF" opacity="0.65">
                <circle cx="22" cy="24" r="2.2" />
                <circle cx="104" cy="26" r="1.8" />
                <circle cx="42" cy="108" r="2" />
                <circle cx="18" cy="96" r="1.5" />
                <circle cx="88" cy="18" r="1.5" />
              </g>
              <g className="cartoon-bracket-left">
                <path d="M44 43 L22 64 L44 85" fill="none" stroke="url(#xmasLeft)" strokeWidth="12.5" strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <g className="cartoon-bracket-right">
                <path d="M84 43 L106 64 L84 85" fill="none" stroke="url(#xmasRight)" strokeWidth="12.5" strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <g className="cartoon-slash-whip">
                <path d="M71 36 L57 92" fill="none" stroke="#FFFFFF" strokeWidth="12" strokeLinecap="round" />
              </g>
              <g className="cartoon-play-pop">
                <path d="M90 77.5 C90 74.5 93.3 72.7 95.8 74.2 L113.5 84.8 C116 86.3 116 89.9 113.5 91.4 L95.8 102 C93.3 103.5 90 101.7 90 98.7 Z" fill="#071625" stroke="#071625" strokeWidth="9" strokeLinejoin="round" />
                <path d="M90 77.5 C90 74.5 93.3 72.7 95.8 74.2 L113.5 84.8 C116 86.3 116 89.9 113.5 91.4 L95.8 102 C93.3 103.5 90 101.7 90 98.7 Z" fill="url(#xmasPlay)" />
              </g>
            </svg>
            <div aria-hidden="true" className="cartoon-gloss-sweep pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-white/40 to-transparent" />
          </div>

          {/* Plush 3D Santa Hat Perched on Corner */}
          <svg
            viewBox="0 0 72 72"
            aria-hidden="true"
            className="pointer-events-none absolute -top-9 -right-7 w-20 h-20 sm:w-[88px] sm:h-[88px] rotate-[16deg] drop-shadow-[0_8px_16px_rgba(0,0,0,0.48)]"
          >
            <defs>
              <linearGradient id="grandSantaHat" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#FCA5A5" />
                <stop offset="35%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#991B1B" />
              </linearGradient>
            </defs>
            <path d="M10 49 C15 26 30 12 54 17 C59 18 62 22 60 27 C56 34 52 38 57 46 L10 49 Z" fill="url(#grandSantaHat)" />
            <rect x="6" y="43" width="52" height="12.5" rx="6.25" fill="#FFFFFF" />
            <circle cx="60" cy="26" r="7.5" fill="#FFFFFF" />
          </svg>
        </div>
      </div>

      {/* LAYER 4: GRAND CHRISTMAS TITLE & FESTIVE BADGE */}
      <div
        style={{
          transform: isWarping
            ? 'translate3d(0, 32px, 0) scale(1.65)'
            : isWindup
              ? 'translate3d(0, -4px, 0) scale(0.94)'
              : 'translate3d(0, 0, 0) scale(1)',
          opacity: isWarping ? 0 : 1,
          filter: isWarping ? 'blur(10px)' : 'blur(0px)',
          transition: isWarping
            ? 'transform 0.52s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.28s ease, filter 0.34s ease'
            : isWindup
              ? 'transform 0.15s ease'
              : 'none'
        }}
        className="relative z-10 mt-7 text-center px-6 flex flex-col items-center"
      >
        <div
          style={{
            backgroundColor: 'rgba(16, 185, 129, 0.16)',
            boxShadow: 'inset 0 0 0 1px rgba(125, 211, 252, 0.32)',
            color: '#E0F2FE'
          }}
          className="splash-badge-rise mb-2.5 h-6 px-3 rounded-full text-[10.5px] font-bold tracking-[0.12em] uppercase inline-flex items-center gap-1.5 backdrop-blur-md"
        >
          <span>🎄</span>
          <span>MERRY CHRISTMAS</span>
          <span>❄️</span>
        </div>

        <h1
          style={{
            backgroundImage: 'linear-gradient(90deg, #FFFFFF 0%, #BAE6FD 35%, #FEF08A 65%, #FFFFFF 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent'
          }}
          className="cartoon-title-bounce splash-gold-text text-[32px] sm:text-[38px] font-extrabold tracking-tight leading-tight drop-shadow-[0_4px_18px_rgba(56,189,248,0.3)]"
        >
          Code With You
        </h1>

        <p className="cartoon-sub-bounce text-[13px] sm:text-[14px] mt-1.5 font-medium text-sky-100/80">
          {pick('Giáng Sinh an lành · Chúc bạn mùa code thật ấm áp', 'Merry Christmas · Warm wishes for your coding journey')}
        </p>

        <span className="mt-6 text-[10.5px] font-medium text-sky-200/45 tracking-wide">
          {pick('Chạm bất kỳ để vào ngay', 'Tap anywhere to continue')}
        </span>
      </div>
    </div>
  );
};

/* ============================================================================
   2. GRAND TET SPLASH SCREEN — FIREWORKS, HOA DAO / HOA MAI & IMPERIAL LANTERNS
   ============================================================================ */
export const TetSplashScene: React.FC<SeasonalSplashSceneProps> = ({
  isWindup,
  isWarping,
  logoWrapRef,
  logoStageTransform,
  logoStageTransition,
  onSkip
}) => {
  const { pick } = useI18n();

  return (
    <div
      onClick={onSkip}
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden select-none cursor-pointer ${
        isWarping ? 'pointer-events-none' : ''
      }`}
    >
      {/* LAYER 1: IMPERIAL VELVET CRIMSON & GOLDEN HORIZON SKY */}
      <div
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 42%, #681126 0%, #380714 52%, #190309 100%)',
          opacity: isWarping ? 0 : 1,
          transition: 'opacity 0.58s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
        className="absolute inset-0"
      />

      {/* LAYER 2: FIREWORKS, BLOSSOM BRANCHES, SWAYING IMPERIAL LANTERNS & PETALS */}
      <div
        aria-hidden="true"
        style={{
          opacity: isWarping ? 0 : 1,
          transition: 'opacity 0.45s ease'
        }}
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Warm Festive Golden Dawn Glow */}
        <div
          className="splash-aurora absolute inset-x-0 -bottom-24 h-[52vh] blur-3xl"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 50% 85%, rgba(251, 191, 36, 0.34), transparent 72%), radial-gradient(ellipse 50% 45% at 20% 70%, rgba(244, 63, 94, 0.28), transparent 70%), radial-gradient(ellipse 50% 45% at 80% 70%, rgba(245, 158, 11, 0.28), transparent 70%)'
          }}
        />

        {/* 4 Staged Blooming Lunar New Year Fireworks! */}
        <FireworkShell
          className="top-[10%] left-[10%] sm:left-[16%]"
          primary="#FDE047"
          secondary="#FB7185"
          delay="0s"
          size={136}
        />
        <FireworkShell
          className="top-[12%] right-[10%] sm:right-[16%]"
          primary="#FDA4AF"
          secondary="#FBBF24"
          delay="0.45s"
          size={148}
        />
        <FireworkShell
          className="bottom-[20%] left-[6%] sm:left-[18%] hidden sm:block"
          primary="#34D399"
          secondary="#FDE047"
          delay="0.85s"
          size={112}
        />
        <FireworkShell
          className="bottom-[22%] right-[6%] sm:right-[18%] hidden sm:block"
          primary="#FBBF24"
          secondary="#F43F5E"
          delay="1.15s"
          size={120}
        />

        {/* Top-Left Grand Hoa Đào (Pink Peach Blossom) Branch + Swaying Imperial Lantern */}
        <svg viewBox="0 0 280 190" className="hidden sm:block absolute top-0 left-0 w-60 md:w-80 opacity-95 drop-shadow-[0_10px_22px_rgba(0,0,0,0.42)]">
          <path d="M-10 8 C 60 32, 138 42, 240 24" fill="none" stroke="#5C2012" strokeWidth="6" strokeLinecap="round" />
          <path d="M64 28 C 102 60, 146 78, 194 80" fill="none" stroke="#5C2012" strokeWidth="3.6" strokeLinecap="round" />
          <g className="splash-lantern-sway">
            <line x1="76" y1="32" x2="76" y2="62" stroke="#FBBF24" strokeWidth="2" />
            <rect x="65" y="60" width="22" height="5" rx="2.5" fill="#F59E0B" />
            <ellipse cx="76" cy="84" rx="21" ry="22" fill="#E11D48" />
            <ellipse cx="76" cy="84" rx="10" ry="21.5" fill="none" stroke="#FBBF24" strokeWidth="1.5" />
            <circle cx="69" cy="76" r="5" fill="#FDA4AF" opacity="0.35" />
            <rect x="65" y="104" width="22" height="4.5" rx="2" fill="#F59E0B" />
            <line x1="76" y1="108" x2="76" y2="142" stroke="#F43F5E" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="70" y1="110" x2="67" y2="134" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="82" y1="110" x2="85" y2="134" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
          </g>
          {[
            { x: 26, y: 22, s: 1.2 },
            { x: 128, y: 38, s: 1.3 },
            { x: 184, y: 30, s: 1.05 },
            { x: 228, y: 22, s: 0.9 },
            { x: 158, y: 76, s: 1.1 }
          ].map((b, i) => (
            <g key={i} transform={`translate(${b.x}, ${b.y}) scale(${b.s})`}>
              <g fill="#FDA4AF">
                <circle cx="0" cy="-7" r="5" />
                <circle cx="6.7" cy="-2.2" r="5" />
                <circle cx="4.1" cy="5.7" r="5" />
                <circle cx="-4.1" cy="5.7" r="5" />
                <circle cx="-6.7" cy="-2.2" r="5" />
              </g>
              <circle cx="0" cy="0" r="3" fill="#E11D48" />
              <circle cx="0" cy="0" r="1.3" fill="#FEF08A" />
            </g>
          ))}
        </svg>

        {/* Top-Right Grand Hoa Mai (Golden Apricot Blossom) Branch + Swaying Imperial Lantern */}
        <svg viewBox="0 0 280 190" className="hidden sm:block absolute top-0 right-0 w-60 md:w-80 opacity-95 drop-shadow-[0_10px_22px_rgba(0,0,0,0.42)]">
          <path d="M290 8 C 220 32, 142 42, 40 24" fill="none" stroke="#5C2012" strokeWidth="6" strokeLinecap="round" />
          <path d="M216 28 C 178 60, 134 78, 86 80" fill="none" stroke="#5C2012" strokeWidth="3.6" strokeLinecap="round" />
          <g className="splash-lantern-sway" style={{ animationDelay: '0.7s' }}>
            <line x1="204" y1="32" x2="204" y2="62" stroke="#FBBF24" strokeWidth="2" />
            <rect x="193" y="60" width="22" height="5" rx="2.5" fill="#F59E0B" />
            <ellipse cx="204" cy="84" rx="21" ry="22" fill="#E11D48" />
            <ellipse cx="204" cy="84" rx="10" ry="21.5" fill="none" stroke="#FBBF24" strokeWidth="1.5" />
            <circle cx="197" cy="76" r="5" fill="#FEF08A" opacity="0.32" />
            <rect x="193" y="104" width="22" height="4.5" rx="2" fill="#F59E0B" />
            <line x1="204" y1="108" x2="204" y2="142" stroke="#F43F5E" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="198" y1="110" x2="195" y2="134" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
            <line x1="210" y1="110" x2="213" y2="134" stroke="#FBBF24" strokeWidth="1.5" strokeLinecap="round" />
          </g>
          {[
            { x: 254, y: 22, s: 1.2 },
            { x: 152, y: 38, s: 1.3 },
            { x: 96, y: 30, s: 1.05 },
            { x: 52, y: 22, s: 0.9 },
            { x: 122, y: 76, s: 1.1 }
          ].map((b, i) => (
            <g key={i} transform={`translate(${b.x}, ${b.y}) scale(${b.s})`}>
              <g fill="#FBBF24">
                <circle cx="0" cy="-7" r="5" />
                <circle cx="6.7" cy="-2.2" r="5" />
                <circle cx="4.1" cy="5.7" r="5" />
                <circle cx="-4.1" cy="5.7" r="5" />
                <circle cx="-6.7" cy="-2.2" r="5" />
              </g>
              <circle cx="0" cy="0" r="2.8" fill="#F97316" />
              <circle cx="0" cy="0" r="1.3" fill="#FEF08A" />
            </g>
          ))}
        </svg>

        {/* Traditional Stylized Golden Clouds along the Bottom Horizon */}
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 w-full h-24 sm:h-32 opacity-80"
        >
          <defs>
            <linearGradient id="tetCloudGrad" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.26" />
              <stop offset="100%" stopColor="#4C0519" stopOpacity="0.92" />
            </linearGradient>
          </defs>
          <path
            d="M0 110 C 90 70, 190 70, 270 105 C 350 65, 470 65, 560 108 C 660 68, 790 68, 880 108 C 980 65, 1100 68, 1190 106 C 1280 72, 1370 74, 1440 102 L1440 160 L0 160 Z"
            fill="url(#tetCloudGrad)"
          />
          <path
            d="M0 112 C 90 72, 190 72, 270 107 C 350 67, 470 67, 560 110 C 660 70, 790 70, 880 110 C 980 67, 1100 70, 1190 108 C 1280 74, 1370 76, 1440 104"
            fill="none"
            stroke="#FDE047"
            strokeWidth="1.4"
            opacity="0.45"
          />
        </svg>

        {/* Drifting Golden Hoa Mai & Pink Hoa Đào Petals */}
        {SNOW_PARTICLES.map((p, idx) => (
          <span
            key={idx}
            className="seasonal-tet-petal"
            style={
              {
                left: `${p.x}%`,
                width: `${p.s + 4}px`,
                height: `${Math.round((p.s + 4) * 0.68)}px`,
                backgroundColor: idx % 3 === 0 ? '#FBBF24' : idx % 3 === 1 ? '#FDA4AF' : '#FB7185',
                opacity: p.o,
                boxShadow: `0 0 10px ${idx % 3 === 0 ? 'rgba(251,191,36,0.65)' : 'rgba(253,164,175,0.65)'}`,
                animationDuration: `${p.d + 1.2}s`,
                animationDelay: `${p.delay}s`,
                '--seasonal-drift': `${idx % 2 === 0 ? 32 : -28}px`
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* WARP ZOOM GOLDEN FIREWORK RAYS */}
      {isWarping && (
        <>
          <div
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(circle, transparent 28%, rgba(251, 191, 36, 0.56) 54%, transparent 74%)'
            }}
            className="warp-ring-rush pointer-events-none absolute w-52 h-52 rounded-full blur-xl"
          />
          <div
            aria-hidden="true"
            style={{
              background:
                'radial-gradient(circle, transparent 34%, rgba(244, 63, 94, 0.42) 58%, transparent 76%)'
            }}
            className="warp-ring-rush-delay pointer-events-none absolute w-44 h-44 rounded-full blur-2xl"
          />
          {TET_RAYS.map((ray, i) => (
            <span
              key={i}
              aria-hidden="true"
              style={{
                width: '3.5px',
                height: `${ray.h}px`,
                background: `linear-gradient(180deg, ${ray.color}, transparent)`,
                ['--ray-deg' as string]: `${ray.deg}deg`,
                ['--ray-delay' as string]: `${ray.delay}ms`
              }}
              className="warp-speed-ray pointer-events-none absolute rounded-full"
            />
          ))}
        </>
      )}

      {/* LAYER 3: CENTERPIECE IMPERIAL TET SQUIRCLE + ROTATING GOLDEN TRỐNG ĐỒNG SUNBURST HALO */}
      <div
        ref={logoWrapRef}
        style={{
          transform: logoStageTransform,
          opacity: isWarping ? 0 : 1,
          filter: isWarping ? 'blur(12px)' : 'blur(0px)',
          transition: logoStageTransition,
          willChange: 'transform, opacity, filter'
        }}
        className="relative z-10 flex items-center justify-center"
      >
        {/* Spinning Golden Sunburst Mandala Halo */}
        <svg
          viewBox="0 0 260 260"
          aria-hidden="true"
          className="splash-mandala-spin pointer-events-none absolute w-64 h-64 sm:w-80 sm:h-80 opacity-45"
        >
          <circle cx="130" cy="130" r="100" fill="none" stroke="#FBBF24" strokeWidth="1.5" strokeDasharray="8 6" />
          <circle cx="130" cy="130" r="118" fill="none" stroke="#FDA4AF" strokeWidth="1" strokeDasharray="4 10" />
          {Array.from({ length: 12 }, (_, i) => i * 30).map((deg) => (
            <polygon
              key={deg}
              points="130,14 134,36 126,36"
              fill={deg % 60 === 0 ? '#FDE047' : '#FB7185'}
              transform={`rotate(${deg} 130 130)`}
            />
          ))}
        </svg>

        {/* Radiant Crimson-Gold Aura */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute w-60 h-60 rounded-full blur-3xl opacity-80"
          style={{
            background:
              'radial-gradient(circle, rgba(251, 191, 36, 0.36) 0%, rgba(244, 63, 94, 0.32) 48%, transparent 74%)'
          }}
        />

        {/* Floating Lucky Red Envelope (Lì Xì) & Bánh Chưng Orbiting the Emblem */}
        <div className="splash-float-bob pointer-events-none absolute -left-14 sm:-left-20 top-3 opacity-95 drop-shadow-[0_8px_16px_rgba(225,29,72,0.5)]">
          <svg width="34" height="40" viewBox="0 0 38 44">
            <rect x="6" y="4" width="26" height="36" rx="5" fill="#DC2626" stroke="#FBBF24" strokeWidth="1.8" />
            <path d="M6 14 Q 19 22, 32 14" fill="none" stroke="#FBBF24" strokeWidth="1.5" />
            <circle cx="19" cy="22.5" r="6.2" fill="#FBBF24" />
            <rect x="16.6" y="20.1" width="4.8" height="4.8" rx="0.6" fill="#DC2626" />
          </svg>
        </div>

        <div
          className="splash-float-bob pointer-events-none absolute -right-14 sm:-right-20 bottom-2 opacity-95 drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]"
          style={{ animationDelay: '1.15s' }}
        >
          <svg width="36" height="36" viewBox="0 0 42 42">
            <rect x="6" y="6" width="30" height="30" rx="6" fill="#15803D" stroke="#4ADE80" strokeWidth="1.4" />
            <rect x="14.5" y="6" width="2.4" height="30" fill="#FDE047" />
            <rect x="25" y="6" width="2.4" height="30" fill="#FDE047" />
            <rect x="6" y="14.5" width="30" height="2.4" fill="#FBBF24" />
            <rect x="6" y="25" width="30" height="2.4" fill="#FBBF24" />
            <rect x="17.5" y="17.5" width="7" height="7" rx="1.2" transform="rotate(45 21 21)" fill="#EF4444" stroke="#FEF08A" strokeWidth="1" />
          </svg>
        </div>

        {/* Hero Imperial Tet Squircle + Blooming Hoa Mai & Hoa Đào Crest */}
        <div className="cartoon-squircle-drop relative w-32 h-32 sm:w-36 sm:h-36">
          <div
            style={{
              boxShadow:
                '0 30px 72px -12px rgba(244, 63, 94, 0.52), 0 0 0 1.5px rgba(251, 191, 36, 0.45), inset 0 2px 1px rgba(254, 240, 138, 0.35)'
            }}
            className="relative w-full h-full rounded-[34px] sm:rounded-[38px] overflow-hidden"
          >
            <svg viewBox="0 0 128 128" className="w-full h-full block">
              <defs>
                <linearGradient id="tetBg" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#6D1025" />
                  <stop offset="55%" stopColor="#420816" />
                  <stop offset="100%" stopColor="#1F030A" />
                </linearGradient>
                <linearGradient id="tetLeft" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="55%" stopColor="#FBBF24" />
                  <stop offset="100%" stopColor="#F59E0B" />
                </linearGradient>
                <linearGradient id="tetRight" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FBCFE8" />
                  <stop offset="50%" stopColor="#FB7185" />
                  <stop offset="100%" stopColor="#FBBF24" />
                </linearGradient>
                <linearGradient id="tetPlay" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#FEF08A" />
                  <stop offset="100%" stopColor="#F97316" />
                </linearGradient>
              </defs>
              <rect width="128" height="128" fill="url(#tetBg)" />
              <path d="M0 0 L74 0 C56 24 38 35 16 39 C7 41 0 49 0 62 Z" fill="#9F1239" opacity="0.52" />
              <g fill="#FDE047" opacity="0.65">
                <circle cx="22" cy="24" r="2.2" />
                <circle cx="104" cy="26" r="1.8" />
                <circle cx="42" cy="108" r="2" />
                <circle cx="18" cy="96" r="1.5" />
                <circle cx="88" cy="18" r="1.5" />
              </g>
              <g className="cartoon-bracket-left">
                <path d="M44 43 L22 64 L44 85" fill="none" stroke="url(#tetLeft)" strokeWidth="12.5" strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <g className="cartoon-bracket-right">
                <path d="M84 43 L106 64 L84 85" fill="none" stroke="url(#tetRight)" strokeWidth="12.5" strokeLinecap="round" strokeLinejoin="round" />
              </g>
              <g className="cartoon-slash-whip">
                <path d="M71 36 L57 92" fill="none" stroke="#FEF9C3" strokeWidth="12" strokeLinecap="round" />
              </g>
              <g className="cartoon-play-pop">
                <path d="M90 77.5 C90 74.5 93.3 72.7 95.8 74.2 L113.5 84.8 C116 86.3 116 89.9 113.5 91.4 L95.8 102 C93.3 103.5 90 101.7 90 98.7 Z" fill="#2A0510" stroke="#2A0510" strokeWidth="9" strokeLinejoin="round" />
                <path d="M90 77.5 C90 74.5 93.3 72.7 95.8 74.2 L113.5 84.8 C116 86.3 116 89.9 113.5 91.4 L95.8 102 C93.3 103.5 90 101.7 90 98.7 Z" fill="url(#tetPlay)" />
              </g>
            </svg>
            <div aria-hidden="true" className="cartoon-gloss-sweep pointer-events-none absolute inset-y-0 w-16 bg-gradient-to-r from-transparent via-amber-200/40 to-transparent" />
          </div>

          {/* Grand Blooming Hoa Mai + Hoa Đào Crest */}
          <svg
            viewBox="0 0 72 72"
            aria-hidden="true"
            className="pointer-events-none absolute -top-7 -right-6 w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)]"
          >
            <g transform="translate(42, 30)">
              <g fill="#FBBF24">
                <circle cx="0" cy="-12" r="8.2" />
                <circle cx="11.4" cy="-3.7" r="8.2" />
                <circle cx="7" cy="9.8" r="8.2" />
                <circle cx="-7" cy="9.8" r="8.2" />
                <circle cx="-11.4" cy="-3.7" r="8.2" />
              </g>
              <circle cx="0" cy="0" r="5.2" fill="#E11D48" />
              <circle cx="0" cy="0" r="2.2" fill="#FEF08A" />
            </g>
            <g transform="translate(18, 19)">
              <g fill="#FDA4AF">
                <circle cx="0" cy="-6.8" r="4.8" />
                <circle cx="6.5" cy="-2.1" r="4.8" />
                <circle cx="4" cy="5.5" r="4.8" />
                <circle cx="-4" cy="5.5" r="4.8" />
                <circle cx="-6.5" cy="-2.1" r="4.8" />
              </g>
              <circle cx="0" cy="0" r="3" fill="#FDE047" />
            </g>
          </svg>
        </div>
      </div>

      {/* LAYER 4: IMPERIAL GOLDEN TET TITLE & GREETING BADGE */}
      <div
        style={{
          transform: isWarping
            ? 'translate3d(0, 32px, 0) scale(1.65)'
            : isWindup
              ? 'translate3d(0, -4px, 0) scale(0.94)'
              : 'translate3d(0, 0, 0) scale(1)',
          opacity: isWarping ? 0 : 1,
          filter: isWarping ? 'blur(10px)' : 'blur(0px)',
          transition: isWarping
            ? 'transform 0.52s cubic-bezier(0.16, 1, 0.3, 1), opacity 0.28s ease, filter 0.34s ease'
            : isWindup
              ? 'transform 0.15s ease'
              : 'none'
        }}
        className="relative z-10 mt-7 text-center px-6 flex flex-col items-center"
      >
        <div
          style={{
            backgroundColor: 'rgba(225, 29, 72, 0.26)',
            boxShadow: 'inset 0 0 0 1px rgba(251, 191, 36, 0.52)',
            color: '#FEF08A'
          }}
          className="splash-badge-rise mb-2.5 h-6 px-3.5 rounded-full text-[10.5px] font-bold tracking-[0.12em] uppercase inline-flex items-center gap-1.5 backdrop-blur-md"
        >
          <span>🧧</span>
          <span>{pick('CHÚC MỪNG NĂM MỚI', 'HAPPY LUNAR NEW YEAR')}</span>
          <span>🌸</span>
        </div>

        <h1
          style={{
            backgroundImage: 'linear-gradient(90deg, #FEF08A 0%, #FBBF24 30%, #FFFFFF 50%, #F59E0B 72%, #FEF08A 100%)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent'
          }}
          className="cartoon-title-bounce splash-gold-text text-[32px] sm:text-[38px] font-extrabold tracking-tight leading-tight drop-shadow-[0_4px_20px_rgba(251,191,36,0.38)]"
        >
          Code With You
        </h1>

        <p className="cartoon-sub-bounce text-[13px] sm:text-[14px] mt-1.5 font-medium text-amber-100/85">
          {pick('Xuân An Khang · Code mượt mà, 0 bug cả năm mới!', 'Prosperous New Year · Smooth builds & zero bugs all year!')}
        </p>

        <span className="mt-6 text-[10.5px] font-medium text-amber-200/45 tracking-wide">
          {pick('Chạm bất kỳ để vào ngay', 'Tap anywhere to continue')}
        </span>
      </div>
    </div>
  );
};
