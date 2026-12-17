import { IdeDiagnostic, WorkspaceFile } from '../types/ide';

export interface JvmDotnetRunResult {
  exitCode: number;
  elapsedMs: number;
  execMs?: number;
  compileError?: boolean;
  timedOut?: boolean;
  rawStderr?: string;
  diagnostics?: IdeDiagnostic[];
  engineLabel?: string;
}

export interface JvmDotnetCallbacks {
  onChunk: (type: 'stdout' | 'stderr' | 'status', text: string) => void;
}

const WANDBOX_COMPILE_URL = 'https://wandbox.org/api/compile.json';
const WANDBOX_LIST_URL = 'https://wandbox.org/api/list.json';

function stripAnsi(text: string): string {
  // eslint-disable-next-line no-control-regex
  return text.replace(/\x1B\[[0-9;]*[a-zA-Z]/g, '');
}

function getDir(filePath: string): string {
  return filePath.includes('/') ? filePath.slice(0, filePath.lastIndexOf('/')) : '';
}

/* ==================== MULTI-FILE JAVA & C# PROJECT BUNDLING ==================== */

interface FileLineRange {
  file: WorkspaceFile;
  /** 1-based start line of this file's content inside the combined source */
  startLine: number;
  /** 1-based end line (inclusive) of this file's content inside the combined source */
  endLine: number;
}

interface PreparedSource {
  source: string;
  entryFileName: string;
  /** Exact 1-based line ranges for every bundled file so compiler errors map to the exact file & line */
  fileRanges: FileLineRange[];
  usedFilesCount: number;
}

/** Detect whether a C# file contains top-level executable statements outside type/namespace blocks */
function hasCsharpTopLevelStatements(code: string): boolean {
  const cleaned = code
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/\/\/[^\n]*/g, '');

  let braceDepth = 0;
  for (const rawLine of cleaned.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    if (braceDepth === 0) {
      const skip =
        line.startsWith('#') ||
        /^(?:global\s+)?using\b/.test(line) ||
        /^namespace\b/.test(line) ||
        /^\[/.test(line) ||
        /^(?:(?:public|private|internal|protected|static|abstract|sealed|partial|readonly|ref|file|unsafe|new)\s+)*(?:class|struct|interface|record|enum|delegate)\b/.test(
          line
        ) ||
        line === '{' ||
        line === '}';

      if (!skip) {
        return true;
      }
    }

    // Track braces outside string literals roughly
    const withoutStrings = line
      .replace(/@"(?:""|[^"])*"/g, '')
      .replace(/"(?:\\.|[^"\\])*"/g, '')
      .replace(/'(?:\\.|[^'\\])*'/g, '');
    for (const ch of withoutStrings) {
      if (ch === '{') braceDepth += 1;
      else if (ch === '}') braceDepth = Math.max(0, braceDepth - 1);
    }
  }
  return false;
}

