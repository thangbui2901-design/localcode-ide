import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  ArrowLeftToLine,
  ArrowRightToLine,
  Braces,
  TextSelect,
  Move,
  AlignJustify
} from 'lucide-react';
import { hapticLight } from '../../utils/iosNative';
import { useI18n } from '../../utils/i18n';

interface VirtualTrackpadProps {
  open: boolean;
  onMoveCursor: (dx: number, dy: number, select: boolean) => void;
  onSelectLine: () => void;
  onSelectBlock: () => void;
  onJumpLineEdge: (edge: 'start' | 'end') => void;
  onClose: () => void;
}

export const VirtualTrackpad: React.FC<VirtualTrackpadProps> = ({
  open,
  onMoveCursor,
  onSelectLine,
  onSelectBlock,
  onJumpLineEdge,
  onClose
}) => {
  const { pick } = useI18n();
  const [pos, setPos] = useState({ x: 24, y: 84 });
  const [selectMode, setSelectMode] = useState(false);
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);
  const [isDraggingWin, setIsDraggingWin] = useState(false);
  const [reticle, setReticle] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false
  });

  const dragWinRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const padRef = useRef<{ lastX: number; lastY: number; accX: number; accY: number } | null>(null);

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setVisible(true));
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = window.setTimeout(() => setMounted(false), 280);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!mounted) return null;

  const startWindowDrag = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDraggingWin(true);
    dragWinRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y
    };
  };

  const moveWindowDrag = (e: React.PointerEvent) => {
    const d = dragWinRef.current;
    if (!d) return;
    // Anchored bottom-right using right/bottom offsets
    const dx = d.startX - e.clientX;
    const dy = d.startY - e.clientY;
    setPos({
      x: Math.max(12, Math.min(window.innerWidth - 280, d.origX + dx)),
      y: Math.max(44, Math.min(window.innerHeight - 250, d.origY + dy))
    });
  };

  const endWindowDrag = () => {
    dragWinRef.current = null;
    setIsDraggingWin(false);
  };

  const handlePadDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    padRef.current = { lastX: e.clientX, lastY: e.clientY, accX: 0, accY: 0 };
    setReticle({ x: e.clientX - rect.left, y: e.clientY - rect.top, active: true });
  };

  const handlePadMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = padRef.current;
    if (!st) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setReticle({
      x: Math.max(8, Math.min(rect.width - 8, e.clientX - rect.left)),
      y: Math.max(8, Math.min(rect.height - 8, e.clientY - rect.top)),
      active: true
    });

    st.accX += e.clientX - st.lastX;
    st.accY += e.clientY - st.lastY;
    st.lastX = e.clientX;
    st.lastY = e.clientY;

    const STEP_X = 9;
    const STEP_Y = 16;

    const stepsX = Math.trunc(st.accX / STEP_X);
    const stepsY = Math.trunc(st.accY / STEP_Y);
    if (stepsX !== 0 || stepsY !== 0) {
      st.accX -= stepsX * STEP_X;
      st.accY -= stepsY * STEP_Y;
      onMoveCursor(stepsX, stepsY, selectMode);
    }
  };

  const handlePadUp = () => {
    padRef.current = null;
    setReticle((r) => ({ ...r, active: false }));
  };

  return (
    <div
      style={{
        right: `${pos.x}px`,
        bottom: `${pos.y}px`,
        background: selectMode
          ? 'radial-gradient(220px circle at 14% 0%, rgba(16, 185, 129, 0.18), transparent 72%), color-mix(in srgb, var(--bg-panel) 92%, transparent)'
          : 'radial-gradient(220px circle at 14% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 92%, transparent)',
        backdropFilter: 'blur(32px) saturate(185%)',
        WebkitBackdropFilter: 'blur(32px) saturate(185%)',
        boxShadow: '0 28px 68px -16px rgba(0, 0, 0, 0.62)',
        color: 'var(--text-primary)',
        opacity: visible ? 1 : 0,
        transform: visible
          ? 'translate3d(0, 0, 0) scale(1)'
          : 'translate3d(0, 20px, 0) scale(0.9)',
        filter: visible ? 'blur(0px)' : 'blur(3px)',
        transformOrigin: 'bottom right',
        transition: isDraggingWin
          ? 'none'
          : 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease, filter 0.24s ease'
      }}
      className={`fixed z-40 w-[264px] rounded-[26px] p-2.5 space-y-2.5 overflow-hidden select-none ${
        visible ? '' : 'pointer-events-none'
      }`}
    >
      {/* Seamless Draggable Header */}
      <div
        onPointerDown={startWindowDrag}
        onPointerMove={moveWindowDrag}
        onPointerUp={endWindowDrag}
        onPointerCancel={endWindowDrag}
        className="px-1 pt-0.5 flex items-center justify-between gap-2 cursor-grab active:cursor-grabbing touch-none"
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            style={{
              backgroundColor: selectMode
                ? 'rgba(16, 185, 129, 0.18)'
                : 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
              color: selectMode ? '#34D399' : 'var(--accent-primary)'
            }}
            className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors"
          >
            <Move size={12} />
          </span>
          <span className="text-[12px] font-bold tracking-tight truncate">
            {pick('Trackpad Con Trỏ', 'Cursor Trackpad')}
          </span>
        </div>

        <span
          className="w-6 h-1 rounded-full opacity-25 shrink-0"
          style={{ backgroundColor: 'var(--text-secondary)' }}
        />

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onClose}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
          className="w-6 h-6 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all shrink-0"
          aria-label={pick('Đóng Trackpad', 'Close Trackpad')}
        >
          <X size={12} />
        </button>
      </div>

      {/* Interactive Borderless Glide Surface */}
      <div
        onPointerDown={handlePadDown}
        onPointerMove={handlePadMove}
        onPointerUp={handlePadUp}
        onPointerCancel={handlePadUp}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 82%, var(--bg-panel))',
          backgroundImage: 'radial-gradient(var(--border-subtle) 1.1px, transparent 1.1px)',
          backgroundSize: '15px 15px',
          boxShadow: 'inset 0 2px 10px rgba(0, 0, 0, 0.18)'
        }}
        className="h-[116px] rounded-[20px] relative overflow-hidden touch-none cursor-move flex items-center justify-center"
      >
        {!reticle.active && (
          <div className="pointer-events-none flex flex-col items-center gap-1.5 px-4 text-center">
            <span
              style={{
                backgroundColor: selectMode
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))',
                color: selectMode ? '#34D399' : 'var(--accent-primary)'
              }}
              className="w-8 h-8 rounded-xl flex items-center justify-center opacity-85 transition-colors"
            >
              {selectMode ? <TextSelect size={15} /> : <Move size={15} />}
            </span>
            <span
              className="text-[10.5px] font-medium opacity-60"
              style={{ color: 'var(--text-secondary)' }}
            >
              {selectMode
                ? pick('Rê ngón tay để bôi đen code', 'Glide to select text')
                : pick('Rê ngón tay để lướt con trỏ', 'Glide finger to move cursor')}
            </span>
          </div>
        )}

        {reticle.active && (
          <>
            <div
              style={{
                left: `${reticle.x}px`,
                top: `${reticle.y}px`,
                background: selectMode
                  ? 'radial-gradient(circle, rgba(16, 185, 129, 0.36) 0%, transparent 72%)'
                  : 'radial-gradient(circle, color-mix(in srgb, var(--accent-primary) 40%, transparent) 0%, transparent 72%)'
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-full"
            />
            <div
              style={{
                left: `${reticle.x}px`,
                top: `${reticle.y}px`,
                backgroundColor: selectMode ? '#10B981' : 'var(--accent-primary)',
                boxShadow: selectMode
                  ? '0 0 18px rgba(16, 185, 129, 0.7)'
                  : '0 0 18px var(--accent-glow)'
              }}
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full"
            />
          </>
        )}
      </div>

      {/* Mode Switch Segmented Pill (Move vs Select) */}
      <div
        style={{ backgroundColor: 'var(--bg-panel-alt)' }}
        className="p-0.5 rounded-full grid grid-cols-2 gap-0.5"
      >
        <button
          type="button"
          onClick={() => {
            hapticLight();
            setSelectMode(false);
          }}
          style={
            !selectMode
              ? {
                  backgroundColor: 'var(--accent-primary)',
                  color: '#FFFFFF',
                  boxShadow: '0 4px 12px -4px var(--accent-glow)'
                }
              : { color: 'var(--text-secondary)' }
          }
          className="h-7 rounded-full text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition-all"
        >
          <Move size={11} />
          <span>{pick('Di chuyển', 'Move')}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            setSelectMode(true);
          }}
          style={
            selectMode
              ? {
                  backgroundColor: '#10B981',
                  color: '#FFFFFF',
                  boxShadow: '0 4px 12px -4px rgba(16, 185, 129, 0.6)'
                }
              : { color: 'var(--text-secondary)' }
          }
          className="h-7 rounded-full text-[10.5px] font-bold inline-flex items-center justify-center gap-1 transition-all"
        >
          <TextSelect size={11} />
          <span>{pick('Bôi đen', 'Select')}</span>
        </button>
      </div>

      {/* Uniform 4-Tile Bento Quick Cursor Actions */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => {
            hapticLight();
            onJumpLineEdge('start');
          }}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
          className="h-8 rounded-xl flex items-center justify-center hover:brightness-110 active:scale-95 transition-all"
          title={pick('Về đầu dòng', 'Jump to line start')}
        >
          <ArrowLeftToLine size={13} />
        </button>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            onJumpLineEdge('end');
          }}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
          className="h-8 rounded-xl flex items-center justify-center hover:brightness-110 active:scale-95 transition-all"
          title={pick('Tới cuối dòng', 'Jump to line end')}
        >
          <ArrowRightToLine size={13} />
        </button>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            onSelectBlock();
          }}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
          className="h-8 rounded-xl flex items-center justify-center hover:brightness-110 active:scale-95 transition-all"
          title={pick('Chọn khối { } hiện tại', 'Select enclosing { } block')}
        >
          <Braces size={13} />
        </button>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            onSelectLine();
          }}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
          className="h-8 rounded-xl flex items-center justify-center hover:brightness-110 active:scale-95 transition-all"
          title={pick('Chọn nhanh nguyên dòng', 'Select entire line')}
        >
          <AlignJustify size={13} />
        </button>
      </div>
    </div>
  );
};
