import { WorkspaceFile } from '../types/ide';
import { ensureTsJsxTranspilerLoaded } from '../utils/tsJsxTranspiler';
import { isNativeIpadBridgeAvailable, runNativeSqliteEngine } from '../utils/nativeIpadBridge';

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

const SQLJS_CDN_BASE = 'https://cdn.jsdelivr.net/npm/sql.js@1.14.0/dist';

const REACT_OFFLINE_URLS = [
  'https://esm.sh/react@18.3.1',
  'https://esm.sh/react@18.3.1/jsx-runtime',
  'https://esm.sh/react-dom@18.3.1',
  'https://esm.sh/react-dom@18.3.1/client'
];

export interface SqlTableResult {
  title: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
}

export interface SqlSchemaColumn {
  name: string;
  type: string;
  pk: boolean;
  notnull: boolean;
}

export interface SqlSchemaForeignKey {
  from: string;
  table: string;
  to: string;
}

export interface SqlSchemaTable {
  name: string;
  kind: 'table' | 'view';
  rowCount: number;
  columns: SqlSchemaColumn[];
  foreignKeys: SqlSchemaForeignKey[];
  triggers?: string[];
}

export interface SqlExecutionPayload {
  tables: SqlTableResult[];
  schema: SqlSchemaTable[];
  /** Cached row previews (up to 200 rows per table/view) for instant 1-tap Table Browser */
  tablePreviews?: Record<string, SqlTableResult>;
  /** Binary SQLite 3 database snapshot (from db.export()) for 1-click .sqlite download */
  dbBytes?: Uint8Array;
  importedDbName?: string;
  rowsModified: number;
  execMs: number;
  ranSelection?: boolean;
  selectionRange?: { startLine: number; endLine: number };
  loadedCompanions?: string[];
  errorMessage?: string;
}

export interface SqlRunOptions {
  selectedSql?: string;
  selectionRange?: { startLine: number; endLine: number };
  importedDbBytes?: Uint8Array | null;
  importedDbName?: string | null;
}

export interface SqlRunCallbacks {
  onChunk: (type: 'stdout' | 'stderr' | 'status', text: string) => void;
  onSqlResult?: (payload: SqlExecutionPayload) => void;
}

interface SqlJsResult {
  columns: string[];
  values: unknown[][];
}

interface SqlJsDatabase {
  exec: (sql: string) => SqlJsResult[];
  getRowsModified: () => number;
  export: () => Uint8Array;
  close: () => void;
}

interface SqlJsStatic {
  Database: new (data?: Uint8Array | ArrayLike<number>) => SqlJsDatabase;
}

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

function loadSqlJsRuntime(): Promise<SqlJsStatic> {
  if (sqlJsPromise) return sqlJsPromise;

  sqlJsPromise = new Promise<SqlJsStatic>((resolve, reject) => {
    const win = window as unknown as {
      initSqlJs?: (config: { locateFile: (file: string) => string }) => Promise<SqlJsStatic>;
    };

    const boot = () => {
      if (typeof win.initSqlJs !== 'function') {
        sqlJsPromise = null;
        reject(new Error('Không khởi tạo được SQLite WASM (initSqlJs không tồn tại).'));
        return;
      }
      win
        .initSqlJs({
          locateFile: (file: string) => `${SQLJS_CDN_BASE}/${file}`
        })
        .then(resolve)
        .catch((err) => {
          sqlJsPromise = null;
          reject(err);
        });
    };

    if (typeof win.initSqlJs === 'function') {
      boot();
      return;
    }

    const script = document.createElement('script');
    script.src = `${SQLJS_CDN_BASE}/sql-wasm.js`;
    script.async = true;
    script.onload = boot;
    script.onerror = () => {
      sqlJsPromise = null;
      reject(
        new Error(
          'Không thể tải SQLite WASM từ CDN (cần kết nối mạng lần đầu để lưu cache offline).'
        )
      );
    };
    document.head.appendChild(script);
  });

  return sqlJsPromise;
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return 'NULL';
  if (val instanceof Uint8Array) return `<BLOB ${val.byteLength}B>`;
  const str = String(val).replace(/\r?\n/g, '↵');
  return str.length > 44 ? `${str.slice(0, 41)}...` : str;
}

