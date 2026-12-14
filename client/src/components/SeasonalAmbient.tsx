import React from 'react';
import type { ActiveSeason } from '../utils/visualPrefs';

interface ParticleSpec {
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  opacity: number;
  variant: 0 | 1 | 2;
}

// 20 GPU-composited festive particles (smooth 60fps, auto-disabled in Performance Mode)
const PARTICLES: ParticleSpec[] = [
  { left: 4, size: 7, duration: 15, delay: -3, drift: 26, opacity: 0.78, variant: 0 },
  { left: 10, size: 11, duration: 19, delay: -11, drift: -24, opacity: 0.72, variant: 1 },
  { left: 16, size: 6, duration: 14, delay: -6, drift: 20, opacity: 0.65, variant: 2 },
  { left: 22, size: 10, duration: 18, delay: -14, drift: 30, opacity: 0.76, variant: 0 },
  { left: 28, size: 7, duration: 16, delay: -2, drift: -20, opacity: 0.62, variant: 1 },
  { left: 34, size: 12, duration: 21, delay: -9, drift: 26, opacity: 0.74, variant: 2 },
  { left: 40, size: 6, duration: 13, delay: -5, drift: -26, opacity: 0.65, variant: 0 },
  { left: 46, size: 9, duration: 17, delay: -13, drift: 22, opacity: 0.78, variant: 1 },
  { left: 52, size: 11, duration: 20, delay: -7, drift: -22, opacity: 0.7, variant: 2 },
  { left: 58, size: 7, duration: 15, delay: -1, drift: 28, opacity: 0.72, variant: 0 },
  { left: 64, size: 10, duration: 18, delay: -10, drift: -24, opacity: 0.75, variant: 1 },
  { left: 70, size: 6, duration: 14, delay: -4, drift: 18, opacity: 0.64, variant: 2 },
  { left: 76, size: 11, duration: 19, delay: -15, drift: -24, opacity: 0.76, variant: 0 },
  { left: 82, size: 7, duration: 16, delay: -8, drift: 22, opacity: 0.68, variant: 1 },
  { left: 88, size: 10, duration: 22, delay: -17, drift: -18, opacity: 0.7, variant: 2 },
  { left: 94, size: 8, duration: 17, delay: -12, drift: 22, opacity: 0.72, variant: 0 },
  { left: 14, size: 9, duration: 23, delay: -19, drift: 18, opacity: 0.58, variant: 2 },
  { left: 49, size: 8, duration: 21, delay: -16, drift: -20, opacity: 0.6, variant: 0 },
  { left: 73, size: 9, duration: 20, delay: -4, drift: 24, opacity: 0.62, variant: 1 },
  { left: 91, size: 7, duration: 15, delay: -10, drift: -18, opacity: 0.66, variant: 2 }
];

interface SeasonalAmbientProps {
  season: ActiveSeason;
  disabled?: boolean;
}

/**
 * Rich HomeScreen Festive Ambiance:
 * - Noel: drifting crystal snowflakes + glowing winter pine garlands & ornaments in the upper corners.
 * - Tet: drifting peach/apricot petals + blooming hoa dao / hoa mai branches & glowing crimson lanterns.
 */