function prepareJavaProject(
  activeFile: WorkspaceFile,
  latestFiles: WorkspaceFile[]
): PreparedSource {
  const activeDir = getDir(activeFile.path);
  const siblings = (latestFiles || []).filter(
    (f) => f.language === 'java' && getDir(f.path) === activeDir
  );

  const hasMain = (code: string) =>
    /\bpublic\s+static\s+void\s+main\s*\(\s*String(?:\s*\[\s*\]|\s*\.\.\.)/.test(code) ||
    /\bstatic\s+void\s+main\s*\(\s*String(?:\s*\[\s*\]|\s*\.\.\.)/.test(code);

  const ordered = siblings.length > 0 ? [...siblings] : [activeFile];
  // Put entry file (the one with main) first so javac/java locates entry point cleanly
  const entryFile =
    (hasMain(activeFile.content) ? activeFile : ordered.find((f) => hasMain(f.content))) ||
    activeFile;
  const others = ordered.filter((f) => f.path !== entryFile.path);

  const imports = new Set<string>();
  const stripHeaderToLines = (raw: string): string[] => {
    const outLines: string[] = [];
    for (const line of raw.replace(/\r/g, '').split('\n')) {
      const trimmed = line.trim();
      if (/^package\s+[\w.]+\s*;/.test(trimmed)) {
        outLines.push('');
        continue;
      }
      if (/^import\s+(?:static\s+)?[\w.*]+\s*;/.test(trimmed)) {
        imports.add(trimmed);
        outLines.push('');
        continue;
      }
      // Strip top-level `public ` on class/interface/enum/record so javac accepts any class name in example.java
      const strippedPublic = line.replace(
        /^(\s*)public\s+((?:(?:abstract|final|sealed|non-sealed|static)\s+)*(?:class|interface|enum|record)\s+)/,
        '$1$2'
      );
      outLines.push(strippedPublic);
    }
    return outLines;
  };

  const entryLines = stripHeaderToLines(entryFile.content);
  const otherEntries = others.map((f) => ({
    file: f,
    lines: stripHeaderToLines(f.content)
  }));

  const entryBody = entryLines.join('\n');
  const allBodiesCombined = [entryBody, ...otherEntries.map((o) => o.lines.join('\n'))].join('\n');

  // Detect declared class containing main; if not named Main, append a tiny Main bridge so Godbolt/Wandbox always executes it
  const mainClassMatch = entryBody.match(
    /(?:^|\n)\s*(?:(?:abstract|final|sealed|non-sealed)\s+)*class\s+([A-Za-z_$][\w$]*)/
  );
  const mainClassName = mainClassMatch ? mainClassMatch[1] : null;
  const needsMainBridge =
    Boolean(mainClassName && mainClassName !== 'Main' && hasMain(entryFile.content)) &&
    !/\bclass\s+Main\b/.test(allBodiesCombined);

  const combinedLines: string[] = [];
  const fileRanges: FileLineRange[] = [];

  if (imports.size > 0) {
    combinedLines.push(...Array.from(imports), '');
  }
  if (needsMainBridge && mainClassName) {
    combinedLines.push(
      `class Main { public static void main(String[] args) throws Exception { ${mainClassName}.main(args); } }`,
      ''
    );
  }

  const entryStart = combinedLines.length + 1;
  combinedLines.push(...entryLines);
  fileRanges.push({
    file: entryFile,
    startLine: entryStart,
    endLine: combinedLines.length
  });

  for (const other of otherEntries) {
    combinedLines.push('', `// --- ${other.file.name} ---`);
    const startLine = combinedLines.length + 1;
    combinedLines.push(...other.lines);
    fileRanges.push({
      file: other.file,
      startLine,
      endLine: combinedLines.length
    });
  }

  return {
    source: combinedLines.join('\n'),
    entryFileName: entryFile.name,
    fileRanges,
    usedFilesCount: 1 + others.length
  };
}

function prepareCsharpProject(
  activeFile: WorkspaceFile,
  latestFiles: WorkspaceFile[]
): PreparedSource {
  const activeDir = getDir(activeFile.path);
  const siblings = (latestFiles || []).filter(
    (f) => f.language === 'csharp' && getDir(f.path) === activeDir
  );

  const hasMain = (code: string) =>
    /\bstatic\s+(?:async\s+)?(?:void|int|Task(?:<int>)?)\s+Main\s*\(/.test(code);

  const ordered = siblings.length > 0 ? [...siblings] : [activeFile];
  if (ordered.length === 1) {
    const cleanLines = activeFile.content.replace(/\r/g, '').split('\n');
    return {
      source: cleanLines.join('\n'),
      entryFileName: activeFile.name,
      fileRanges: [
        {
          file: activeFile,
          startLine: 1,
          endLine: cleanLines.length
        }
      ],
      usedFilesCount: 1
    };
  }

  // C# CS8803 rule: ANY file with top-level statements MUST come first in the merged compilation unit!
  const topLevelFiles = ordered.filter((f) => hasCsharpTopLevelStatements(f.content));
  const entryFile =
    (topLevelFiles.find((f) => f.path === activeFile.path) ||
      topLevelFiles.find((f) => f.name.toLowerCase() === 'program.cs') ||
      topLevelFiles[0] ||
      (hasMain(activeFile.content) ? activeFile : null) ||
      ordered.find((f) => f.name.toLowerCase() === 'program.cs' && hasMain(f.content)) ||
      ordered.find((f) => hasMain(f.content)) ||
      activeFile);

  const others = ordered.filter((f) => f.path !== entryFile.path);

  const usings = new Set<string>();
  const stripUsingsToLines = (raw: string, convertFileScopedNs: boolean): { lines: string[]; closeNsBrace: boolean } => {
    const outLines: string[] = [];
    let closeNsBrace = false;
    for (const line of raw.replace(/\r/g, '').split('\n')) {
      const trimmed = line.trim();
      if (/^(?:global\s+)?using\s+(?:static\s+)?[\w.]+\s*;/.test(trimmed)) {
        usings.add(trimmed.replace(/^global\s+/, ''));
        outLines.push('');
        continue;
      }
      if (convertFileScopedNs && !closeNsBrace && /^namespace\s+[\w.]+\s*;\s*$/.test(trimmed)) {
        outLines.push(line.replace(/;\s*$/, ' {'));
        closeNsBrace = true;
        continue;
      }
      outLines.push(line);
    }
    return { lines: outLines, closeNsBrace };
  };

  const entryParsed = stripUsingsToLines(entryFile.content, true);
  const otherEntries = others.map((f) => ({
    file: f,
    parsed: stripUsingsToLines(f.content, true)
  }));

  const combinedLines: string[] = [];
  const fileRanges: FileLineRange[] = [];

  if (usings.size > 0) {
    combinedLines.push(...Array.from(usings), '');
  }

  const entryStart = combinedLines.length + 1;
  combinedLines.push(...entryParsed.lines);
  fileRanges.push({
    file: entryFile,
    startLine: entryStart,
    endLine: combinedLines.length
  });
  if (entryParsed.closeNsBrace) {
    combinedLines.push('}');
  }

  for (const other of otherEntries) {
    combinedLines.push('', `// --- ${other.file.name} ---`);
    const startLine = combinedLines.length + 1;
    combinedLines.push(...other.parsed.lines);
    fileRanges.push({
      file: other.file,
      startLine,
      endLine: combinedLines.length
    });
    if (other.parsed.closeNsBrace) {
      combinedLines.push('}');
    }
  }

  return {
    source: combinedLines.join('\n'),
    entryFileName: entryFile.name,
    fileRanges,
    usedFilesCount: 1 + others.length
  };
}

function mapCombinedLineToFile(
  combinedLine: number,
  fileRanges: FileLineRange[],
  fallbackFile: WorkspaceFile
): { file: WorkspaceFile; line: number } {
  for (const r of fileRanges) {
    if (combinedLine >= r.startLine && combinedLine <= r.endLine) {
      return {
        file: r.file,
        line: Math.max(1, combinedLine - r.startLine + 1)
      };
    }
  }
  const activeRange = fileRanges.find((r) => r.file.path === fallbackFile.path);
  if (activeRange && combinedLine >= activeRange.startLine) {
    return {
      file: fallbackFile,
      line: Math.max(1, combinedLine - activeRange.startLine + 1)
    };
  }
  return { file: fallbackFile, line: Math.max(1, combinedLine) };
}

function buildJvmDotnetRuntimeHint(
  lang: 'java' | 'csharp',
  stderr: string,
  stdin: string
): string | null {
  if (!stderr.trim()) return null;
  const emptyStdin = !stdin.trim();

  if (lang === 'java') {
    if (/NoSuchElementException/i.test(stderr)) {
      return emptyStdin
        ? '💡 Gợi ý Java: Scanner đang chờ đọc dữ liệu nhưng tab Input đang trống. Hãy mở tab "Input" ở trên, nhập dữ liệu đầu vào rồi bấm "Chạy với Input".'
        : '💡 Gợi ý Java: Scanner đọc hết dữ liệu đầu vào (NoSuchElementException). Hãy bổ sung thêm dòng dữ liệu trong tab "Input" hoặc kiểm tra bằng sc.hasNext().';
    }
    if (/InputMismatchException/i.test(stderr)) {
      return '💡 Gợi ý Java: Dữ liệu trong tab Input không khớp kiểu hàm Scanner (VD nhập chữ/số thập phân khi gọi nextInt()). Hãy kiểm tra lại định dạng Input.';
    }
    if (/NumberFormatException/i.test(stderr)) {
      return '💡 Gợi ý Java: Lỗi chuyển chuỗi sang số (parseInt/parseDouble). Kiểm tra xem Input có bị trống hoặc dư khoảng trắng không (nên dùng .trim()).';
    }
    if (/NullPointerException/i.test(stderr)) {
      return emptyStdin
        ? '💡 Gợi ý Java: Biến bị null (NullPointerException) — nếu bạn dùng BufferedReader.readLine(), hãy nhập dữ liệu vào tab "Input" trước khi chạy.'
        : '💡 Gợi ý Java: Truy cập phương thức/thuộc tính trên đối tượng null (NullPointerException). Kiểm tra lại biến đã được khởi tạo bằng `new` chưa.';
    }
    if (/(?:Array|String)?IndexOutOfBoundsException/i.test(stderr)) {
      return '💡 Gợi ý Java: Chỉ số truy cập mảng / chuỗi / ArrayList vượt giới hạn [0 .. size - 1].';
    }
  } else {
    if (/CS8803/i.test(stderr)) {
      return '💡 Gợi ý C#: Các câu lệnh Top-level (viết trực tiếp ngoài class) phải nằm ở đầu tệp, trước mọi khai báo class/record/struct.';
    }
    if (/(?:ArgumentNullException|NullReferenceException)/i.test(stderr)) {
      return emptyStdin
        ? '💡 Gợi ý C#: Console.ReadLine() trả về null vì tab Input đang trống. Hãy mở tab "Input", nhập dữ liệu rồi bấm "Chạy với Input" (hoặc dùng Console.ReadLine() ?? "").'
        : '💡 Gợi ý C#: Truy cập biến bị null (NullReferenceException / ArgumentNullException). Kiểm tra dữ liệu tab "Input" đã đủ dòng cho Console.ReadLine() chưa.';
    }
    if (/FormatException/i.test(stderr)) {
      return emptyStdin
        ? '💡 Gợi ý C#: Không chuyển được chuỗi rỗng sang số (int.Parse/double.Parse) vì tab Input đang trống. Hãy nhập dữ liệu vào tab "Input" rồi chạy lại.'
        : '💡 Gợi ý C#: Dữ liệu đầu vào không đúng định dạng số (FormatException). Kiểm tra dòng trống hoặc dùng int.TryParse(...).';
    }
    if (/(?:IndexOutOfRangeException|ArgumentOutOfRangeException)/i.test(stderr)) {
      return '💡 Gợi ý C#: Chỉ số truy cập mảng / List vượt ngoài phạm vi [0 .. Length - 1].';
    }
  }
  return null;
}

/* ==================== DIAGNOSTIC PARSING (JAVAC & ROSLYN/CSC) ==================== */

function parseJvmDotnetDiagnostics(
  rawText: string,
  lang: 'java' | 'csharp',
  activeFile: WorkspaceFile,
  fileRanges: FileLineRange[]
): IdeDiagnostic[] {
  if (!rawText.trim()) return [];
  const diagnostics: IdeDiagnostic[] = [];
  const seen = new Set<string>();

  for (const rawLine of rawText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    if (lang === 'java') {
      // Example: /app/example.java:14: error: ';' expected
      const m = line.match(/(?:^|[/\\])([^/\\:\s]+\.java):(\d+):\s*(error|warning):\s*(.+)$/i);
      if (m) {
        const combinedLine = parseInt(m[2], 10);
        const mapped = mapCombinedLineToFile(combinedLine, fileRanges, activeFile);
        const severity: 'error' | 'warning' =
          m[3].toLowerCase() === 'warning' ? 'warning' : 'error';
        const message = m[4].trim();
        const key = `${mapped.file.uri}:${mapped.line}:${severity}:${message}`;
        if (!seen.has(key)) {
          seen.add(key);
          diagnostics.push({
            uri: mapped.file.uri,
            fileName: mapped.file.name,
            line: mapped.line,
            column: 1,
            message,
            severity,
            source: 'OpenJDK javac'
          });
        }
      }
    } else {
      // Example: /app/Program.cs(14,21): error CS1002: ; expected
      const m = line.match(
        /\((\d+),(\d+)\):\s*(error|warning)\s+([A-Z]+\d+):\s*(.+?)(?:\s+\[[^\]]+\])?$/i
      );
      if (m) {
        const combinedLine = parseInt(m[1], 10);
        const mapped = mapCombinedLineToFile(combinedLine, fileRanges, activeFile);
        const colNo = Math.max(1, parseInt(m[2], 10));
        const severity: 'error' | 'warning' =
          m[3].toLowerCase() === 'warning' ? 'warning' : 'error';
        const message = `${m[4]}: ${m[5].trim()}`;
        const key = `${mapped.file.uri}:${mapped.line}:${colNo}:${message}`;
        if (!seen.has(key)) {
          seen.add(key);
          diagnostics.push({
            uri: mapped.file.uri,
            fileName: mapped.file.name,
            line: mapped.line,
            column: colNo,
            message,
            severity,
            source: '.NET C#'
          });
        }
      }
    }
  }

  return diagnostics;
}

/* ==================== DYNAMIC COMPILER ID DISCOVERY (CACHED) ==================== */

const cachedGodboltCompiler: Partial<Record<'java' | 'csharp', string>> = {};
const cachedWandboxCompiler: Partial<Record<'java' | 'csharp', string>> = {};

async function resolveGodboltCompilerId(
  lang: 'java' | 'csharp',
  signal: AbortSignal
): Promise<string[]> {
  const defaults =
    lang === 'java'
      ? ['java2300', 'java2100', 'java2200', 'java1700']
      : ['dotnet80csharpcoreclr', 'dotnet90csharpcoreclr', 'dotnet70csharpcoreclr'];

  if (cachedGodboltCompiler[lang]) {
    return [cachedGodboltCompiler[lang]!, ...defaults.filter((d) => d !== cachedGodboltCompiler[lang])];
  }

  try {
    const res = await fetch(`https://godbolt.org/api/compilers/${lang}`, {
      signal,
      headers: { Accept: 'application/json' }
    });
    if (res.ok) {
      const list = (await res.json()) as Array<{ id?: string; name?: string }>;
      if (Array.isArray(list) && list.length > 0) {
        let picked: string | undefined;
        if (lang === 'java') {
          const jdks = list
            .filter((c) => typeof c.id === 'string' && /^java\d{4}$/.test(c.id))
            .sort((a, b) => (b.id || '').localeCompare(a.id || ''));
          picked = jdks[0]?.id || list.find((c) => c.id && /java|jdk/i.test(c.id))?.id;
        } else {
          const coreclrs = list
            .filter(
              (c) =>
                typeof c.id === 'string' &&
                /^dotnet\d+csharpcoreclr$/i.test(c.id)
            )
            .sort((a, b) => (b.id || '').localeCompare(a.id || ''));
          picked =
            coreclrs[0]?.id ||
            list.find((c) => c.id && /dotnet.*csharp.*coreclr/i.test(c.id))?.id;
        }
        if (picked) {
          cachedGodboltCompiler[lang] = picked;
          return [picked, ...defaults.filter((d) => d !== picked)];
        }
      }
    }
  } catch {
    // Fall back to curated known IDs
  }
  return defaults;
}

async function resolveWandboxCompilerId(
  lang: 'java' | 'csharp',
  signal: AbortSignal
): Promise<string> {
  if (cachedWandboxCompiler[lang]) return cachedWandboxCompiler[lang]!;
  const fallback = lang === 'java' ? 'openjdk-jdk-22+36' : 'dotnetcore-8.0.402';

  try {
    const res = await fetch(WANDBOX_LIST_URL, { signal });
    if (res.ok) {
      const list = (await res.json()) as Array<{ name?: string; language?: string }>;
      if (Array.isArray(list)) {
        const matches = list.filter((item) => {
          const name = (item.name || '').toLowerCase();
          if (lang === 'java') return name.startsWith('openjdk');
          return name.startsWith('dotnetcore') || name.startsWith('mono-');
        });
        const preferred =
          lang === 'csharp'
            ? matches.find((m) => (m.name || '').startsWith('dotnetcore')) || matches[0]
            : matches.find((m) => !(m.name || '').includes('head')) || matches[0];
        if (preferred?.name) {
          cachedWandboxCompiler[lang] = preferred.name;
          return preferred.name;
        }
      }
    }
  } catch {
    // Use fallback
  }
  return fallback;
}

/* ==================== MAIN EXECUTION ENTRYPOINT ==================== */

async function runViaGodbolt(
  lang: 'java' | 'csharp',
  prepared: PreparedSource,
  activeFile: WorkspaceFile,
  stdin: string,
  timeoutMs: number | undefined,
  signal: AbortSignal,
  callbacks: JvmDotnetCallbacks
): Promise<JvmDotnetRunResult> {
  const startTime = performance.now();
  const candidates = await resolveGodboltCompilerId(lang, signal);
  let lastError: Error | null = null;

  for (const compilerId of candidates.slice(0, 3)) {
    const response = await fetch(`https://godbolt.org/api/compiler/${compilerId}/compile`, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        source: prepared.source,
        options: {
          userArguments: '',
          compilerOptions: { executorRequest: true },
          filters: { execute: true },
          executeParameters: { args: [], stdin }
        }
      })
    });

    if (response.status === 404) {
      lastError = new Error(`Godbolt compiler ${compilerId} unavailable (404)`);
      continue;
    }

    if (!response.ok) {
      throw new Error(`Godbolt API lỗi HTTP ${response.status}`);
    }

    cachedGodboltCompiler[lang] = compilerId;
    const data = await response.json();
    const elapsedMs = Math.round(performance.now() - startTime);
    const execMs = typeof data.execTime === 'number' ? Math.round(data.execTime) : elapsedMs;

    const extractLines = (arr?: Array<{ text?: string }>) =>
      Array.isArray(arr) ? stripAnsi(arr.map((item) => item.text ?? '').join('\n')) : '';

    const buildCode: number = data.buildResult?.code ?? 0;
    const buildStderr = extractLines(data.buildResult?.stderr).trim();
    const buildStdout = extractLines(data.buildResult?.stdout).trim();
    const stdout = extractLines(data.stdout);
    const stderr = extractLines(data.stderr).trim();
    const rawExitCode: number = typeof data.code === 'number' ? data.code : buildCode;

    if (buildCode !== 0) {
      const errOut = buildStderr || buildStdout || stderr || 'Lỗi biên dịch';
      callbacks.onChunk('stderr', `${errOut}\n`);
      const buildHint = buildJvmDotnetRuntimeHint(lang, errOut, stdin);
      if (buildHint) callbacks.onChunk('status', `\n${buildHint}\n`);
      return {
        exitCode: buildCode,
        elapsedMs,
        execMs: 0,
        compileError: true,
        rawStderr: errOut,
        diagnostics: parseJvmDotnetDiagnostics(errOut, lang, activeFile, prepared.fileRanges),
        engineLabel: `Godbolt ${compilerId}`
      };
    }

    const serverTimedOut =
      data.didExecute === false &&
      /killed|time\s*limit|timed\s*out|exceeded/i.test(`${stderr}\n${stdout}`);
    const judgeTimedOut = Boolean(timeoutMs && timeoutMs > 0 && (serverTimedOut || execMs > timeoutMs));
    const exitCode = judgeTimedOut ? 124 : rawExitCode;

    if (stdout) {
      callbacks.onChunk('stdout', stdout.endsWith('\n') ? stdout : `${stdout}\n`);
    }
    const allErr = [
      stderr,
      judgeTimedOut ? `[TLE — Thời gian thực thi (${execMs}ms) vượt giới hạn ${timeoutMs}ms]` : ''
    ]
      .filter(Boolean)
      .join('\n');
    if (allErr) {
      callbacks.onChunk('stderr', `${allErr}\n`);
      const runtimeHint = buildJvmDotnetRuntimeHint(lang, allErr, stdin);
      if (runtimeHint) callbacks.onChunk('status', `\n${runtimeHint}\n`);
    }

    return {
      exitCode,
      elapsedMs,
      execMs,
      compileError: false,
      timedOut: judgeTimedOut,
      rawStderr: [buildStderr, stderr].filter(Boolean).join('\n'),
      diagnostics: parseJvmDotnetDiagnostics(
        buildStderr,
        lang,
        activeFile,
        prepared.fileRanges
      ),
      engineLabel: `Godbolt ${compilerId}`
    };
  }

  throw lastError || new Error(`Không tìm thấy trình biên dịch ${lang.toUpperCase()} trên Godbolt`);
}

