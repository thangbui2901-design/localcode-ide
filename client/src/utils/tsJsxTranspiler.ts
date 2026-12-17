import type { WorkspaceFile } from '../types/ide';

/**
 * Lazy-loaded TypeScript & React JSX/TSX transpiler backed by `sucrase` (~35 KB gzipped, 100% offline).
 * Startup bundle pays 0 KB — `sucrase` chunk is fetched only when a workspace actually uses `.ts`, `.tsx`, or `.jsx`.
 */

type SucraseTransformFn = (
  code: string,
  options: {
    transforms: Array<'typescript' | 'jsx'>;
    jsxRuntime?: 'classic' | 'automatic';
    production?: boolean;
    filePath?: string;
  }
) => { code: string };

let cachedTransform: SucraseTransformFn | null = null;
let loadPromise: Promise<SucraseTransformFn> | null = null;
let activeTsWorker: Worker | null = null;

export function terminateTsConsoleWorker(): void {
  if (activeTsWorker) {
    try {
      activeTsWorker.terminate();
    } catch {
      // ignore
    }
    activeTsWorker = null;
  }
}

export function needsTsOrJsxTranspile(fileName: string): boolean {
  return /\.(?:tsx?|jsx)$/i.test(fileName.trim());
}

export function isTsJsxTranspilerReady(): boolean {
  return cachedTransform !== null;
}

export async function ensureTsJsxTranspilerLoaded(): Promise<boolean> {
  if (cachedTransform) return true;
  if (!loadPromise) {
    loadPromise = import('sucrase').then((mod) => {
      const fn = (mod.transform || (mod as any).default?.transform) as SucraseTransformFn;
      cachedTransform = fn;
      return fn;
    });
  }
  try {
    await loadPromise;
    return true;
  } catch {
    loadPromise = null;
    return false;
  }
}

export function transpileTsOrJsxSync(
  code: string,
  fileName: string
): { code: string; error?: string } {
  const lower = fileName.trim().toLowerCase();
  const isTs = lower.endsWith('.ts') || lower.endsWith('.tsx');
  const isJsx = lower.endsWith('.jsx') || lower.endsWith('.tsx');
  if (!isTs && !isJsx) return { code };

  if (!cachedTransform) {
    return { code };
  }

  const transforms: Array<'typescript' | 'jsx'> = [];
  if (isTs) transforms.push('typescript');
  if (isJsx) transforms.push('jsx');

  try {
    const out = cachedTransform(code, {
      transforms,
      jsxRuntime: 'automatic',
      production: true,
      filePath: fileName
    });
    return { code: out.code };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      code: `window.__lcReportPreviewError && window.__lcReportPreviewError(${JSON.stringify(fileName)}, ${JSON.stringify(msg)});\nconsole.error(${JSON.stringify(`[TS/JSX Compile Error in ${fileName}] ${msg}`)});`,
      error: msg
    };
  }
}

function resolveRelPath(rawUrl: string, baseDir: string): string {
  const clean = rawUrl.split('?')[0].split('#')[0].trim();
  const combined = clean.startsWith('/') ? clean.slice(1) : baseDir ? `${baseDir}/${clean}` : clean;
  const stack: string[] = [];
  for (const seg of combined.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') stack.pop();
    else stack.push(seg);
  }
  return stack.join('/');
}

/**
 * Run a standalone `.ts` file (with optional sibling `.ts`/`.js`/`.json` imports) offline in an isolated Module Worker
 * and stream `console.log`/`warn`/`error`/`table` directly to the IDE Console.
 */
