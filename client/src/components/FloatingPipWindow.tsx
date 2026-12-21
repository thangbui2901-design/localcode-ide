import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  Minimize2,
  Maximize2,
  PanelBottom,
  PanelRight,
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
  initialPosition?: 'bottom-right' | 'center';
  dockIcon?: 'bottom' | 'right';
  zIndex?: number;
  storageKey?: string;
  opacity?: number;
  onDockBack: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

const PILL_WIDTH = 224;
const PILL_HEIGHT = 44;
const PIP_RECT_PREFIX = 'codeide_pip_rect_v1_';

// Bounded Stage Manager z-index stack so clicking any PiP window brings it to front
// while keeping all PiP windows strictly below app modals (105..105+N).
let nextPipInstanceId = 1;
const activePipStack: number[] = [];
const pipStackListeners = new Set<() => void>();

function notifyPipStack() {
  pipStackListeners.forEach((fn) => fn());
}

function registerPipInstance(id: number) {
  const idx = activePipStack.indexOf(id);
  if (idx >= 0) activePipStack.splice(idx, 1);
  activePipStack.push(id);
  notifyPipStack();
}

function unregisterPipInstance(id: number) {
  const idx = activePipStack.indexOf(id);
  if (idx >= 0) {
    activePipStack.splice(idx, 1);
    notifyPipStack();
  }
}

function bringPipToFront(id: number) {
  if (activePipStack[activePipStack.length - 1] === id) return;
  const idx = activePipStack.indexOf(id);
  if (idx >= 0) activePipStack.splice(idx, 1);
  activePipStack.push(id);
  notifyPipStack();
}

interface SavedPipRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function readSavedPipRect(storageKey?: string): SavedPipRect | null {
  if (!storageKey || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(`${PIP_RECT_PREFIX}${storageKey}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedPipRect>;
    if (
      typeof parsed.x === 'number' &&
      typeof parsed.y === 'number' &&
      typeof parsed.w === 'number' &&
      typeof parsed.h === 'number' &&
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y) &&
      Number.isFinite(parsed.w) &&
      Number.isFinite(parsed.h) &&
      parsed.w >= 260 &&
      parsed.h >= 200
    ) {
      return { x: parsed.x, y: parsed.y, w: parsed.w, h: parsed.h };
    }
    return null;
  } catch {
    return null;
  }
}

function writeSavedPipRect(storageKey: string | undefined, rect: SavedPipRect) {
  if (!storageKey || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${PIP_RECT_PREFIX}${storageKey}`, JSON.stringify(rect));
  } catch {
    // Ignore storage quota / private mode errors
  }
}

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
  initialPosition = 'bottom-right',
  dockIcon = 'bottom',
  zIndex = 105,
  storageKey,
  opacity = 1,
  onDockBack,
  onClose,
  children
}) => {
  const { pick } = useI18n();
  const pipIdRef = useRef<number>(0);
  if (pipIdRef.current === 0) {
    pipIdRef.current = nextPipInstanceId++;
  }
  const [stackRank, setStackRank] = useState<number>(0);

  const [initialRect] = useState<SavedPipRect>(() => {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const saved = readSavedPipRect(storageKey);
    const rawW = saved ? saved.w : initialWidth;
    const rawH = saved ? saved.h : initialHeight;
    const w = Math.min(Math.max(300, rawW), Math.max(300, vw - 24));
    const h = Math.min(Math.max(230, rawH), Math.max(230, vh - 80));
    if (saved) {
      return {
        w,
        h,
        x: Math.max(12, Math.min(vw - w - 12, Math.round(saved.x))),
        y: Math.max(54, Math.min(vh - h - 16, Math.round(saved.y)))
      };
    }
    if (initialPosition === 'center') {
      return {
        w,
        h,
        x: Math.max(16, Math.round((vw - w) / 2)),
        y: Math.max(60, Math.round((vh - h) / 2))
      };
    }
    return {
      w,
      h,
      x: Math.max(16, vw - w - 24),
      y: Math.max(64, vh - h - 44)
    };
  });

  const [size, setSize] = useState<{ w: number; h: number }>({ w: initialRect.w, h: initialRect.h });
  const [pos, setPos] = useState<{ x: number; y: number }>({ x: initialRect.x, y: initialRect.y });
  const [minimized, setMinimized] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [entered, setEntered] = useState(false);
  const [morphPulse, setMorphPulse] = useState(false);

  const dragStartRef = useRef<{ ptrX: number; ptrY: number; startX: number; startY: number } | null>(null);
  const resizeStartRef = useRef<{ ptrX: number; ptrY: number; startW: number; startH: number } | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const id = pipIdRef.current;
    const syncRank = () => {
      const idx = activePipStack.indexOf(id);
      const nextRank = idx >= 0 ? idx : 0;
      setStackRank((prev) => (prev === nextRank ? prev : nextRank));
    };
    pipStackListeners.add(syncRank);
    registerPipInstance(id);
    const raf = window.requestAnimationFrame(() => setEntered(true));
    return () => {
      window.cancelAnimationFrame(raf);
      pipStackListeners.delete(syncRank);
      unregisterPipInstance(id);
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
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const clampedW = Math.min(size.w, Math.max(300, vw - 24));
      const clampedH = Math.min(size.h, Math.max(230, vh - 80));
      if (clampedW !== size.w || clampedH !== size.h) {
        setSize({ w: clampedW, h: clampedH });
      }
      setPos((prev) =>
        clampToViewport(
          prev.x,
          prev.y,
          minimized ? PILL_WIDTH : clampedW,
          minimized ? PILL_HEIGHT : clampedH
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
    if ((e.target as HTMLElement).closest('button, a')) return;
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
    if (!minimized) {
      writeSavedPipRect(storageKey, { x: snapped.x, y: snapped.y, w: size.w, h: size.h });
    }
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

  const handleResizeUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (resizeStartRef.current) {
      const dx = e.clientX - resizeStartRef.current.ptrX;
      const dy = e.clientY - resizeStartRef.current.ptrY;
      const maxW = Math.max(320, window.innerWidth - pos.x - 16);
      const maxH = Math.max(240, window.innerHeight - pos.y - 18);
      const finalW = Math.max(310, Math.min(maxW, resizeStartRef.current.startW + dx));
      const finalH = Math.max(230, Math.min(maxH, resizeStartRef.current.startH + dy));
      writeSavedPipRect(storageKey, { x: pos.x, y: pos.y, w: finalW, h: finalH });
    }
    resizeStartRef.current = null;
    setIsResizing(false);
  };

  const curW = minimized ? PILL_WIDTH : size.w;
  const curH = minimized ? PILL_HEIGHT : size.h;
  const clampedOpacity = Math.max(0.45, Math.min(1, opacity));

  const content = (
    <div
      onPointerDownCapture={() => bringPipToFront(pipIdRef.current)}
      style={{
        position: 'fixed',
        left: `${pos.x}px`,
        top: `${pos.y}px`,
        width: `${curW}px`,
        height: `${curH}px`,
        borderRadius: minimized ? '22px' : '24px',
        zIndex: zIndex + stackRank,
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
        opacity: entered ? (minimized ? 1 : clampedOpacity) : 0,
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
          if ((e.target as HTMLElement).closest('button, a')) return;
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
              backgroundColor: `color-mix(in srgb, ${accentColor} 16%, var(--bg-panel-alt))`,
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
            {dockIcon === 'right' ? <PanelRight size={10.5} /> : <PanelBottom size={10.5} />}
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
          pointerEvents: minimized || isDragging || isResizing ? 'none' : 'auto',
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
