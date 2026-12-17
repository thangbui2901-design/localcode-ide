import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FileTypeIcon } from './FileTypeIcon';

export interface HeroMorphSnapshot {
  id: number;
  direction: 'expand' | 'collapse';
  originRect: { left: number; top: number; width: number; height: number };
  fileName: string;
  accentTint?: string;
  previewLines?: string[];
}

interface HeroMorphOverlayProps {
  morph: HeroMorphSnapshot | null;
  onDone: () => void;
}

/**
 * #4 Shared-Element Hero Card Morph Overlay — Zero-Stall Elastic Popup Physics.
 * - Continuously mounted above Home/Editor branches in App.tsx (never remounts mid-flight).
 * - Opaque-tinted liquid glass surface (no expensive full-screen backdrop-filter repainting)
 *   so Monaco Editor mounts invisibly behind the cover with zero frame drops & zero ghosting.
 * - StrictMode-safe cleanup.
 */
export const HeroMorphOverlay: React.FC<HeroMorphOverlayProps> = ({ morph, onDone }) => {
  const [phase, setPhase] = useState<'initial' | 'morphing' | 'fading'>('initial');
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useLayoutEffect(() => {
    if (!morph) return;
    let disposed = false;
    setPhase('initial');

    const isExpand = morph.direction === 'expand';
    // On collapse, wait 1 extra tick (~36ms) so HomeScreen swaps underneath while full cover hides it
    const startDelay = isExpand ? 0 : 36;
    const fadeAt = isExpand ? 450 : 340;
    const doneAt = isExpand ? 640 : 500;

    let raf1 = 0;
    let raf2 = 0;
    let tStart = 0;

    const kickMorph = () => {
      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          if (!disposed) setPhase('morphing');
        });
      });
    };

    if (startDelay > 0) {
      tStart = window.setTimeout(kickMorph, startDelay);
    } else {
      kickMorph();
    }

    const tFade = window.setTimeout(() => {
      if (!disposed) setPhase('fading');
    }, fadeAt);

    const tDone = window.setTimeout(() => {
      if (!disposed) onDoneRef.current();
    }, doneAt);

    return () => {
      disposed = true;
      if (tStart) window.clearTimeout(tStart);
      if (raf1) window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
      window.clearTimeout(tFade);
      window.clearTimeout(tDone);
    };
  }, [morph?.id]);

  if (!morph) return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;

  const expandedRect = { left: 0, top: 0, width: vw, height: vh, radius: 0 };
  const collapsedRect = {
    left: morph.originRect.left,
    top: morph.originRect.top,
    width: Math.max(110, morph.originRect.width),
    height: Math.max(40, morph.originRect.height),
    radius: 24
  };

  const isExpand = morph.direction === 'expand';
  const atExpanded = isExpand ? phase !== 'initial' : phase === 'initial';
  const rect = atExpanded ? expandedRect : collapsedRect;
  const accent = morph.accentTint || 'var(--accent-primary)';

  const boxTransition =
    phase === 'initial'
      ? 'none'
      : isExpand
        ? [
            'left 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
            'top 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
            'width 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
            'height 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
            'border-radius 0.32s cubic-bezier(0.22, 1, 0.36, 1)',
            'opacity 0.19s ease-out',
            'box-shadow 0.3s ease',
            'border-color 0.3s ease'
          ].join(', ')
        : [
            'left 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
            'top 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
            'width 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
            'height 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
            'border-radius 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
            'opacity 0.16s ease-out',
            'box-shadow 0.26s ease',
            'border-color 0.26s ease'
          ].join(', ');

  const overlay = (
    <div
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, zIndex: 180, pointerEvents: 'none', overflow: 'hidden' }}
    >
      {/* Gentle ambient dim over Home while card lifts */}
      <div
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.35)',
          opacity: phase === 'morphing' && isExpand ? 0.45 : 0,
          transition: phase === 'initial' ? 'none' : 'opacity 0.26s ease'
        }}
      />

      {/* Opaque-Tinted Elastic Morph Card (0 backdrop-filter stalls, 0 double-vision ghosting) */}
      <div
        style={{
          position: 'fixed',
          left: `${rect.left}px`,
          top: `${rect.top}px`,
          width: `${rect.width}px`,
          height: `${rect.height}px`,
          borderRadius: `${rect.radius}px`,
          opacity: phase === 'fading' ? 0 : 1,
          background: `radial-gradient(520px circle at 50% 42%, color-mix(in srgb, ${accent} 18%, transparent), transparent 64%), var(--bg-canvas)`,
          border:
            atExpanded
              ? '1px solid transparent'
              : `1px solid color-mix(in srgb, ${accent} 44%, transparent)`,
          boxShadow: atExpanded
            ? 'none'
            : `0 28px 72px -14px rgba(0, 0, 0, 0.72), 0 0 28px -8px color-mix(in srgb, ${accent} 42%, transparent)`,
          overflow: 'hidden',
          transition: boxTransition
        }}
        className="fixed flex items-center justify-center"
      >
        {/* Minimal iPadOS Launch Emblem — Crisp 1:1 Scale, Zero Misaligned Text */}
        <div
          style={{
            opacity: phase === 'fading' ? 0 : atExpanded ? 0.95 : 0.72,
            transform: atExpanded ? 'scale(1)' : 'scale(0.86)',
            filter: phase === 'fading' ? 'blur(4px)' : 'blur(0px)',
            transition:
              phase === 'initial'
                ? 'none'
                : 'opacity 0.2s ease, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1), filter 0.18s ease'
          }}
          className="flex flex-col items-center gap-3 px-4 max-w-full"
        >
          <div
            style={{
              background: `radial-gradient(48px circle at 30% 25%, color-mix(in srgb, ${accent} 32%, transparent), transparent 72%), var(--bg-panel)`,
              border: `1px solid color-mix(in srgb, ${accent} 34%, transparent)`,
              boxShadow: `0 18px 42px -12px rgba(0, 0, 0, 0.55), 0 0 28px -10px color-mix(in srgb, ${accent} 55%, transparent)`
            }}
            className="w-14 h-14 rounded-[18px] flex items-center justify-center"
          >
            <FileTypeIcon fileName={morph.fileName} size={26} />
          </div>
          <div
            style={{
              backgroundColor: 'var(--bg-panel)',
              color: 'var(--text-primary)',
              border: '1px solid color-mix(in srgb, var(--text-primary) 9%, transparent)'
            }}
            className="px-3.5 py-1 rounded-full text-[12.5px] font-semibold tracking-tight truncate max-w-[260px]"
          >
            {morph.fileName}
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return overlay;
  return createPortal(overlay, document.body);
};
