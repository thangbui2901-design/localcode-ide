import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Layers, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { WorkspaceProfile, WorkspaceTemplate } from '../services/indexedDbWorkspace';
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

/** Borderless Apple-style Workspace pill + popover switcher (each workspace = independent IndexedDB). */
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
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [template, setTemplate] = useState<WorkspaceTemplate>('cpp');
  const [color, setColor] = useState(WORKSPACE_COLORS[1]);
  const [busy, setBusy] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const updatePos = () => {
      if (!triggerRef.current) return;
      const rect = triggerRef.current.getBoundingClientRect();
      if (rect.bottom < 40 || rect.top > window.innerHeight) {
        setOpen(false);
        return;
      }
      const menuWidth = 292;
      const left = Math.max(12, Math.min(rect.left, window.innerWidth - menuWidth - 12));
      setMenuPos({ top: rect.bottom + 8, left });
    };
    updatePos();
    const onScrollOrResize = (e: Event) => {
      // Allow scrolling inside the popover list itself without closing
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      updatePos();
    };
    window.addEventListener('resize', onScrollOrResize);
    window.addEventListener('scroll', onScrollOrResize, true);
    return () => {
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('scroll', onScrollOrResize, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        popoverRef.current &&
        !popoverRef.current.contains(target)
      ) {
        setOpen(false);
        setCreating(false);
        setEditingId(null);
        setConfirmDeleteId(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setCreating(false);
        setEditingId(null);
        setConfirmDeleteId(null);
      }
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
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

  return (
    <div className="relative inline-block">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          background: `radial-gradient(120px circle at 12% 50%, color-mix(in srgb, ${activeWorkspace.color} 18%, transparent), transparent 72%), var(--bg-panel)`,
          color: 'var(--text-primary)',
          boxShadow: '0 10px 26px -12px rgba(0, 0, 0, 0.45)'
        }}
        className="arena-sheen-card h-8 pl-2.5 pr-3 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-2 overflow-hidden hover:-translate-y-0.5 hover:brightness-110 active:scale-95 transition-all max-w-[240px]"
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
        <ChevronDown size={12.5} className={`shrink-0 opacity-60 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popoverRef}
            style={{
              position: 'fixed',
              top: menuPos.top,
              left: menuPos.left,
              background:
                'radial-gradient(240px circle at 15% 0%, color-mix(in srgb, var(--accent-primary) 13%, transparent), transparent 70%), var(--bg-panel)',
              color: 'var(--text-primary)',
              boxShadow: '0 24px 64px -12px rgba(0, 0, 0, 0.62)'
            }}
            className="z-[999] w-[292px] rounded-[22px] p-2.5 space-y-1.5 backdrop-blur-2xl arena-modal-bloom"
          >
          <div className="px-2 pt-1 pb-1.5 flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide opacity-60" style={{ color: 'var(--text-secondary)' }}>
            <Layers size={11} />
            <span>{pick('Workspaces', 'Workspaces')}</span>
          </div>

          <div className="max-h-[260px] overflow-y-auto no-scrollbar space-y-0.5">
            {workspaces.map((ws) => {
              const isActive = ws.id === activeWorkspace.id;
              const isDefault = ws.id === 'default';
              const displayName =
                isDefault && ws.name === 'Main Workspace' ? pick('Workspace chính', 'Main Workspace') : ws.name;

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
                    <button type="submit" className="w-6 h-6 rounded-full flex items-center justify-center text-emerald-400">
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
                  style={{ backgroundColor: isActive ? 'var(--bg-panel-alt)' : 'transparent' }}
                  className="group px-2 py-1.5 rounded-xl flex items-center gap-2 hover:bg-[var(--bg-panel-alt)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={async () => {
                      setOpen(false);
                      await onSwitch(ws.id);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left"
                  >
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: ws.color }} />
                    <span className="text-[12px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {displayName}
                    </span>
                    {isActive && <Check size={12} className="shrink-0" style={{ color: 'var(--accent-primary)' }} />}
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
              className="p-2.5 rounded-xl space-y-2"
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
                        boxShadow: color === c ? `0 0 0 2px var(--bg-panel-alt), 0 0 0 3.5px ${c}` : undefined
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
              onClick={() => setCreating(true)}
              style={{ color: 'var(--accent-primary)' }}
              className="w-full h-8 px-2.5 rounded-xl text-[11.5px] font-semibold flex items-center gap-1.5 hover:bg-[var(--bg-panel-alt)] transition-colors"
            >
              <Plus size={13} />
              <span>{pick('Workspace mới', 'New Workspace')}</span>
            </button>
          )}
          </div>,
          document.body
        )}
    </div>
  );
};
