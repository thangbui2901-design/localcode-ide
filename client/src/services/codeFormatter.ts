/**
 * Standalone Offline Multi-Language Code Formatter (Zero backend, runs 100% in browser / iPadOS).
 * Supports C, C++, Python, JavaScript, HTML, CSS, and JSON.
 */

import { SupportedLanguage } from '../types/ide';

export interface FormatResult {
  formatted: string;
  changed: boolean;
  engine?: 'prettier' | 'builtin';
  error?: string;
}

function makeIndent(level: number, tabSize: number): string {
  return ' '.repeat(Math.max(0, level) * Math.max(1, tabSize));
}

function normalizeNewlines(code: string): string {
  return code.replace(/\r\n?/g, '\n');
}

function collapseBlankLines(lines: string[], maxConsecutive = 1): string[] {
  const out: string[] = [];
  let blankStreak = 0;
  for (const line of lines) {
    if (line.trim() === '') {
      blankStreak++;
      if (blankStreak <= maxConsecutive) out.push('');
    } else {
      blankStreak = 0;
      out.push(line);
    }
  }
  while (out.length > 0 && out[0] === '') out.shift();
  while (out.length > 0 && out[out.length - 1] === '') out.pop();
  return out;
}

/* ==================== JSON FORMATTER ==================== */

function formatJson(code: string, tabSize: number): FormatResult {
  const normalized = normalizeNewlines(code);
  try {
    const parsed = JSON.parse(normalized);
    const formatted = JSON.stringify(parsed, null, tabSize) + '\n';
    return { formatted, changed: formatted !== code };
  } catch (err) {
    return {
      formatted: code,
      changed: false,
      error: err instanceof Error ? err.message : 'Invalid JSON'
    };
  }
}

/* ==================== C / C++ / JAVASCRIPT FORMATTER ==================== */

/** Strip string literals and comments from a single line (tracking block comment state) for brace counting */
function analyzeCLikeLine(
  line: string,
  inBlockComment: boolean
): {
  codeOnly: string;
  nextInBlockComment: boolean;
  leadingClosers: number;
  netBraces: number;
  startsWithBlockCommentContinuation: boolean;
} {
  let inBlock = inBlockComment;
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let codeOnly = '';
  const startsWithBlockCommentContinuation = inBlockComment;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    const next = line[i + 1];

    if (inBlock) {
      if (ch === '*' && next === '/') {
        inBlock = false;
        i++;
      }
      continue;
    }

    if (inSingle) {
      if (ch === '\\') {
        i++;
      } else if (ch === "'") {
        inSingle = false;
      }
      continue;
    }

    if (inDouble) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        inDouble = false;
      }
      continue;
    }

    if (inTemplate) {
      if (ch === '\\') {
        i++;
      } else if (ch === '`') {
        inTemplate = false;
      }
      continue;
    }

    if (ch === '/' && next === '/') {
      break;
    }
    if (ch === '/' && next === '*') {
      inBlock = true;
      i++;
      continue;
    }
    if (ch === "'") {
      inSingle = true;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      continue;
    }

    codeOnly += ch;
  }

  const trimmedCode = codeOnly.trim();
  let leadingClosers = 0;
  for (let i = 0; i < trimmedCode.length; i++) {
    const c = trimmedCode[i];
    if (c === '}' || c === ')' || c === ']') {
      leadingClosers++;
    } else if (c !== ' ' && c !== '\t') {
      break;
    }
  }

  let netBraces = 0;
  for (let i = 0; i < trimmedCode.length; i++) {
    const c = trimmedCode[i];
    if (c === '{') netBraces++;
    else if (c === '}') netBraces--;
  }

  return {
    codeOnly: trimmedCode,
    nextInBlockComment: inBlock,
    leadingClosers,
    netBraces,
    startsWithBlockCommentContinuation
  };
}

