import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown } from 'lucide-react';
import { hapticLight } from '../utils/iosNative';

export interface CustomSelectOption<T extends string = string> {
  value: T;
  label: string;
  fontFamily?: string;
}

interface CustomSelectProps<T extends string = string> {
  value: T;
  options: Array<CustomSelectOption<T>>;
  onChange: (value: T) => void;
  align?: 'left' | 'right';
  size?: 'xs' | 'sm';
  variant?: 'filled' | 'subtle' | 'ghost';
  className?: string;
  minMenuWidth?: number;
  maxMenuWidth?: number;
  title?: string;
}

interface MenuGeometry {
  trigLeft: number;
  trigTop: number;
  trigBottom: number;
  trigW: number;
  trigH: number;
  menuLeft: number;
  menuTop: number;
  menuBottom: number;
  menuW: number;
  menuH: number;
  openUp: boolean;
}

/**
 * Dropdown menu kính lỏng không viền phong cách Apple macOS / iPadOS (Portal + tự lật lên/xuống).
 * Sử dụng hiệu ứng bung/thu đàn hồi 2 chiều đồng bộ với PiP, Đồng hồ & Chọn giao diện nhanh.
 */
export function CustomSelect<T extends string = string>({
  value,
  options,
  onChange,
  align = 'right',
  size = 'sm',
  variant = 'filled',
  className = '',
  minMenuWidth = 148,
  maxMenuWidth = 260,
  title
}: CustomSelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [morphPulse, setMorphPulse] = useState(false);
  const [geom, setGeom] = useState<MenuGeometry | null>(null);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const selectedOption = options.find((o) => o.value === value) || options[0];

  const computeGeometry = (measuredInnerH?: number): MenuGeometry | null => {
    if (!triggerRef.current) return null;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const estH = measuredInnerH
      ? Math.min(260, Math.max(44, measuredInnerH))
      : Math.min(260, Math.max(44, options.length * 36 + 12));
    const spaceBelow = vh - rect.bottom - 10;
    const spaceAbove = rect.top - 10;
    const openUp = spaceBelow < estH && spaceAbove > spaceBelow;
    const menuW = Math.min(maxMenuWidth, Math.max(minMenuWidth, rect.width));
    const rawLeft = align === 'right' ? rect.right - menuW : rect.left;
    const menuLeft = Math.max(10, Math.min(vw - menuW - 10, rawLeft));
    const menuTop = Math.max(10, Math.min(vh - estH - 10, rect.bottom + 6));
    const menuBottom = Math.max(10, Math.min(vh - estH - 10, vh - rect.top + 6));

    return {
      trigLeft: rect.left,
      trigTop: rect.top,
      trigBottom: vh - rect.bottom,
      trigW: rect.width,
      trigH: rect.height,
      menuLeft,
      menuTop,
      menuBottom,
      menuW,
      menuH: estH,
      openUp
    };
  };

  useLayoutEffect(() => {
    const triggerPulse = () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      setMorphPulse(true);
      pulseTimerRef.current = window.setTimeout(() => setMorphPulse(false), 380);
    };

    if (open) {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
      const initialGeom = computeGeometry();
      if (initialGeom) setGeom(initialGeom);
      setMounted(true);
      triggerPulse();

      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (innerRef.current && innerRef.current.scrollHeight > 32) {
          const refined = computeGeometry(innerRef.current.scrollHeight);
          if (refined) setGeom(refined);
        }
        raf2 = window.requestAnimationFrame(() => {
          setExpanded(true);
        });
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (mounted) {
      triggerPulse();
      setExpanded(false);
      unmountTimerRef.current = window.setTimeout(() => {
        unmountTimerRef.current = null;
        setMounted(false);
      }, 300);
    }

    return () => {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
    };
  }, [open, options.length, align, minMenuWidth, maxMenuWidth]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (e: MouseEvent | PointerEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };

    const handleWindowResize = () => setOpen(false);

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleWindowResize);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleWindowResize);
    };
  }, [open]);

  const bgStyle: React.CSSProperties =
    variant === 'ghost'
      ? { backgroundColor: 'transparent', color: 'var(--text-primary)' }
      : variant === 'subtle'
        ? { backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }
        : { backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' };

  const sizeClass =
    size === 'xs'
      ? 'h-[22px] px-2.5 rounded-full text-[10.5px] gap-1'
      : 'h-8 px-3 rounded-xl text-xs gap-2';

  const collapsedRadius = size === 'xs' ? '11px' : '12px';

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        title={title}
        onClick={(e) => {
          e.stopPropagation();
          hapticLight();
          setOpen((v) => !v);
        }}
        style={{
          ...bgStyle,
          fontFamily: selectedOption?.fontFamily,
          boxShadow: open
            ? '0 0 0 1px color-mix(in srgb, var(--accent-primary) 36%, transparent)'
            : undefined,
          transform: morphPulse ? 'scale(0.97)' : 'scale(1)',
          transition: 'transform 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.24s ease'
        }}
        className={`vscode-select-trigger inline-flex items-center justify-between font-medium hover:brightness-110 active:scale-[0.97] outline-none cursor-pointer ${sizeClass} ${className}`}
      >
        <span className="truncate">{selectedOption?.label ?? value}</span>
        <ChevronDown
          size={size === 'xs' ? 11 : 13}
          style={{
            color: open ? 'var(--accent-primary)' : 'var(--text-secondary)',
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s ease'
          }}
          className="shrink-0"
        />
      </button>

      {mounted &&
        geom &&
        createPortal(
          <div
            ref={menuRef}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: geom.openUp ? undefined : `${expanded ? geom.menuTop : geom.trigTop}px`,
              bottom: geom.openUp ? `${expanded ? geom.menuBottom : geom.trigBottom}px` : undefined,
              left: `${expanded ? geom.menuLeft : geom.trigLeft}px`,
              width: `${expanded ? geom.menuW : geom.trigW}px`,
              height: `${expanded ? geom.menuH : geom.trigH}px`,
              borderRadius: expanded ? '20px' : collapsedRadius,
              opacity: expanded ? 1 : 0,
              pointerEvents: expanded ? 'auto' : 'none',
              zIndex: 9999,
              background:
                'radial-gradient(200px circle at 18% 0%, color-mix(in srgb, var(--accent-primary) 18%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
              backdropFilter: 'blur(34px) saturate(195%)',
              WebkitBackdropFilter: 'blur(34px) saturate(195%)',
              border: morphPulse
                ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
              color: 'var(--text-primary)',
              boxShadow: morphPulse
                ? '0 24px 62px -12px rgba(0, 0, 0, 0.72), 0 0 24px -8px color-mix(in srgb, var(--accent-primary) 38%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
                : '0 26px 64px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 8%, transparent)',
              overflowX: 'hidden',
              overflowY: expanded && geom.menuH >= 258 ? 'auto' : 'hidden',
              transition: expanded
                ? [
                    'top 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                    'bottom 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                    'left 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                    'width 0.4s cubic-bezier(0.32, 1.15, 0.38, 1)',
                    'height 0.4s cubic-bezier(0.32, 1.12, 0.38, 1)',
                    'border-radius 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
                    'opacity 0.16s ease',
                    'box-shadow 0.3s ease',
                    'border-color 0.3s ease'
                  ].join(', ')
                : [
                    'top 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                    'bottom 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                    'left 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                    'width 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                    'height 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                    'border-radius 0.26s cubic-bezier(0.32, 0.72, 0, 1)',
                    'opacity 0.18s ease 0.1s',
                    'box-shadow 0.22s ease',
                    'border-color 0.22s ease'
                  ].join(', ')
            }}
            className="liquid-glass-surface fixed no-scrollbar select-none"
          >
            <div
              ref={innerRef}
              style={{
                width: `${geom.menuW}px`,
                opacity: expanded ? 1 : 0,
                transform: expanded
                  ? 'scale(1) translate3d(0, 0, 0)'
                  : geom.openUp
                    ? 'scale(0.9) translate3d(0, 8px, 0)'
                    : 'scale(0.9) translate3d(0, -8px, 0)',
                filter: expanded ? 'blur(0px)' : 'blur(5px)',
                transformOrigin: geom.openUp ? 'bottom center' : 'top center',
                transition: expanded
                  ? 'opacity 0.22s ease 0.06s, transform 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.03s, filter 0.22s ease 0.04s'
                  : 'opacity 0.12s ease, transform 0.22s cubic-bezier(0.32, 0.72, 0, 1), filter 0.14s ease'
              }}
              className="p-1.5 space-y-0.5"
            >
              {options.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      hapticLight();
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    style={{
                      backgroundColor: isSelected
                        ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))'
                        : 'transparent',
                      color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontFamily: opt.fontFamily
                    }}
                    className={`w-full px-3 py-2 rounded-[13px] text-left text-[12px] flex items-center justify-between gap-2.5 active:scale-[0.98] transition-all ${
                      isSelected
                        ? 'font-bold'
                        : 'font-medium hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <span
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          boxShadow: '0 4px 10px -3px var(--accent-glow)'
                        }}
                        className="w-4 h-4 rounded-full text-white flex items-center justify-center shrink-0"
                      >
                        <Check size={9.5} strokeWidth={3} />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