function formatSqlResultTable(result: SqlJsResult): string {
  const { columns, values } = result;
  if (!columns || columns.length === 0) return '';

  const rows = values.map((row) => row.map(formatCellValue));
  const isNumericCol = columns.map((_, colIdx) =>
    values.length > 0 &&
    values.every((r) => r[colIdx] === null || typeof r[colIdx] === 'number')
  );

  const widths = columns.map((col, colIdx) => {
    let maxW = col.length;
    for (const r of rows) {
      if ((r[colIdx]?.length || 0) > maxW) maxW = r[colIdx].length;
    }
    return Math.min(44, Math.max(3, maxW));
  });

  const pad = (text: string, width: number, rightAlign: boolean) =>
    rightAlign ? text.padStart(width, ' ') : text.padEnd(width, ' ');

  const topBorder = `┌${widths.map((w) => '─'.repeat(w + 2)).join('┬')}┐`;
  const midBorder = `├${widths.map((w) => '─'.repeat(w + 2)).join('┼')}┤`;
  const botBorder = `└${widths.map((w) => '─'.repeat(w + 2)).join('┴')}┘`;

  const headerRow = `│ ${columns.map((c, i) => pad(c, widths[i], false)).join(' │ ')} │`;
  const dataRows = rows.map(
    (r) => `│ ${r.map((cell, i) => pad(cell, widths[i], isNumericCol[i])).join(' │ ')} │`
  );

  const footer =
    rows.length === 0
      ? '(0 dòng)'
      : rows.length === 1
        ? '(1 dòng)'
        : `(${rows.length} dòng)`;

  return [topBorder, headerRow, midBorder, ...dataRows, botBorder, footer].join('\n');
}

function getDir(filePath: string): string {
  return filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/')) : '';
}

function normalizeSqlCell(val: unknown): string | number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return val;
  if (val instanceof Uint8Array) return `<BLOB ${val.byteLength}B>`;
  return String(val);
}

/**
 * Extract non-SELECT setup statements (CREATE TABLE/VIEW/INDEX/TRIGGER, INSERT, REPLACE, ALTER, DROP, PRAGMA)
 * from a single-file script when running a highlighted SELECT.
 * Properly keeps `CREATE TRIGGER ... BEGIN ...; END;` blocks (including nested `CASE ... END`) intact!
 */
function extractSetupStatementsFromScript(fullSql: string): string {
  const statements: string[] = [];
  let buf = '';
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;
  let triggerBeginDepth = 0;
  let triggerCaseDepth = 0;

  const isTriggerBuf = (s: string) => {
    const clean = s
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/--[^\n]*/g, '')
      .trim();
    return /^create\s+(?:temp(?:orary)?\s+)?trigger\b/i.test(clean);
  };

  let i = 0;
  while (i < fullSql.length) {
    const ch = fullSql[i];
    const next = fullSql[i + 1] || '';

    if (inLineComment) {
      buf += ch;
      if (ch === '\n') inLineComment = false;
      i++;
      continue;
    }
    if (inBlockComment) {
      buf += ch;
      if (ch === '*' && next === '/') {
        buf += '/';
        i += 2;
        inBlockComment = false;
      } else {
        i++;
      }
      continue;
    }
    if (!inSingle && !inDouble) {
      if (ch === '-' && next === '-') {
        inLineComment = true;
        buf += '--';
        i += 2;
        continue;
      }
      if (ch === '/' && next === '*') {
        inBlockComment = true;
        buf += '/*';
        i += 2;
        continue;
      }
    }
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      buf += ch;
      i++;
      continue;
    }
    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      buf += ch;
      i++;
      continue;
    }

    // Track SQL word tokens outside strings/comments so semicolons inside `CREATE TRIGGER ... BEGIN ... END;` don't split the trigger
    if (!inSingle && !inDouble && /[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < fullSql.length && /[A-Za-z0-9_]/.test(fullSql[j])) j++;
      const word = fullSql.slice(i, j);
      const upper = word.toUpperCase();
      buf += word;

      if (upper === 'BEGIN' && isTriggerBuf(buf)) {
        triggerBeginDepth += 1;
      } else if (triggerBeginDepth > 0) {
        if (upper === 'CASE') {
          triggerCaseDepth += 1;
        } else if (upper === 'END') {
          if (triggerCaseDepth > 0) {
            triggerCaseDepth -= 1;
          } else {
            triggerBeginDepth = Math.max(0, triggerBeginDepth - 1);
          }
        }
      }

      i = j;
      continue;
    }

    if (ch === ';' && !inSingle && !inDouble && triggerBeginDepth === 0) {
      const stmt = buf.trim();
      if (stmt) statements.push(`${stmt};`);
      buf = '';
      i++;
      continue;
    }

    buf += ch;
    i++;
  }
  if (buf.trim()) statements.push(`${buf.trim()};`);

  const setupOnly = statements.filter((s) => {
    const stripped = s
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/--[^\n]*/g, '')
      .trim();
    return /^(?:create|insert|replace|alter|drop|pragma)\b/i.test(stripped);
  });

  return setupOnly.join('\n');
}

