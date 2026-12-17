import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Minimize2,
  Maximize2,
  PanelBottom,
  GripHorizontal
} from 'lucide-react';
import { hapticLight, hapticSelection } from '../utils/iosNative';
import { useI18n } from '../utils/i18n';

interface FloatingPipWindowProps {
  title: string;
  icon: React.ReactNode;
  accentColor?: string;
  initialWidth?: number;
  initialHeight?: number;
  onDockBack: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

const PILL_WIDTH = 224;
const PILL_HEIGHT = 44;

/**
 * #5 Stage Manager Floating PiP Glass Window with Magnetic 4-Corner Snap.
 * Single continuously-morphing glass container portaled onto document.body so
 * minimizing to / expanding from the floating pill runs a fluid spring zoom
 * while keeping inner Console/Tests state & scroll position intact.
 */
export const FloatingPipWindow: React.FC<FloatingPipWindowProps> = ({
  title,
  icon,
  accentColor = 'var(--accent-primary)',
  initialWidth = 480,
  initialHeight = 350,
  onDockBack,
  onClose,
  children
}) => {
  const { pick } = useI18n();
  const [size, setSize] = useState<{ w: number; h: number }>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    return {
      w: Math.min(initialWidth, Math.max(300, vw - 32)),
      h: Math.min(initialHeight, Math.max(240, vh - 120))
    };
  });
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const w = Math.min(initialWidth, Math.max(300, vw - 32));
    const h = Math.min(initialHeight, Math.max(240, vh - 120));
    return {
      x: Math.max(16, vw - w - 24),
      y: Math.max(64, vh - h - 44)
    };
  });
  const [minimized, setMinimized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [entered, setEntered] = useState(false);
  const [morphPulse, setMorphPulse] = useState(false);

  const dragStartRef = useRef<{ ptrX: number; ptrY: number; startX: number; startY: number } | null>(null);
  const resizeStartRef = useRef<{ ptrX: number; ptrY: number; startW: number; startH: number } | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => {
      window.cancelAnimationFrame(raf);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    };
  }, []);

  const clampToViewport = (x: number, y: number, w: number, h: number) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    return {
      x: Math.max(12, Math.min(vw - w - 12, x)),
      y: Math.max(54, Math.min(vh - h - 16, y))
    };
  };

  // Magnetic snap when released close to left/right/top/bottom edges
  const applyMagneticSnap = (x: number, y: number, w: number, h: number) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const pad = 16;
    const snapDist = 64;
    let nx = x;
    let ny = y;
    if (nx < snapDist) nx = pad;
    else if (vw - (nx + w) < snapDist) nx = vw - w - pad;

    if (ny < 54 + snapDist) ny = 58;
    else if (vh - (ny + h) < snapDist) ny = vh - h - 22;

    return clampToViewport(nx, ny, w, h);
  };

  useEffect(() => {
    const onResize = () => {
      setPos((prev) =>
        clampToViewport(
          prev.x,
          prev.y,
          minimized ? PILL_WIDTH : size.w,
          minimized ? PILL_HEIGHT : size.h
        )
      );
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [size.w, size.h, minimized]);

  const triggerMorphPulse = () => {
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    setMorphPulse(true);
    pulseTimerRef.current = window.setTimeout(() => {
      setMorphPulse(false);
    }, 420);
  };

  const handleToggleMinimize = () => {
    hapticSelection();
    triggerMorphPulse();
    const vw = window.innerWidth;

    if (!minimized) {
      // Collapse smoothly toward the nearest horizontal edge (keeping title bar aligned under pointer)
      const inRightHalf = pos.x + size.w / 2 > vw / 2;
      const nextX = inRightHalf ? pos.x + size.w - PILL_WIDTH : pos.x;
      setPos(clampToViewport(nextX, pos.y, PILL_WIDTH, PILL_HEIGHT));
      setMinimized(true);
    } else {
      // Expand smoothly outward from the pill's current side
      const inRightHalf = pos.x + PILL_WIDTH / 2 > vw / 2;
      const nextX = inRightHalf ? pos.x + PILL_WIDTH - size.w : pos.x;
      setPos(clampToViewport(nextX, pos.y, size.w, size.h));
      setMinimized(false);
    }
  };

  const handleDragPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = { ptrX: e.clientX, ptrY: e.clientY, startX: pos.x, startY: pos.y };
    setIsDragging(true);
  };

  const handleDragPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.ptrX;
    const dy = e.clientY - dragStartRef.current.ptrY;
    const curW = minimized ? PILL_WIDTH : size.w;
    const curH = minimized ? PILL_HEIGHT : size.h;
    setPos(
      clampToViewport(
        dragStartRef.current.startX + dx,
        dragStartRef.current.startY + dy,
        curW,
        curH
      )
    );
  };

  const handleDragPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.ptrX;
    const dy = e.clientY - dragStartRef.current.ptrY;
    const curW = minimized ? PILL_WIDTH : size.w;
    const curH = minimized ? PILL_HEIGHT : size.h;
    const snapped = applyMagneticSnap(
      dragStartRef.current.startX + dx,
      dragStartRef.current.startY + dy,
      curW,
      curH
    );
    setPos(snapped);
    dragStartRef.current = null;
    setIsDragging(false);
    hapticLight();
  };

  const handleResizeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (minimized) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    resizeStartRef.current = { ptrX: e.clientX, ptrY: e.clientY, startW: size.w, startH: size.h };
    setIsResizing(true);
  };

  const handleResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!resizeStartRef.current) return;
    const dx = e.clientX - resizeStartRef.current.ptrX;
    const dy = e.clientY - resizeStartRef.current.ptrY;
    const maxW = Math.max(320, window.innerWidth - pos.x - 16);
    const maxH = Math.max(240, window.innerHeight - pos.y - 18);
    setSize({
      w: Math.max(310, Math.min(maxW, resizeStartRef.current.startW + dx)),
      h: Math.max(230, Math.min(maxH, resizeStartRef.current.startH + dy))
    });
  };

  const handleResizeUp = () => {
    resizeStartRef.current = null;
    setIsResizing(false);
  };

  const curW = minimized ? PILL_WIDTH : size.w;
  const curH = minimized ? PILL_HEIGHT : size.h;

  const content = (
    <div
      style={{
        position: 'fixed',
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${curW}px`,
        height: `${curH}px`,
        borderRadius: minimized ? '22px' : '24px',
        zIndex: 105,
        background: minimized
          ? 'radial-gradient(140px circle at 18% 50%, color-mix(in srgb, var(--accent-primary) 24%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)'
          : 'color-mix(in srgb, var(--bg-panel) 95%, transparent)',
        backdropFilter: 'blur(34px) saturate(195%)',
        WebkitBackdropFilter: 'blur(34px) saturate(195%)',
        border: morphPulse
          ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
          : '1px solid color-mix(in srgb, var(--text-primary) 13%, transparent)',
        boxShadow: morphPulse
          ? '0 28px 72px -14px rgba(0, 0, 0, 0.78), 0 0 28px -8px color-mix(in srgb, var(--accent-primary) 42%, transparent), 0 0 0 1px rgba(255, 255, 255, 0.08) inset'
          : minimized
            ? '0 20px 48px -10px rgba(0, 0, 0, 0.68), 0 0 0 1px rgba(255, 255, 255, 0.08) inset'
            : '0 32px 84px -16px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.06) inset',
        color: 'var(--text-primary)',
        opacity: entered ? 1 : 0,
        transform: entered ? 'none' : 'scale(0.92) translate3d(0, 14px, 0)',
        transition:
          isDragging || isResizing
            ? 'none'
            : [
                'left 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                'top 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                'width 0.42s cubic-bezier(0.32, 1.16, 0.38, 1)',
                'height 0.42s cubic-bezier(0.32, 1.14, 0.38, 1)',
                'border-radius 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                'box-shadow 0.34s ease',
                'border-color 0.34s ease',
                'opacity 0.22s ease',
                'transform 0.32s cubic-bezier(0.22, 1, 0.36, 1)'
              ].join(', ')
      }}
      className="liquid-glass-surface fixed flex flex-col overflow-hidden"
    >
      {/* DRAGGABLE STAGE MANAGER TITLE BAR / FLOATING PILL HEADER */}
      <div
        onPointerDown={handleDragPointerDown}
        onPointerMove={handleDragPointerMove}
        onPointerUp={handleDragPointerUp}
        onPointerCancel={handleDragPointerUp}
        onDoubleClick={(e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          handleToggleMinimize();
        }}
        style={{
          height: minimized ? `${PILL_HEIGHT}px` : '40px',
          background: minimized
            ? 'transparent'
            : 'radial-gradient(240px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), transparent',
          borderBottom: minimized
            ? '1px solid transparent'
            : '1px solid color-mix(in srgb, var(--text-primary) 8%, transparent)',
          transition: 'height 0.36s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.22s ease'
        }}
        className="px-3 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none select-none shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            style={{
              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
              color: accentColor,
              transform: morphPulse ? 'scale(1.12)' : 'scale(1)',
              transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1)'
            }}
            className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
          >
            {icon}
          </span>
          <span className="text-[12px] font-bold tracking-tight truncate">{title}</span>
          {!minimized && <GripHorizontal size={13} className="opacity-35 shrink-0" />}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleToggleMinimize}
            style={{
              backgroundColor: minimized
                ? 'color-mix(in srgb, var(--accent-primary) 20%, var(--bg-panel-alt))'
                : 'var(--bg-panel-alt)',
              color: minimized ? 'var(--accent-primary)' : 'var(--text-secondary)'
            }}
            className="w-6 h-6 rounded-full hover:text-[var(--text-primary)] flex items-center justify-center active:scale-90 transition-all"
            title={
              minimized
                ? pick('Mở rộng cửa sổ nổi', 'Expand floating window')
                : pick('Thu gọn thành bong bóng nổi', 'Minimize to floating pill')
            }
          >
            <span
              style={{
                display: 'inline-flex',
                transform: minimized ? 'rotate(90deg) scale(1.05)' : 'rotate(0deg) scale(1)',
                transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1)'
              }}
            >
              {minimized ? <Maximize2 size={11} /> : <Minimize2 size={11} />}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticSelection();
              onDockBack();
            }}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className={`h-6 rounded-full text-[10px] font-semibold inline-flex items-center justify-center hover:text-[var(--text-primary)] active:scale-95 transition-all ${
              minimized ? 'w-6 px-0' : 'px-2 gap-1'
            }`}
            title={pick('Gắn lại về vị trí cố định', 'Dock back into IDE')}
          >
            <PanelBottom size={10.5} />
            {!minimized && <span className="hidden sm:inline">{pick('Gắn lại', 'Dock')}</span>}
          </button>

          {!minimized && (
            <button
              type="button"
              onClick={() => {
                hapticLight();
                onClose();
              }}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-6 h-6 rounded-full hover:text-rose-400 flex items-center justify-center active:scale-90 transition-all"
              title={pick('Đóng', 'Close')}
            >
              <X size={11.5} />
            </button>
          )}
        </div>
      </div>

      {/* INNER CONTENT — SMOOTH SCALE + BLUR + FADE (STAYS MOUNTED TO PRESERVE STATE/SCROLL) */}
      <div
        aria-hidden={minimized}
        style={{
          opacity: minimized ? 0 : 1,
          transform: minimized
            ? 'scale(0.92) translate3d(0, -10px, 0)'
            : 'scale(1) translate3d(0, 0, 0)',
          filter: minimized ? 'blur(5px)' : 'blur(0px)',
          transformOrigin: 'top center',
          pointerEvents: minimized ? 'none' : 'auto',
          transition: minimized
            ? 'opacity 0.16s ease, transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), filter 0.18s ease'
            : 'opacity 0.26s ease 0.08s, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.04s, filter 0.26s ease 0.06s'
        }}
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
      >
        {children}
      </div>

      {/* BOTTOM-RIGHT TACTILE RESIZE CORNER */}
      <div
        onPointerDown={handleResizeDown}
        onPointerMove={handleResizeMove}
        onPointerUp={handleResizeUp}
        onPointerCancel={handleResizeUp}
        title={pick('Kéo để thay đổi kích thước', 'Drag to resize')}
        style={{
          opacity: minimized ? 0 : undefined,
          pointerEvents: minimized ? 'none' : 'auto',
          transition: 'opacity 0.18s ease'
        }}
        className="absolute bottom-0 right-0 w-6 h-6 cursor-nwse-resize touch-none flex items-end justify-end p-1.5 opacity-45 hover:opacity-90 transition-opacity z-20"
      >
        <span className="w-2.5 h-2.5 rounded-br-md border-r-2 border-b-2 border-current" />
      </div>
    </div>
  );

  if (typeof document === 'undefined') return content;
  return createPortal(content, document.body);
};
