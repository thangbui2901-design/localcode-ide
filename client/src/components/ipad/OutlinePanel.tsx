import React, { useMemo, useState } from 'react';
import { ListTree, Box, Braces, Hash, Code2, Search } from 'lucide-react';
import { SupportedLanguage, WorkspaceFile } from '../../types/ide';
import { useI18n } from '../../utils/i18n';
import { useCursorLine } from '../../utils/cursorPosStore';

export interface OutlineSymbol {
  name: string;
  kind: 'class' | 'struct' | 'function' | 'macro' | 'section';
  line: number;
  detail?: string;
}

interface OutlinePanelProps {
  file: WorkspaceFile | null;
  currentLine?: number;
  onJumpToLine: (line: number) => void;
}

const CPP_SKIP_NAMES = new Set([
  'if',
  'for',
  'while',
  'switch',
  'catch',
  'else',
  'return',
  'sizeof',
  'alignof',
  'decltype',
  'static_assert'
]);

export function extractOutlineSymbols(content: string, lang?: SupportedLanguage): OutlineSymbol[] {
  if (!content || !lang || lang === 'asset') return [];
  const lines = content.split('\n');
  const symbols: OutlineSymbol[] = [];

  if (lang === 'cpp' || lang === 'c') {
    lines.forEach((raw, idx) => {
      const line = raw.trim();
      const lineNum = idx + 1;
      if (!line || line.startsWith('//') || line.startsWith('/*') || line.startsWith('*')) return;

      const nsMatch = line.match(/^namespace\s+([A-Za-z_]\w*)/);
      if (nsMatch) {
        symbols.push({ name: nsMatch[1], kind: 'section', line: lineNum, detail: 'namespace' });
        return;
      }

      const classMatch = line.match(/^(?:template\s*<[^>]*>\s*)?(class|struct|enum(?:\s+class)?)\s+([A-Za-z_]\w*)/);
      if (classMatch && !line.endsWith(';')) {
        symbols.push({
          name: classMatch[2],
          kind: classMatch[1].startsWith('struct') ? 'struct' : 'class',
          line: lineNum,
          detail: classMatch[1]
        });
        return;
      }

      const macroMatch = line.match(/^#define\s+([A-Za-z_]\w*(?:\([^)]*\))?)/);
      if (macroMatch) {
        symbols.push({ name: macroMatch[1], kind: 'macro', line: lineNum, detail: '#define' });
        return;
      }

      // Function definition heuristic
      const fnMatch = line.match(
        /^(?:(?:static|inline|virtual|constexpr|extern|friend|unsigned|signed|long|short|const|auto|void|int|double|float|bool|char|string|std::[\w:<>]+|[\w:]+(?:<[^>]+>)?)\s+[*&\s]*)+([A-Za-z_~][\w:~]*)\s*\(([^;]*)\)\s*(?:const\s*)?(?:noexcept\s*)?(?:override\s*)?(?:\{|$)/
      );
      if (fnMatch) {
        const fnName = fnMatch[1];
        if (!CPP_SKIP_NAMES.has(fnName) && !line.endsWith(';')) {
          symbols.push({
            name: `${fnName}()`,
            kind: 'function',
            line: lineNum,
            detail: fnMatch[2].trim().slice(0, 26) || 'void'
          });
        }
      }
    });
  } else if (lang === 'python') {
    lines.forEach((raw, idx) => {
      const line = raw.trim();
      const lineNum = idx + 1;
      const cls = line.match(/^class\s+([A-Za-z_]\w*)/);
      if (cls) {
        symbols.push({ name: cls[1], kind: 'class', line: lineNum, detail: 'class' });
        return;
      }
      const fn = line.match(/^(async\s+)?def\s+([A-Za-z_]\w*)\s*\(([^)]*)\)/);
      if (fn) {
        symbols.push({
          name: `${fn[2]}()`,
          kind: 'function',
          line: lineNum,
          detail: fn[1] ? 'async def' : 'def'
        });
      }
    });
  } else if (lang === 'javascript' || lang === 'typescript') {
    lines.forEach((raw, idx) => {
      const line = raw.trim();
      const lineNum = idx + 1;
      if (!line || line.startsWith('//') || line.startsWith('/*') || line.startsWith('*')) return;
      const iface = line.match(/^(?:export\s+)?interface\s+([A-Za-z_$][\w$]*)/);
      if (iface) {
        symbols.push({ name: iface[1], kind: 'struct', line: lineNum, detail: 'interface' });
        return;
      }
      const typeAlias = line.match(/^(?:export\s+)?type\s+([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*=/);
      if (typeAlias) {
        symbols.push({ name: typeAlias[1], kind: 'macro', line: lineNum, detail: 'type' });
        return;
      }
      const enumDecl = line.match(/^(?:export\s+)?(?:const\s+)?enum\s+([A-Za-z_$][\w$]*)/);
      if (enumDecl) {
        symbols.push({ name: enumDecl[1], kind: 'struct', line: lineNum, detail: 'enum' });
        return;
      }
      const cls = line.match(/^(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z_$][\w$]*)/);
      if (cls) {
        symbols.push({ name: cls[1], kind: 'class', line: lineNum, detail: 'class' });
        return;
      }
      const fn = line.match(
        /^(?:export\s+)?(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*(?:<[^>]*>)?\s*\(/
      );
      if (fn) {
        symbols.push({ name: `${fn[1]}()`, kind: 'function', line: lineNum, detail: 'function' });
        return;
      }
      const arrow = line.match(
        /^(?:export\s+)?(?:const|let|var)\s+([A-Za-z_$][\w$]*)(?:\s*:\s*[^=]+)?\s*=\s*(?:async\s*)?(?:<[^>]*>\s*)?(?:\([^)]*\)|[A-Za-z_$][\w$]*)\s*(?::\s*[^=]+)?=>/
      );
      if (arrow) {
        symbols.push({ name: `${arrow[1]}()`, kind: 'function', line: lineNum, detail: '=>' });
      }
    });
  } else if (lang === 'java' || lang === 'csharp') {
    const skipControl = new Set([
      'if',
      'else',
      'for',
      'foreach',
      'while',
      'switch',
      'catch',
      'lock',
      'using',
      'synchronized',
      'return',
      'new',
      'throw',
      'super',
      'this'
    ]);
    lines.forEach((raw, idx) => {
      const line = raw.trim();
      const lineNum = idx + 1;
      if (!line || line.startsWith('//') || line.startsWith('/*') || line.startsWith('*') || line.startsWith('@') || line.startsWith('[')) {
        return;
      }
      const nsOrPkg = line.match(/^(package|namespace)\s+([\w.]+)/);
      if (nsOrPkg) {
        symbols.push({ name: nsOrPkg[2], kind: 'section', line: lineNum, detail: nsOrPkg[1] });
        return;
      }
      const typeMatch = line.match(
        /^(?:(?:public|private|protected|internal|static|abstract|final|sealed|non-sealed|partial|readonly|file|strictfp)\s+)*(class|interface|enum|record|struct)\s+([A-Za-z_]\w*)/
      );
      if (typeMatch) {
        const kw = typeMatch[1];
        symbols.push({
          name: typeMatch[2],
          kind: kw === 'class' ? 'class' : 'struct',
          line: lineNum,
          detail: kw
        });
        return;
      }
      // Method or constructor heuristic
      const methodMatch = line.match(
        /^(?:(?:public|private|protected|internal|static|final|abstract|virtual|override|async|synchronized|extern|new)\s+)+(?:[\w<>[\].,?\s]+\s+)?([A-Za-z_]\w*)\s*(?:<[^>]+>)?\s*\(([^)]*)\)\s*(?:throws\s+[\w.,\s]+)?(?:\{|=>|$)/
      );
      if (methodMatch && !line.endsWith(';')) {
        const name = methodMatch[1];
        if (!skipControl.has(name)) {
          symbols.push({
            name: `${name}()`,
            kind: 'function',
            line: lineNum,
            detail: methodMatch[2].trim().slice(0, 24) || 'method'
          });
        }
      }
    });
  } else if (lang === 'sql') {
    lines.forEach((raw, idx) => {
      const line = raw.trim();
      const lineNum = idx + 1;
      if (!line) return;
      const tbl = line.match(/^CREATE\s+(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"[]?([\w.-]+)[`"\]]?/i);
      if (tbl) {
        symbols.push({ name: tbl[1], kind: 'class', line: lineNum, detail: 'TABLE' });
        return;
      }
      const view = line.match(/^CREATE\s+(?:TEMP(?:ORARY)?\s+)?VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"[]?([\w.-]+)[`"\]]?/i);
      if (view) {
        symbols.push({ name: view[1], kind: 'struct', line: lineNum, detail: 'VIEW' });
        return;
      }
      const idxDecl = line.match(/^CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"[]?([\w.-]+)[`"\]]?/i);
      if (idxDecl) {
        symbols.push({ name: idxDecl[1], kind: 'macro', line: lineNum, detail: 'INDEX' });
        return;
      }
      const trg = line.match(/^CREATE\s+TRIGGER\s+(?:IF\s+NOT\s+EXISTS\s+)?[`"[]?([\w.-]+)[`"\]]?/i);
      if (trg) {
        symbols.push({ name: trg[1], kind: 'function', line: lineNum, detail: 'TRIGGER' });
        return;
      }
      const cte = line.match(/^WITH\s+(?:RECURSIVE\s+)?([\w_]+)\s+AS\s*\(/i);
      if (cte) {
        symbols.push({ name: cte[1], kind: 'function', line: lineNum, detail: 'CTE' });
        return;
      }
      const sec = line.match(/^--\s*(?:[=#*-]+\s*)?(.{3,44}?)(?:\s*[=#*-]+)?$/);
      if (sec && (/^[0-9]+\.|^Bài|^Câu|^Query|^Schema|^Seed|^Tạo|^Truy/i.test(sec[1].trim()) || /^--\s*===/.test(line))) {
        symbols.push({ name: sec[1].trim(), kind: 'section', line: lineNum, detail: 'SQL' });
      }
    });
  } else if (lang === 'html') {
    lines.forEach((raw, idx) => {
      const lineNum = idx + 1;
      const idMatch = raw.match(/<([a-zA-Z][\w-]*)[^>]*\bid=["']([^"']+)["']/);
      if (idMatch) {
        symbols.push({
          name: `<${idMatch[1]}#${idMatch[2]}>`,
          kind: 'section',
          line: lineNum,
          detail: 'id'
        });
        return;
      }
      const landmark = raw.match(/<(header|nav|main|section|article|aside|footer|form)\b/i);
      if (landmark) {
        symbols.push({
          name: `<${landmark[1].toLowerCase()}>`,
          kind: 'section',
          line: lineNum,
          detail: 'landmark'
        });
      }
    });
  } else if (lang === 'css') {
    lines.forEach((raw, idx) => {
      const line = raw.trim();
      const lineNum = idx + 1;
      if (line.startsWith('@media') || line.startsWith('@keyframes')) {
        symbols.push({
          name: line.replace(/\{.*$/, '').trim(),
          kind: 'macro',
          line: lineNum,
          detail: 'at-rule'
        });
      } else if (/^[.#a-zA-Z[\]:_-][^{};]*\{/.test(line) && !line.startsWith('/*')) {
        const sel = line.replace(/\{.*$/, '').trim();
        if (sel.length > 0 && sel.length <= 44) {
          symbols.push({ name: sel, kind: 'section', line: lineNum, detail: 'selector' });
        }
      }
    });
  }

  return symbols;
}

export const OutlinePanel: React.FC<OutlinePanelProps> = React.memo(({ file, currentLine, onJumpToLine }) => {
  const { pick } = useI18n();
  const [query, setQuery] = useState('');
  const storeLine = useCursorLine();
  const activeLine = currentLine ?? storeLine;

  const symbols = useMemo(
    () => extractOutlineSymbols(file?.content || '', file?.language),
    [file?.content, file?.language]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return symbols;
    return symbols.filter((s) => s.name.toLowerCase().includes(q));
  }, [symbols, query]);

  // Active symbol = last symbol with line <= activeLine
  const activeSymbolLine = useMemo(() => {
    let best = -1;
    for (const s of symbols) {
      if (s.line <= activeLine) best = s.line;
    }
    return best;
  }, [symbols, activeLine]);

  const renderIcon = (kind: OutlineSymbol['kind']) => {
    switch (kind) {
      case 'class':
        return <Box size={13} className="text-amber-400 shrink-0" />;
      case 'struct':
        return <Braces size={13} className="text-emerald-400 shrink-0" />;
      case 'macro':
        return <Hash size={13} className="text-violet-400 shrink-0" />;
      case 'section':
        return <Code2 size={13} className="text-sky-400 shrink-0" />;
      default:
        return <ListTree size={13} className="text-sky-400 shrink-0" />;
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="px-3 pt-2 pb-2.5 shrink-0">
        <div
          style={{
            backgroundColor: 'var(--bg-panel-alt)',
            boxShadow: 'inset 0 0 0 1px color-mix(in srgb, var(--text-primary) 7%, transparent)'
          }}
          className="h-9 px-3 rounded-full flex items-center gap-2 transition-all focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/30"
        >
          <Search size={13} style={{ color: 'var(--text-secondary)' }} className="shrink-0 opacity-65" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={pick('Lọc hàm, lớp, cấu trúc...', 'Filter functions, classes...')}
            style={{ color: 'var(--text-primary)' }}
            className="flex-1 min-w-0 h-full py-0 !bg-transparent !border-none !rounded-none text-xs leading-normal outline-none placeholder:opacity-55"
          />
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-2 pb-3 space-y-0.5">
        {!file ? (
          <div className="py-10 px-3 text-center text-xs opacity-70" style={{ color: 'var(--text-secondary)' }}>
            {pick('Mở một tệp mã nguồn để xem mục lục cấu trúc.', 'Open a source file to view its outline.')}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 px-3 text-center text-xs opacity-70" style={{ color: 'var(--text-secondary)' }}>
            {symbols.length === 0
              ? pick(
                  `Chưa phát hiện hàm hoặc lớp nào trong ${file.name}.`,
                  `No symbols found in ${file.name}.`
                )
              : pick(`Không tìm thấy "${query}".`, `No match for "${query}".`)}
          </div>
        ) : (
          filtered.map((sym, idx) => {
            const isCurrent = sym.line === activeSymbolLine;
            return (
              <button
                key={`${sym.line}-${sym.name}-${idx}`}
                type="button"
                onClick={() => onJumpToLine(sym.line)}
                style={{
                  backgroundColor: isCurrent
                    ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                    : 'transparent',
                  color: isCurrent ? 'var(--accent-primary)' : 'var(--text-primary)'
                }}
                className="w-full px-2.5 py-2 rounded-[11px] flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-panel-alt)] transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {renderIcon(sym.kind)}
                  <span className="text-xs font-mono font-medium truncate">{sym.name}</span>
                </div>
                <span
                  className="text-[10px] font-mono shrink-0 opacity-65"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  :{sym.line}
                </span>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
});

interface ActiveBreadcrumbSymbolPillProps {
  file: WorkspaceFile | null;
  liveRevision: number;
  getLiveContent: (path: string, fallback: string) => string;
  onOpenOutline: () => void;
}

/**
 * Self-contained breadcrumb symbol pill that subscribes directly to cursor line updates
 * and caches parsed outline symbols separately from cursor movement.
 */
export const ActiveBreadcrumbSymbolPill: React.FC<ActiveBreadcrumbSymbolPillProps> = React.memo(
  ({ file, liveRevision, getLiveContent, onOpenOutline }) => {
    const cursorLine = useCursorLine();

    const symbols = useMemo(() => {
      if (!file || file.language === 'asset') return [];
      const live = getLiveContent(file.path, file.content);
      return extractOutlineSymbols(live, file.language);
    }, [file?.path, file?.content, file?.language, liveRevision, getLiveContent]);

    const activeSymbol = useMemo(() => {
      let best: { name: string; line: number } | null = null;
      for (const s of symbols) {
        if (s.line <= cursorLine) best = { name: s.name, line: s.line };
      }
      return best;
    }, [symbols, cursorLine]);

    if (!activeSymbol) return null;

    return (
      <button
        type="button"
        onClick={onOpenOutline}
        style={{
          backgroundColor: 'var(--bg-panel-alt)',
          color: 'var(--text-secondary)'
        }}
        className="hidden lg:inline-flex h-7 px-2.5 rounded-lg text-[11px] font-mono items-center gap-1 hover:text-[var(--text-primary)] transition-colors mr-0.5"
        title="Vị trí hàm hiện tại (bấm mở Outline)"
      >
        <span>{activeSymbol.name}</span>
      </button>
    );
  }
);