export async function runStandaloneTypeScriptInConsole(
  activeFile: WorkspaceFile,
  latestFiles: WorkspaceFile[],
  callbacks: { onChunk: (type: 'stdout' | 'stderr' | 'status', text: string) => void },
  timeoutMs = 8000
): Promise<{ exitCode: number; elapsedMs: number; execMs: number; compileError?: boolean; timedOut?: boolean; rawStderr?: string }> {
  const startAll = performance.now();
  const ready = await ensureTsJsxTranspilerLoaded();
  if (!ready) {
    const msg = 'Không thể khởi tạo trình biên dịch TypeScript (Sucrase).';
    callbacks.onChunk('stderr', `${msg}\n`);
    return { exitCode: 1, elapsedMs: Math.round(performance.now() - startAll), execMs: 0, compileError: true, rawStderr: msg };
  }

  const fileMap = new Map<string, WorkspaceFile>();
  for (const f of latestFiles) fileMap.set(f.path, f);
  fileMap.set(activeFile.path, activeFile);

  const dataUrlCache = new Map<string, string>();
  const visiting = new Set<string>();
  let compileErrorMsg: string | null = null;

  const lookupSibling = (spec: string, baseDir: string): WorkspaceFile | undefined => {
    const base = resolveRelPath(spec, baseDir);
    for (const ext of ['', '.ts', '.tsx', '.js', '.mjs', '.json', '/index.ts', '/index.js']) {
      const hit = fileMap.get(`${base}${ext}`);
      if (hit) return hit;
    }
    return undefined;
  };

  const buildModuleUrl = (file: WorkspaceFile): string => {
    const cached = dataUrlCache.get(file.path);
    if (cached) return cached;
    if (visiting.has(file.path)) return '';
    visiting.add(file.path);

    const slash = file.path.lastIndexOf('/');
    const dir = slash >= 0 ? file.path.slice(0, slash) : '';

    let code = file.content;
    if (needsTsOrJsxTranspile(file.name)) {
      const res = transpileTsOrJsxSync(file.content, file.name);
      if (res.error) {
        compileErrorMsg = `[TypeScript Error in ${file.name}] ${res.error}`;
        visiting.delete(file.path);
        return '';
      }
      code = res.code;
    }

    const resolveSpec = (spec: string): string | null => {
      if (!spec || /^(https?:|data:|blob:)/i.test(spec)) return null;
      if (!spec.startsWith('.') && !spec.startsWith('/')) {
        return `https://esm.sh/${spec}`;
      }
      const matched = lookupSibling(spec, dir);
      if (!matched) return null;
      if (matched.language === 'json') {
        return `data:text/javascript;charset=utf-8,${encodeURIComponent(`export default ${matched.content};\n`)}`;
      }
      return buildModuleUrl(matched);
    };

    let transformed = code.replace(
      /(\b(?:import|export)\b[^;'"]*?\bfrom\s*)(['"])([^'"]+)\2/g,
      (full, prefix, quote, spec) => {
        const mapped = resolveSpec(spec);
        return mapped ? `${prefix}${quote}${mapped}${quote}` : full;
      }
    );
    transformed = transformed.replace(
      /(\bimport\s*)(['"])([^'"]+)\2/g,
      (full, prefix, quote, spec) => {
        const mapped = resolveSpec(spec);
        return mapped ? `${prefix}${quote}${mapped}${quote}` : full;
      }
    );

    const url = `data:text/javascript;charset=utf-8,${encodeURIComponent(transformed)}`;
    dataUrlCache.set(file.path, url);
    visiting.delete(file.path);
    return url;
  };

  const entryUrl = buildModuleUrl(activeFile);
  if (compileErrorMsg) {
    callbacks.onChunk('stderr', `${compileErrorMsg}\n`);
    return {
      exitCode: 1,
      elapsedMs: Math.round(performance.now() - startAll),
      execMs: 0,
      compileError: true,
      rawStderr: compileErrorMsg
    };
  }

  terminateTsConsoleWorker();
  const execStart = performance.now();

  const workerBootstrap = `
const fmt = (val) => {
  if (typeof val === 'string') return val;
  if (val instanceof Error) return val.stack || val.message || String(val);
  if (typeof val === 'object' && val !== null) {
    try { return JSON.stringify(val, null, 2); } catch { return String(val); }
  }
  return String(val);
};
const emit = (stream, args) => {
  const text = Array.from(args).map(fmt).join(' ') + '\\n';
  self.postMessage({ type: 'chunk', stream, text });
};
console.log = (...a) => emit('stdout', a);
console.info = (...a) => emit('stdout', a);
console.warn = (...a) => emit('stderr', ['[Warn]', ...a]);
console.error = (...a) => emit('stderr', a);
console.table = (data) => {
  if (Array.isArray(data) && data.length > 0 && typeof data[0] === 'object' && data[0] !== null) {
    const cols = Array.from(new Set(data.flatMap((r) => Object.keys(r || {}))));
    const lines = [cols.join(' | '), cols.map(() => '---').join(' | ')];
    for (const r of data) lines.push(cols.map((c) => String(r?.[c] ?? '')).join(' | '));
    self.postMessage({ type: 'chunk', stream: 'stdout', text: lines.join('\\n') + '\\n' });
  } else {
    emit('stdout', [data]);
  }
};

let pendingTimers = 0;
let mainDone = false;
let finished = false;
let exitCode = 0;

const maybeFinish = () => {
  if (!finished && mainDone && pendingTimers <= 0) {
    finished = true;
    self.postMessage({ type: 'done', exitCode });
  }
};

const origSetTimeout = self.setTimeout.bind(self);
const origClearTimeout = self.clearTimeout.bind(self);
const trackedTimers = new Set();
self.setTimeout = (fn, delay = 0, ...args) => {
  pendingTimers += 1;
  const id = origSetTimeout(() => {
    if (trackedTimers.delete(id)) pendingTimers = Math.max(0, pendingTimers - 1);
    try {
      if (typeof fn === 'function') fn(...args);
    } catch (err) {
      exitCode = 1;
      emit('stderr', [err]);
    } finally {
      maybeFinish();
    }
  }, delay);
  trackedTimers.add(id);
  return id;
};
self.clearTimeout = (id) => {
  if (trackedTimers.delete(id)) pendingTimers = Math.max(0, pendingTimers - 1);
  origClearTimeout(id);
  maybeFinish();
};

self.addEventListener('error', (e) => {
  exitCode = 1;
  emit('stderr', ['[Runtime Error]', e.message || String(e)]);
});
self.addEventListener('unhandledrejection', (e) => {
  exitCode = 1;
  emit('stderr', ['[Promise Error]', e.reason]);
});

(async () => {
  try {
    await import(${JSON.stringify(entryUrl)});
    await Promise.resolve();
  } catch (err) {
    exitCode = 1;
    emit('stderr', [err]);
  } finally {
    mainDone = true;
    origSetTimeout(maybeFinish, 0);
  }
})();
`;

  return new Promise((resolve) => {
    const blob = new Blob([workerBootstrap], { type: 'text/javascript;charset=utf-8' });
    const workerUrl = URL.createObjectURL(blob);
    let worker: Worker;
    try {
      worker = new Worker(workerUrl, { type: 'module' });
    } catch (err) {
      URL.revokeObjectURL(workerUrl);
      const msg = err instanceof Error ? err.message : String(err);
      callbacks.onChunk('stderr', `[TS Worker Error] ${msg}\n`);
      resolve({ exitCode: 1, elapsedMs: Math.round(performance.now() - startAll), execMs: 0, rawStderr: msg });
      return;
    }

    activeTsWorker = worker;
    let stderrBuf = '';
    let settled = false;

    const cleanup = () => {
      window.clearTimeout(timer);
      URL.revokeObjectURL(workerUrl);
      if (activeTsWorker === worker) activeTsWorker = null;
      try {
        worker.terminate();
      } catch {
        // ignore
      }
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      const tleMsg = `[TLE — Thời gian thực thi TypeScript vượt giới hạn ${timeoutMs}ms]`;
      callbacks.onChunk('stderr', `${tleMsg}\n`);
      resolve({
        exitCode: 124,
        elapsedMs: Math.round(performance.now() - startAll),
        execMs: Math.round(performance.now() - execStart),
        timedOut: true,
        rawStderr: `${stderrBuf}\n${tleMsg}`.trim()
      });
    }, Math.max(1500, timeoutMs));

    worker.onmessage = (e: MessageEvent) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === 'chunk') {
        const stream = msg.stream === 'stderr' ? 'stderr' : 'stdout';
        if (stream === 'stderr') stderrBuf += String(msg.text || '');
        callbacks.onChunk(stream, String(msg.text || ''));
      } else if (msg.type === 'done' && !settled) {
        settled = true;
        const execMs = Math.max(1, Math.round(performance.now() - execStart));
        cleanup();
        resolve({
          exitCode: Number(msg.exitCode) || 0,
          elapsedMs: Math.round(performance.now() - startAll),
          execMs,
          rawStderr: stderrBuf.trim() || undefined
        });
      }
    };

    worker.onerror = (e) => {
      if (settled) return;
      settled = true;
      const errMsg = e.message || 'Lỗi thực thi TypeScript Worker';
      stderrBuf += `${errMsg}\n`;
      callbacks.onChunk('stderr', `${errMsg}\n`);
      cleanup();
      resolve({
        exitCode: 1,
        elapsedMs: Math.round(performance.now() - startAll),
        execMs: Math.max(1, Math.round(performance.now() - execStart)),
        rawStderr: stderrBuf.trim()
      });
    };
  });
}
