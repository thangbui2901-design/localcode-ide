import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  FilePlus,
  FolderPlus,
  RefreshCw,
  Trash2,
  Pencil,
  Upload,
  ChevronRight,
  ChevronDown,
  X,
  Plus,
  MoreHorizontal,
  ImagePlus,
  Download,
  ExternalLink
} from 'lucide-react';
import { FileNode, WorkspaceFile } from '../types/ide';
import { FileTypeIcon } from './FileTypeIcon';
import { INTERNAL_WORKSPACE_DRAG_MIME } from './DynamicIslandLive';
import { useI18n } from '../utils/i18n';
import {
  isNativeIpadBridgeAvailable,
  presentNativeActionSheet,
  type NativeActionSheetOption
} from '../utils/nativeIpadBridge';
import { hapticMedium } from '../utils/iosNative';

interface ExplorerSidebarProps {
  tree: FileNode[];
  files: WorkspaceFile[];
  activeFile: WorkspaceFile | null;
  onSelectFile: (file: WorkspaceFile) => void;
  onCreateFile: (relPath: string) => Promise<void> | void;
  onCreateFolder: (relPath: string) => Promise<void> | void;
  onRenameEntry?: (oldPath: string, newPath: string) => Promise<void> | void;
  onImportCodeFiles?: (files: FileList) => Promise<void> | void;
  onImportAssets?: (files: FileList) => Promise<void> | void;
  onExportBackup?: () => void;
  onImportBackup?: (file: File) => void;
  onDeleteEntry: (relPath: string) => Promise<void> | void;
  onRefresh: () => void;
  onCloseMobile?: () => void;
  onQuickSendFileToIsland?: (file: WorkspaceFile, slot: 'drive' | 'ai' | 'shelf') => void;
  isOverlay?: boolean;
}