export const SeasonalAmbient: React.FC<SeasonalAmbientProps> = React.memo(({ season, disabled }) => {
  if (season === 'none' || disabled) return null;

  const isChristmas = season === 'christmas';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[1] overflow-hidden select-none"
    >
      {/* Rich Festive Top Ambient Glow */}
      <div
        className="absolute inset-x-0 top-0 h-72 opacity-80"
        style={{
          background: isChristmas
            ? 'radial-gradient(720px ellipse at 15% 0%, rgba(16, 185, 129, 0.16), transparent 62%), radial-gradient(640px ellipse at 50% 0%, rgba(56, 189, 248, 0.14), transparent 60%), radial-gradient(640px ellipse at 85% 0%, rgba(239, 68, 68, 0.14), transparent 62%)'
            : 'radial-gradient(720px ellipse at 14% 0%, rgba(244, 63, 94, 0.18), transparent 62%), radial-gradient(640px ellipse at 50% 0%, rgba(251, 191, 36, 0.14), transparent 60%), radial-gradient(640px ellipse at 86% 0%, rgba(244, 63, 94, 0.16), transparent 62%)'
        }}
      />

      {/* Corner Festive Illustration Accents (Desktop / Tablet breathing space) */}
      {isChristmas ? (
        <>
          {/* Top-Left Pine Bough + Golden Bell & Red Ornament */}
          <svg
            viewBox="0 0 220 150"
            className="hidden sm:block absolute top-0 left-0 w-44 md:w-56 opacity-90 drop-shadow-[0_8px_18px_rgba(0,0,0,0.32)]"
          >
            <defs>
              <radialGradient id="homeBaubleRed" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#FCA5A5" />
                <stop offset="45%" stopColor="#EF4444" />
                <stop offset="100%" stopColor="#991B1B" />
              </radialGradient>
              <radialGradient id="homeBaubleGold" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#FEF08A" />
                <stop offset="50%" stopColor="#F59E0B" />
                <stop offset="100%" stopColor="#B45309" />
              </radialGradient>
            </defs>
            {/* Pine needles */}
            <path d="M-8 0 Q 70 18, 178 14 C 145 34, 92 42, 0 58 Z" fill="#065F46" opacity="0.88" />
            <path d="M-6 0 Q 56 32, 132 34 C 95 52, 52 58, -4 72 Z" fill="#10B981" opacity="0.72" />
            <path d="M-4 0 Q 94 12, 206 2 C 170 20, 118 26, 20 34 Z" fill="#047857" opacity="0.82" />
            {/* Hanging Red Ornament */}
            <line x1="58" y1="24" x2="58" y2="66" stroke="#FDE047" strokeWidth="1.6" />
            <rect x="52" y="64" width="12" height="5" rx="2" fill="#FBBF24" />
            <circle cx="58" cy="84" r="17" fill="url(#homeBaubleRed)" />
            <path d="M44 82 Q 58 92, 72 82" fill="none" stroke="#FEF08A" strokeWidth="1.6" opacity="0.75" />
            <circle cx="52" cy="77" r="3.5" fill="#FFFFFF" opacity="0.45" />
            {/* Hanging Gold Ornament */}
            <line x1="126" y1="20" x2="126" y2="50" stroke="#FDE047" strokeWidth="1.4" />
            <rect x="121.5" y="48" width="9" height="4" rx="1.5" fill="#FDE047" />
            <circle cx="126" cy="64" r="13" fill="url(#homeBaubleGold)" />
            <circle cx="121" cy="59" r="2.8" fill="#FFFFFF" opacity="0.5" />
            {/* Warm fairy glow dots on branch */}
            <circle cx="24" cy="28" r="3" fill="#FEF08A" className="seasonal-bulb-twinkle" />
            <circle cx="94" cy="26" r="2.8" fill="#7DD3FC" className="seasonal-bulb-twinkle" style={{ animationDelay: '0.9s' }} />
            <circle cx="164" cy="14" r="2.6" fill="#FCA5A5" className="seasonal-bulb-twinkle" style={{ animationDelay: '1.6s' }} />
          </svg>

          {/* Top-Right Pine Bough + Star & Candy Cane */}
          <svg
            viewBox="0 0 220 150"
            className="hidden sm:block absolute top-0 right-0 w-44 md:w-56 opacity-90 drop-shadow-[0_8px_18px_rgba(0,0,0,0.32)]"
          >
            <path d="M228 0 Q 150 18, 42 14 C 75 34, 128 42, 220 58 Z" fill="#065F46" opacity="0.88" />
            <path d="M226 0 Q 164 32, 88 34 C 125 52, 168 58, 224 72 Z" fill="#10B981" opacity="0.72" />
            {/* Glowing Hanging Star */}
            <line x1="158" y1="24" x2="158" y2="62" stroke="#FDE047" strokeWidth="1.5" />
            <path
              d="M158 56 L163 69 L177 69 L166 77 L170 90 L158 82 L146 90 L150 77 L139 69 L153 69 Z"
              fill="#FBBF24"
              stroke="#FEF08A"
              strokeWidth="1.2"
            />
            {/* Hanging Cyan Ornament */}
            <line x1="94" y1="18" x2="94" y2="48" stroke="#E0F2FE" strokeWidth="1.3" />
            <circle cx="94" cy="60" r="12" fill="#38BDF8" />
            <circle cx="90" cy="56" r="2.6" fill="#FFFFFF" opacity="0.55" />
            <circle cx="192" cy="30" r="3" fill="#FEF08A" className="seasonal-bulb-twinkle" style={{ animationDelay: '0.6s' }} />
            <circle cx="126" cy="24" r="2.8" fill="#F87171" className="seasonal-bulb-twinkle" style={{ animationDelay: '1.3s' }} />
          </svg>
        </>
      ) : (
        <>
          {/* Top-Left Blooming Hoa Đào (Peach Blossom) Branch + Red Lantern */}
          <svg
            viewBox="0 0 240 160"
            className="hidden sm:block absolute top-0 left-0 w-48 md:w-60 opacity-95 drop-shadow-[0_8px_18px_rgba(0,0,0,0.3)]"
          >
            {/* Dark wood branch */}
            <path
              d="M-10 8 C 46 28, 108 38, 194 24"
              fill="none"
              stroke="#78350F"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M52 24 C 82 50, 114 66, 152 68"
              fill="none"
              stroke="#78350F"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {/* Hanging Imperial Red Lantern */}
            <g className="seasonal-bulb-twinkle">
              <line x1="62" y1="28" x2="62" y2="54" stroke="#FBBF24" strokeWidth="1.8" />
              <rect x="53" y="52" width="18" height="4.5" rx="2" fill="#F59E0B" />
              <ellipse cx="62" cy="72" rx="17" ry="18" fill="#E11D48" />
              <ellipse cx="62" cy="72" rx="8.5" ry="17.5" fill="none" stroke="#FBBF24" strokeWidth="1.3" opacity="0.82" />
              <circle cx="56" cy="65" r="4" fill="#FDA4AF" opacity="0.35" />
              <rect x="53" y="88" width="18" height="4" rx="2" fill="#F59E0B" />
              <line x1="62" y1="92" x2="62" y2="118" stroke="#F43F5E" strokeWidth="2.4" strokeLinecap="round" />
              <line x1="57" y1="94" x2="55" y2="112" stroke="#FBBF24" strokeWidth="1.3" strokeLinecap="round" />
              <line x1="67" y1="94" x2="69" y2="112" stroke="#FBBF24" strokeWidth="1.3" strokeLinecap="round" />
            </g>
            {/* Pink Peach Blossoms (Hoa Đào) */}
            {[
              { x: 24, y: 20, s: 1.05 },
              { x: 106, y: 34, s: 1.15 },
              { x: 152, y: 28, s: 0.9 },
              { x: 186, y: 22, s: 0.8 },
              { x: 126, y: 64, s: 0.95 }
            ].map((b, i) => (
              <g key={i} transform={`translate(${b.x}, ${b.y}) scale(${b.s})`}>
                <g fill="#FDA4AF">
                  <circle cx="0" cy="-7" r="5" />
                  <circle cx="6.7" cy="-2.2" r="5" />
                  <circle cx="4.1" cy="5.7" r="5" />
                  <circle cx="-4.1" cy="5.7" r="5" />
                  <circle cx="-6.7" cy="-2.2" r="5" />
                </g>
                <circle cx="0" cy="0" r="3" fill="#F43F5E" />
                <circle cx="0" cy="0" r="1.4" fill="#FEF08A" />
              </g>
            ))}
          </svg>

          {/* Top-Right Blooming Hoa Mai (Golden Apricot Blossom) Branch + Red Lucky Envelope */}
          <svg
            viewBox="0 0 240 160"
            className="hidden sm:block absolute top-0 right-0 w-48 md:w-60 opacity-95 drop-shadow-[0_8px_18px_rgba(0,0,0,0.3)]"
          >
            <path
              d="M250 10 C 194 30, 134 38, 46 22"
              fill="none"
              stroke="#78350F"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M188 26 C 160 52, 126 66, 92 70"
              fill="none"
              stroke="#78350F"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {/* Hanging Lucky Red Envelope (Bao Lì Xì) */}
            <g transform="translate(174, 48) rotate(-8)">
              <line x1="12" y1="-22" x2="12" y2="2" stroke="#FBBF24" strokeWidth="1.6" />
              <rect x="0" y="0" width="24" height="34" rx="4" fill="#DC2626" stroke="#FBBF24" strokeWidth="1.4" />
              <path d="M0 9 Q 12 16, 24 9" fill="none" stroke="#FBBF24" strokeWidth="1.3" />
              <circle cx="12" cy="17" r="4.8" fill="#FBBF24" />
              <rect x="10.2" y="15.2" width="3.6" height="3.6" fill="#DC2626" />
            </g>
            {/* Golden Hoa Mai Blossoms */}
            {[
              { x: 214, y: 22, s: 1.05 },
              { x: 138, y: 34, s: 1.15 },
              { x: 90, y: 28, s: 0.9 },
              { x: 54, y: 22, s: 0.8 },
              { x: 112, y: 66, s: 0.95 }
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
        </>
      )}

      {/* Drifting Snowflakes / Blossoms */}
      {PARTICLES.map((p, idx) => {
        const tetColors = ['#FDA4AF', '#FBBF24', '#FB7185'] as const;
        const snowColors = ['#FFFFFF', '#E0F2FE', '#FEF3C7'] as const;
        const color = isChristmas ? snowColors[p.variant] : tetColors[p.variant];

        return (
          <span
            key={idx}
            className={isChristmas ? 'seasonal-snow-flake' : 'seasonal-tet-petal'}
            style={
              {
                left: `${p.left}%`,
                width: isChristmas ? `${p.size}px` : `${p.size + 4}px`,
                height: isChristmas ? `${p.size}px` : `${Math.round((p.size + 4) * 0.68)}px`,
                backgroundColor: color,
                opacity: p.opacity,
                boxShadow: isChristmas
                  ? `0 0 ${Math.round(p.size * 1.6)}px ${color}`
                  : `0 0 8px ${color}66`,
                animationDuration: `${p.duration}s`,
                animationDelay: `${p.delay}s`,
                '--seasonal-drift': `${p.drift}px`
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>
  );
});

/**
 * Cute glossy festive charm perched on the corner of the Code With You app logo.
 */
export const SeasonalLogoCharm: React.FC<{ season: ActiveSeason }> = React.memo(({ season }) => {
  if (season === 'none') return null;

  if (season === 'christmas') {
    return (
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="pointer-events-none absolute -top-2.5 -right-2 rotate-[14deg] drop-shadow-[0_2px_4px_rgba(0,0,0,0.4)]"
      >
        <path
          d="M3.5 17C5 10 10 5 18 6.5C19.3 6.8 20.2 8 19.8 9.3C19 11.4 18 13.2 19.3 15.8L3.5 17Z"
          fill="#EF4444"
        />
        <rect x="2" y="15" width="17.5" height="4" rx="2" fill="#FFFFFF" />
        <circle cx="20.2" cy="9" r="2.6" fill="#FFFFFF" />
      </svg>
    );
  }

  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="pointer-events-none absolute -top-2 -right-2 drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
    >
      <g fill="#FBBF24">
        <circle cx="12" cy="5.2" r="3.8" />
        <circle cx="18.5" cy="10" r="3.8" />
        <circle cx="16" cy="17.5" r="3.8" />
        <circle cx="8" cy="17.5" r="3.8" />
        <circle cx="5.5" cy="10" r="3.8" />
      </g>
      <circle cx="12" cy="12" r="2.8" fill="#F43F5E" />
      <circle cx="12" cy="12" r="1.2" fill="#FEF08A" />
    </svg>
  );
});

/**
 * Rotating lush glossy sticker set for HomeScreen project cards (4 distinct stickers per holiday!).
 */
const ChristmasCardSticker: React.FC<{ variant: number }> = ({ variant }) => {
  const kind = variant % 4;
  if (kind === 0) {
    // Glossy Mini Christmas Tree with Golden Star & Ornaments
    return (
      <svg
        width="38"
        height="40"
        viewBox="0 0 44 46"
        aria-hidden="true"
        className="pointer-events-none absolute top-1 right-1.5 z-20 drop-shadow-[0_4px_8px_rgba(0,0,0,0.42)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-3"
      >
        <rect x="19" y="36" width="6" height="6" rx="1.5" fill="#92400E" />
        <path d="M22 10 L35 24 L29 24 L37 36 L7 36 L15 24 L9 24 Z" fill="#059669" />
        <path d="M22 10 L31 20 L26 20 L33 30 L11 30 L18 20 L13 20 Z" fill="#10B981" />
        {/* Golden Star */}
        <path
          d="M22 3 L24 8 L29.5 8 L25 11.2 L26.7 16.5 L22 13.3 L17.3 16.5 L19 11.2 L14.5 8 L20 8 Z"
          fill="#FDE047"
          stroke="#F59E0B"
          strokeWidth="0.8"
        />
        {/* Baubles */}
        <circle cx="17" cy="23" r="2.3" fill="#EF4444" />
        <circle cx="26.5" cy="27" r="2.3" fill="#FBBF24" />
        <circle cx="15" cy="32.5" r="2.2" fill="#38BDF8" />
        <circle cx="28" cy="33" r="2.1" fill="#F472B6" />
        <circle cx="22" cy="19.5" r="1.8" fill="#FFFFFF" opacity="0.85" />
      </svg>
    );
  }
  if (kind === 1) {
    // Adorable Cute Snowman with Red Scarf & Beanie
    return (
      <svg
        width="36"
        height="40"
        viewBox="0 0 42 46"
        aria-hidden="true"
        className="pointer-events-none absolute top-1 right-1.5 z-20 drop-shadow-[0_4px_8px_rgba(0,0,0,0.42)] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3"
      >
        {/* Body */}
        <circle cx="21" cy="33" r="10.5" fill="#F8FAFC" />
        <circle cx="21" cy="19.5" r="7.8" fill="#FFFFFF" />
        {/* Red Scarf */}
        <rect x="13.5" y="24.5" width="15" height="3.8" rx="1.9" fill="#EF4444" />
        <path d="M24 27 L27.5 34.5 L23.5 35.5 L21.5 28 Z" fill="#DC2626" />
        {/* Eyes & Carrot Nose */}
        <circle cx="18.2" cy="18.2" r="1.2" fill="#0F172A" />
        <circle cx="23.8" cy="18.2" r="1.2" fill="#0F172A" />
        <path d="M21 19.6 L26.2 21.2 L21 22.1 Z" fill="#F97316" />
        {/* Buttons */}
        <circle cx="21" cy="31.5" r="1.1" fill="#334155" />
        <circle cx="21" cy="35.5" r="1.1" fill="#334155" />
        {/* Santa Beanie */}
        <path d="M13 14.5 C15 7.5, 25 6, 29.5 13.5 Z" fill="#EF4444" />
        <rect x="12" y="13" width="18" height="3.2" rx="1.6" fill="#FFFFFF" />
        <circle cx="28" cy="9" r="2.4" fill="#FFFFFF" />
      </svg>
    );
  }
  if (kind === 2) {
    // Festive Gift Box with Shiny Gold Ribbon
    return (
      <svg
        width="36"
        height="38"
        viewBox="0 0 42 44"
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 right-2 z-20 drop-shadow-[0_4px_8px_rgba(0,0,0,0.42)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
      >
        <rect x="8" y="17" width="26" height="21" rx="4" fill="#DC2626" />
        <rect x="6" y="13" width="30" height="7" rx="2.5" fill="#EF4444" />
        {/* Gold Ribbon */}
        <rect x="18.5" y="13" width="5" height="25" fill="#FBBF24" />
        <rect x="8" y="24.5" width="26" height="4" fill="#FBBF24" />
        {/* Bow Loops */}
        <ellipse cx="16.5" cy="10.5" rx="5.5" ry="3.6" transform="rotate(-24 16.5 10.5)" fill="#FDE047" stroke="#F59E0B" strokeWidth="1" />
        <ellipse cx="25.5" cy="10.5" rx="5.5" ry="3.6" transform="rotate(24 25.5 10.5)" fill="#FDE047" stroke="#F59E0B" strokeWidth="1" />
        <circle cx="21" cy="12" r="2.8" fill="#F59E0B" />
      </svg>
    );
  }
  // Golden Christmas Bells + Red Bow & Holly
  return (
    <svg
      width="38"
      height="38"
      viewBox="0 0 44 44"
      aria-hidden="true"
      className="pointer-events-none absolute top-1 right-1.5 z-20 drop-shadow-[0_4px_8px_rgba(0,0,0,0.42)] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6"
    >
      {/* Holly Leaves */}
      <path d="M22 11 C14 5, 7 7, 5 13 C11 13, 14 16, 19 15 Z" fill="#10B981" />
      <path d="M22 11 C30 5, 37 7, 39 13 C33 13, 30 16, 25 15 Z" fill="#059669" />
      {/* Left Golden Bell */}
      <g transform="rotate(-18 16 22)">
        <path d="M16 14 C10 15, 9 24, 7 29 L25 29 C23 24, 22 15, 16 14 Z" fill="#FBBF24" />
        <circle cx="16" cy="30.5" r="2.6" fill="#D97706" />
      </g>
      {/* Right Golden Bell */}
      <g transform="rotate(18 28 22)">
        <path d="M28 14 C22 15, 21 24, 19 29 L37 29 C35 24, 34 15, 28 14 Z" fill="#FDE047" />
        <circle cx="28" cy="30.5" r="2.6" fill="#D97706" />
      </g>
      {/* Red Bow Center */}
      <circle cx="22" cy="14" r="3.4" fill="#EF4444" />
      <circle cx="18.2" cy="15.5" r="2.2" fill="#DC2626" />
      <circle cx="25.8" cy="15.5" r="2.2" fill="#DC2626" />
    </svg>
  );
};

const TetCardSticker: React.FC<{ variant: number }> = ({ variant }) => {
  const kind = variant % 4;
  if (kind === 0) {
    // Lucky Red Envelope (Bao Lì Xì) with Golden Coin Emblem
    return (
      <svg
        width="34"
        height="40"
        viewBox="0 0 38 44"
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 right-2 z-20 drop-shadow-[0_4px_8px_rgba(225,29,72,0.45)] transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
      >
        <g transform="rotate(6 19 22)">
          <rect x="6" y="4" width="26" height="36" rx="5" fill="#DC2626" stroke="#FBBF24" strokeWidth="1.6" />
          <path d="M6 14 Q 19 22, 32 14" fill="none" stroke="#FBBF24" strokeWidth="1.5" />
          <circle cx="19" cy="22.5" r="6.2" fill="#FBBF24" />
          <rect x="16.6" y="20.1" width="4.8" height="4.8" rx="0.6" fill="#DC2626" />
          <circle cx="11" cy="33" r="1.4" fill="#FEF08A" opacity="0.85" />
          <circle cx="27" cy="33" r="1.4" fill="#FEF08A" opacity="0.85" />
        </g>
      </svg>
    );
  }
  if (kind === 1) {
    // Cute Traditional Vietnamese Bánh Chưng with Golden Bamboo Strips
    return (
      <svg
        width="36"
        height="36"
        viewBox="0 0 42 42"
        aria-hidden="true"
        className="pointer-events-none absolute top-1.5 right-2 z-20 drop-shadow-[0_4px_8px_rgba(0,0,0,0.42)] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6"
      >
        <g transform="rotate(-6 21 21)">
          <rect x="6" y="6" width="30" height="30" rx="6" fill="#15803D" stroke="#4ADE80" strokeWidth="1.2" />
          <path d="M6 12 L12 6 L36 30 L30 36 Z" fill="#16A34A" opacity="0.55" />
          {/* Lạt buộc bánh chưng */}
          <rect x="14.5" y="6" width="2.4" height="30" fill="#FDE047" />
          <rect x="25" y="6" width="2.4" height="30" fill="#FDE047" />
          <rect x="6" y="14.5" width="30" height="2.4" fill="#FBBF24" />
          <rect x="6" y="25" width="30" height="2.4" fill="#FBBF24" />
          {/* Cute red diamond Tet seal in center */}
          <rect x="17.5" y="17.5" width="7" height="7" rx="1.2" transform="rotate(45 21 21)" fill="#EF4444" stroke="#FEF08A" strokeWidth="0.9" />
        </g>
      </svg>
    );
  }
  if (kind === 2) {
    // Imperial Red & Gold Hanging Tet Lantern
    return (
      <svg
        width="32"
        height="42"
        viewBox="0 0 34 46"
        aria-hidden="true"
        className="pointer-events-none absolute top-0 right-2 z-20 origin-top drop-shadow-[0_4px_10px_rgba(244,63,94,0.45)] transition-transform duration-300 group-hover:rotate-[8deg] group-hover:scale-105"
      >
        <line x1="17" y1="0" x2="17" y2="8" stroke="#FBBF24" strokeWidth="1.8" />
        <rect x="12" y="7" width="10" height="3" rx="1.2" fill="#F59E0B" />
        <ellipse cx="17" cy="19" rx="10" ry="10.2" fill="#E11D48" />
        <ellipse cx="17" cy="19" rx="5" ry="10" fill="none" stroke="#FBBF24" strokeWidth="1.1" opacity="0.85" />
        <ellipse cx="13.5" cy="16" rx="2.3" ry="4" fill="#FDA4AF" opacity="0.38" />
        <rect x="12" y="28.5" width="10" height="2.8" rx="1.2" fill="#F59E0B" />
        <line x1="17" y1="31.3" x2="17" y2="43" stroke="#F43F5E" strokeWidth="2" strokeLinecap="round" />
        <line x1="14.2" y1="32.5" x2="13" y2="40.5" stroke="#FBBF24" strokeWidth="1.2" strokeLinecap="round" />
        <line x1="19.8" y1="32.5" x2="21" y2="40.5" stroke="#FBBF24" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    );
  }
  // Golden Hoa Mai + Pink Hoa Đào Bouquet Sticker
  return (
    <svg
      width="40"
      height="38"
      viewBox="0 0 46 44"
      aria-hidden="true"
      className="pointer-events-none absolute top-1 right-1.5 z-20 drop-shadow-[0_4px_8px_rgba(0,0,0,0.38)] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6"
    >
      {/* Hoa Mai Vàng */}
      <g transform="translate(27, 18)">
        <g fill="#FBBF24">
          <circle cx="0" cy="-7.5" r="5.4" />
          <circle cx="7.1" cy="-2.3" r="5.4" />
          <circle cx="4.4" cy="6.1" r="5.4" />
          <circle cx="-4.4" cy="6.1" r="5.4" />
          <circle cx="-7.1" cy="-2.3" r="5.4" />
        </g>
        <circle cx="0" cy="0" r="3.4" fill="#F43F5E" />
        <circle cx="0" cy="0" r="1.5" fill="#FEF08A" />
      </g>
      {/* Hoa Đào Hồng */}
      <g transform="translate(13, 28)">
        <g fill="#FDA4AF">
          <circle cx="0" cy="-5.2" r="3.8" />
          <circle cx="5" cy="-1.6" r="3.8" />
          <circle cx="3.1" cy="4.2" r="3.8" />
          <circle cx="-3.1" cy="4.2" r="3.8" />
          <circle cx="-5" cy="-1.6" r="3.8" />
        </g>
        <circle cx="0" cy="0" r="2.2" fill="#E11D48" />
        <circle cx="0" cy="0" r="1" fill="#FEF08A" />
      </g>
    </svg>
  );
};

/**
 * Lush festive top rim + rotating sticker pack for HomeScreen project cards.
 */
export const SeasonalCardTopDecor: React.FC<{ season: ActiveSeason; cardIndex?: number }> =
  React.memo(({ season, cardIndex = 0 }) => {
    if (season === 'none') return null;

    if (season === 'christmas') {
      return (
        <>
          {/* Fluffy Frosted Snow Cap along the top edge */}
          <svg
            viewBox="0 0 320 22"
            preserveAspectRatio="none"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 w-full h-[18px] z-20"
          >
            <defs>
              <linearGradient id="snowCapGrad" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.94" />
                <stop offset="60%" stopColor="#E0F2FE" stopOpacity="0.62" />
                <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M0 0 L320 0 L320 8 C294 15, 272 5, 246 11 C218 17, 194 6, 164 12 C134 18, 112 6, 82 11 C52 16, 26 5, 0 12 Z"
              fill="url(#snowCapGrad)"
            />
          </svg>
          <ChristmasCardSticker variant={cardIndex} />
        </>
      );
    }

    return (
      <>
        {/* Shimmering Golden-Crimson Tet Silk Top Border */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-2 top-0 h-[2.5px] z-20 rounded-full"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, #FBBF24 24%, #F43F5E 50%, #FBBF24 76%, transparent 100%)',
            boxShadow: '0 0 10px rgba(251, 191, 36, 0.45)'
          }}
        />
        <TetCardSticker variant={cardIndex} />
      </>
    );
  });

/**
 * Subtle translucent watermark in the bottom-right corner of the mini code preview window.
 */
export const SeasonalCardPreviewWatermark: React.FC<{ season: ActiveSeason }> = React.memo(
  ({ season }) => {
    if (season === 'none') return null;

    if (season === 'christmas') {
      return (
        <svg
          width="46"
          height="46"
          viewBox="0 0 48 48"
          aria-hidden="true"
          className="pointer-events-none absolute right-2 bottom-2 opacity-[0.18] text-sky-200"
        >
          <g stroke="currentColor" strokeWidth="2" strokeLinecap="round" fill="none">
            <line x1="24" y1="4" x2="24" y2="44" />
            <line x1="6.7" y1="14" x2="41.3" y2="34" />
            <line x1="6.7" y1="34" x2="41.3" y2="14" />
            <path d="M20 9 L24 13 L28 9" />
            <path d="M20 39 L24 35 L28 39" />
            <path d="M10 20 L15 19 L14 14" />
            <path d="M38 28 L33 29 L34 34" />
            <path d="M14 34 L15 29 L10 28" />
            <path d="M34 14 L33 19 L38 20" />
          </g>
        </svg>
      );
    }

    return (
      <svg
        width="58"
        height="48"
        viewBox="0 0 60 52"
        aria-hidden="true"
        className="pointer-events-none absolute right-1.5 bottom-1.5 opacity-[0.26]"
      >
        <path
          d="M58 48 C44 40, 32 34, 16 32"
          stroke="#F59E0B"
          strokeWidth="1.8"
          strokeLinecap="round"
          fill="none"
          opacity="0.75"
        />
        <g transform="translate(42, 34)" fill="#FBBF24">
          <circle cx="0" cy="-6" r="4.2" />
          <circle cx="5.7" cy="-1.8" r="4.2" />
          <circle cx="3.5" cy="5" r="4.2" />
          <circle cx="-3.5" cy="5" r="4.2" />
          <circle cx="-5.7" cy="-1.8" r="4.2" />
          <circle cx="0" cy="0" r="2.2" fill="#F43F5E" />
        </g>
        <g transform="translate(22, 30)" fill="#FDA4AF">
          <circle cx="0" cy="-4.5" r="3.2" />
          <circle cx="4.3" cy="-1.4" r="3.2" />
          <circle cx="2.7" cy="3.8" r="3.2" />
          <circle cx="-2.7" cy="3.8" r="3.2" />
          <circle cx="-4.3" cy="-1.4" r="3.2" />
          <circle cx="0" cy="0" r="1.8" fill="#FDE047" />
        </g>
      </svg>
    );
  }
);

/**
 * Festive sticker garland along the top IDE Header Bar:
 * - Noel: glowing fairy lights + hanging mini baubles, golden bells, candy canes, stars & pine sprigs!
 * - Tet: golden silk garland + hanging crimson lanterns, lucky envelopes, fireworks & hoa mai/dao!
 */
export const SeasonalHeaderGarland: React.FC<{ season: ActiveSeason }> = React.memo(
  ({ season }) => {
    if (season === 'none') return null;

    if (season === 'christmas') {
      const ornaments = [
        { x: 115, kind: 'bauble-red', delay: '0s' },
        { x: 255, kind: 'star', delay: '0.7s' },
        { x: 405, kind: 'bauble-gold', delay: '1.3s' },
        { x: 560, kind: 'candy', delay: '0.4s' },
        { x: 720, kind: 'holly', delay: '1.1s' },
        { x: 880, kind: 'bauble-cyan', delay: '0.2s' },
        { x: 1035, kind: 'star', delay: '1.5s' },
        { x: 1185, kind: 'bauble-red', delay: '0.8s' },
        { x: 1325, kind: 'bauble-gold', delay: '1.7s' }
      ];
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-1 h-7 overflow-hidden z-0"
        >
          <svg
            viewBox="0 0 1440 28"
            preserveAspectRatio="none"
            className="w-full h-full block"
          >
            {/* Pine garland wire */}
            <path
              d="M0 3 Q 120 14, 240 4 T 480 4 T 720 4 T 960 4 T 1200 4 T 1440 4"
              fill="none"
              stroke="rgba(16, 185, 129, 0.42)"
              strokeWidth="2.4"
            />
            <path
              d="M0 3 Q 120 14, 240 4 T 480 4 T 720 4 T 960 4 T 1200 4 T 1440 4"
              fill="none"
              stroke="rgba(253, 224, 71, 0.35)"
              strokeWidth="0.9"
              strokeDasharray="6 10"
            />
            {ornaments.map((o, i) => (
              <g
                key={i}
                transform={`translate(${o.x}, 0)`}
                className="seasonal-bulb-twinkle"
                style={{ animationDelay: o.delay }}
              >
                <line x1="0" y1="6" x2="0" y2="12" stroke="#FDE047" strokeWidth="1" opacity="0.8" />
                {o.kind === 'bauble-red' && (
                  <>
                    <circle cx="0" cy="17" r="7.5" fill="#EF4444" opacity="0.24" />
                    <circle cx="0" cy="17" r="4.6" fill="#EF4444" />
                    <circle cx="-1.4" cy="15.5" r="1.2" fill="#FFFFFF" opacity="0.65" />
                  </>
                )}
                {o.kind === 'bauble-gold' && (
                  <>
                    <circle cx="0" cy="17" r="7.5" fill="#FBBF24" opacity="0.24" />
                    <circle cx="0" cy="17" r="4.5" fill="#FBBF24" />
                    <circle cx="-1.3" cy="15.5" r="1.2" fill="#FFFFFF" opacity="0.7" />
                  </>
                )}
                {o.kind === 'bauble-cyan' && (
                  <>
                    <circle cx="0" cy="17" r="7.5" fill="#38BDF8" opacity="0.24" />
                    <circle cx="0" cy="17" r="4.5" fill="#38BDF8" />
                    <circle cx="-1.3" cy="15.5" r="1.2" fill="#FFFFFF" opacity="0.7" />
                  </>
                )}
                {o.kind === 'star' && (
                  <>
                    <circle cx="0" cy="17" r="8" fill="#FDE047" opacity="0.22" />
                    <path
                      d="M0 11 L1.6 15.2 L6 15.2 L2.5 17.8 L3.8 22 L0 19.4 L-3.8 22 L-2.5 17.8 L-6 15.2 L-1.6 15.2 Z"
                      fill="#FDE047"
                    />
                  </>
                )}
                {o.kind === 'candy' && (
                  <g transform="rotate(14 0 16)">
                    <path
                      d="M-3 15 C-3 11, 3 11, 3 15 L3 23"
                      fill="none"
                      stroke="#FFFFFF"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                    />
                    <path
                      d="M-3 15 C-3 11, 3 11, 3 15 L3 23"
                      fill="none"
                      stroke="#EF4444"
                      strokeWidth="2.6"
                      strokeDasharray="2.5 2.5"
                      strokeLinecap="round"
                    />
                  </g>
                )}
                {o.kind === 'holly' && (
                  <>
                    <ellipse cx="-4.5" cy="14" rx="4.2" ry="2.2" transform="rotate(-20 -4.5 14)" fill="#10B981" />
                    <ellipse cx="4.5" cy="14" rx="4.2" ry="2.2" transform="rotate(20 4.5 14)" fill="#059669" />
                    <circle cx="0" cy="15.5" r="2.2" fill="#EF4444" />
                  </>
                )}
              </g>
            ))}
          </svg>
        </div>
      );
    }

    // Tet: golden silk garland + glowing imperial lanterns, lucky envelopes & blooming hoa mai/dao!
    const tetItems = [
      { x: 120, kind: 'lantern', delay: '0s' },
      { x: 265, kind: 'mai', delay: '0.6s' },
      { x: 420, kind: 'lixi', delay: '1.2s' },
      { x: 580, kind: 'dao', delay: '0.3s' },
      { x: 735, kind: 'lantern', delay: '1.5s' },
      { x: 890, kind: 'mai', delay: '0.8s' },
      { x: 1045, kind: 'lixi', delay: '1.1s' },
      { x: 1200, kind: 'dao', delay: '0.5s' },
      { x: 1335, kind: 'lantern', delay: '1.7s' }
    ];

    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 -top-1 h-7 overflow-hidden z-0"
      >
        <svg
          viewBox="0 0 1440 28"
          preserveAspectRatio="none"
          className="w-full h-full block"
        >
          <path
            d="M0 3 Q 150 13, 300 4 T 600 4 T 900 4 T 1200 4 T 1440 4"
            fill="none"
            stroke="rgba(251, 191, 36, 0.48)"
            strokeWidth="1.6"
          />
          {tetItems.map((item, i) => (
            <g
              key={i}
              transform={`translate(${item.x}, 0)`}
              className="seasonal-bulb-twinkle"
              style={{ animationDelay: item.delay }}
            >
              <line x1="0" y1="6" x2="0" y2="11" stroke="#FBBF24" strokeWidth="1" opacity="0.85" />
              {item.kind === 'lantern' && (
                <>
                  <circle cx="0" cy="17" r="8.5" fill="#F43F5E" opacity="0.24" />
                  <ellipse cx="0" cy="16.5" rx="5.2" ry="5.5" fill="#E11D48" />
                  <line x1="0" y1="11" x2="0" y2="25" stroke="#FBBF24" strokeWidth="1.1" />
                </>
              )}
              {item.kind === 'lixi' && (
                <g transform="rotate(-6 0 17)">
                  <rect x="-4.5" y="11" width="9" height="12.5" rx="1.8" fill="#DC2626" stroke="#FBBF24" strokeWidth="1" />
                  <circle cx="0" cy="17" r="2" fill="#FBBF24" />
                </g>
              )}
              {item.kind === 'mai' && (
                <g transform="translate(0, 16)" fill="#FBBF24">
                  <circle cx="0" cy="-3.6" r="2.6" />
                  <circle cx="3.4" cy="-1.1" r="2.6" />
                  <circle cx="2.1" cy="2.9" r="2.6" />
                  <circle cx="-2.1" cy="2.9" r="2.6" />
                  <circle cx="-3.4" cy="-1.1" r="2.6" />
                  <circle cx="0" cy="0" r="1.6" fill="#F43F5E" />
                </g>
              )}
              {item.kind === 'dao' && (
                <g transform="translate(0, 16)" fill="#FDA4AF">
                  <circle cx="0" cy="-3.6" r="2.6" />
                  <circle cx="3.4" cy="-1.1" r="2.6" />
                  <circle cx="2.1" cy="2.9" r="2.6" />
                  <circle cx="-2.1" cy="2.9" r="2.6" />
                  <circle cx="-3.4" cy="-1.1" r="2.6" />
                  <circle cx="0" cy="0" r="1.5" fill="#FDE047" />
                </g>
              )}
            </g>
          ))}
        </svg>
      </div>
    );
  }
);
