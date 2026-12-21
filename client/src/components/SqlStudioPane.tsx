import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Database,
  Table2,
  Play,
  Search,
  Copy,
  Check,
  Download,
  Trash2,
  X,
  PanelBottom,
  PanelRight,
  PictureInPicture2,
  ChevronDown,
  ChevronUp,
  KeyRound,
  Link2,
  Sparkles,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Plus,
  CheckCircle2,
  Layers,
  GitFork,
  Eye,
  Zap,
  Rows3,
  Upload,
  HardDriveDownload,
  CloudUpload,
  MoreHorizontal
} from 'lucide-react';
import type { SqlExecutionPayload, SqlSchemaTable, SqlTableResult } from '../services/sqlRunner';
import { SqlErDiagram } from './SqlErDiagram';
import { GoogleDriveLogo } from './GoogleDriveLogo';
import { hapticLight } from '../utils/iosNative';
import { useI18n } from '../utils/i18n';

const EMPTY_SQL_TABLES: SqlTableResult[] = [];
const EMPTY_SQL_SCHEMA: SqlSchemaTable[] = [];
const EMPTY_SQL_PREVIEWS: Record<string, SqlTableResult> = {};

interface SqlStudioPaneProps {
  sqlResult: SqlExecutionPayload | null;
  isRunning: boolean;
  fileName?: string;
  hasSelection?: boolean;
  selectionRange?: { startLine: number; endLine: number } | null;
  importedDbName?: string | null;
  onImportSqliteFile?: (file: File) => void;
  onOpenDriveSqlite?: () => void;
  onSaveSqliteToDrive?: (bytes: Uint8Array, suggestedName: string) => Promise<void> | void;
  onClearImportedDb?: () => void;
  onRunAll: () => void;
  onRunSelection?: () => void;
  onClear: () => void;
  onInsertSqlToken?: (text: string) => void;
  onAskAiError?: () => void;
  onClose?: () => void;
  isSheet?: boolean;
  dockPosition?: 'bottom' | 'right';
  onToggleDockPosition?: () => void;
  onPopOutPip?: () => void;
}

function sqlTableToMarkdown(table: SqlTableResult): string {
  const esc = (v: string | number | null) =>
    v === null ? 'NULL' : String(v).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const header = `| ${table.columns.map(esc).join(' | ')} |`;
  const sep = `| ${table.columns.map(() => '---').join(' | ')} |`;
  const body = table.rows.map((r) => `| ${r.map(esc).join(' | ')} |`);
  return [header, sep, ...body].join('\n');
}