export const ExplorerSidebar: React.FC<ExplorerSidebarProps> = React.memo(({
  tree,
  files,
  activeFile,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onRenameEntry,
  onImportCodeFiles,
  onImportAssets,
  onExportBackup,
  onImportBackup,
  onDeleteEntry,
  onRefresh,
  onCloseMobile,
  onQuickSendFileToIsland,
  isOverlay
}) => {
  const { pick } = useI18n();
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [rootExpanded, setRootExpanded] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuMounted, setMenuMounted] = useState(false);
  const [menuExpanded, setMenuExpanded] = useState(false);
  const [menuHeight, setMenuHeight] = useState(210);
  const [ctxMenu, setCtxMenu] = useState<{
    node: FileNode;
    x: number;
    y: number;
  } | null>(null);
  const [ctxMounted, setCtxMounted] = useState(false);
  const [ctxVisible, setCtxVisible] = useState(false);
  const [renderedCtx, setRenderedCtx] = useState<{
    node: FileNode;
    x: number;
    y: number;
  } | null>(null);
  const [creating, setCreating] = useState<{
    type: 'file' | 'folder';
    parentPath: string;
  } | null>(null);
  const [draftName, setDraftName] = useState('');
  const [renaming, setRenaming] = useState<{
    oldPath: string;
    isFolder: boolean;
  } | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuInnerRef = useRef<HTMLDivElement | null>(null);
  const menuUnmountRef = useRef<number | null>(null);
  const ctxMenuRef = useRef<HTMLDivElement | null>(null);
  const ctxUnmountRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressFiredRef = useRef(false);

  // 2-way elastic spring morph for Workspace Options ("···") menu
  useEffect(() => {
    if (menuOpen) {
      if (menuUnmountRef.current) {
        window.clearTimeout(menuUnmountRef.current);
        menuUnmountRef.current = null;
      }
      setMenuMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (menuInnerRef.current) {
          setMenuHeight(Math.max(120, Math.ceil(menuInnerRef.current.scrollHeight)));
        }
        raf2 = window.requestAnimationFrame(() => setMenuExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    if (menuMounted) {
      setMenuExpanded(false);
      menuUnmountRef.current = window.setTimeout(() => {
        setMenuMounted(false);
        menuUnmountRef.current = null;
      }, 300);
    }
  }, [menuOpen]);

  // 2-way elastic spring lifecycle for file/folder right-click context menu
  useEffect(() => {
    if (ctxMenu) {
      if (ctxUnmountRef.current) {
        window.clearTimeout(ctxUnmountRef.current);
        ctxUnmountRef.current = null;
      }
      setRenderedCtx(ctxMenu);
      setCtxMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => setCtxVisible(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    if (ctxMounted) {
      setCtxVisible(false);
      ctxUnmountRef.current = window.setTimeout(() => {
        setCtxMounted(false);
        setRenderedCtx(null);
        ctxUnmountRef.current = null;
      }, 260);
    }
  }, [ctxMenu]);

  useEffect(() => {
    return () => {
      if (menuUnmountRef.current) window.clearTimeout(menuUnmountRef.current);
      if (ctxUnmountRef.current) window.clearTimeout(ctxUnmountRef.current);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen && !ctxMenu) return;
    const onDown = (e: MouseEvent) => {
      if (menuOpen && menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (ctxMenu && ctxMenuRef.current && !ctxMenuRef.current.contains(e.target as Node)) {
        setCtxMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setCtxMenu(null);
      }
    };
    const onDismissCtx = () => {
      if (ctxMenu) setCtxMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    window.addEventListener('resize', onDismissCtx);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('resize', onDismissCtx);
    };
  }, [menuOpen, ctxMenu]);

  const openNativeNodeActionSheet = (node: FileNode, anchorX?: number, anchorY?: number) => {
    const fObj = files.find((f) => f.path === node.path) || node.file;
    const actions: NativeActionSheetOption[] = [];
    if (node.type === 'folder') {
      actions.push({ id: 'new-file', title: pick('Tạo tệp mới ở đây', 'New File Here') });
      actions.push({ id: 'new-folder', title: pick('Tạo thư mục con', 'New Subfolder') });
    } else {
      actions.push({ id: 'open', title: pick('Mở tệp', 'Open File') });
      if (fObj && onQuickSendFileToIsland) {
        actions.push({ id: 'island-shelf', title: pick('Ghim vào Kệ tạm (Đảo nổi)', 'Pin to Shelf (Dynamic Island)') });
        actions.push({ id: 'island-drive', title: pick('Đẩy nhanh lên Google Drive', 'Quick Upload to Google Drive') });
        actions.push({ id: 'island-ai', title: pick('Hỏi Trợ lý AI về tệp này', 'Ask AI About This File') });
      }
    }
    if (onRenameEntry) {
      actions.push({ id: 'rename', title: pick('Đổi tên', 'Rename') });
    }
    actions.push({
      id: 'delete',
      title: node.type === 'folder' ? pick('Xóa thư mục', 'Delete Folder') : pick('Xóa tệp', 'Delete File'),
      style: 'destructive'
    });

    void presentNativeActionSheet({
      title: node.name,
      cancelTitle: pick('Hủy', 'Cancel'),
      actions,
      anchorX,
      anchorY
    }).then((res) => {
      if (!res || res.cancelled || !res.actionId) return;
      if (res.actionId === 'new-file') startCreate('file', node.path);
      else if (res.actionId === 'new-folder') startCreate('folder', node.path);
      else if (res.actionId === 'open' && fObj) onSelectFile(fObj);
      else if (res.actionId === 'island-shelf' && fObj) onQuickSendFileToIsland?.(fObj, 'shelf');
      else if (res.actionId === 'island-drive' && fObj) onQuickSendFileToIsland?.(fObj, 'drive');
      else if (res.actionId === 'island-ai' && fObj) onQuickSendFileToIsland?.(fObj, 'ai');
      else if (res.actionId === 'rename') startRename(node);
      else if (res.actionId === 'delete') onDeleteEntry(node.path);
    });
  };

  const openContextMenu = (e: React.MouseEvent, node: FileNode) => {
    e.preventDefault();
    e.stopPropagation();
    if (isNativeIpadBridgeAvailable()) {
      openNativeNodeActionSheet(node, e.clientX, e.clientY);
      return;
    }
    const menuW = 216;
    const menuH = node.type === 'folder' ? 218 : 228;
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
    const x = Math.max(12, Math.min(e.clientX, vw - menuW - 12));
    const y = Math.max(12, Math.min(e.clientY, vh - menuH - 12));
    setMenuOpen(false);
    setCtxMenu({ node, x, y });
  };

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  // Mặc định mở sẵn các thư mục cấp 1
  useEffect(() => {
    setExpandedFolders((prev) => {
      const next = { ...prev };
      tree.forEach((node) => {
        if (node.type === 'folder' && next[node.path] === undefined) {
          next[node.path] = true;
        }
      });
      return next;
    });
  }, [tree]);

  useEffect(() => {
    if (creating) {
      window.setTimeout(() => {
        inputRef.current?.focus();
      }, 20);
    }
  }, [creating]);

  useEffect(() => {
    if (renaming) {
      window.setTimeout(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      }, 20);
    }
  }, [renaming]);

  const startCreate = (type: 'file' | 'folder', parentPath = '') => {
    setRenaming(null);
    if (parentPath) {
      setExpandedFolders((prev) => ({ ...prev, [parentPath]: true }));
    }
    setDraftName('');
    setCreating({ type, parentPath });
  };

  const commitCreate = async () => {
    if (!creating) return;
    const trimmed = draftName.trim().replace(/^\/+|\/+$/g, '');
    const current = creating;
    setCreating(null);
    setDraftName('');

    if (!trimmed) return;
    const fullPath = current.parentPath ? `${current.parentPath}/${trimmed}` : trimmed;

    if (current.type === 'file') {
      await onCreateFile(fullPath);
    } else {
      await onCreateFolder(fullPath);
    }
  };

  const startRename = (node: FileNode) => {
    setCreating(null);
    setRenaming({ oldPath: node.path, isFolder: node.type === 'folder' });
    setRenameDraft(node.name);
  };

  const commitRename = async () => {
    if (!renaming) return;
    const current = renaming;
    const trimmed = renameDraft.trim().replace(/[\\/:*?"<>|]+/g, '');
    setRenaming(null);
    setRenameDraft('');

    if (!trimmed || !onRenameEntry) return;
    const parts = current.oldPath.split('/');
    parts[parts.length - 1] = trimmed;
    const nextPath = parts.join('/');
    if (nextPath !== current.oldPath) {
      await onRenameEntry(current.oldPath, nextPath);
    }
  };

  const renderInlineCreator = (depth: number) => {
    if (!creating) return null;
    const previewFileName = draftName.trim() || (creating.type === 'file' ? 'file.txt' : 'folder');

    return (
      <div
        style={{ paddingLeft: `${depth * 14 + 10}px` }}
        className="pr-2 py-1 flex items-center gap-1.5"
      >
        <FileTypeIcon
          fileName={previewFileName}
          isFolder={creating.type === 'folder'}
          size={16}
        />
        <input
          ref={inputRef}
          type="text"
          value={draftName}
          placeholder={
            creating.type === 'file'
              ? pick('vd: app.js, main.c...', 'e.g. app.js, main.c...')
              : pick('Tên thư mục...', 'Folder name...')
          }
          onChange={(e) => setDraftName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitCreate();
            } else if (e.key === 'Escape') {
              setCreating(null);
              setDraftName('');
            }
          }}
          onBlur={commitCreate}
          style={{
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)'
          }}
          className="flex-1 min-w-0 h-7 px-2 rounded-lg text-xs outline-none ring-1 ring-[var(--accent-primary)]"
        />
      </div>
    );
  };

  const renderNode = (node: FileNode, depth = 0) => {
    const isBeingRenamed = renaming?.oldPath === node.path;

    if (node.type === 'folder') {
      const isExpanded = Boolean(expandedFolders[node.path]);
      return (
        <div key={node.path}>
          <div
            onClick={() => {
              if (!isBeingRenamed) {
                setExpandedFolders((prev) => ({ ...prev, [node.path]: !isExpanded }));
              }
            }}
            onContextMenu={(e) => {
              if (!isBeingRenamed) openContextMenu(e, node);
            }}
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
            className="group h-8 pr-2 rounded-xl flex items-center justify-between gap-1 cursor-pointer hover:bg-[var(--bg-hover)] text-xs transition-colors"
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              <span style={{ color: 'var(--text-secondary)' }} className="shrink-0">
                {isExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </span>
              <FileTypeIcon fileName={node.name} isFolder isOpen={isExpanded} size={16} />
              {isBeingRenamed ? (
                <input
                  ref={renameInputRef}
                  type="text"
                  value={renameDraft}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      commitRename();
                    } else if (e.key === 'Escape') {
                      setRenaming(null);
                    }
                  }}
                  onBlur={commitRename}
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    color: 'var(--text-primary)'
                  }}
                  className="flex-1 min-w-0 h-6 px-1.5 rounded-md text-xs outline-none ring-1 ring-[var(--accent-primary)]"
                />
              ) : (
                <span
                  style={{ color: 'var(--text-primary)' }}
                  className="font-medium truncate"
                >
                  {node.name}
                </span>
              )}
            </div>

            {!isBeingRenamed && (
              <div
                className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => startCreate('file', node.path)}
                  className="p-1 rounded-md hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  title={pick('Tạo tệp trong thư mục này', 'New file in folder')}
                >
                  <FilePlus size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => startCreate('folder', node.path)}
                  className="p-1 rounded-md hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  title={pick('Tạo thư mục con', 'New subfolder')}
                >
                  <FolderPlus size={12} />
                </button>
                {onRenameEntry && (
                  <button
                    type="button"
                    onClick={() => startRename(node)}
                    className="p-1 rounded-md hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-sky-400"
                    title={pick('Đổi tên thư mục', 'Rename folder')}
                  >
                    <Pencil size={11} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onDeleteEntry(node.path)}
                  className="p-1 rounded-md hover:bg-rose-500/15 text-[var(--text-secondary)] hover:text-rose-500"
                  title={pick('Xóa thư mục', 'Delete folder')}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            )}
          </div>

          {isExpanded && (
            <div>
              {creating?.parentPath === node.path && renderInlineCreator(depth + 1)}
              {(node.children || []).map((child) => renderNode(child, depth + 1))}
            </div>
          )}
        </div>
      );
    }

    const isSelected = activeFile?.path === node.path;
    const fileObj = files.find((f) => f.path === node.path) || node.file;

    return (
      <div
        key={node.path}
        draggable={!isBeingRenamed && Boolean(fileObj)}
        onDragStart={(e) => {
          if (isBeingRenamed || !fileObj) return;
          e.dataTransfer.setData(INTERNAL_WORKSPACE_DRAG_MIME, node.path);
          e.dataTransfer.setData('text/plain', node.name);
          e.dataTransfer.effectAllowed = 'copy';
          window.dispatchEvent(
            new CustomEvent('lci:internal-file-drag', {
              detail: { active: true, filePath: node.path, fileName: node.name }
            })
          );
        }}
        onDragEnd={() => {
          window.dispatchEvent(
            new CustomEvent('lci:internal-file-drag', { detail: { active: false } })
          );
        }}
        aria-selected={isSelected}
        onTouchStart={(e) => {
          if (isBeingRenamed || !fileObj) return;
          longPressFiredRef.current = false;
          clearLongPressTimer();
          const touch = e.touches[0];
          const tx = touch?.clientX ?? 160;
          const ty = touch?.clientY ?? 220;
          longPressTimerRef.current = window.setTimeout(() => {
            longPressTimerRef.current = null;
            longPressFiredRef.current = true;
            hapticMedium();
            if (isNativeIpadBridgeAvailable()) {
              openNativeNodeActionSheet(node, tx, ty);
            } else {
              const menuW = 216;
              const menuH = 228;
              const vw = typeof window !== 'undefined' ? window.innerWidth : 390;
              const vh = typeof window !== 'undefined' ? window.innerHeight : 844;
              setCtxMenu({
                node,
                x: Math.max(12, Math.min(tx, vw - menuW - 12)),
                y: Math.max(12, Math.min(ty, vh - menuH - 12))
              });
            }
          }, 340);
        }}
        onTouchMove={clearLongPressTimer}
        onTouchEnd={clearLongPressTimer}
        onTouchCancel={clearLongPressTimer}
        onClick={() => {
          if (longPressFiredRef.current) {
            longPressFiredRef.current = false;
            return;
          }
          if (!isBeingRenamed && fileObj) onSelectFile(fileObj);
        }}
        onContextMenu={(e) => {
          if (!isBeingRenamed) openContextMenu(e, node);
        }}
        title={pick('Bấm để mở · Kéo lên Đảo nổi để đẩy Google Drive / Hỏi AI / Ghim Kệ tạm', 'Click to open · Drag to Dynamic Island for Drive / AI / Shelf')}
        style={{
          paddingLeft: `${depth * 14 + 20}px`,
          backgroundColor: isSelected ? 'var(--bg-panel-alt)' : undefined,
          color: isSelected ? 'var(--text-primary)' : 'var(--text-secondary)'
        }}
        className={`group h-8 pr-2.5 rounded-[10px] flex items-center justify-between gap-1.5 cursor-pointer text-[13px] transition-colors relative ${
          isSelected
            ? 'font-semibold'
            : 'hover:bg-[var(--bg-panel-alt)]/65 hover:text-[var(--text-primary)]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <FileTypeIcon fileName={node.name} size={15} />
          {isBeingRenamed ? (
            <input
              ref={renameInputRef}
              type="text"
              value={renameDraft}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setRenameDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitRename();
                } else if (e.key === 'Escape') {
                  setRenaming(null);
                }
              }}
              onBlur={commitRename}
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-primary)'
              }}
              className="flex-1 min-w-0 h-6 px-1.5 rounded-md text-xs outline-none ring-1 ring-[var(--accent-primary)]"
            />
          ) : (
            <>
              <span className="truncate">{node.name}</span>
              {fileObj?.dirty && (
                <span
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                />
              )}
            </>
          )}
        </div>

        {!isBeingRenamed && (
          <div
            className="opacity-70 sm:opacity-0 sm:group-hover:opacity-100 flex items-center gap-0.5 shrink-0 transition-opacity"
            onClick={(e) => e.stopPropagation()}
          >
            {onRenameEntry && (
              <button
                type="button"
                onClick={() => startRename(node)}
                className="p-1 rounded-md hover:bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                title={pick('Đổi tên tệp', 'Rename file')}
              >
                <Pencil size={11} />
              </button>
            )}
            <button
              type="button"
              onClick={() => onDeleteEntry(node.path)}
              className="p-1 rounded-md hover:bg-rose-500/15 text-[var(--text-secondary)] hover:text-rose-400"
              title={pick('Xóa tệp', 'Delete file')}
            >
              <Trash2 size={12} />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="h-full flex flex-col overflow-hidden select-none">
      {/* Editorial Minimal Header: "Explorer" + "+" + "···" (giống hệt ảnh mẫu) */}
      <div className="px-4 pt-3.5 pb-2.5 flex items-center justify-between gap-2 shrink-0 relative">
        <span
          style={{ color: 'var(--text-primary)' }}
          className="text-[15px] font-medium tracking-tight"
        >
          Explorer
        </span>

        <div className="flex items-center gap-0.5" ref={menuRef}>
          <button
            type="button"
            onClick={() => {
              setRootExpanded(true);
              startCreate('file', '');
            }}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-lg hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
            title={pick('Tạo tệp mới', 'New File')}
          >
            <Plus size={16} strokeWidth={1.8} />
          </button>

          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            style={{ color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-lg hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
            title={pick('Tùy chọn Workspace', 'Workspace Options')}
          >
            <MoreHorizontal size={16} strokeWidth={1.8} />
          </button>

          {(isOverlay || onCloseMobile) && (
            <button
              type="button"
              onClick={onCloseMobile}
              style={{ color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-lg hover:bg-[var(--bg-elevated)] hover:text-rose-400 flex items-center justify-center transition-colors"
              title={pick('Đóng', 'Close')}
            >
              <X size={15} />
            </button>
          )}

          {menuMounted && (
            <div
              style={{
                width: menuExpanded ? 216 : 36,
                height: menuExpanded ? menuHeight : 32,
                borderRadius: menuExpanded ? 20 : 12,
                opacity: menuExpanded ? 1 : 0,
                background:
                  'radial-gradient(200px circle at 85% 0%, color-mix(in srgb, var(--accent-primary) 14%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 94%, transparent)',
                backdropFilter: 'blur(32px) saturate(190%)',
                WebkitBackdropFilter: 'blur(32px) saturate(190%)',
                boxShadow: menuExpanded
                  ? '0 22px 54px -14px rgba(0, 0, 0, 0.48), 0 0 0 1px color-mix(in srgb, var(--text-primary) 9%, transparent)'
                  : '0 8px 20px -8px rgba(0, 0, 0, 0.25)',
                color: 'var(--text-primary)',
                transformOrigin: 'top right',
                transform: menuExpanded
                  ? 'translate3d(0, 0, 0) scale(1)'
                  : 'translate3d(4px, -10px, 0) scale(0.92)',
                transition: menuExpanded
                  ? 'width 0.4s cubic-bezier(0.32, 1.16, 0.38, 1), height 0.42s cubic-bezier(0.32, 1.14, 0.38, 1), border-radius 0.36s cubic-bezier(0.22, 1, 0.36, 1), transform 0.38s cubic-bezier(0.32, 1.16, 0.38, 1), opacity 0.2s ease'
                  : 'width 0.26s cubic-bezier(0.32, 0.72, 0, 1), height 0.26s cubic-bezier(0.32, 0.72, 0, 1), border-radius 0.24s ease, transform 0.24s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.18s ease',
                willChange: 'width, height, transform, opacity'
              }}
              className="liquid-glass-surface absolute right-3 top-11 z-50 overflow-hidden"
            >
              <div
                ref={menuInnerRef}
                style={{
                  width: 216,
                  opacity: menuExpanded ? 1 : 0,
                  filter: menuExpanded ? 'blur(0px)' : 'blur(6px)',
                  transform: menuExpanded ? 'scale(1)' : 'scale(0.92)',
                  transition: menuExpanded
                    ? 'opacity 0.24s ease 0.05s, filter 0.26s ease 0.04s, transform 0.34s cubic-bezier(0.22, 1, 0.36, 1)'
                    : 'opacity 0.14s ease, filter 0.14s ease, transform 0.18s ease'
                }}
                className="p-1.5 space-y-0.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setRootExpanded(true);
                    startCreate('folder', '');
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                >
                  <FolderPlus size={14} style={{ color: 'var(--text-secondary)' }} />
                  <span>{pick('Tạo thư mục mới', 'New Folder')}</span>
                </button>

                {onImportCodeFiles && (
                  <label className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer">
                    <Upload size={14} style={{ color: 'var(--text-secondary)' }} />
                    <span>{pick('Nhập tệp code lẻ', 'Import Code Files')}</span>
                    <input
                      type="file"
                      multiple
                      accept=".cpp,.cc,.cxx,.c,.h,.hpp,.java,.cs,.sql,.py,.html,.htm,.css,.js,.mjs,.jsx,.ts,.tsx,.json,.md,.txt"
                      className="hidden"
                      onChange={(e) => {
                        setMenuOpen(false);
                        if (e.target.files && e.target.files.length > 0) {
                          onImportCodeFiles(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                )}

                {onImportAssets && (
                  <label className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer">
                    <ImagePlus size={14} style={{ color: 'var(--text-secondary)' }} />
                    <span>{pick('Import Ảnh / Font', 'Import Image / Font')}</span>
                    <input
                      type="file"
                      multiple
                      accept="image/*,.json,.woff,.woff2,.ttf,.otf"
                      className="hidden"
                      onChange={(e) => {
                        setMenuOpen(false);
                        if (e.target.files && e.target.files.length > 0) {
                          onImportAssets(e.target.files);
                          e.target.value = '';
                        }
                      }}
                    />
                  </label>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onRefresh();
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                >
                  <RefreshCw size={14} style={{ color: 'var(--text-secondary)' }} />
                  <span>{pick('Làm mới danh sách', 'Refresh Tree')}</span>
                </button>

                {(onExportBackup || onImportBackup) && (
                  <div className="my-1 h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />
                )}

                {onExportBackup && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onExportBackup();
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                  >
                    <Download size={14} style={{ color: 'var(--text-secondary)' }} />
                    <span>{pick('Sao lưu Workspace', 'Export Backup')}</span>
                  </button>
                )}

                {onImportBackup && (
                  <label className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors cursor-pointer">
                    <Upload size={14} style={{ color: 'var(--text-secondary)' }} />
                    <span>{pick('Khôi phục JSON', 'Restore JSON')}</span>
                    <input
                      type="file"
                      accept=".json"
                      className="hidden"
                      onChange={(e) => {
                        setMenuOpen(false);
                        const f = e.target.files?.[0];
                        if (f) onImportBackup(f);
                      }}
                    />
                  </label>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Cây thư mục & tệp bắt đầu từ gốc "Workspace" giống hệt "Portfolio project" */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 pb-3 space-y-0.5">
        <button
          type="button"
          onClick={() => setRootExpanded((v) => !v)}
          style={{ color: 'var(--text-primary)' }}
          className="w-full h-8 px-2 rounded-xl flex items-center gap-2 text-[13px] font-medium hover:bg-[var(--bg-hover)]/40 transition-colors"
        >
          <span style={{ color: 'var(--text-secondary)' }} className="shrink-0">
            {rootExpanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
          </span>
          <span className="truncate opacity-90">Code With You</span>
          <span
            style={{ color: 'var(--text-secondary)' }}
            className="ml-auto text-[11px] opacity-60 font-mono"
          >
            {files.length}
          </span>
        </button>

        {rootExpanded && (
          <div className="space-y-0.5">
            {creating?.parentPath === '' && renderInlineCreator(1)}
            {tree.map((node) => renderNode(node, 1))}
          </div>
        )}
      </div>

      {/* 2-WAY ELASTIC RIGHT-CLICK CONTEXT MENU */}
      {ctxMounted &&
        renderedCtx &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={ctxMenuRef}
            onContextMenu={(e) => e.preventDefault()}
            style={{
              left: renderedCtx.x,
              top: renderedCtx.y,
              width: 216,
              background:
                'radial-gradient(200px circle at 18% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 94%, transparent)',
              backdropFilter: 'blur(24px) saturate(185%)',
              WebkitBackdropFilter: 'blur(24px) saturate(185%)',
              contain: 'layout paint',
              boxShadow:
                '0 24px 58px -14px rgba(0, 0, 0, 0.52), 0 0 0 1px color-mix(in srgb, var(--text-primary) 9%, transparent)',
              color: 'var(--text-primary)',
              transformOrigin: 'top left',
              opacity: ctxVisible ? 1 : 0,
              transform: ctxVisible
                ? 'translate3d(0, 0, 0) scale(1)'
                : 'translate3d(-4px, -8px, 0) scale(0.86)',
              transition: ctxVisible
                ? 'transform 0.34s cubic-bezier(0.32, 1.18, 0.38, 1), opacity 0.18s ease'
                : 'transform 0.2s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.14s ease',
              willChange: 'transform, opacity'
            }}
            className="liquid-glass-surface fixed z-[160] rounded-[18px] p-1.5 space-y-0.5 select-none"
          >
            <div className="px-2.5 py-1.5 flex items-center gap-2 min-w-0">
              <FileTypeIcon
                fileName={renderedCtx.node.name}
                isFolder={renderedCtx.node.type === 'folder'}
                isOpen={renderedCtx.node.type === 'folder'}
                size={14}
              />
              <span className="text-[11.5px] font-semibold truncate opacity-85">
                {renderedCtx.node.name}
              </span>
            </div>
            <div className="my-0.5 h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

            {renderedCtx.node.type === 'folder' ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const p = renderedCtx.node.path;
                    setCtxMenu(null);
                    startCreate('file', p);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                >
                  <FilePlus size={13.5} style={{ color: 'var(--accent-primary)' }} />
                  <span>{pick('Tạo tệp mới ở đây', 'New File Here')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const p = renderedCtx.node.path;
                    setCtxMenu(null);
                    startCreate('folder', p);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                >
                  <FolderPlus size={13.5} style={{ color: 'var(--text-secondary)' }} />
                  <span>{pick('Tạo thư mục con', 'New Subfolder')}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    const targetNode = renderedCtx.node;
                    setCtxMenu(null);
                    const fObj = files.find((f) => f.path === targetNode.path) || targetNode.file;
                    if (fObj) onSelectFile(fObj);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                >
                  <ExternalLink size={13.5} style={{ color: 'var(--accent-primary)' }} />
                  <span>{pick('Mở tệp', 'Open File')}</span>
                </button>
                {onQuickSendFileToIsland && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const targetNode = renderedCtx.node;
                        setCtxMenu(null);
                        const fObj = files.find((f) => f.path === targetNode.path) || targetNode.file;
                        if (fObj) onQuickSendFileToIsland(fObj, 'shelf');
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                    >
                      <Upload size={13.5} style={{ color: '#FBBF24' }} />
                      <span>{pick('Ghim vào Kệ tạm', 'Pin to Shelf')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const targetNode = renderedCtx.node;
                        setCtxMenu(null);
                        const fObj = files.find((f) => f.path === targetNode.path) || targetNode.file;
                        if (fObj) onQuickSendFileToIsland(fObj, 'drive');
                      }}
                      className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
                    >
                      <Upload size={13.5} style={{ color: '#38BDF8' }} />
                      <span>{pick('Đẩy lên Google Drive', 'Upload to Drive')}</span>
                    </button>
                  </>
                )}
              </>
            )}

            {onRenameEntry && (
              <button
                type="button"
                onClick={() => {
                  const targetNode = renderedCtx.node;
                  setCtxMenu(null);
                  startRename(targetNode);
                }}
                className="w-full px-2.5 py-2 rounded-xl text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-elevated)] transition-colors"
              >
                <Pencil size={13.5} style={{ color: '#A78BFA' }} />
                <span>{pick('Đổi tên', 'Rename')}</span>
              </button>
            )}

            <div className="my-0.5 h-px" style={{ backgroundColor: 'var(--border-subtle)' }} />

            <button
              type="button"
              onClick={() => {
                const p = renderedCtx.node.path;
                setCtxMenu(null);
                onDeleteEntry(p);
              }}
              className="w-full px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2.5 text-rose-400 hover:bg-rose-500/15 transition-colors"
            >
              <Trash2 size={13.5} />
              <span>
                {renderedCtx.node.type === 'folder'
                  ? pick('Xóa thư mục', 'Delete Folder')
                  : pick('Xóa tệp', 'Delete File')}
              </span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
});
