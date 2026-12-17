import React, { useEffect, useRef, useState } from 'react';
import {
  Palette,
  Check,
  Sun,
  Moon,
  Sparkles,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  LayoutGrid,
  Columns2,
  Square
} from 'lucide-react';
import { UI_THEMES, UiThemeId, getThemeById } from '../utils/themes';
import { ACCENT_PRESETS, AccentColorId } from '../utils/visualPrefs';
import { UiDensity } from './SettingsModal';
import { hapticLight } from '../utils/iosNative';
import { useI18n } from '../utils/i18n';

interface QuickThemePickerProps {
  uiTheme: UiThemeId;
  accentColor: AccentColorId;
  uiDensity: UiDensity;
  isFocusMode: boolean;
  onChangeUiTheme: (theme: UiThemeId) => void;
  onChangeAccentColor: (accent: AccentColorId) => void;
  onChangeUiDensity: (density: UiDensity) => void;
  onToggleFocusMode: () => void;
  onOpenSettings?: () => void;
  onNotify?: (message: string) => void;
}

const asHex = (c: string) => (c.startsWith('#') ? c : `#${c}`);

/**
 * Redesigned Quick Theme Studio Popover (Apple Sequoia × Liquid Glass).
 * Uses the exact same 2-way elastic spring morph physics as FloatingPipWindow
 * & HeaderTimer: blooms directly out of the circular Palette button and sucks
 * smoothly back in on close, with ResizeObserver height morphing on filter switch.
 */