function downloadSqlTableCsv(table: SqlTableResult, idx: number, fileName?: string): void {
  const csvCell = (val: string | number | null) => {
    if (val === null) return '';
    const s = String(val);
    if (/[",\r\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [
    table.columns.map(csvCell).join(','),
    ...table.rows.map((r) => r.map(csvCell).join(','))
  ];
  const base = (fileName || 'query').replace(/\.sql$/i, '').replace(/[^\w.-]+/g, '_');
  const blob = new Blob([`\uFEFF${lines.join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${base}_result_${idx + 1}.csv`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function downloadSqliteBinary(bytes: Uint8Array, fileName?: string): void {
  const base = (fileName || 'database').replace(/\.(?:sql|sqlite3?|db)$/i, '').replace(/[^\w.-]+/g, '_');
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy.buffer], { type: 'application/x-sqlite3' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${base}.sqlite`;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const SqlStudioPane: React.FC<SqlStudioPaneProps> = ({
  sqlResult,
  isRunning,
  fileName,
  hasSelection = false,
  selectionRange = null,
  importedDbName = null,
  onImportSqliteFile,
  onOpenDriveSqlite,
  onSaveSqliteToDrive,
  onClearImportedDb,
  onRunAll,
  onRunSelection,
  onClear,
  onInsertSqlToken,
  onAskAiError,
  onClose,
  isSheet = false,
  dockPosition = 'bottom',
  onToggleDockPosition,
  onPopOutPip
}) => {
  const { pick } = useI18n();
  const [activeTab, setActiveTab] = useState<string>('result-0');
  const [diagramMode, setDiagramMode] = useState<'erd' | 'cards'>('erd');
  const [selectedBrowseTable, setSelectedBrowseTable] = useState<string>('');
  const [expanded, setExpanded] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortState, setSortState] = useState<{ colIdx: number; dir: 'asc' | 'desc' } | null>(null);
  const [copiedMd, setCopiedMd] = useState(false);
  const [copiedCellKey, setCopiedCellKey] = useState<string | null>(null);
  const [insertedHint, setInsertedHint] = useState<string | null>(null);
  const [savingDriveDb, setSavingDriveDb] = useState(false);
  const tabBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const sqliteFileInputRef = useRef<HTMLInputElement | null>(null);
  const toolsBtnRef = useRef<HTMLButtonElement | null>(null);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const toolsInnerRef = useRef<HTMLDivElement | null>(null);
  const toolsUnmountTimerRef = useRef<number | null>(null);
  const toolsPulseTimerRef = useRef<number | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [toolsMounted, setToolsMounted] = useState(false);
  const [toolsExpanded, setToolsExpanded] = useState(false);
  const [toolsMorphPulse, setToolsMorphPulse] = useState(false);
  const [toolsHeight, setToolsHeight] = useState(280);
  const [toolsAnchor, setToolsAnchor] = useState<{
    left: number;
    top: number;
    bottom: number;
    openUp: boolean;
  } | null>(null);
  const [tabPill, setTabPill] = useState<{ left: number; width: number; ready: boolean }>({
    left: 0,
    width: 0,
    ready: false
  });

  useEffect(() => {
    const triggerPulse = () => {
      if (toolsPulseTimerRef.current) window.clearTimeout(toolsPulseTimerRef.current);
      setToolsMorphPulse(true);
      toolsPulseTimerRef.current = window.setTimeout(() => setToolsMorphPulse(false), 380);
    };
    if (toolsOpen) {
      if (toolsUnmountTimerRef.current) {
        window.clearTimeout(toolsUnmountTimerRef.current);
        toolsUnmountTimerRef.current = null;
      }
      setToolsMounted(true);
      triggerPulse();
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (toolsInnerRef.current && toolsInnerRef.current.scrollHeight > 40) {
          setToolsHeight(toolsInnerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => setToolsExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }
    if (toolsMounted) {
      triggerPulse();
      setToolsExpanded(false);
      toolsUnmountTimerRef.current = window.setTimeout(() => {
        toolsUnmountTimerRef.current = null;
        setToolsMounted(false);
      }, 320);
    }
    return () => {
      if (toolsUnmountTimerRef.current) {
        window.clearTimeout(toolsUnmountTimerRef.current);
        toolsUnmountTimerRef.current = null;
      }
    };
  }, [toolsOpen, toolsMounted]);

  useEffect(() => {
    if (!toolsMounted) return;
    const el = toolsInnerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      if (el.scrollHeight > 40) setToolsHeight(el.scrollHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [toolsMounted]);

  useEffect(() => {
    return () => {
      if (toolsPulseTimerRef.current) window.clearTimeout(toolsPulseTimerRef.current);
      if (toolsUnmountTimerRef.current) window.clearTimeout(toolsUnmountTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!toolsOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (toolsMenuRef.current?.contains(target) || toolsBtnRef.current?.contains(target)) return;
      setToolsOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    const onResize = () => setToolsOpen(false);
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [toolsOpen]);

  const handleToggleToolsMenu = () => {
    hapticLight();
    if (toolsOpen) {
      setToolsOpen(false);
      return;
    }
    const rect = toolsBtnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const menuW = 244;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const estH = 310;
    const openUp = rect.bottom + estH > vh - 12 && rect.top > vh - rect.bottom;
    const left = Math.max(10, Math.min(vw - menuW - 10, rect.right - menuW));
    setToolsAnchor({
      left,
      top: rect.bottom + 8,
      bottom: vh - rect.top + 8,
      openUp
    });
    setToolsOpen(true);
  };

  const tables = sqlResult?.tables ?? EMPTY_SQL_TABLES;
  const schema = sqlResult?.schema ?? EMPTY_SQL_SCHEMA;
  const tablePreviews = sqlResult?.tablePreviews ?? EMPTY_SQL_PREVIEWS;
  const hasError = Boolean(sqlResult?.errorMessage);

  // Reset tab & default browse table whenever a new SQL execution finishes
  useEffect(() => {
    setSortState(null);
    setSearchQuery('');
    if (schema.length > 0) {
      setSelectedBrowseTable((prev) =>
        prev && schema.some((t) => t.name === prev) ? prev : schema[0].name
      );
    } else {
      setSelectedBrowseTable('');
    }
    if (tables.length > 0) {
      setActiveTab('result-0');
    } else if (hasError) {
      setActiveTab('result-0');
    } else if (schema.length > 0 && activeTab.startsWith('result-')) {
      setActiveTab('browse');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sqlResult]);

  useEffect(() => {
    if (searchOpen) {
      window.setTimeout(() => searchInputRef.current?.focus(), 40);
    } else {
      setSearchQuery('');
    }
  }, [searchOpen]);

  const tabItems = useMemo(() => {
    const items: Array<{
      id: string;
      label: string;
      count?: number;
      kind: 'result' | 'browse' | 'diagram';
    }> = [];
    if (tables.length <= 1) {
      items.push({
        id: 'result-0',
        label: pick('Kết quả', 'Results'),
        count: tables[0]?.rows.length,
        kind: 'result'
      });
    } else {
      tables.forEach((tbl, idx) => {
        items.push({
          id: `result-${idx}`,
          label: `#${idx + 1}`,
          count: tbl.rows.length,
          kind: 'result'
        });
      });
    }
    items.push({
      id: 'browse',
      label: pick('Dữ liệu bảng', 'Tables'),
      count: schema.length > 0 ? schema.length : undefined,
      kind: 'browse'
    });
    items.push({
      id: 'diagram',
      label: 'Diagram',
      kind: 'diagram'
    });
    return items;
  }, [tables, schema.length, pick]);

  const activeTableIndex = useMemo(() => {
    if (!activeTab.startsWith('result-')) return -1;
    const idx = parseInt(activeTab.slice('result-'.length), 10);
    return Number.isNaN(idx) ? 0 : idx;
  }, [activeTab]);

  const activeBrowseSchema = useMemo(
    () => schema.find((t) => t.name === selectedBrowseTable) || schema[0] || null,
    [schema, selectedBrowseTable]
  );

  const activeTable: SqlTableResult | null = useMemo(() => {
    if (activeTab === 'browse') {
      const targetName = activeBrowseSchema?.name || selectedBrowseTable;
      return targetName ? tablePreviews[targetName] || null : null;
    }
    return activeTableIndex >= 0 && activeTableIndex < tables.length
      ? tables[activeTableIndex]
      : null;
  }, [activeTab, activeBrowseSchema, selectedBrowseTable, tablePreviews, activeTableIndex, tables]);

  const handleOpenBrowseTable = (tableName: string) => {
    setSelectedBrowseTable(tableName);
    setSortState(null);
    setSearchQuery('');
    setActiveTab('browse');
  };

  const tabSig = tabItems.map((t) => `${t.id}:${t.count ?? ''}:${t.label}`).join('|');

  useLayoutEffect(() => {
    const measure = () => {
      const btn = tabBtnRefs.current[activeTab];
      if (!btn) return;
      const nextLeft = btn.offsetLeft;
      const nextWidth = btn.offsetWidth;
      setTabPill((prev) =>
        prev.ready && prev.left === nextLeft && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth, ready: true }
      );
    };
    measure();
    const raf = window.requestAnimationFrame(measure);
    window.addEventListener('resize', measure);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', measure);
    };
  }, [activeTab, tabSig, dockPosition]);

  const numericCols = useMemo(() => {
    if (!activeTable) return [];
    return activeTable.columns.map(
      (_, cIdx) =>
        activeTable.rows.length > 0 &&
        activeTable.rows.every((r) => r[cIdx] === null || typeof r[cIdx] === 'number')
    );
  }, [activeTable]);

  const displayedRows = useMemo(() => {
    if (!activeTable) return [];
    const q = searchQuery.trim().toLowerCase();
    let indexed = activeTable.rows.map((row, origIdx) => ({ row, origIdx }));

    if (q) {
      indexed = indexed.filter(({ row }) =>
        row.some((cell) => (cell === null ? 'null' : String(cell).toLowerCase()).includes(q))
      );
    }

    if (sortState && sortState.colIdx < activeTable.columns.length) {
      const { colIdx, dir } = sortState;
      const mult = dir === 'asc' ? 1 : -1;
      indexed = [...indexed].sort((a, b) => {
        const va = a.row[colIdx];
        const vb = b.row[colIdx];
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        if (typeof va === 'number' && typeof vb === 'number') {
          return (va - vb) * mult;
        }
        return String(va).localeCompare(String(vb), undefined, { numeric: true }) * mult;
      });
    }

    return indexed;
  }, [activeTable, searchQuery, sortState]);

  const handleToggleSort = (colIdx: number) => {
    setSortState((prev) => {
      if (!prev || prev.colIdx !== colIdx) return { colIdx, dir: 'asc' };
      if (prev.dir === 'asc') return { colIdx, dir: 'desc' };
      return null;
    });
  };

  const handleCopyMarkdown = async () => {
    if (!activeTable) return;
    await navigator.clipboard.writeText(sqlTableToMarkdown(activeTable));
    setCopiedMd(true);
    window.setTimeout(() => setCopiedMd(false), 1500);
  };

  const handleCopyCell = async (key: string, val: string | number | null) => {
    try {
      await navigator.clipboard.writeText(val === null ? 'NULL' : String(val));
      setCopiedCellKey(key);
      window.setTimeout(() => setCopiedCellKey((prev) => (prev === key ? null : prev)), 1100);
    } catch {
      // ignore
    }
  };

  const handleInsertOrCopy = async (token: string, label?: string) => {
    if (onInsertSqlToken) {
      onInsertSqlToken(token);
      setInsertedHint(label || token);
      window.setTimeout(() => setInsertedHint(null), 1300);
      return;
    }
    try {
      await navigator.clipboard.writeText(token);
      setInsertedHint(label || token);
      window.setTimeout(() => setInsertedHint(null), 1300);
    } catch {
      // ignore
    }
  };

  const isApplePlatform =
    typeof navigator !== 'undefined' &&
    /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const runShortcutLabel = isApplePlatform ? '⌘Enter' : 'Ctrl+Enter';

  return (
    <div
      style={{
        background:
          'radial-gradient(320px circle at 6% 0%, rgba(6, 182, 212, 0.11), transparent 68%), radial-gradient(240px circle at 96% 100%, rgba(16, 185, 129, 0.06), transparent 68%), var(--bg-panel)',
        color: 'var(--text-primary)'
      }}
      className={`flex flex-col select-none ${
        isSheet
          ? expanded
            ? 'h-[80dvh] max-h-[calc(100dvh-56px)]'
            : 'h-[58dvh] max-h-[calc(100dvh-64px)]'
          : 'h-full min-h-0'
      }`}
    >
      {/* ==================== APPLE LIQUID GLASS SQL STUDIO HEADER ==================== */}
      <div className="h-12 px-3 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0 flex-1 flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          {/* SQL Studio Emblem */}
          <div
            style={{
              background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.2), rgba(56, 189, 248, 0.14))',
              color: '#22D3EE'
            }}
            className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
            title="SQLite 3 Studio (Offline)"
          >
            <Database size={13.5} />
          </div>

          {/* Elastic Sliding Pill Switcher (Results / Result #1..N / Schema) */}
          <div
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="relative inline-flex items-center p-[3px] rounded-full shrink-0"
          >
            {tabPill.ready && tabPill.width > 0 && (
              <div
                aria-hidden="true"
                style={{
                  backgroundColor: 'var(--bg-panel)',
                  boxShadow:
                    '0 4px 14px -5px rgba(0, 0, 0, 0.42), inset 0 1px 0 color-mix(in srgb, var(--text-primary) 8%, transparent)',
                  transform: `translate3d(${tabPill.left}px, 0, 0)`,
                  width: tabPill.width,
                  transition:
                    'transform 0.34s cubic-bezier(0.32, 1.18, 0.38, 1), width 0.3s cubic-bezier(0.22, 1, 0.36, 1)',
                  willChange: 'transform, width'
                }}
                className="pointer-events-none absolute left-0 top-[3px] bottom-[3px] rounded-full z-0"
              />
            )}
            {tabItems.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  ref={(el) => {
                    tabBtnRefs.current[tab.id] = el;
                  }}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab.id);
                    setSortState(null);
                  }}
                  style={{
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                  }}
                  className={`relative z-10 h-7 px-3 rounded-full flex items-center gap-1.5 text-[11.5px] transition-colors shrink-0 ${
                    active ? 'font-semibold' : 'font-medium opacity-75 hover:opacity-100'
                  }`}
                >
                  {tab.kind === 'diagram' ? (
                    <GitFork size={11.5} className={active ? 'text-cyan-400' : ''} />
                  ) : tab.kind === 'browse' ? (
                    <Rows3 size={11.5} className={active ? 'text-cyan-400' : ''} />
                  ) : (
                    <Table2 size={11.5} className={active ? 'text-cyan-400' : ''} />
                  )}
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' && (
                    <span
                      style={{
                        backgroundColor: active
                          ? 'rgba(6, 182, 212, 0.16)'
                          : 'var(--bg-elevated)',
                        color: active ? '#22D3EE' : 'var(--text-secondary)'
                      }}
                      className="px-1.5 py-px rounded-full text-[9.5px] font-mono font-bold tabular-nums"
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Run Selection Contextual Pill */}
          {hasSelection && onRunSelection && (
            <button
              type="button"
              onClick={onRunSelection}
              disabled={isRunning}
              style={{
                backgroundColor: 'rgba(6, 182, 212, 0.18)',
                color: '#22D3EE'
              }}
              className="h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0 disabled:opacity-50"
              title={pick('Chỉ chạy đoạn SQL đang bôi đen', 'Run highlighted SQL only')}
            >
              <Play size={10} fill="currentColor" />
              <span>
                {pick('Chạy đoạn chọn', 'Run Selection')}
                {selectionRange
                  ? selectionRange.startLine === selectionRange.endLine
                    ? ` · L${selectionRange.startLine}`
                    : ` · L${selectionRange.startLine}–${selectionRange.endLine}`
                  : ''}
              </span>
            </button>
          )}
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Expandable Inline Table Filter Search */}
          {activeTable && activeTable.rows.length > 0 && (
            <div
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className={`h-7 rounded-full flex items-center transition-all duration-200 overflow-hidden ${
                searchOpen ? 'w-36 sm:w-44 px-2.5 gap-1.5' : 'w-7 justify-center'
              }`}
            >
              <button
                type="button"
                onClick={() => setSearchOpen((v) => !v)}
                style={{ color: searchQuery ? '#22D3EE' : 'var(--text-secondary)' }}
                className="shrink-0 hover:text-[var(--text-primary)]"
                title={pick('Lọc dòng trong bảng', 'Filter table rows')}
              >
                <Search size={12} />
              </button>
              {searchOpen && (
                <>
                  <input
                    ref={searchInputRef}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={pick('Lọc dữ liệu...', 'Filter rows...')}
                    style={{ color: 'var(--text-primary)' }}
                    className="flex-1 min-w-0 bg-transparent text-[11.5px] outline-none placeholder:opacity-50 select-text"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      style={{ color: 'var(--text-secondary)' }}
                      className="shrink-0 hover:text-[var(--text-primary)]"
                    >
                      <X size={11} />
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {/* Ask AI Pill on SQL Error */}
          {hasError && onAskAiError && !isRunning && (
            <button
              type="button"
              onClick={onAskAiError}
              style={{
                background:
                  'linear-gradient(135deg, color-mix(in srgb, var(--accent-primary) 22%, var(--bg-panel-alt)) 0%, color-mix(in srgb, var(--accent-secondary) 18%, var(--bg-panel-alt)) 100%)',
                color: 'var(--accent-primary)'
              }}
              className="h-7 px-3 rounded-full text-[11px] font-bold flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all shrink-0"
            >
              <Sparkles size={11.5} />
              <span>{pick('Hỏi AI', 'Ask AI')}</span>
            </button>
          )}

          {/* Hidden local SQLite picker (kept mounted outside morph popup) */}
          {onImportSqliteFile && (
            <input
              ref={sqliteFileInputRef}
              type="file"
              accept=".sqlite,.sqlite3,.db,.s3db"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportSqliteFile(f);
                e.target.value = '';
              }}
            />
          )}

          {/* Compact Utility Pill Cluster (Actions grouped inside Liquid Glass morph popup) */}
          <div
            style={{ backgroundColor: 'var(--bg-panel-alt)' }}
            className="flex items-center gap-0.5 p-[3px] rounded-full"
          >
            <button
              ref={toolsBtnRef}
              type="button"
              onClick={handleToggleToolsMenu}
              title={pick('Công cụ CSDL & Xuất kết quả', 'Database & Export Tools')}
              style={{
                backgroundColor: toolsOpen
                  ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel))'
                  : 'transparent',
                color: toolsOpen ? 'var(--accent-primary)' : 'var(--text-secondary)',
                transform: toolsMorphPulse ? 'scale(0.88)' : 'scale(1)',
                transition:
                  'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), background-color 0.2s ease, color 0.2s ease'
              }}
              className="relative w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-90"
            >
              <MoreHorizontal size={12.5} className={savingDriveDb ? 'animate-pulse' : ''} />
              {(importedDbName || savingDriveDb) && (
                <span
                  style={{
                    backgroundColor: savingDriveDb ? '#38BDF8' : '#22D3EE',
                    boxShadow: '0 0 0 1.5px var(--bg-panel-alt)'
                  }}
                  className={`pointer-events-none absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full ${
                    savingDriveDb ? 'animate-pulse' : ''
                  }`}
                />
              )}
            </button>

            {toolsMounted &&
              toolsAnchor &&
              typeof document !== 'undefined' &&
              createPortal(
                (() => {
                  const menuW = 244;
                  const menuH = Math.max(96, toolsHeight);
                  const hasDbBytes = Boolean(sqlResult?.dbBytes && sqlResult.dbBytes.byteLength > 0);
                  const hasDbActions = Boolean(onImportSqliteFile || onOpenDriveSqlite || hasDbBytes);
                  const hairline = 'color-mix(in srgb, var(--text-primary) 6%, transparent)';
                  return (
                    <div
                      ref={toolsMenuRef}
                      onClick={(e) => e.stopPropagation()}
                      onPointerDown={(e) => e.stopPropagation()}
                      style={{
                        position: 'fixed',
                        left: `${toolsExpanded ? toolsAnchor.left : toolsAnchor.left + menuW - 24}px`,
                        top: toolsAnchor.openUp
                          ? undefined
                          : `${toolsExpanded ? toolsAnchor.top : toolsAnchor.top - 10}px`,
                        bottom: toolsAnchor.openUp
                          ? `${toolsExpanded ? toolsAnchor.bottom : toolsAnchor.bottom - 10}px`
                          : undefined,
                        width: `${toolsExpanded ? menuW : 24}px`,
                        height: `${toolsExpanded ? menuH : 24}px`,
                        borderRadius: toolsExpanded ? '24px' : '12px',
                        opacity: toolsExpanded ? 1 : 0,
                        pointerEvents: toolsExpanded ? 'auto' : 'none',
                        zIndex: 9998,
                        background:
                          'radial-gradient(240px circle at 85% 0%, color-mix(in srgb, var(--accent-primary) 19%, transparent), transparent 72%), radial-gradient(180px circle at 10% 100%, color-mix(in srgb, var(--accent-secondary) 11%, transparent), transparent 70%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
                        backdropFilter: 'blur(36px) saturate(195%)',
                        WebkitBackdropFilter: 'blur(36px) saturate(195%)',
                        border: toolsMorphPulse
                          ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                          : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
                        boxShadow: toolsMorphPulse
                          ? '0 26px 68px -12px rgba(0, 0, 0, 0.74), 0 0 26px -8px color-mix(in srgb, var(--accent-primary) 40%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
                          : '0 26px 66px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
                        color: 'var(--text-primary)',
                        overflow: 'hidden',
                        transition: toolsExpanded
                          ? [
                              'left 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                              'top 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                              'bottom 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                              'width 0.4s cubic-bezier(0.32, 1.16, 0.38, 1)',
                              'height 0.4s cubic-bezier(0.32, 1.12, 0.38, 1)',
                              'border-radius 0.34s cubic-bezier(0.22, 1, 0.36, 1)',
                              'opacity 0.16s ease',
                              'box-shadow 0.3s ease',
                              'border-color 0.3s ease'
                            ].join(', ')
                          : [
                              'left 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                              'top 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                              'bottom 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                              'width 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                              'height 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                              'border-radius 0.26s cubic-bezier(0.32, 0.72, 0, 1)',
                              'opacity 0.16s ease 0.09s',
                              'box-shadow 0.22s ease',
                              'border-color 0.22s ease'
                            ].join(', ')
                      }}
                      className="liquid-glass-surface fixed select-none"
                    >
                      <div
                        ref={toolsInnerRef}
                        style={{
                          width: `${menuW}px`,
                          opacity: toolsExpanded ? 1 : 0,
                          transform: toolsExpanded
                            ? 'scale(1) translate3d(0, 0, 0)'
                            : `scale(0.88) translate3d(0, ${toolsAnchor.openUp ? '10px' : '-10px'}, 0)`,
                          filter: toolsExpanded ? 'blur(0px)' : 'blur(6px)',
                          transformOrigin: toolsAnchor.openUp ? 'bottom right' : 'top right',
                          transition: toolsExpanded
                            ? 'opacity 0.22s ease 0.05s, transform 0.34s cubic-bezier(0.22, 1, 0.36, 1) 0.02s, filter 0.22s ease 0.04s'
                            : 'opacity 0.12s ease, transform 0.22s cubic-bezier(0.32, 0.72, 0, 1), filter 0.12s ease'
                        }}
                        className="p-2 space-y-0.5"
                      >
                        {hasDbActions && (
                          <>
                            <div className="px-2.5 pt-1 pb-1 text-[9.5px] font-bold uppercase tracking-[0.06em] opacity-50">
                              {pick('Cơ sở dữ liệu', 'Database')}
                            </div>
                            {onImportSqliteFile && (
                              <button
                                type="button"
                                onClick={() => {
                                  hapticLight();
                                  setToolsOpen(false);
                                  sqliteFileInputRef.current?.click();
                                }}
                                className="w-full px-2.5 py-2 rounded-[13px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                              >
                                <span
                                  style={{ backgroundColor: 'rgba(6, 182, 212, 0.16)', color: '#22D3EE' }}
                                  className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                                >
                                  <Upload size={13} />
                                </span>
                                <span className="truncate">{pick('Mở .sqlite / .db từ máy', 'Import .sqlite / .db')}</span>
                              </button>
                            )}
                            {onOpenDriveSqlite && (
                              <button
                                type="button"
                                onClick={() => {
                                  hapticLight();
                                  setToolsOpen(false);
                                  onOpenDriveSqlite();
                                }}
                                className="w-full px-2.5 py-2 rounded-[13px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                              >
                                <span
                                  style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                                  className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                                >
                                  <GoogleDriveLogo size={13.5} />
                                </span>
                                <span className="truncate">{pick('Mở từ Google Drive', 'Open from Google Drive')}</span>
                              </button>
                            )}
                            {hasDbBytes && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticLight();
                                    setToolsOpen(false);
                                    downloadSqliteBinary(sqlResult!.dbBytes!, importedDbName || fileName);
                                  }}
                                  className="w-full px-2.5 py-2 rounded-[13px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                                >
                                  <span
                                    style={{ backgroundColor: 'rgba(16, 185, 129, 0.16)', color: '#34D399' }}
                                    className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                                  >
                                    <HardDriveDownload size={13} />
                                  </span>
                                  <span className="truncate">{pick('Tải tệp .sqlite về máy', 'Export .sqlite file')}</span>
                                </button>
                                {onSaveSqliteToDrive && (
                                  <button
                                    type="button"
                                    disabled={savingDriveDb}
                                    onClick={async () => {
                                      if (!sqlResult?.dbBytes || savingDriveDb) return;
                                      hapticLight();
                                      setToolsOpen(false);
                                      setSavingDriveDb(true);
                                      try {
                                        await onSaveSqliteToDrive(
                                          sqlResult.dbBytes,
                                          importedDbName || fileName || 'database'
                                        );
                                      } finally {
                                        setSavingDriveDb(false);
                                      }
                                    }}
                                    className="w-full px-2.5 py-2 rounded-[13px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left disabled:opacity-55"
                                  >
                                    <span
                                      style={{ backgroundColor: 'rgba(56, 189, 248, 0.16)', color: '#38BDF8' }}
                                      className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                                    >
                                      <CloudUpload size={13} className={savingDriveDb ? 'animate-pulse' : ''} />
                                    </span>
                                    <span className="truncate">
                                      {savingDriveDb
                                        ? pick('Đang lưu lên Drive...', 'Saving to Drive...')
                                        : pick('Lưu lên Google Drive', 'Save to Google Drive')}
                                    </span>
                                  </button>
                                )}
                              </>
                            )}
                          </>
                        )}

                        {activeTable && (
                          <>
                            {hasDbActions && <div className="my-1.5 mx-2 h-px" style={{ backgroundColor: hairline }} />}
                            <div className="px-2.5 pt-0.5 pb-1 text-[9.5px] font-bold uppercase tracking-[0.06em] opacity-50">
                              {pick('Kết quả', 'Export')}
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                hapticLight();
                                handleCopyMarkdown();
                                setToolsOpen(false);
                              }}
                              className="w-full px-2.5 py-2 rounded-[13px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                            >
                              <span
                                style={{
                                  backgroundColor: copiedMd
                                    ? 'rgba(16, 185, 129, 0.16)'
                                    : 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
                                  color: copiedMd ? '#34D399' : 'var(--accent-primary)'
                                }}
                                className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                              >
                                {copiedMd ? <Check size={13} /> : <Copy size={13} />}
                              </span>
                              <span className="truncate">
                                {copiedMd ? pick('Đã chép Markdown', 'Copied Markdown') : pick('Chép bảng Markdown', 'Copy Markdown')}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                hapticLight();
                                downloadSqlTableCsv(
                                  activeTable,
                                  activeTab === 'browse' ? 0 : Math.max(0, activeTableIndex),
                                  activeTab === 'browse' ? activeTable.title : fileName
                                );
                                setToolsOpen(false);
                              }}
                              className="w-full px-2.5 py-2 rounded-[13px] text-[12px] font-semibold flex items-center gap-2.5 hover:bg-[var(--bg-panel-alt)] active:scale-[0.98] transition-all text-left"
                            >
                              <span
                                style={{ backgroundColor: 'rgba(6, 182, 212, 0.16)', color: '#22D3EE' }}
                                className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                              >
                                <Download size={13} />
                              </span>
                              <span className="truncate">{pick('Xuất tệp .csv', 'Export .csv')}</span>
                            </button>
                          </>
                        )}

                        <div className="my-1.5 mx-2 h-px" style={{ backgroundColor: hairline }} />

                        <button
                          type="button"
                          onClick={() => {
                            hapticLight();
                            setToolsOpen(false);
                            onClear();
                          }}
                          className="w-full px-2.5 py-2 rounded-[13px] text-[12px] font-semibold flex items-center gap-2.5 text-rose-400 hover:bg-rose-500/10 active:scale-[0.98] transition-all text-left"
                        >
                          <span
                            style={{ backgroundColor: 'rgba(244, 63, 94, 0.16)' }}
                            className="w-7 h-7 rounded-[10px] flex items-center justify-center shrink-0"
                          >
                            <Trash2 size={13} />
                          </span>
                          <span className="truncate">{pick('Xóa kết quả', 'Clear results')}</span>
                        </button>

                        {importedDbName && (
                          <div
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              boxShadow: 'inset 0 1px 0 color-mix(in srgb, var(--text-primary) 5%, transparent)'
                            }}
                            className="mt-1.5 px-2.5 py-2 rounded-[14px] flex items-center gap-2 min-w-0"
                          >
                            <Database size={12.5} className="text-cyan-400 shrink-0" />
                            <span
                              className="text-[11px] font-mono font-semibold truncate"
                              style={{ color: 'var(--text-primary)' }}
                              title={importedDbName}
                            >
                              {importedDbName}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })(),
                document.body
              )}

            {onPopOutPip && !isSheet && (
              <button
                type="button"
                onClick={onPopOutPip}
                title={pick('Tách nổi SQL Studio thành cửa sổ PiP', 'Pop out SQL Studio as Floating PiP')}
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-cyan-400 active:scale-90 transition-all"
              >
                <PictureInPicture2 size={11.5} />
              </button>
            )}

            {onToggleDockPosition && !isSheet && (
              <button
                type="button"
                onClick={onToggleDockPosition}
                title={
                  dockPosition === 'right'
                    ? pick('Chuyển xuống Dưới đáy (⌘⌥J)', 'Dock to Bottom (⌘⌥J)')
                    : pick('Đặt cạnh Editor (Bên phải · ⌘⌥J)', 'Dock Side-by-Side (Right · ⌘⌥J)')
                }
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
              >
                {dockPosition === 'right' ? <PanelBottom size={11.5} /> : <PanelRight size={11.5} />}
              </button>
            )}

            {isSheet && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-90 transition-all"
              >
                {expanded ? <ChevronDown size={13.5} /> : <ChevronUp size={13.5} />}
              </button>
            )}

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                style={{ color: 'var(--text-secondary)' }}
                className="w-6 h-6 flex items-center justify-center rounded-full hover:bg-rose-500/15 hover:text-rose-400 active:scale-90 transition-all"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* ==================== MAIN BODY (DATA GRID, TABLE BROWSER, OR UNIFIED DIAGRAM / SCHEMA) ==================== */}
      <div className="flex-1 min-h-0 px-3 pb-2 flex flex-col gap-2 overflow-hidden">
        {/* VIEW 0: UNIFIED DIAGRAM + SCHEMA GRID VIEW */}
        {activeTab === 'diagram' ? (
          schema.length === 0 ? (
            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
              }}
              className="flex-1 min-h-0 rounded-[18px] p-4 flex flex-col items-center justify-center text-center gap-2.5"
            >
              <div
                style={{ backgroundColor: 'rgba(6, 182, 212, 0.14)', color: '#22D3EE' }}
                className="w-10 h-10 rounded-2xl flex items-center justify-center"
              >
                <GitFork size={18} />
              </div>
              <div className="space-y-1">
                <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  {pick('Chưa có bảng dữ liệu để vẽ Sơ đồ', 'No tables available for Diagram')}
                </div>
                <p className="text-[11.5px] opacity-65 max-w-xs" style={{ color: 'var(--text-secondary)' }}>
                  {pick(
                    'Bấm Run hoặc nhập file .sqlite để tự động vẽ sơ đồ quan hệ PK/FK và cấu trúc cột.',
                    'Press Run or import a .sqlite file to render the ER Diagram and table structure.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={onRunAll}
                disabled={isRunning}
                style={{ backgroundColor: '#06B6D4', color: '#042F2E' }}
                className="h-8 px-4 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
              >
                <Play size={11} fill="currentColor" />
                <span>{pick('Chạy & Vẽ Diagram', 'Run & Draw Diagram')}</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex flex-col gap-2 overflow-hidden">
              {/* Compact View Mode Toggle: ER Diagram vs Schema Cards */}
              <div className="flex items-center justify-between gap-2 shrink-0 px-0.5">
                <div
                  style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                  className="inline-flex items-center p-[2px] rounded-full gap-0.5"
                >
                  <button
                    type="button"
                    onClick={() => setDiagramMode('erd')}
                    style={{
                      backgroundColor: diagramMode === 'erd' ? 'var(--bg-panel)' : 'transparent',
                      color: diagramMode === 'erd' ? '#22D3EE' : 'var(--text-secondary)'
                    }}
                    className={`h-6 px-2.5 rounded-full text-[10.5px] inline-flex items-center gap-1 transition-all ${
                      diagramMode === 'erd' ? 'font-bold shadow-sm' : 'font-medium hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <GitFork size={10.5} />
                    <span>ER Diagram</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDiagramMode('cards')}
                    style={{
                      backgroundColor: diagramMode === 'cards' ? 'var(--bg-panel)' : 'transparent',
                      color: diagramMode === 'cards' ? '#22D3EE' : 'var(--text-secondary)'
                    }}
                    className={`h-6 px-2.5 rounded-full text-[10.5px] inline-flex items-center gap-1 transition-all ${
                      diagramMode === 'cards' ? 'font-bold shadow-sm' : 'font-medium hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Layers size={10.5} />
                    <span>{pick('Thẻ lưới', 'Schema Cards')}</span>
                  </button>
                </div>

                {insertedHint ? (
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0">
                    <Check size={10.5} />
                    <span>{insertedHint}</span>
                  </span>
                ) : (
                  <span className="text-[10.5px] opacity-60 truncate hidden sm:inline" style={{ color: 'var(--text-secondary)' }}>
                    {pick('Chạm tên cột để chèn vào SQL · Bấm icon mắt để xem dữ liệu', 'Tap column to insert · Click eye to browse rows')}
                  </span>
                )}
              </div>

              {diagramMode === 'erd' ? (
                <SqlErDiagram
                  schema={schema}
                  onBrowseTable={handleOpenBrowseTable}
                  onInsertToken={(tok, lbl) => void handleInsertOrCopy(tok, lbl)}
                />
              ) : (
                <div
                  style={{
                    backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
                  }}
                  className="flex-1 min-h-0 rounded-[18px] p-3 overflow-y-auto no-scrollbar"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {schema.map((tbl) => (
                      <div
                        key={tbl.name}
                        style={{
                          background:
                            'radial-gradient(180px circle at 10% 0%, rgba(6, 182, 212, 0.11), transparent 70%), var(--bg-panel-alt)',
                          boxShadow: '0 10px 24px -16px rgba(0, 0, 0, 0.45)'
                        }}
                        className="rounded-2xl p-3 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => void handleInsertOrCopy(tbl.name, tbl.name)}
                            className="flex items-center gap-1.5 min-w-0 text-left group"
                            title={pick(`Chèn tên bảng ${tbl.name}`, `Insert table ${tbl.name}`)}
                          >
                            <Table2 size={13} className="text-cyan-400 shrink-0" />
                            <span className="font-mono text-[12.5px] font-bold text-cyan-300 group-hover:underline truncate">
                              {tbl.name}
                            </span>
                          </button>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                              className="px-2 py-0.5 rounded-full text-[9.5px] font-mono tabular-nums"
                            >
                              {tbl.kind === 'view' ? 'VIEW' : `${tbl.rowCount} ${pick('dòng', 'rows')}`}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleOpenBrowseTable(tbl.name)}
                              style={{ backgroundColor: 'rgba(6, 182, 212, 0.16)', color: '#22D3EE' }}
                              className="h-6 px-2 rounded-full inline-flex items-center gap-1 text-[10px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                              title={pick(`Xem ngay dữ liệu bảng ${tbl.name}`, `Browse rows of ${tbl.name}`)}
                            >
                              <Eye size={10.5} />
                              <span>{pick('Xem', 'View')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void handleInsertOrCopy(
                                  `SELECT * FROM ${tbl.name} LIMIT 20;`,
                                  `SELECT * FROM ${tbl.name}`
                                )
                              }
                              style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-secondary)' }}
                              className="w-6 h-6 rounded-full flex items-center justify-center hover:text-cyan-400 active:scale-90 transition-all"
                              title={`Chèn SELECT * FROM ${tbl.name} LIMIT 20;`}
                            >
                              <Plus size={11} />
                            </button>
                          </div>
                        </div>

                        <div
                          style={{ backgroundColor: 'color-mix(in srgb, var(--bg-panel) 72%, transparent)' }}
                          className="rounded-xl p-1.5 space-y-0.5"
                        >
                          {tbl.columns.map((col) => {
                            const fk = tbl.foreignKeys.find((f) => f.from === col.name);
                            return (
                              <button
                                key={col.name}
                                type="button"
                                onClick={() => void handleInsertOrCopy(col.name, `${tbl.name}.${col.name}`)}
                                className="w-full px-2 py-1 rounded-lg hover:bg-[var(--bg-panel-alt)] flex items-center justify-between gap-2 text-[11px] font-mono transition-colors text-left"
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  {col.pk && (
                                    <span
                                      className="px-1.5 py-px rounded-full bg-amber-500/20 text-amber-300 text-[8.5px] font-bold inline-flex items-center gap-0.5 shrink-0"
                                      title="Primary Key"
                                    >
                                      <KeyRound size={8} />
                                      PK
                                    </span>
                                  )}
                                  {fk && (
                                    <span
                                      className="px-1.5 py-px rounded-full bg-cyan-500/20 text-cyan-300 text-[8.5px] font-bold inline-flex items-center gap-0.5 shrink-0"
                                      title={`FOREIGN KEY → ${fk.table}.${fk.to}`}
                                    >
                                      <Link2 size={8} />
                                      FK
                                    </span>
                                  )}
                                  <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                                    {col.name}
                                  </span>
                                  {col.notnull && !col.pk && (
                                    <span
                                      className="text-[9px] text-rose-400 opacity-75 shrink-0"
                                      title="NOT NULL"
                                    >
                                      *
                                    </span>
                                  )}
                                </div>
                                <span
                                  className="text-[10px] opacity-60 shrink-0"
                                  style={{ color: fk ? '#22D3EE' : 'var(--text-secondary)' }}
                                >
                                  {fk ? `→ ${fk.table}.${fk.to}` : col.type}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {tbl.triggers && tbl.triggers.length > 0 && (
                          <div
                            style={{ backgroundColor: 'rgba(16, 185, 129, 0.1)' }}
                            className="px-2.5 py-1 rounded-xl flex items-center gap-1.5 text-[10px] font-mono text-emerald-400 truncate"
                            title={`Triggers: ${tbl.triggers.join(', ')}`}
                          >
                            <Zap size={10} className="shrink-0" />
                            <span className="truncate">Trigger: {tbl.triggers.join(', ')}</span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        ) : /* VIEW 2: LOADING STATE */ isRunning ? (
          <div
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
            }}
            className="flex-1 min-h-0 rounded-[18px] flex flex-col items-center justify-center gap-2.5 text-center px-4"
          >
            <div className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-bounce [animation-delay:0ms]" />
              <span className="w-2 h-2 rounded-full bg-sky-400 animate-bounce [animation-delay:120ms]" />
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-bounce [animation-delay:240ms]" />
            </div>
            <span className="text-[12px] font-medium opacity-80" style={{ color: 'var(--text-secondary)' }}>
              {pick('Đang thực thi truy vấn trên SQLite 3 WASM...', 'Executing query on SQLite 3 WASM...')}
            </span>
          </div>
        ) : /* VIEW 3: SQL ERROR CARD */ hasError && !activeTable && activeTab !== 'browse' ? (
          <div
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
            }}
            className="flex-1 min-h-0 rounded-[18px] p-4 flex items-center justify-center overflow-y-auto"
          >
            <div
              style={{
                background:
                  'radial-gradient(240px circle at 10% 0%, rgba(244, 63, 94, 0.16), transparent 72%), var(--bg-panel-alt)'
              }}
              className="w-full max-w-xl rounded-[20px] p-4 space-y-3"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0">
                  <AlertTriangle size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-[13px] font-bold text-rose-300">
                    {pick('Lỗi truy vấn SQLite', 'SQLite Query Error')}
                  </div>
                  <div className="text-[11px] opacity-65" style={{ color: 'var(--text-secondary)' }}>
                    {pick('Kiểm tra lại cú pháp, tên bảng hoặc tên cột trong truy vấn', 'Check syntax, table or column names')}
                  </div>
                </div>
              </div>

              <pre
                style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 75%, var(--bg-panel))' }}
                className="p-3 rounded-2xl font-mono text-[12px] text-rose-300 whitespace-pre-wrap break-words select-text leading-relaxed"
              >
                {sqlResult?.errorMessage}
              </pre>

              <div className="flex flex-wrap items-center gap-2">
                {schema.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setDiagramMode('cards');
                      setActiveTab('diagram');
                    }}
                    style={{ backgroundColor: 'rgba(6, 182, 212, 0.16)', color: '#22D3EE' }}
                    className="h-8 px-3.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <Layers size={12} />
                    <span>
                      {pick(`Đối chiếu Sơ đồ bảng (${schema.length})`, `Inspect Schema (${schema.length})`)}
                    </span>
                  </button>
                )}
                {onAskAiError && (
                  <button
                    type="button"
                    onClick={onAskAiError}
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                    className="h-8 px-3.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <Sparkles size={12} />
                    <span>{pick('Nhờ AI sửa truy vấn', 'Fix with AI')}</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ) : /* VIEW 4: EMPTY / READY STATE */ !sqlResult ? (
          <div
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
            }}
            className="flex-1 min-h-0 rounded-[18px] px-4 py-6 flex flex-col items-center justify-center text-center gap-3"
          >
            <div
              style={{
                background: 'linear-gradient(135deg, rgba(6, 182, 212, 0.2), rgba(16, 185, 129, 0.14))',
                color: '#22D3EE'
              }}
              className="w-11 h-11 rounded-2xl flex items-center justify-center"
            >
              <Database size={20} />
            </div>
            <div className="space-y-1 max-w-sm">
              <div className="text-[13.5px] font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                SQLite 3 Studio · Offline
              </div>
              <p className="text-[11.5px] leading-relaxed opacity-70" style={{ color: 'var(--text-secondary)' }}>
                {pick(
                  'Kết quả truy vấn hiển thị dạng bảng Data Grid có sắp xếp, lọc tìm kiếm, xuất Excel CSV và xem sơ đồ khóa PK/FK.',
                  'Query results appear as an interactive Data Grid with sorting, filtering, CSV export, and PK/FK schema explorer.'
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRunAll}
                style={{
                  background: 'linear-gradient(135deg, #06B6D4, #0EA5E9)',
                  color: '#FFFFFF',
                  boxShadow: '0 8px 20px -8px rgba(6, 182, 212, 0.55)'
                }}
                className="h-8 px-4 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
              >
                <Play size={11} fill="currentColor" />
                <span>{pick('Chạy truy vấn', 'Run Query')}</span>
                <kbd className="ml-0.5 px-1.5 py-px rounded-full bg-black/20 font-mono text-[10px] font-semibold">
                  {runShortcutLabel}
                </kbd>
              </button>
            </div>
          </div>
        ) : /* VIEW 5: EMPTY TABLE BROWSER OR SUCCESS DDL/DML */ !activeTable ? (
          activeTab === 'browse' ? (
            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
              }}
              className="flex-1 min-h-0 rounded-[18px] px-4 py-6 flex flex-col items-center justify-center text-center gap-2.5"
            >
              <div
                style={{ backgroundColor: 'rgba(6, 182, 212, 0.14)', color: '#22D3EE' }}
                className="w-10 h-10 rounded-2xl flex items-center justify-center"
              >
                <Rows3 size={18} />
              </div>
              <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                {pick('Chưa có bảng nào để duyệt dữ liệu', 'No tables loaded to browse')}
              </div>
              <button
                type="button"
                onClick={onRunAll}
                style={{ backgroundColor: '#06B6D4', color: '#042F2E' }}
                className="h-8 px-4 rounded-full text-[11.5px] font-bold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
              >
                <Play size={11} fill="currentColor" />
                <span>{pick('Chạy & Nạp bảng', 'Run & Load Tables')}</span>
              </button>
            </div>
          ) : (
            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 62%, var(--bg-panel))'
              }}
              className="flex-1 min-h-0 rounded-[18px] px-4 py-6 flex flex-col items-center justify-center text-center gap-2.5"
            >
              <div className="w-10 h-10 rounded-2xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                <CheckCircle2 size={20} />
              </div>
              <div className="text-[13px] font-bold" style={{ color: 'var(--text-primary)' }}>
                {pick('Thực thi câu lệnh SQL thành công', 'SQL executed successfully')}
                {sqlResult.rowsModified > 0
                  ? pick(` (${sqlResult.rowsModified} dòng ảnh hưởng)`, ` (${sqlResult.rowsModified} rows affected)`)
                  : ''}
              </div>
              {schema.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveTab('browse')}
                    style={{ backgroundColor: 'rgba(6, 182, 212, 0.16)', color: '#22D3EE' }}
                    className="h-8 px-3.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <Rows3 size={12} />
                    <span>{pick(`Xem dữ liệu ${schema.length} bảng`, `Browse ${schema.length} Tables`)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('diagram')}
                    style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
                    className="h-8 px-3.5 rounded-full text-[11.5px] font-semibold inline-flex items-center gap-1.5 hover:brightness-110 active:scale-95 transition-all"
                  >
                    <GitFork size={12} className="text-cyan-400" />
                    <span>{pick('Mở ER Diagram', 'Open ER Diagram')}</span>
                  </button>
                </div>
              )}
            </div>
          )
        ) : (
          /* VIEW 6: INTERACTIVE DATA GRID (FOR BOTH QUERY RESULTS & TABLE BROWSER) */
          <>
            {activeTab === 'browse' && schema.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
                {schema.map((tbl) => {
                  const isCurrent = (activeBrowseSchema?.name || '') === tbl.name;
                  return (
                    <button
                      key={tbl.name}
                      type="button"
                      onClick={() => {
                        setSelectedBrowseTable(tbl.name);
                        setSortState(null);
                        setSearchQuery('');
                      }}
                      style={{
                        backgroundColor: isCurrent
                          ? 'rgba(6, 182, 212, 0.18)'
                          : 'var(--bg-panel-alt)',
                        color: isCurrent ? '#22D3EE' : 'var(--text-secondary)'
                      }}
                      className={`h-7 px-3 rounded-full text-[11px] font-mono inline-flex items-center gap-1.5 shrink-0 hover:brightness-110 active:scale-95 transition-all ${
                        isCurrent ? 'font-bold' : 'font-medium hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <Table2 size={11} />
                      <span>{tbl.name}</span>
                      <span
                        style={{
                          backgroundColor: isCurrent
                            ? 'rgba(6, 182, 212, 0.2)'
                            : 'var(--bg-panel)',
                          color: isCurrent ? '#67E8F9' : 'var(--text-secondary)'
                        }}
                        className="px-1.5 py-px rounded-full text-[9.5px] tabular-nums"
                      >
                        {tbl.rowCount}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            <div
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 64%, var(--bg-panel))',
                isolation: 'isolate',
                clipPath: 'inset(0 round 18px)',
                WebkitMaskImage: '-webkit-radial-gradient(white, black)'
              }}
              className="flex-1 min-h-0 rounded-[18px] overflow-hidden flex flex-col"
            >
              <div className="flex-1 min-h-0 overflow-auto select-text">
                <table className="w-full border-collapse text-left font-mono text-[12px]">
                  <thead>
                    <tr style={{ color: 'var(--text-secondary)' }}>
                      <th
                        style={{
                          backgroundColor: 'color-mix(in srgb, var(--bg-panel) 94%, var(--bg-canvas))',
                          boxShadow: 'inset 0 -1px 0 color-mix(in srgb, var(--text-primary) 7%, transparent)'
                        }}
                        className="sticky top-0 z-10 w-10 px-2.5 py-2 text-center text-[10px] font-semibold opacity-65 whitespace-nowrap first:rounded-tl-[18px]"
                      >
                        #
                      </th>
                      {activeTable.columns.map((col, cIdx) => {
                        const sorted = sortState?.colIdx === cIdx ? sortState.dir : null;
                        const isLastCol = cIdx === activeTable.columns.length - 1;
                        return (
                          <th
                            key={`${col}-${cIdx}`}
                            onClick={() => handleToggleSort(cIdx)}
                            style={{
                              backgroundColor: 'color-mix(in srgb, var(--bg-panel) 94%, var(--bg-canvas))',
                              boxShadow: 'inset 0 -1px 0 color-mix(in srgb, var(--text-primary) 7%, transparent)'
                            }}
                            className={`sticky top-0 z-10 px-3 py-2 text-[11px] font-bold whitespace-nowrap cursor-pointer hover:text-[var(--text-primary)] transition-colors ${
                              numericCols[cIdx] ? 'text-right' : 'text-left'
                            } ${isLastCol ? 'rounded-tr-[18px]' : ''}`}
                            title={pick('Bấm để sắp xếp cột này', 'Click to sort column')}
                          >
                          <span
                            className={`inline-flex items-center gap-1 ${
                              numericCols[cIdx] ? 'flex-row-reverse' : ''
                            }`}
                          >
                            <span style={sorted ? { color: '#22D3EE' } : undefined}>{col}</span>
                            {sorted === 'asc' ? (
                              <ArrowUp size={11} className="text-cyan-400 shrink-0" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown size={11} className="text-cyan-400 shrink-0" />
                            ) : (
                              <ArrowUpDown size={10} className="opacity-30 shrink-0" />
                            )}
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {displayedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={activeTable.columns.length + 1}
                        style={{ color: 'var(--text-secondary)' }}
                        className="px-4 py-10 text-center font-sans text-[12px] opacity-65"
                      >
                        {searchQuery
                          ? pick(`Không tìm thấy dòng nào khớp "${searchQuery}".`, `No rows matching "${searchQuery}".`)
                          : pick('Truy vấn trả về 0 dòng dữ liệu.', 'Query returned 0 rows.')}
                      </td>
                    </tr>
                  ) : (
                    displayedRows.map(({ row, origIdx }, rIdx) => (
                      <tr
                        key={origIdx}
                        style={{
                          backgroundColor:
                            rIdx % 2 === 1
                              ? 'color-mix(in srgb, var(--text-primary) 3%, transparent)'
                              : 'transparent'
                        }}
                        className="hover:bg-cyan-500/10 transition-colors"
                      >
                        <td
                          style={{ color: 'var(--text-secondary)' }}
                          className="px-2.5 py-2 text-center text-[10.5px] opacity-45 tabular-nums whitespace-nowrap"
                        >
                          {origIdx + 1}
                        </td>
                        {row.map((cell, cIdx) => {
                          const cellKey = `${origIdx}:${cIdx}`;
                          const justCopied = copiedCellKey === cellKey;
                          return (
                            <td
                              key={cIdx}
                              onClick={() => void handleCopyCell(cellKey, cell)}
                              title={pick('Bấm để sao chép ô này', 'Click to copy cell value')}
                              style={{ color: 'var(--text-primary)' }}
                              className={`px-3 py-2 whitespace-nowrap cursor-pointer transition-colors ${
                                numericCols[cIdx] ? 'text-right tabular-nums' : 'text-left'
                              }`}
                            >
                              {justCopied ? (
                                <span className="inline-flex items-center gap-1 text-emerald-400 text-[11px] font-sans font-semibold">
                                  <Check size={11} />
                                  {pick('Đã chép', 'Copied')}
                                </span>
                              ) : cell === null ? (
                                <span
                                  style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                                  className="px-1.5 py-0.5 rounded-md text-[10px] italic opacity-70"
                                >
                                  NULL
                                </span>
                              ) : (
                                String(cell)
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            </div>
          </>
        )}
      </div>

      {/* ==================== CLEAN STUDIO STATUS FOOTER (NO STDIN BAR) ==================== */}
      <div
        style={{ color: 'var(--text-secondary)' }}
        className="h-8 px-3.5 pb-1 flex items-center justify-between gap-2 text-[10.5px] shrink-0"
      >
        <div className="flex items-center gap-2 min-w-0 truncate">
          <span className="inline-flex items-center gap-1.5 shrink-0">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                isRunning
                  ? 'bg-cyan-400 animate-pulse'
                  : hasError
                    ? 'bg-rose-400'
                    : 'bg-emerald-400'
              }`}
            />
            <span className="font-semibold">SQLite 3 · Offline</span>
          </span>

          {importedDbName && (
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 font-mono text-[10px] inline-flex items-center gap-1 shrink-0">
              <span>DB: {importedDbName}</span>
              {onClearImportedDb && (
                <button
                  type="button"
                  onClick={onClearImportedDb}
                  className="hover:text-rose-400 transition-colors"
                  title={pick('Gỡ tệp .sqlite đang gắn', 'Unmount imported .sqlite file')}
                >
                  <X size={10} />
                </button>
              )}
            </span>
          )}

          {sqlResult?.loadedCompanions && sqlResult.loadedCompanions.length > 0 && (
            <span
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="px-2 py-0.5 rounded-full font-mono text-[10px] truncate hidden sm:inline"
            >
              +{sqlResult.loadedCompanions.join(', ')}
            </span>
          )}

          {sqlResult?.ranSelection && sqlResult.selectionRange && (
            <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-400 font-semibold text-[10px] shrink-0">
              {pick('Đoạn chọn', 'Selection')} L{sqlResult.selectionRange.startLine}–
              {sqlResult.selectionRange.endLine}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono tabular-nums shrink-0 opacity-80">
          {activeTable && (
            <span>
              {searchQuery
                ? `${displayedRows.length}/${activeTable.rows.length}`
                : activeTab === 'browse' && activeBrowseSchema && activeBrowseSchema.rowCount > activeTable.rows.length
                  ? `${activeTable.rows.length}/${activeBrowseSchema.rowCount}`
                  : `${activeTable.rows.length}`}{' '}
              {pick('dòng', 'rows')} · {activeTable.columns.length} {pick('cột', 'cols')}
            </span>
          )}
          {sqlResult && !isRunning && (
            <span className="text-emerald-400 font-semibold">{sqlResult.execMs}ms</span>
          )}
        </div>
      </div>
    </div>
  );
};