/** Lightly tidy spacing outside strings/comments for C/C++/JS lines */
function tidyCLikeSpacing(trimmedLine: string): string {
  // Never alter preprocessor directives or pure comments
  if (
    trimmedLine.startsWith('#') ||
    trimmedLine.startsWith('//') ||
    trimmedLine.startsWith('/*') ||
    trimmedLine.startsWith('*')
  ) {
    return trimmedLine;
  }

  // Tidy control-flow keyword spacing: "if(" -> "if (", "for(" -> "for ("
  // Only apply outside quotes/comments
  let out = '';
  let inSingle = false;
  let inDouble = false;
  let inTemplate = false;
  let i = 0;

  while (i < trimmedLine.length) {
    const ch = trimmedLine[i];
    const next = trimmedLine[i + 1];

    if (inSingle) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === "'") inSingle = false;
      i++;
      continue;
    }
    if (inDouble) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === '"') inDouble = false;
      i++;
      continue;
    }
    if (inTemplate) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === '`') inTemplate = false;
      i++;
      continue;
    }

    if (ch === '/' && next === '/') {
      out += trimmedLine.slice(i);
      break;
    }
    if (ch === "'") {
      inSingle = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      out += ch;
      i++;
      continue;
    }
    if (ch === '`') {
      inTemplate = true;
      out += ch;
      i++;
      continue;
    }

    // Ensure single space after control keywords before '('
    const kwMatch = trimmedLine.slice(i).match(/^(if|for|while|switch|catch)\s*\(/);
    if (kwMatch && (i === 0 || !/[A-Za-z0-9_$]/.test(trimmedLine[i - 1]))) {
      out += `${kwMatch[1]} (`;
      i += kwMatch[0].length;
      continue;
    }

    // Ensure space before '{' when immediately preceded by ')' or keyword like 'else'/'try'/'do'
    if (ch === '{' && out.length > 0 && /[A-Za-z0-9_)]/.test(out[out.length - 1])) {
      // Avoid breaking C++ uniform initialization like vector<int>{1,2} or std::array{...}
      if (
        /\)$/.test(out) ||
        /\b(else|try|do|finally)$/.test(out) ||
        /^(template\s*<.*>\s*)?(class|struct|namespace|enum|union)\b[^=]*[\w>]$/.test(out.trim())
      ) {
        out += ' {';
        i++;
        continue;
      }
    }

    out += ch;
    i++;
  }

  return out.replace(/[ \t]+$/, '');
}

function formatCLike(code: string, tabSize: number, isCpp: boolean): FormatResult {
  const rawLines = normalizeNewlines(code).split('\n');
  const out: string[] = [];
  let braceLevel = 0;
  let inBlockComment = false;
  let inRawString = false;

  for (const rawLine of rawLines) {
    // Preserve C++ raw string literal interiors verbatim
    if (inRawString) {
      out.push(rawLine.replace(/[ \t]+$/, ''));
      if (rawLine.includes(')"')) inRawString = false;
      continue;
    }

    const trimmedRight = rawLine.replace(/[ \t]+$/, '');
    const trimmed = trimmedRight.trim();

    if (!trimmed) {
      out.push('');
      continue;
    }

    // C++ raw string detection R"( ...
    if (isCpp && /R"[^(]*\(/.test(trimmed) && !/\)"/.test(trimmed)) {
      out.push(`${makeIndent(braceLevel, tabSize)}${trimmed}`);
      inRawString = true;
      continue;
    }

    // Preprocessor directives always flush-left
    if (isCpp && trimmed.startsWith('#') && !inBlockComment) {
      out.push(trimmed);
      continue;
    }

    const info = analyzeCLikeLine(trimmed, inBlockComment);

    // Count leading closing braces specifically
    let leadingCloseBraces = 0;
    for (let i = 0; i < info.codeOnly.length; i++) {
      if (info.codeOnly[i] === '}') leadingCloseBraces++;
      else break;
    }

    const isAccessOrCaseLabel =
      !inBlockComment &&
      (/^(public|private|protected)\s*:/.test(info.codeOnly) ||
        /^case\b.*:/.test(info.codeOnly) ||
        /^default\s*:/.test(info.codeOnly));

    let lineIndent = Math.max(0, braceLevel - leadingCloseBraces);
    if (isAccessOrCaseLabel && lineIndent > 0) {
      lineIndent = Math.max(0, lineIndent - 1);
    }

    if (info.startsWithBlockCommentContinuation) {
      const prefix = trimmed.startsWith('*') ? ' ' : '';
      out.push(`${makeIndent(lineIndent, tabSize)}${prefix}${trimmed}`);
    } else {
      const tidied = tidyCLikeSpacing(trimmed);
      out.push(`${makeIndent(lineIndent, tabSize)}${tidied}`);
    }

    braceLevel = Math.max(0, braceLevel + info.netBraces);
    inBlockComment = info.nextInBlockComment;
  }

  const collapsed = collapseBlankLines(out, 1);
  const formatted = collapsed.length > 0 ? `${collapsed.join('\n')}\n` : '';
  return { formatted, changed: formatted !== code };
}

/* ==================== PYTHON FORMATTER ==================== */