export const QuickThemePicker: React.FC<QuickThemePickerProps> = React.memo(({
  uiTheme,
  accentColor,
  uiDensity,
  isFocusMode,
  onChangeUiTheme,
  onChangeAccentColor,
  onChangeUiDensity,
  onToggleFocusMode,
  onOpenSettings,
  onNotify
}) => {
  const { pick } = useI18n();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [morphPulse, setMorphPulse] = useState(false);
  const [filter, setFilter] = useState<'all' | 'dark' | 'light'>('all');
  const [contentHeight, setContentHeight] = useState<number>(490);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const currentTheme = getThemeById(uiTheme);
  const filteredThemes = UI_THEMES.filter((t) => filter === 'all' || t.mode === filter);

  // 2-way elastic spring mount / expand / collapse lifecycle
  useEffect(() => {
    const triggerPulse = () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      setMorphPulse(true);
      pulseTimerRef.current = window.setTimeout(() => setMorphPulse(false), 420);
    };

    if (open) {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
      setMounted(true);
      triggerPulse();
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (innerRef.current && innerRef.current.scrollHeight > 120) {
          setContentHeight(innerRef.current.scrollHeight);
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
      }, 360);
    }

    return () => {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (unmountTimerRef.current) window.clearTimeout(unmountTimerRef.current);
    };
  }, []);

  // Smoothly morph card height when switching All / Dark / Light filter
  useEffect(() => {
    if (!mounted) return;
    const el = innerRef.current;
    if (!el) return;
    const measure = () => {
      const h = el.scrollHeight;
      if (h > 120) setContentHeight(h);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted, filter]);

  // Outside click & Escape dismiss
  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEscape);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEscape);
    };
  }, [open]);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const expandedW = Math.min(352, Math.max(280, vw - 24));
  const maxH = Math.max(300, vh - 96);
  const expandedH = Math.min(contentHeight, maxH);
  const needsScroll = contentHeight > maxH;

  return (
    <div className="relative" ref={containerRef}>
      {/* TRIGGER PALETTE ORB */}
      <button
        type="button"
        onClick={() => {
          hapticLight();
          setOpen((v) => !v);
        }}
        style={{
          backgroundColor: open
            ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
            : 'transparent',
          color: open ? 'var(--accent-primary)' : 'var(--text-secondary)',
          transform: morphPulse ? 'scale(0.88)' : 'scale(1)',
          transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease, color 0.2s ease'
        }}
        className="relative z-10 w-7 h-7 rounded-full hover:bg-[var(--bg-panel-alt)] hover:text-[var(--text-primary)] flex items-center justify-center active:scale-90"
        title={pick(
          `Giao diện & Zen Mode · ${currentTheme.name}`,
          `Themes & Zen Mode · ${currentTheme.name}`
        )}
      >
        <Palette size={14.5} strokeWidth={1.85} />
        <span
          style={{
            backgroundColor: 'var(--accent-primary)',
            boxShadow: '0 0 0 1.5px var(--bg-panel)'
          }}
          className="absolute bottom-1 right-1 w-[6px] h-[6px] rounded-full"
        />
      </button>

      {/* FLUID 2-WAY ELASTIC SPRING MORPH STUDIO POPOVER */}
      {mounted && (
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            position: 'absolute',
            top: expanded ? '42px' : '0px',
            right: expanded ? '-28px' : '0px',
            width: expanded ? `${expandedW}px` : '28px',
            height: expanded ? `${expandedH}px` : '28px',
            borderRadius: expanded ? '30px' : '14px',
            opacity: expanded ? 1 : 0,
            pointerEvents: expanded ? 'auto' : 'none',
            background:
              'radial-gradient(280px circle at 14% 0%, color-mix(in srgb, var(--accent-primary) 20%, transparent), transparent 70%), radial-gradient(220px circle at 92% 96%, color-mix(in srgb, var(--accent-secondary) 13%, transparent), transparent 70%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
            backdropFilter: 'blur(38px) saturate(195%)',
            WebkitBackdropFilter: 'blur(38px) saturate(195%)',
            border: morphPulse
              ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
              : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
            boxShadow: morphPulse
              ? '0 30px 78px -14px rgba(0, 0, 0, 0.78), 0 0 28px -8px color-mix(in srgb, var(--accent-primary) 42%, transparent), 0 0 0 1px rgba(255, 255, 255, 0.08) inset'
              : '0 34px 86px -18px rgba(0, 0, 0, 0.72), 0 0 0 1px rgba(255, 255, 255, 0.06) inset',
            color: 'var(--text-primary)',
            overflowX: 'hidden',
            overflowY: expanded && needsScroll ? 'auto' : 'hidden',
            transition: expanded
              ? [
                  'top 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                  'right 0.4s cubic-bezier(0.22, 1, 0.36, 1)',
                  'width 0.44s cubic-bezier(0.32, 1.16, 0.38, 1)',
                  'height 0.44s cubic-bezier(0.32, 1.12, 0.38, 1)',
                  'border-radius 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                  'opacity 0.18s ease',
                  'box-shadow 0.34s ease',
                  'border-color 0.34s ease'
                ].join(', ')
              : [
                  'top 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
                  'right 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
                  'width 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
                  'height 0.32s cubic-bezier(0.32, 0.72, 0, 1)',
                  'border-radius 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                  'opacity 0.2s ease 0.12s',
                  'box-shadow 0.26s ease',
                  'border-color 0.26s ease'
                ].join(', ')
          }}
          className="liquid-glass-surface absolute z-50 no-scrollbar"
        >
          <div
            ref={innerRef}
            style={{
              width: `${expandedW}px`,
              opacity: expanded ? 1 : 0,
              transform: expanded
                ? 'scale(1) translate3d(0, 0, 0)'
                : 'scale(0.86) translate3d(0, -12px, 0)',
              filter: expanded ? 'blur(0px)' : 'blur(6px)',
              transformOrigin: 'top right',
              transition: expanded
                ? 'opacity 0.26s ease 0.08s, transform 0.38s cubic-bezier(0.22, 1, 0.36, 1) 0.04s, filter 0.26s ease 0.06s'
                : 'opacity 0.14s ease, transform 0.26s cubic-bezier(0.32, 0.72, 0, 1), filter 0.16s ease'
            }}
            className="p-4 space-y-3.5"
          >
            {/* TOP HERO: LIVE ACTIVE THEME BADGE + DARK/LIGHT FILTER */}
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  style={{
                    background: `radial-gradient(circle at 30% 25%, ${currentTheme.accentSwatch}, ${currentTheme.canvasBg} 78%)`,
                    boxShadow: `0 6px 16px -4px color-mix(in srgb, ${currentTheme.accentSwatch} 65%, transparent), inset 0 1px 1px rgba(255,255,255,0.32)`
                  }}
                  className="w-8 h-8 rounded-[12px] flex items-center justify-center shrink-0"
                >
                  <Sparkles size={13} className="text-white drop-shadow-sm" />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-bold tracking-tight truncate leading-tight">
                    {currentTheme.name}
                  </div>
                  <div className="mt-1 flex items-center gap-1">
                    {[
                      currentTheme.accentSwatch,
                      asHex(currentTheme.syntax.keyword),
                      asHex(currentTheme.syntax.type),
                      asHex(currentTheme.syntax.string)
                    ].map((swatch, idx) => (
                      <span
                        key={idx}
                        style={{ backgroundColor: swatch }}
                        className="w-2 h-2 rounded-full"
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div
                style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                className="p-0.5 rounded-full inline-flex items-center gap-0.5 shrink-0"
              >
                {(
                  [
                    { id: 'all', label: pick('Tất cả', 'All'), icon: null },
                    { id: 'dark', label: pick('Tối', 'Dark'), icon: <Moon size={10} /> },
                    { id: 'light', label: pick('Sáng', 'Light'), icon: <Sun size={10} /> }
                  ] as const
                ).map((opt) => {
                  const active = filter === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setFilter(opt.id);
                      }}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--bg-panel)',
                              color: 'var(--text-primary)',
                              boxShadow: '0 2px 8px rgba(0, 0, 0, 0.24)'
                            }
                          : { color: 'var(--text-secondary)' }
                      }
                      className={`h-6 px-2 rounded-full text-[10px] inline-flex items-center gap-1 transition-all ${
                        active ? 'font-bold' : 'font-medium opacity-75 hover:opacity-100'
                      }`}
                    >
                      {opt.icon}
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SCULPTED 3-COLUMN MINI MACOS IDE THEME GALLERY */}
            <div className="grid grid-cols-3 gap-2">
              {filteredThemes.map((t) => {
                const selected = t.id === uiTheme;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      hapticLight();
                      onChangeUiTheme(t.id);
                      onNotify?.(`Theme: ${t.name}`);
                    }}
                    style={{
                      background: selected
                        ? `radial-gradient(110px circle at 50% 0%, color-mix(in srgb, ${t.accentSwatch} 22%, transparent), transparent 72%), var(--bg-panel-alt)`
                        : 'var(--bg-panel-alt)',
                      boxShadow: selected
                        ? `0 0 0 2px ${t.accentSwatch}, 0 10px 22px -10px ${t.accentSwatch}`
                        : 'inset 0 1px 0 color-mix(in srgb, var(--text-primary) 5%, transparent)'
                    }}
                    className="group p-1.5 rounded-[16px] text-left hover:-translate-y-0.5 hover:brightness-110 active:scale-95 transition-all space-y-1.5"
                  >
                    {/* Miniature macOS IDE Window */}
                    <div
                      style={{ backgroundColor: t.canvasBg }}
                      className="h-[48px] rounded-[10px] p-1 flex flex-col gap-1 relative overflow-hidden"
                    >
                      {/* Mini macOS Chrome Dots */}
                      <div className="flex items-center justify-between px-0.5">
                        <div className="flex items-center gap-[2.5px]">
                          <span className="w-[4px] h-[4px] rounded-full bg-rose-400/75" />
                          <span className="w-[4px] h-[4px] rounded-full bg-amber-400/75" />
                          <span className="w-[4px] h-[4px] rounded-full bg-emerald-400/75" />
                        </div>
                        <span
                          style={{ backgroundColor: t.accentSwatch }}
                          className="h-[3px] w-4 rounded-full opacity-75"
                        />
                      </div>

                      {/* Mini Split Sidebar + Syntax Code Lines */}
                      <div className="flex-1 flex gap-1 min-h-0">
                        <div
                          style={{ backgroundColor: t.bgSwatch }}
                          className="w-3.5 rounded-[4px] p-0.5 flex flex-col gap-0.5 shrink-0"
                        >
                          <span
                            className="block h-[2.5px] w-full rounded-full opacity-85"
                            style={{ backgroundColor: t.accentSwatch }}
                          />
                          <span
                            className="block h-[2px] w-3/4 rounded-full opacity-30"
                            style={{ backgroundColor: asHex(t.syntax.foreground) }}
                          />
                          <span
                            className="block h-[2px] w-2/3 rounded-full opacity-25"
                            style={{ backgroundColor: asHex(t.syntax.foreground) }}
                          />
                        </div>

                        <div
                          style={{ backgroundColor: t.bgSwatch }}
                          className="flex-1 rounded-[4px] px-1 py-0.5 flex flex-col justify-center gap-[3.5px]"
                        >
                          <div className="flex items-center gap-1">
                            <span
                              className="block h-[3px] w-3 rounded-full"
                              style={{ backgroundColor: asHex(t.syntax.keyword) }}
                            />
                            <span
                              className="block h-[3px] w-[18px] rounded-full"
                              style={{ backgroundColor: asHex(t.syntax.type) }}
                            />
                          </div>
                          <div className="flex items-center gap-1 pl-1">
                            <span
                              className="block h-[3px] w-5 rounded-full"
                              style={{ backgroundColor: asHex(t.syntax.string) }}
                            />
                            <span
                              className="block h-[3px] w-2 rounded-full"
                              style={{ backgroundColor: asHex(t.syntax.number) }}
                            />
                          </div>
                          <div className="flex items-center gap-1">
                            <span
                              className="block h-[2.5px] w-3.5 rounded-full opacity-55"
                              style={{ backgroundColor: asHex(t.syntax.foreground) }}
                            />
                          </div>
                        </div>
                      </div>

                      {selected && (
                        <span
                          style={{
                            backgroundColor: t.accentSwatch,
                            boxShadow: `0 2px 8px -1px ${t.accentSwatch}`
                          }}
                          className="absolute bottom-1 right-1 w-4 h-4 rounded-full flex items-center justify-center text-white"
                        >
                          <Check size={9} strokeWidth={3} />
                        </span>
                      )}
                    </div>

                    <div className="px-0.5 flex items-center justify-between gap-1">
                      <span
                        className="text-[10.5px] truncate"
                        style={{
                          color: selected ? 'var(--text-primary)' : 'var(--text-secondary)',
                          fontWeight: selected ? 700 : 500
                        }}
                      >
                        {t.shortName}
                      </span>
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{
                          backgroundColor: t.accentSwatch,
                          boxShadow: selected ? `0 0 8px ${t.accentSwatch}` : undefined
                        }}
                      />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* ACCENT COLOR ORBS CAPSULE */}
            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="px-3.5 py-2.5 rounded-[18px] flex items-center justify-between gap-2"
            >
              <span
                className="text-[11px] font-semibold shrink-0"
                style={{ color: 'var(--text-secondary)' }}
              >
                {pick('Màu nhấn', 'Accent')}
              </span>
              <div className="flex items-center gap-2">
                {ACCENT_PRESETS.map((ac) => {
                  const selected = accentColor === ac.id;
                  return (
                    <button
                      key={ac.id}
                      type="button"
                      onClick={() => {
                        hapticLight();
                        onChangeAccentColor(ac.id);
                      }}
                      style={{
                        background:
                          ac.id === 'auto'
                            ? 'conic-gradient(#3B82F6, #10B981, #8B5CF6, #EC4899, #F59E0B, #3B82F6)'
                            : ac.primary,
                        boxShadow: selected
                          ? `0 0 0 2px var(--bg-panel-alt), 0 0 0 3.75px ${ac.primary}`
                          : undefined
                      }}
                      className="w-[18px] h-[18px] rounded-full flex items-center justify-center hover:scale-110 active:scale-95 transition-transform"
                      title={
                        ac.id === 'auto'
                          ? pick('Tự động theo Theme', 'Auto (Theme Accent)')
                          : ac.label
                      }
                    >
                      {selected && (
                        <Check size={9.5} strokeWidth={3} className="text-white drop-shadow-sm" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* LAYOUT DENSITY VISUAL SEGMENTED CONTROL (BENTO · COMPACT · VS CODE) */}
            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="p-1 rounded-full grid grid-cols-3 gap-1"
            >
              {(
                [
                  { id: 'bento', label: 'Bento', icon: <LayoutGrid size={11} /> },
                  { id: 'compact', label: 'Compact', icon: <Columns2 size={11} /> },
                  { id: 'vscode', label: 'VS Code', icon: <Square size={10.5} /> }
                ] as const
              ).map((opt) => {
                const active = uiDensity === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      hapticLight();
                      onChangeUiDensity(opt.id);
                    }}
                    style={
                      active
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: '#FFFFFF',
                            boxShadow: '0 4px 14px -4px var(--accent-glow)'
                          }
                        : { color: 'var(--text-secondary)' }
                    }
                    className="h-7 rounded-full text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-all"
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {/* BOTTOM ACTIONS: ZEN MODE HERO CTA + APPEARANCE SETTINGS SHORTCUT */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onToggleFocusMode();
                  setOpen(false);
                }}
                style={{
                  background: isFocusMode
                    ? 'linear-gradient(135deg, var(--accent-primary) 0%, var(--accent-secondary) 100%)'
                    : 'radial-gradient(200px circle at 14% 50%, color-mix(in srgb, var(--accent-primary) 20%, transparent), transparent 72%), var(--bg-panel-alt)',
                  color: isFocusMode ? '#FFFFFF' : 'var(--text-primary)',
                  boxShadow: isFocusMode
                    ? '0 10px 24px -10px var(--accent-glow)'
                    : undefined
                }}
                className="arena-sheen-card flex-1 h-9 px-3.5 rounded-full text-[12px] font-bold flex items-center justify-center gap-1.5 hover:brightness-110 active:scale-95 transition-all overflow-hidden"
              >
                {isFocusMode ? (
                  <Minimize2 size={13} />
                ) : (
                  <Maximize2 size={13} style={{ color: 'var(--accent-primary)' }} />
                )}
                <span>
                  {isFocusMode
                    ? pick('Thoát Zen Mode', 'Exit Zen Mode')
                    : pick('Chế độ Tập trung (Zen)', 'Focus Mode (Zen)')}
                </span>
              </button>

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setOpen(false);
                    window.setTimeout(() => onOpenSettings(), 160);
                  }}
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    color: 'var(--text-secondary)'
                  }}
                  className="w-9 h-9 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 flex items-center justify-center transition-all shrink-0"
                  title={pick('Tùy chỉnh giao diện chi tiết', 'Customize Appearance')}
                >
                  <SlidersHorizontal size={14} />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
});
