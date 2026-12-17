import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { WorkspaceProfile, WorkspaceTemplate } from '../services/indexedDbWorkspace';
import { hapticLight } from '../utils/iosNative';
import { useI18n } from '../utils/i18n';

const WORKSPACE_COLORS = ['#0A84FF', '#30D158', '#FF9F0A', '#BF5AF2', '#FF375F', '#64D2FF'];

interface WorkspaceSwitcherProps {
  workspaces: WorkspaceProfile[];
  activeWorkspace: WorkspaceProfile;
  onSwitch: (id: string) => void | Promise<void>;
  onCreate: (name: string, template: WorkspaceTemplate, color: string) => void | Promise<void>;
  onRename: (id: string, nextName: string) => void;
  onDelete: (id: string) => void | Promise<void>;
}

interface SwitcherGeom {
  trigTop: number;
  trigLeft: number;
  trigW: number;
  trigH: number;
  menuTop: number;
  menuLeft: number;
  menuW: number;
}

/**
 * Borderless Apple-style Workspace pill + fluid 2-way elastic spring morph popover
 * (portaled onto document.body, matches FloatingPiP / HeaderTimer / QuickTheme physics).
 */
export const WorkspaceSwitcher: React.FC<WorkspaceSwitcherProps> = ({
  workspaces,
  activeWorkspace,
  onSwitch,
  onCreate,
  onRename,
  onDelete
}) => {
  const { pick } = useI18n();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [morphPulse, setMorphPulse] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [template, setTemplate] = useState<WorkspaceTemplate>('cpp');
  const [color, setColor] = useState(WORKSPACE_COLORS[1]);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [geom, setGeom] = useState<SwitcherGeom | null>(null);
  const [contentHeight, setContentHeight] = useState<number>(210);

  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const unmountTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);

  const measureTrigger = (): SwitcherGeom | null => {
    if (!triggerRef.current) return null;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const menuW = Math.min(296, Math.max(256, vw - 24));
    const menuLeft = Math.max(12, Math.min(rect.left, vw - menuW - 12));
    return {
      trigTop: rect.top,
      trigLeft: rect.left,
      trigW: rect.width,
      trigH: rect.height,
      menuTop: rect.bottom + 8,
      menuLeft,
      menuW
    };
  };

  useLayoutEffect(() => {
    const triggerPulse = () => {
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      setMorphPulse(true);
      pulseTimerRef.current = window.setTimeout(() => setMorphPulse(false), 400);
    };

    if (open) {
      if (unmountTimerRef.current) {
        window.clearTimeout(unmountTimerRef.current);
        unmountTimerRef.current = null;
      }
      const nextGeom = measureTrigger();
      if (nextGeom) setGeom(nextGeom);
      setMounted(true);
      triggerPulse();

      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (innerRef.current && innerRef.current.scrollHeight > 60) {
          setContentHeight(innerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => setExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (mounted) {
      const latestGeom = measureTrigger();
      if (latestGeom) setGeom(latestGeom);
      triggerPulse();
      setExpanded(false);
      unmountTimerRef.current = window.setTimeout(() => {
        unmountTimerRef.current = null;
        setMounted(false);
        setCreating(false);
        setEditingId(null);
        setConfirmDeleteId(null);
      }, 340);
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

  // Track inner height smoothly when opening Create form, Rename input, or Delete prompt
  useEffect(() => {
    if (!mounted) return;
    const el = innerRef.current;
    if (!el) return;
    const measure = () => {
      if (el.scrollHeight > 60) setContentHeight(el.scrollHeight);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mounted, creating, editingId, confirmDeleteId, workspaces.length]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = (e: Event) => {
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      if (rect.bottom < 40 || rect.top > window.innerHeight) {
        setOpen(false);
        return;
      }
      const next = measureTrigger();
      if (next) setGeom(next);
    };
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const templates: Array<{ id: WorkspaceTemplate; label: string }> = [
    { id: 'cpp', label: 'C++' },
    { id: 'python', label: 'Python' },
    { id: 'web', label: 'Web' },
    { id: 'empty', label: pick('Trống', 'Empty') }
  ];

  const submitCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim() || busy) return;
    setBusy(true);
    try {
      await onCreate(newName.trim(), template, color);
      setNewName('');
      setCreating(false);
      setOpen(false);
    } finally {
      setBusy(false);
    }
  };

  const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
  const maxMenuH = geom ? Math.max(220, vh - geom.menuTop - 16) : 440;
  const expandedH = Math.min(contentHeight, maxMenuH);
  const needsScroll = contentHeight > maxMenuH;

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          hapticLight();
          setOpen((v) => !v);
        }}
        style={{
          background: `radial-gradient(120px circle at 12% 50%, color-mix(in srgb, ${activeWorkspace.color} 18%, transparent), transparent 72%), var(--bg-panel)`,
          color: 'var(--text-primary)',
          boxShadow: open
            ? '0 0 0 1px color-mix(in srgb, var(--accent-primary) 36%, transparent), 0 10px 26px -12px rgba(0, 0, 0, 0.45)'
            : '0 10px 26px -12px rgba(0, 0, 0, 0.45)',
          transform: morphPulse ? 'scale(0.96)' : 'scale(1)',
          transition: 'transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.24s ease'
        }}
        className="arena-sheen-card h-8 pl-2.5 pr-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-2 overflow-hidden hover:-translate-y-0.5 hover:brightness-110 active:scale-95 max-w-[240px]"
        title={pick('Chuyển Workspace', 'Switch Workspace')}
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{
            backgroundColor: activeWorkspace.color,
            boxShadow: `0 0 8px ${activeWorkspace.color}88`
          }}
        />
        <span className="truncate">
          {activeWorkspace.id === 'default' && activeWorkspace.name === 'Main Workspace'
            ? pick('Workspace chính', 'Main Workspace')
            : activeWorkspace.name}
        </span>
        <ChevronDown
          size={12.5}
          style={{
            color: open ? 'var(--accent-primary)' : undefined,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s ease'
          }}
          className="shrink-0 opacity-65"
        />
      </button>

      {mounted &&
        geom &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'fixed',
              top: `${expanded ? geom.menuTop : geom.trigTop}px`,
              left: `${expanded ? geom.menuLeft : geom.trigLeft}px`,
              width: `${expanded ? geom.menuW : geom.trigW}px`,
              height: `${expanded ? expandedH : geom.trigH}px`,
              borderRadius: expanded ? '24px' : '16px',
              opacity: expanded ? 1 : 0,
              pointerEvents: expanded ? 'auto' : 'none',
              zIndex: 999,
              background:
                'radial-gradient(240px circle at 15% 0%, color-mix(in srgb, var(--accent-primary) 18%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
              backdropFilter: 'blur(34px) saturate(195%)',
              WebkitBackdropFilter: 'blur(34px) saturate(195%)',
              border: morphPulse
                ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
              color: 'var(--text-primary)',
              boxShadow: morphPulse
                ? '0 26px 68px -12px rgba(0, 0, 0, 0.72), 0 0 26px -8px color-mix(in srgb, var(--accent-primary) 40%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
                : '0 26px 66px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
              overflowX: 'hidden',
              overflowY: expanded && needsScroll ? 'auto' : 'hidden',
              transition: expanded
                ? [
                    'top 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                    'left 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                    'width 0.42s cubic-bezier(0.32, 1.16, 0.38, 1)',
                    'height 0.42s cubic-bezier(0.32, 1.12, 0.38, 1)',
                    'border-radius 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                    'opacity 0.18s ease',
                    'box-shadow 0.32s ease',
                    'border-color 0.32s ease'
                  ].join(', ')
                : [
                    'top 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                    'left 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                    'width 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                    'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                    'border-radius 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                    'opacity 0.18s ease 0.1s',
                    'box-shadow 0.24s ease',
                    'border-color 0.24s ease'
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
                  : 'scale(0.88) translate3d(0, -10px, 0)',
                filter: expanded ? 'blur(0px)' : 'blur(6px)',
                transformOrigin: 'top left',
                transition: expanded
                  ? 'opacity 0.24s ease 0.06s, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.03s, filter 0.24s ease 0.05s'
                  : 'opacity 0.14s ease, transform 0.24s cubic-bezier(0.32, 0.72, 0, 1), filter 0.14s ease'
              }}
              className="p-2.5 space-y-1.5"
            >
              <div
                className="px-2 pt-1 pb-1 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide opacity-60"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Layers size={11} />
                <span>{pick('Workspaces', 'Workspaces')}</span>
              </div>

              <div className="max-h-[260px] overflow-y-auto no-scrollbar space-y-0.5">
                {workspaces.map((ws) => {
                  const isActive = ws.id === activeWorkspace.id;
                  const isDefault = ws.id === 'default';
                  const displayName =
                    isDefault && ws.name === 'Main Workspace'
                      ? pick('Workspace chính', 'Main Workspace')
                      : ws.name;

                  if (editingId === ws.id) {
                    return (
                      <form
                        key={ws.id}
                        onSubmit={(e) => {
                          e.preventDefault();
                          onRename(ws.id, editValue);
                          setEditingId(null);
                        }}
                        className="flex items-center gap-1 px-1.5 py-1"
                      >
                        <input
                          autoFocus
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                          className="flex-1 h-7 px-2.5 rounded-full text-[11.5px] outline-none select-text"
                        />
                        <button
                          type="submit"
                          className="w-6 h-6 rounded-full flex items-center justify-center text-emerald-400"
                        >
                          <Check size={12} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="w-6 h-6 rounded-full flex items-center justify-center opacity-60"
                        >
                          <X size={12} />
                        </button>
                      </form>
                    );
                  }

                  if (confirmDeleteId === ws.id) {
                    return (
                      <div
                        key={ws.id}
                        style={{ backgroundColor: 'rgba(244, 63, 94, 0.1)' }}
                        className="px-2.5 py-2 rounded-xl space-y-1.5"
                      >
                        <div className="text-[11px] text-rose-400 font-semibold leading-snug">
                          {pick(
                            `Xóa vĩnh viễn "${displayName}" và toàn bộ tệp bên trong?`,
                            `Permanently delete "${displayName}" and all its files?`
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              setConfirmDeleteId(null);
                              await onDelete(ws.id);
                            }}
                            className="h-6 px-2.5 rounded-full bg-rose-500 text-white text-[10.5px] font-bold"
                          >
                            {pick('Xóa', 'Delete')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-6 px-2 text-[10.5px] opacity-70"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {pick('Hủy', 'Cancel')}
                          </button>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={ws.id}
                      style={{
                        backgroundColor: isActive
                          ? 'color-mix(in srgb, var(--accent-primary) 13%, var(--bg-panel-alt))'
                          : 'transparent'
                      }}
                      className="group px-2.5 py-1.5 rounded-[13px] flex items-center gap-2 hover:bg-[var(--bg-panel-alt)] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={async () => {
                          hapticLight();
                          setOpen(false);
                          await onSwitch(ws.id);
                        }}
                        className="flex-1 min-w-0 flex items-center gap-2 text-left"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{
                            backgroundColor: ws.color,
                            boxShadow: isActive ? `0 0 8px ${ws.color}` : undefined
                          }}
                        />
                        <span
                          className={`text-[12px] truncate ${isActive ? 'font-bold' : 'font-medium'}`}
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {displayName}
                        </span>
                        {isActive && (
                          <span
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              boxShadow: '0 4px 10px -3px var(--accent-glow)'
                            }}
                            className="w-4 h-4 rounded-full text-white flex items-center justify-center shrink-0 ml-auto"
                          >
                            <Check size={9.5} strokeWidth={3} />
                          </span>
                        )}
                      </button>
                      <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(ws.id);
                            setEditValue(displayName);
                          }}
                          className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel)]"
                          style={{ color: 'var(--text-secondary)' }}
                          title={pick('Đổi tên', 'Rename')}
                        >
                          <Pencil size={11} />
                        </button>
                        {!isDefault && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ws.id)}
                            className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-panel)] text-rose-400"
                            title={pick('Xóa Workspace', 'Delete workspace')}
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {creating ? (
                <form
                  onSubmit={submitCreate}
                  style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                  className="p-2.5 rounded-[16px] space-y-2"
                >
                  <input
                    autoFocus
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder={pick('Tên Workspace (vd: Đồ án Web)...', 'Workspace name (e.g. Web Project)...')}
                    style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                    className="w-full h-8 px-3 rounded-full text-[11.5px] outline-none select-text"
                  />
                  <div className="ios-segment-track p-0.5 rounded-full flex items-center gap-0.5">
                    {templates.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setTemplate(t.id)}
                        style={template === t.id ? undefined : { color: 'var(--text-secondary)' }}
                        className={`flex-1 h-6 rounded-full text-[10.5px] ${
                          template === t.id ? 'ios-segment-active font-semibold' : 'font-medium'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {WORKSPACE_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setColor(c)}
                          style={{
                            backgroundColor: c,
                            boxShadow:
                              color === c ? `0 0 0 2px var(--bg-panel-alt), 0 0 0 3.5px ${c}` : undefined
                          }}
                          className="w-4 h-4 rounded-full transition-shadow"
                        />
                      ))}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCreating(false)}
                        className="h-7 px-2 text-[10.5px] opacity-70"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {pick('Hủy', 'Cancel')}
                      </button>
                      <button
                        type="submit"
                        disabled={!newName.trim() || busy}
                        style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                        className="h-7 px-3 rounded-full text-[11px] font-bold disabled:opacity-45"
                      >
                        {busy ? '...' : pick('Tạo', 'Create')}
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setCreating(true);
                  }}
                  style={{ color: 'var(--accent-primary)' }}
                  className="w-full h-8 px-2.5 rounded-[13px] text-[11.5px] font-semibold flex items-center gap-1.5 hover:bg-[var(--bg-panel-alt)] transition-colors"
                >
                  <Plus size={13} />
                  <span>{pick('Workspace mới', 'New Workspace')}</span>
                </button>
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