function tidyPythonLine(content: string): string {
  if (content.startsWith('#')) return content;
  let out = '';
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < content.length; i++) {
    const ch = content[i];
    const next = content[i + 1];

    if (inSingle) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i++;
        continue;
      }
      if (ch === "'") inSingle = false;
      continue;
    }
    if (inDouble) {
      out += ch;
      if (ch === '\\' && next !== undefined) {
        out += next;
        i++;
        continue;
      }
      if (ch === '"') inDouble = false;
      continue;
    }

    if (ch === '#') {
      // Ensure 2 spaces before inline comment (PEP 8)
      const trimmedPrev = out.replace(/[ \t]+$/, '');
      out = trimmedPrev ? `${trimmedPrev}  ${content.slice(i)}` : content.slice(i);
      break;
    }
    if (ch === "'") {
      inSingle = true;
      out += ch;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      out += ch;
      continue;
    }

    // Ensure single space after comma when followed by non-space / non-closer
    if (ch === ',' && next && next !== ' ' && next !== '\t' && next !== ')' && next !== ']' && next !== '}') {
      out += ', ';
      continue;
    }

    out += ch;
  }

  return out.replace(/[ \t]+$/, '');
}

function formatPython(code: string, tabSize: number): FormatResult {
  const rawLines = normalizeNewlines(code).split('\n');
  const out: string[] = [];
  const indentStack: number[] = [0];
  let tripleQuote: '"""' | "'''" | null = null;

  for (const rawLine of rawLines) {
    if (tripleQuote) {
      out.push(rawLine.replace(/[ \t]+$/, ''));
      const occurrences = rawLine.split(tripleQuote).length - 1;
      if (occurrences % 2 === 1) {
        tripleQuote = null;
      }
      continue;
    }

    const expanded = rawLine.replace(/\t/g, ' '.repeat(tabSize)).replace(/[ \t]+$/, '');
    const trimmed = expanded.trim();

    if (!trimmed) {
      out.push('');
      continue;
    }

    const rawIndent = expanded.length - expanded.trimStart().length;

    // Maintain consistent relative indentation levels normalized to tabSize
    while (indentStack.length > 1 && rawIndent < indentStack[indentStack.length - 1]) {
      indentStack.pop();
    }
    if (rawIndent > indentStack[indentStack.length - 1]) {
      indentStack.push(rawIndent);
    }

    const level = indentStack.length - 1;
    const tidied = tidyPythonLine(trimmed);
    out.push(`${makeIndent(level, tabSize)}${tidied}`);

    // Track triple-quoted multi-line strings opening on this line
    const dCount = trimmed.split('"""').length - 1;
    const sCount = trimmed.split("'''").length - 1;
    if (dCount % 2 === 1) tripleQuote = '"""';
    else if (sCount % 2 === 1) tripleQuote = "'''";
  }

  // PEP 8 allows up to 2 blank lines at top-level
  const collapsed = collapseBlankLines(out, 2);
  const formatted = collapsed.length > 0 ? `${collapsed.join('\n')}\n` : '';
  return { formatted, changed: formatted !== code };
}

/* ==================== HTML FORMATTER ==================== */

const HTML_VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr'
]);

const HTML_RAW_ELEMENTS = new Set(['pre', 'code', 'textarea', 'script', 'style']);

