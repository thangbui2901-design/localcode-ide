import React, { useEffect, useRef, useState } from 'react';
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
  Download
} from 'lucide-react';
import { FileNode, WorkspaceFile } from '../types/ide';
import { FileTypeIcon } from './FileTypeIcon';
import { useI18n } from '../utils/i18n';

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
  isOverlay?: boolean;
}

export const ExplorerSidebar: React.FC<ExplorerSidebarProps> = ({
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
  isOverlay
}) => {
  const { pick } = useI18n();
  const [expandedFolders, setExpandedFolders] = useState<Record<string, boolean>>({});
  const [rootExpanded, setRootExpanded] = useState(true);
  const [menuOpen, setMenuOpen] = useState(false);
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

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [menuOpen]);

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
        aria-selected={isSelected}
        onClick={() => {
          if (!isBeingRenamed && fileObj) onSelectFile(fileObj);
        }}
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

          {menuOpen && (
            <div
              style={{
                backgroundColor: 'var(--bg-panel)',
                boxShadow:
                  '0 20px 50px -12px rgba(0, 0, 0, 0.38), 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent)',
                color: 'var(--text-primary)'
              }}
              className="absolute right-3 top-11 w-52 rounded-2xl p-1.5 z-50 ios-popover-enter space-y-0.5"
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
                    accept=".cpp,.cc,.cxx,.c,.h,.hpp,.py,.html,.htm,.css,.js,.mjs,.json,.md,.txt"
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
    </div>
  );
};