async function runViaWandbox(
  lang: 'java' | 'csharp',
  prepared: PreparedSource,
  activeFile: WorkspaceFile,
  stdin: string,
  timeoutMs: number | undefined,
  signal: AbortSignal,
  callbacks: JvmDotnetCallbacks
): Promise<JvmDotnetRunResult> {
  const startTime = performance.now();
  const compiler = await resolveWandboxCompilerId(lang, signal);

  const response = await fetch(WANDBOX_COMPILE_URL, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      compiler,
      code: prepared.source,
      stdin
    })
  });

  if (!response.ok) {
    throw new Error(`Wandbox API lỗi HTTP ${response.status}`);
  }

  const data = await response.json();
  const elapsedMs = Math.round(performance.now() - startTime);
  const compileError = stripAnsi(data.compiler_error || data.compiler_message || '').trim();
  const stdout = stripAnsi(data.program_output || '');
  const stderr = stripAnsi(data.program_error || '').trim();
  const rawExit =
    data.status !== undefined && !Number.isNaN(parseInt(String(data.status), 10))
      ? parseInt(String(data.status), 10)
      : 1;

  if (compileError && rawExit !== 0 && !stdout && !stderr) {
    callbacks.onChunk('stderr', `${compileError}\n`);
    const buildHint = buildJvmDotnetRuntimeHint(lang, compileError, stdin);
    if (buildHint) callbacks.onChunk('status', `\n${buildHint}\n`);
    return {
      exitCode: rawExit,
      elapsedMs,
      execMs: 0,
      compileError: true,
      rawStderr: compileError,
      diagnostics: parseJvmDotnetDiagnostics(
        compileError,
        lang,
        activeFile,
        prepared.fileRanges
      ),
      engineLabel: `Wandbox ${compiler}`
    };
  }

  const serverTimedOut =
    String(data.signal || '').toUpperCase().includes('KILL') ||
    /time\s*limit|timed\s*out/i.test(stderr);
  const judgeTimedOut = Boolean(timeoutMs && timeoutMs > 0 && serverTimedOut);
  const exitCode = judgeTimedOut ? 124 : rawExit;

  if (stdout) {
    callbacks.onChunk('stdout', stdout.endsWith('\n') ? stdout : `${stdout}\n`);
  }
  const allErr = [
    stderr,
    judgeTimedOut ? `[TLE — Quá thời gian giới hạn ${timeoutMs}ms]` : ''
  ]
    .filter(Boolean)
    .join('\n');
  if (allErr) {
    callbacks.onChunk('stderr', `${allErr}\n`);
    const runtimeHint = buildJvmDotnetRuntimeHint(lang, allErr, stdin);
    if (runtimeHint) callbacks.onChunk('status', `\n${runtimeHint}\n`);
  }

  return {
    exitCode,
    elapsedMs,
    execMs: elapsedMs,
    compileError: false,
    timedOut: judgeTimedOut,
    rawStderr: [compileError, stderr].filter(Boolean).join('\n'),
    diagnostics: parseJvmDotnetDiagnostics(
      compileError,
      lang,
      activeFile,
      prepared.fileRanges
    ),
    engineLabel: `Wandbox ${compiler}`
  };
}

export async function runJavaOrCsharpWithCloud(
  activeFile: WorkspaceFile,
  latestFiles: WorkspaceFile[],
  stdin: string,
  timeoutMs: number | undefined,
  signal: AbortSignal,
  callbacks: JvmDotnetCallbacks
): Promise<JvmDotnetRunResult> {
  const lang: 'java' | 'csharp' = activeFile.language === 'csharp' ? 'csharp' : 'java';
  const prepared =
    lang === 'java'
      ? prepareJavaProject(activeFile, latestFiles)
      : prepareCsharpProject(activeFile, latestFiles);

  try {
    return await runViaGodbolt(lang, prepared, activeFile, stdin, timeoutMs, signal, callbacks);
  } catch (err: any) {
    if (err?.name === 'AbortError') throw err;
    return await runViaWandbox(lang, prepared, activeFile, stdin, timeoutMs, signal, callbacks);
  }
}