function formatHtml(code: string, tabSize: number): FormatResult {
  const rawLines = normalizeNewlines(code).split('\n');
  const out: string[] = [];
  let level = 0;
  let rawBlockTag: string | null = null;
  let rawBuffer: string[] = [];

  for (const rawLine of rawLines) {
    const trimmedRight = rawLine.replace(/[ \t]+$/, '');
    const trimmed = trimmedRight.trim();

    if (rawBlockTag) {
      const closeRe = new RegExp(`</${rawBlockTag}\\s*>`, 'i');
      if (closeRe.test(trimmed)) {
        if (rawBlockTag === 'script' || rawBlockTag === 'style') {
          const innerCode = rawBuffer.join('\n');
          if (innerCode.trim()) {
            const sub =
              rawBlockTag === 'script'
                ? formatCLike(innerCode, tabSize, false).formatted
                : formatCss(innerCode, tabSize).formatted;
            const subLines = sub.replace(/\n$/, '').split('\n');
            for (const sl of subLines) {
              out.push(sl ? `${makeIndent(level, tabSize)}${sl}` : '');
            }
          }
        } else {
          for (const rl of rawBuffer) out.push(rl);
        }
        level = Math.max(0, level - 1);
        out.push(`${makeIndent(level, tabSize)}${trimmed}`);
        rawBlockTag = null;
        rawBuffer = [];
      } else {
        rawBuffer.push(trimmedRight);
      }
      continue;
    }

    if (!trimmed) {
      out.push('');
      continue;
    }

    if (/^<!DOCTYPE/i.test(trimmed) || trimmed.startsWith('<!--')) {
      out.push(`${makeIndent(level, tabSize)}${trimmed}`);
      continue;
    }

    const startsWithClose = /^<\/[a-zA-Z0-9-]+/.test(trimmed);
    const openMatch = trimmed.match(/^<([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^<>]*)?>/);
    const openTag = openMatch ? openMatch[1].toLowerCase() : null;
    const isSelfClosing = /\/>\s*$/.test(trimmed);

    // Check if tag opens AND closes on the exact same line (e.g. <title>Hi</title>)
    const closesSameTagOnLine =
      openTag !== null && new RegExp(`</${openTag}\\s*>`, 'i').test(trimmed);

    if (startsWithClose) {
      level = Math.max(0, level - 1);
    }

    out.push(`${makeIndent(level, tabSize)}${trimmed}`);

    if (
      openTag &&
      !startsWithClose &&
      !isSelfClosing &&
      !HTML_VOID_ELEMENTS.has(openTag) &&
      !closesSameTagOnLine
    ) {
      level++;
      if (HTML_RAW_ELEMENTS.has(openTag)) {
        rawBlockTag = openTag;
        rawBuffer = [];
      }
    }
  }

  // Flush unclosed raw buffer gracefully
  if (rawBuffer.length > 0) {
    for (const rl of rawBuffer) out.push(rl);
  }

  const collapsed = collapseBlankLines(out, 1);
  const formatted = collapsed.length > 0 ? `${collapsed.join('\n')}\n` : '';
  return { formatted, changed: formatted !== code };
}

/* ==================== CSS FORMATTER ==================== */

function formatCss(code: string, tabSize: number): FormatResult {
  const rawLines = normalizeNewlines(code).split('\n');
  const out: string[] = [];
  let level = 0;
  let inComment = false;

  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      out.push('');
      continue;
    }

    if (inComment) {
      out.push(`${makeIndent(level, tabSize)}${trimmed.startsWith('*') ? ' ' : ''}${trimmed}`);
      if (trimmed.includes('*/')) inComment = false;
      continue;
    }

    if (trimmed.startsWith('/*')) {
      out.push(`${makeIndent(level, tabSize)}${trimmed}`);
      if (!trimmed.includes('*/')) inComment = true;
      continue;
    }

    const leadingClose = trimmed.startsWith('}') ? 1 : 0;
    const lineLevel = Math.max(0, level - leadingClose);

    // Tidy CSS property colon spacing ("color:red;" -> "color: red;")
    let tidied = trimmed;
    if (lineLevel > 0 && !trimmed.includes('{') && !trimmed.startsWith('@') && !trimmed.startsWith('}')) {
      const propMatch = trimmed.match(/^([a-zA-Z_-][a-zA-Z0-9_-]*)\s*:\s*(.+)$/);
      if (propMatch) {
        tidied = `${propMatch[1]}: ${propMatch[2]}`;
      }
    } else if (trimmed.endsWith('{') && !trimmed.endsWith(' {')) {
      tidied = `${trimmed.slice(0, -1).trimEnd()} {`;
    }

    out.push(`${makeIndent(lineLevel, tabSize)}${tidied}`);

    const opens = (trimmed.match(/\{/g) || []).length;
    const closes = (trimmed.match(/\}/g) || []).length;
    level = Math.max(0, level + opens - closes);
  }

  const collapsed = collapseBlankLines(out, 1);
  const formatted = collapsed.length > 0 ? `${collapsed.join('\n')}\n` : '';
  return { formatted, changed: formatted !== code };
}

/* ==================== PUBLIC ENTRYPOINT ==================== */