function inspectDatabaseSchema(db: SqlJsDatabase): {
  schema: SqlSchemaTable[];
  tablePreviews: Record<string, SqlTableResult>;
} {
  const schema: SqlSchemaTable[] = [];
  const tablePreviews: Record<string, SqlTableResult> = {};
  try {
    // Collect trigger names grouped by table
    const triggersByTable = new Map<string, string[]>();
    try {
      const trgRes = db.exec(
        "SELECT name, tbl_name FROM sqlite_master WHERE type = 'trigger' ORDER BY name ASC;"
      );
      if (trgRes.length > 0) {
        for (const row of trgRes[0].values) {
          const trgName = String(row[0] ?? '');
          const tblName = String(row[1] ?? '');
          if (trgName && tblName) {
            const list = triggersByTable.get(tblName) || [];
            list.push(trgName);
            triggersByTable.set(tblName, list);
          }
        }
      }
    } catch {
      // ignore
    }

    const objs = db.exec(
      "SELECT name, type FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite_%' ORDER BY type ASC, name ASC;"
    );
    if (!objs.length || !objs[0].values.length) return { schema, tablePreviews };

    for (const row of objs[0].values) {
      const name = String(row[0] ?? '');
      const kind: 'table' | 'view' = String(row[1]) === 'view' ? 'view' : 'table';
      if (!name) continue;
      const escaped = name.replace(/"/g, '""');

      const columns: SqlSchemaColumn[] = [];
      try {
        const colRes = db.exec(`PRAGMA table_info("${escaped}");`);
        if (colRes.length > 0) {
          for (const c of colRes[0].values) {
            columns.push({
              name: String(c[1] ?? ''),
              type: String(c[2] ?? '').toUpperCase() || 'ANY',
              notnull: Number(c[3] ?? 0) === 1,
              pk: Number(c[5] ?? 0) > 0
            });
          }
        }
      } catch {
        // ignore
      }

      const foreignKeys: SqlSchemaForeignKey[] = [];
      if (kind === 'table') {
        try {
          const fkRes = db.exec(`PRAGMA foreign_key_list("${escaped}");`);
          if (fkRes.length > 0) {
            for (const fk of fkRes[0].values) {
              foreignKeys.push({
                table: String(fk[2] ?? ''),
                from: String(fk[3] ?? ''),
                to: String(fk[4] ?? '')
              });
            }
          }
        } catch {
          // ignore
        }
      }

      let rowCount = 0;
      try {
        const cntRes = db.exec(`SELECT COUNT(*) FROM "${escaped}";`);
        rowCount = Number(cntRes[0]?.values?.[0]?.[0] ?? 0);
      } catch {
        rowCount = 0;
      }

      // Snapshot up to 200 rows per table/view for instant 1-tap Table Browser in SQL Studio
      if (schema.length < 24) {
        try {
          const previewRes = db.exec(`SELECT * FROM "${escaped}" LIMIT 200;`);
          if (previewRes.length > 0) {
            tablePreviews[name] = {
              title: name,
              columns: previewRes[0].columns,
              rows: previewRes[0].values.map((r) => r.map(normalizeSqlCell))
            };
          } else {
            tablePreviews[name] = {
              title: name,
              columns: columns.map((c) => c.name),
              rows: []
            };
          }
        } catch {
          tablePreviews[name] = {
            title: name,
            columns: columns.map((c) => c.name),
            rows: []
          };
        }
      }

      schema.push({
        name,
        kind,
        rowCount,
        columns,
        foreignKeys,
        triggers: triggersByTable.get(name)
      });
    }
  } catch {
    // ignore schema introspection error
  }
  return { schema, tablePreviews };
}

export async function runSqlInSqliteWasm(
  activeFile: WorkspaceFile,
  latestFiles: WorkspaceFile[],
  callbacks: SqlRunCallbacks,
  options?: SqlRunOptions
): Promise<{ exitCode: number; elapsedMs: number; execMs: number; rawStderr?: string }> {
  const startAll = performance.now();
  const hasImportedDb = Boolean(options?.importedDbBytes && options.importedDbBytes.byteLength > 0);
  const selectedSql = options?.selectedSql?.trim() || '';
  const isRunningSelection = selectedSql.length > 0;
  const sqlSource = isRunningSelection ? selectedSql : activeFile.content.trim();

  // Compute companion setup SQL scripts (schema.sql / init.sql / seed.sql or prefix DDL/DML)
  const activeDir = getDir(activeFile.path);
  const executedHasCreate = /\bcreate\s+table\b/i.test(sqlSource);
  const companionEntries: Array<{ name: string; sql: string; isSelfPrefix?: boolean }> = [];
  if (sqlSource && !executedHasCreate && !hasImportedDb) {
    const companions = (latestFiles || [])
      .filter(
        (f) =>
          f.language === 'sql' &&
          f.path !== activeFile.path &&
          getDir(f.path) === activeDir &&
          /^(?:schema|init|seed|tables?|setup)\.sql$/i.test(f.name)
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    for (const comp of companions) {
      if (comp.content.trim()) {
        companionEntries.push({ name: comp.name, sql: comp.content });
      }
    }

    if (
      isRunningSelection &&
      companionEntries.length === 0 &&
      /\bcreate\s+table\b/i.test(activeFile.content)
    ) {
      const prefixSql =
        options?.selectionRange && options.selectionRange.startLine > 1
          ? activeFile.content
              .replace(/\r/g, '')
              .split('\n')
              .slice(0, options.selectionRange.startLine - 1)
              .join('\n')
          : '';
      const setupSql = prefixSql ? extractSetupStatementsFromScript(prefixSql) : '';
      if (setupSql) {
        companionEntries.push({ name: activeFile.name, sql: setupSql, isSelfPrefix: true });
      }
    }
  }

  // Fast Path on iPadOS / iOS Native App: use system C libsqlite3 (0 KB download, 0 WASM RAM)
  if (isNativeIpadBridgeAvailable()) {
    if (!sqlSource && !hasImportedDb) {
      callbacks.onChunk('status', '> Tệp SQL đang trống.\n');
      return { exitCode: 0, elapsedMs: Math.round(performance.now() - startAll), execMs: 0 };
    }

    callbacks.onChunk('status', '> [SQLite 3 Native iOS] Thực thi trực tiếp bằng libsqlite3...\n');
    const loadedCompanions: string[] = [];
    for (const c of companionEntries) {
      loadedCompanions.push(c.name);
      callbacks.onChunk(
        'status',
        c.isSelfPrefix
          ? `> Đã nạp cấu trúc bảng từ ${c.name}\n`
          : `> Đã nạp sẵn bảng dữ liệu từ ${c.name}\n`
      );
    }
    if (isRunningSelection) {
      const rangeTag = options?.selectionRange
        ? ` (dòng ${options.selectionRange.startLine}–${options.selectionRange.endLine})`
        : '';
      callbacks.onChunk('status', `> Chạy đoạn SQL đã bôi đen${rangeTag}\n`);
    }

    const nativeRes = await runNativeSqliteEngine({
      sql: sqlSource,
      setupSqls: companionEntries.map((c) => c.sql),
      dbBase64: hasImportedDb ? uint8ToBase64(options!.importedDbBytes!) : undefined,
      exportDb: true
    });

    if (nativeRes) {
      const exportedBytes = nativeRes.dbBase64 ? base64ToUint8(nativeRes.dbBase64) : undefined;
      if (!nativeRes.ok && nativeRes.errorMessage) {
        callbacks.onChunk('stderr', `[SQLite Error] ${nativeRes.errorMessage}\n`);
        callbacks.onSqlResult?.({
          tables: [],
          schema: nativeRes.schema || [],
          tablePreviews: nativeRes.tablePreviews || {},
          dbBytes: exportedBytes,
          importedDbName: hasImportedDb ? options?.importedDbName || 'database.sqlite' : undefined,
          rowsModified: 0,
          execMs: nativeRes.execMs,
          errorMessage: nativeRes.errorMessage
        });
        return {
          exitCode: 1,
          elapsedMs: Math.round(performance.now() - startAll),
          execMs: nativeRes.execMs,
          rawStderr: nativeRes.errorMessage
        };
      }

      const structuredTables: SqlTableResult[] = (nativeRes.tables || []).map((t, idx, arr) => ({
        title: t.title || (arr.length > 1 ? `Kết quả #${idx + 1}` : 'Kết quả truy vấn'),
        columns: t.columns,
        rows: t.rows
      }));

      if (structuredTables.length > 0) {
        structuredTables.forEach((res) => {
          if (structuredTables.length > 1) {
            callbacks.onChunk('status', `\n-- ${res.title} --\n`);
          }
          callbacks.onChunk(
            'stdout',
            `${formatSqlResultTable({ columns: res.columns, values: res.rows })}\n`
          );
        });
      } else if (sqlSource) {
        callbacks.onChunk(
          'stdout',
          `Thực thi thành công${nativeRes.rowsModified > 0 ? ` (${nativeRes.rowsModified} dòng ảnh hưởng)` : ''}.\n`
        );
        if ((nativeRes.schema || []).length > 0) {
          const summaryRows = nativeRes.schema.map((t) => [t.name, t.rowCount]);
          structuredTables.push({
            title: 'Tổng quan bảng dữ liệu',
            columns: ['Bảng (Table)', 'Số dòng'],
            rows: summaryRows
          });
          callbacks.onChunk(
            'stdout',
            `${formatSqlResultTable({ columns: ['Bảng (Table)', 'Số dòng'], values: summaryRows })}\n`
          );
        }
      }

      callbacks.onSqlResult?.({
        tables: structuredTables,
        schema: nativeRes.schema || [],
        tablePreviews: nativeRes.tablePreviews || {},
        dbBytes: exportedBytes,
        importedDbName: hasImportedDb ? options?.importedDbName || 'database.sqlite' : undefined,
        rowsModified: nativeRes.rowsModified || 0,
        execMs: nativeRes.execMs,
        ranSelection: isRunningSelection,
        selectionRange: options?.selectionRange,
        loadedCompanions
      });

      return {
        exitCode: 0,
        elapsedMs: Math.round(performance.now() - startAll),
        execMs: nativeRes.execMs
      };
    }
  }

  if (!sqlJsPromise) {
    callbacks.onChunk(
      'status',
      '> Đang nạp SQLite WASM (~600 KB, lần sau chạy 100% Offline)...\n'
    );
  }

  const SQL = await loadSqlJsRuntime();
  const execStart = performance.now();
  const db = hasImportedDb
    ? new SQL.Database(options!.importedDbBytes!)
    : new SQL.Database();

  try {
    // Enable foreign keys by default for university database exercises
    db.exec('PRAGMA foreign_keys = ON;');

    if (!sqlSource) {
      if (hasImportedDb) {
        const { schema, tablePreviews } = inspectDatabaseSchema(db);
        const execMs = Math.max(1, Math.round(performance.now() - execStart));
        callbacks.onSqlResult?.({
          tables: [],
          schema,
          tablePreviews,
          dbBytes: db.export(),
          importedDbName: options?.importedDbName || 'database.sqlite',
          rowsModified: 0,
          execMs
        });
        return { exitCode: 0, elapsedMs: Math.round(performance.now() - startAll), execMs };
      }
      callbacks.onChunk('status', '> Tệp SQL đang trống.\n');
      const elapsedMs = Math.round(performance.now() - startAll);
      return { exitCode: 0, elapsedMs, execMs: 0 };
    }

    const loadedCompanions: string[] = [];
    for (const comp of companionEntries) {
      db.exec(comp.sql);
      loadedCompanions.push(comp.name);
      callbacks.onChunk(
        'status',
        comp.isSelfPrefix
          ? `> Đã nạp cấu trúc bảng từ ${comp.name}\n`
          : `> Đã nạp sẵn bảng dữ liệu từ ${comp.name}\n`
      );
    }

    if (isRunningSelection) {
      const rangeTag = options?.selectionRange
        ? ` (dòng ${options.selectionRange.startLine}–${options.selectionRange.endLine})`
        : '';
      callbacks.onChunk('status', `> Chạy đoạn SQL đã bôi đen${rangeTag}\n`);
    }

    const results = db.exec(sqlSource);
    const execMs = Math.max(1, Math.round(performance.now() - execStart));
    const modified = db.getRowsModified();
    const { schema, tablePreviews } = inspectDatabaseSchema(db);

    const structuredTables: SqlTableResult[] = [];

    if (results.length > 0) {
      results.forEach((res, idx) => {
        const title = results.length > 1 ? `Kết quả #${idx + 1}` : 'Kết quả truy vấn';
        structuredTables.push({
          title,
          columns: res.columns,
          rows: res.values.map((row) => row.map(normalizeSqlCell))
        });
        if (results.length > 1) {
          callbacks.onChunk('status', `\n-- ${title} --\n`);
        }
        callbacks.onChunk('stdout', `${formatSqlResultTable(res)}\n`);
      });
    } else {
      callbacks.onChunk(
        'stdout',
        `Thực thi thành công${modified > 0 ? ` (${modified} dòng ảnh hưởng)` : ''}.\n`
      );
      if (schema.length > 0) {
        const summaryRows = schema.map((t) => [t.name, t.rowCount]);
        structuredTables.push({
          title: 'Tổng quan bảng dữ liệu',
          columns: ['Bảng (Table)', 'Số dòng'],
          rows: summaryRows
        });
        callbacks.onChunk(
          'stdout',
          `${formatSqlResultTable({ columns: ['Bảng (Table)', 'Số dòng'], values: summaryRows })}\n`
        );
      }
    }

    let exportedBytes: Uint8Array | undefined;
    try {
      exportedBytes = db.export();
    } catch {
      exportedBytes = undefined;
    }

    callbacks.onSqlResult?.({
      tables: structuredTables,
      schema,
      tablePreviews,
      dbBytes: exportedBytes,
      importedDbName: hasImportedDb ? options?.importedDbName || 'database.sqlite' : undefined,
      rowsModified: modified,
      execMs,
      ranSelection: isRunningSelection,
      selectionRange: options?.selectionRange,
      loadedCompanions
    });

    return {
      exitCode: 0,
      elapsedMs: Math.round(performance.now() - startAll),
      execMs
    };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    callbacks.onChunk('stderr', `[SQLite Error] ${msg}\n`);
    // Still emit schema + tablePreviews + exact error message so SQL Studio lets user inspect tables & diagram while fixing errors
    const { schema, tablePreviews } = inspectDatabaseSchema(db);
    let exportedBytes: Uint8Array | undefined;
    try {
      exportedBytes = db.export();
    } catch {
      exportedBytes = undefined;
    }
    callbacks.onSqlResult?.({
      tables: [],
      schema,
      tablePreviews,
      dbBytes: exportedBytes,
      importedDbName: hasImportedDb ? options?.importedDbName || 'database.sqlite' : undefined,
      rowsModified: 0,
      execMs: Math.round(performance.now() - execStart),
      errorMessage: msg
    });
    return {
      exitCode: 1,
      elapsedMs: Math.round(performance.now() - startAll),
      execMs: Math.round(performance.now() - execStart),
      rawStderr: msg
    };
  } finally {
    db.close();
  }
}

/** Open an imported binary .sqlite / .db file directly and inspect all tables, row previews & ER Diagram */
export async function inspectImportedSqliteFile(
  bytes: Uint8Array,
  fileName: string
): Promise<SqlExecutionPayload> {
  const execStart = performance.now();

  if (isNativeIpadBridgeAvailable()) {
    const nativeRes = await runNativeSqliteEngine({
      sql: '',
      dbBase64: uint8ToBase64(bytes),
      exportDb: false
    });
    if (nativeRes) {
      return {
        tables: [],
        schema: nativeRes.schema || [],
        tablePreviews: nativeRes.tablePreviews || {},
        dbBytes: bytes,
        importedDbName: fileName,
        rowsModified: 0,
        execMs: nativeRes.execMs || Math.max(1, Math.round(performance.now() - execStart))
      };
    }
  }

  const SQL = await loadSqlJsRuntime();
  const db = new SQL.Database(bytes);
  try {
    db.exec('PRAGMA foreign_keys = ON;');
    const { schema, tablePreviews } = inspectDatabaseSchema(db);
    return {
      tables: [],
      schema,
      tablePreviews,
      dbBytes: db.export(),
      importedDbName: fileName,
      rowsModified: 0,
      execMs: Math.max(1, Math.round(performance.now() - execStart))
    };
  } finally {
    db.close();
  }
}

const OFFLINE_PACK_CACHE_FLAG = 'codeide_offline_sql_react_ready_v1';

export function isOfflineSqlReactPackReady(): boolean {
  try {
    return localStorage.getItem(OFFLINE_PACK_CACHE_FLAG) === '1';
  } catch {
    return false;
  }
}

/** Pre-warm Workbox CacheFirst for SQLite 3 WASM + React 18 ESM + Sucrase TS/JSX offline classroom use */
export async function preloadOfflineSqlAndReactPack(
  onProgress?: (percent: number, label: string) => void
): Promise<{ ok: boolean; details: string }> {
  try {
    onProgress?.(15, 'Đang tải SQLite 3 WASM...');
    await loadSqlJsRuntime();
    onProgress?.(45, 'Đang nạp bộ biên dịch TypeScript/JSX...');
    await ensureTsJsxTranspilerLoaded();

    let reactOk = 0;
    for (let i = 0; i < REACT_OFFLINE_URLS.length; i++) {
      onProgress?.(55 + Math.round(((i + 1) / REACT_OFFLINE_URLS.length) * 40), 'Đang lưu cache React 18 ESM...');
      try {
        const res = await fetch(REACT_OFFLINE_URLS[i], { mode: 'cors' });
        if (res.ok) {
          await res.text();
          reactOk += 1;
        }
      } catch {
        // Continue caching remaining modules
      }
    }

    try {
      localStorage.setItem(OFFLINE_PACK_CACHE_FLAG, '1');
    } catch {
      // ignore
    }
    onProgress?.(100, 'Sẵn sàng Offline');
    return {
      ok: true,
      details: `SQLite 3 WASM + TypeScript + React 18 (${reactOk}/${REACT_OFFLINE_URLS.length}) đã lưu cache Offline`
    };
  } catch (err: unknown) {
    return {
      ok: false,
      details: err instanceof Error ? err.message : 'Không thể tải gói Offline (kiểm tra kết nối mạng)'
    };
  }
}