export function formatCode(
  code: string,
  language: SupportedLanguage | string,
  tabSize = 4
): FormatResult {
  if (!code.trim()) {
    return { formatted: code, changed: false };
  }

  switch (language) {
    case 'json':
      return formatJson(code, Math.min(4, Math.max(2, tabSize)));
    case 'cpp':
    case 'c':
    case 'java':
    case 'csharp':
      return formatCLike(code, tabSize, language === 'cpp' || language === 'c');
    case 'javascript':
    case 'typescript':
      return formatCLike(code, Math.min(4, tabSize), false);
    case 'sql': {
      const normalized = normalizeNewlines(code);
      const majorKeywords =
        /\b(select|from|where|inner join|left join|right join|full join|join|on|group by|order by|having|limit|offset|insert into|values|update|set|delete from|create table|drop table|alter table|as|and|or|not|in|is null|is not null|distinct|count|sum|avg|min|max|desc|asc|primary key|foreign key|references|not null|check|default|union all|union)\b/gi;
      const lines = normalized.split('\n').map((line) => {
        const trimmed = line.replace(/[ \t]+$/, '');
        if (!trimmed.trim() || trimmed.trimStart().startsWith('--')) return trimmed;
        // Uppercase SQL keywords only outside single-quoted string literals
        return trimmed
          .split(/('(?:''|[^'])*')/g)
          .map((seg, i) => (i % 2 === 1 ? seg : seg.replace(majorKeywords, (m) => m.toUpperCase())))
          .join('');
      });
      const formatted = `${collapseBlankLines(lines, 1).join('\n')}\n`;
      return { formatted, changed: formatted !== code, engine: 'builtin' };
    }
    case 'python':
      return formatPython(code, 4);
    case 'html':
      return formatHtml(code, Math.min(4, Math.max(2, tabSize)));
    case 'css':
      return formatCss(code, Math.min(4, Math.max(2, tabSize)));
    default: {
      // Plaintext / Markdown: strip trailing spaces and normalize line endings
      const lines = normalizeNewlines(code)
        .split('\n')
        .map((l) => l.replace(/[ \t]+$/, ''));
      const formatted = `${lines.join('\n').replace(/\n+$/, '')}\n`;
      return { formatted, changed: formatted !== code, engine: 'builtin' };
    }
  }
}

/* ==================== LAZY PRETTIER ENGINE (HTML / CSS / JS / JSON) ==================== */

let prettierBundlePromise: Promise<{
  prettier: any;
  htmlPlugin: any;
  cssPlugin: any;
  babelPlugin: any;
  estreePlugin: any;
}> | null = null;

function loadPrettierBundle() {
  if (!prettierBundlePromise) {
    prettierBundlePromise = Promise.all([
      import('prettier/standalone'),
      import('prettier/plugins/html'),
      import('prettier/plugins/postcss'),
      import('prettier/plugins/babel'),
      import('prettier/plugins/estree')
    ]).then(([prettier, htmlMod, cssMod, babelMod, estreeMod]) => ({
      prettier,
      htmlPlugin: htmlMod.default || htmlMod,
      cssPlugin: cssMod.default || cssMod,
      babelPlugin: babelMod.default || babelMod,
      estreePlugin: estreeMod.default || estreeMod
    }));
  }
  return prettierBundlePromise;
}

const PRETTIER_PARSER_MAP: Record<string, string> = {
  html: 'html',
  css: 'css',
  javascript: 'babel',
  typescript: 'babel-ts',
  json: 'json'
};

/**
 * Async formatter: uses real Prettier for HTML, CSS, JavaScript, and JSON (lazy-loaded),
 * and our fast offline structural formatter for C, C++, Python, and other files.
 */
export async function formatCodeAsync(
  code: string,
  language: SupportedLanguage | string,
  tabSize = 4
): Promise<FormatResult> {
  if (!code.trim()) {
    return { formatted: code, changed: false, engine: 'builtin' };
  }

  const parser = PRETTIER_PARSER_MAP[language];
  if (parser) {
    try {
      const { prettier, htmlPlugin, cssPlugin, babelPlugin, estreePlugin } =
        await loadPrettierBundle();
      const formatted = await prettier.format(code, {
        parser,
        plugins: [htmlPlugin, cssPlugin, babelPlugin, estreePlugin],
        tabWidth: Math.min(4, Math.max(2, tabSize)),
        semi: true,
        singleQuote: language === 'javascript' || language === 'typescript',
        printWidth: 100
      });
      return { formatted, changed: formatted !== code, engine: 'prettier' };
    } catch (err) {
      // Surface syntax error cleanly for JSON/JS/TS, or fallback gracefully
      if (language === 'json' || language === 'javascript' || language === 'typescript') {
        const msg = err instanceof Error ? err.message.split('\n')[0] : 'Syntax error';
        return { formatted: code, changed: false, engine: 'prettier', error: msg };
      }
      return { ...formatCode(code, language, tabSize), engine: 'builtin' };
    }
  }

  return { ...formatCode(code, language, tabSize), engine: 'builtin' };
}
