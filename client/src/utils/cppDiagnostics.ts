import { IdeDiagnostic, WorkspaceFile } from '../types/ide';

const GCC_CLANG_LINE_COL_RE =
  /^(?:[A-Za-z]:)?(?:[^:\r\n]*\/)?([^:/\\\r\n]+):(\d+):(\d+):\s*(fatal error|error|warning):\s*(.+)$/;
const GCC_CLANG_LINE_ONLY_RE =
  /^(?:[A-Za-z]:)?(?:[^:\r\n]*\/)?([^:/\\\r\n]+):(\d+):\s*(fatal error|error|warning):\s*(.+)$/;

// Also capture AddressSanitizer / UBSan file:line:col runtime reports!
const UBSAN_LINE_RE =
  /^(?:[^:\r\n]*\/)?([^:/\\\r\n]+):(\d+):(\d+):\s*runtime error:\s*(.+)$/;

function isSystemHeaderPath(line: string): boolean {
  const trimmed = line.trim();
  return (
    trimmed.startsWith('/usr/') ||
    trimmed.startsWith('/opt/') ||
    trimmed.startsWith('/lib/') ||
    trimmed.startsWith('/include/') ||
    trimmed.includes('/bits/') ||
    trimmed.includes('bits/stdc++.h')
  );
}

/**
 * Parse GCC / Clang / UBSan stderr lines into Monaco-ready IdeDiagnostic objects.
 * Maps `<source>`, `prog.cc`, `prog.c`, or matching workspace file names cleanly.
 */
export function parseCppCompilerDiagnostics(
  stderrText: string,
  activeFile: WorkspaceFile,
  allFiles: WorkspaceFile[],
  sourceLabel = 'C/C++ Compiler'
): IdeDiagnostic[] {
  if (!stderrText || !activeFile) return [];

  const activeDir = activeFile.path.includes('/')
    ? activeFile.path.slice(0, activeFile.path.lastIndexOf('/'))
    : '';

  const resolveFile = (rawName: string): WorkspaceFile => {
    const clean = rawName.trim().replace(/^["']|["']$/g, '');
    if (
      !clean ||
      clean === '<source>' ||
      clean === 'prog.cc' ||
      clean === 'prog.c' ||
      clean === 'example.cpp' ||
      clean === 'example.c' ||
      clean.toLowerCase() === activeFile.name.toLowerCase()
    ) {
      return activeFile;
    }
    const sameDir = allFiles.find((f) => {
      const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : '';
      return dir === activeDir && f.name.toLowerCase() === clean.toLowerCase();
    });
    if (sameDir) return sameDir;
    const anyMatch = allFiles.find((f) => f.name.toLowerCase() === clean.toLowerCase());
    return anyMatch || activeFile;
  };

  const results: IdeDiagnostic[] = [];
  const seen = new Set<string>();
  const lines = stderrText.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || isSystemHeaderPath(line)) continue;

    let fileName = '';
    let lineNum = 1;
    let colNum = 1;
    let severity: 'error' | 'warning' = 'error';
    let message = '';
    let source = sourceLabel;

    const ubsanMatch = UBSAN_LINE_RE.exec(line);
    if (ubsanMatch) {
      fileName = ubsanMatch[1];
      lineNum = Math.max(1, parseInt(ubsanMatch[2], 10) || 1);
      colNum = Math.max(1, parseInt(ubsanMatch[3], 10) || 1);
      severity = 'error';
      message = `[UBSan] ${ubsanMatch[4].trim()}`;
      source = 'UBSan';
    } else {
      const mCol = GCC_CLANG_LINE_COL_RE.exec(line);
      if (mCol) {
        fileName = mCol[1];
        lineNum = Math.max(1, parseInt(mCol[2], 10) || 1);
        colNum = Math.max(1, parseInt(mCol[3], 10) || 1);
        severity = mCol[4] === 'warning' ? 'warning' : 'error';
        message = mCol[5].trim();
      } else {
        const mLine = GCC_CLANG_LINE_ONLY_RE.exec(line);
        if (!mLine) continue;
        fileName = mLine[1];
        lineNum = Math.max(1, parseInt(mLine[2], 10) || 1);
        colNum = 1;
        severity = mLine[3] === 'warning' ? 'warning' : 'error';
        message = mLine[4].trim();
      }
    }

    const target = resolveFile(fileName);
    const dedupKey = `${target.uri}:${lineNum}:${colNum}:${severity}:${message}`;
    if (seen.has(dedupKey)) continue;
    seen.add(dedupKey);

    results.push({
      uri: target.uri,
      fileName: target.name,
      line: lineNum,
      column: colNum,
      endLineNumber: lineNum,
      endColumn: colNum + 6,
      message,
      severity,
      source
    });

    if (results.length >= 40) break;
  }

  return results;
}

/**
 * Translate cryptic Linux signals, Sanitizer reports, and WASM Runtime Traps into
 * clear DSA-friendly diagnostic hints.
 */
export function explainRuntimeSignal(
  exitCode: number,
  stderr: string,
  engine: 'cloud' | 'wasm' | 'python',
  lang: 'vi' | 'en' = 'vi'
): string | null {
  const isEn = lang === 'en';
  const low = (stderr || '').toLowerCase();

  // 1. AddressSanitizer / UndefinedBehaviorSanitizer hints
  if (low.includes('addresssanitizer')) {
    if (low.includes('stack-overflow')) {
      return isEn
        ? '[ASan Hint] Stack Overflow — Recursion went too deep or a huge array was declared on stack (move large arrays to global/vector).'
        : '[Gợi ý ASan] Tràn Stack (Stack Overflow) — Đệ quy quá sâu hoặc khai báo mảng quá lớn bên trong hàm (hãy chuyển mảng lớn ra biến toàn cục hoặc dùng std::vector).';
    }
    if (low.includes('buffer-overflow') || low.includes('heap-buffer-overflow') || low.includes('stack-buffer-overflow')) {
      return isEn
        ? '[ASan Hint] Out-of-Bounds Array Access — Check loop boundaries (0..n-1 vs 1..n) and array/vector sizes!'
        : '[Gợi ý ASan] Truy cập vượt biên mảng (Out-of-Bounds) — Kiểm tra lại chỉ số vòng lặp (0..n-1 hay 1..n) và kích thước mảng/vector!';
    }
    if (low.includes('use-after-free')) {
      return isEn
        ? '[ASan Hint] Use-After-Free — Accessing memory/pointer that was already freed or invalidated.'
        : '[Gợi ý ASan] Truy cập vùng nhớ đã giải phóng (Use-After-Free) — Kiểm tra con trỏ hoặc reference sau khi vector bị resize.';
    }
    return isEn
      ? '[ASan Hint] Memory error detected by AddressSanitizer — inspect the exact line number above.'
      : '[Gợi ý ASan] AddressSanitizer phát hiện lỗi bộ nhớ — xem chính xác số dòng báo lỗi ở trên.';
  }

  if (low.includes('runtime error:')) {
    if (low.includes('signed integer overflow')) {
      return isEn
        ? '[UBSan Hint] Signed Integer Overflow — Result exceeded 32-bit int (~2.1e9). Switch variables/expressions to `long long` (1LL * a * b)!'
        : '[Gợi ý UBSan] Tràn số nguyên 32-bit (Integer Overflow > 2.1×10^9) — Hãy đổi sang `long long` hoặc ép kiểu `1LL * a * b`!';
    }
    if (low.includes('index') && low.includes('out of bounds')) {
      return isEn
        ? '[UBSan Hint] Array index out of bounds — Check your index bounds right at the reported line!'
        : '[Gợi ý UBSan] Chỉ số mảng vượt ngoài giới hạn — Kiểm tra ngay chỉ số mảng tại dòng vừa báo!';
    }
    if (low.includes('division by zero')) {
      return isEn
        ? '[UBSan Hint] Division / Modulo by zero — Guard denominator != 0 before `/` or `%`.'
        : '[Gợi ý UBSan] Chia hoặc lấy dư cho 0 — Kiểm tra mẫu số != 0 trước khi dùng `/` hoặc `%`.';
    }
  }

  // 2. WASM runtime traps (Clang WASM)
  if (engine === 'wasm') {
    if (low.includes('call stack size exceeded') || low.includes('maximum call stack')) {
      return isEn
        ? '[WASM Hint] Stack Overflow — Recursion depth exceeded 8MB stack limit. Check base case or switch to iterative DFS/stack.'
        : '[Gợi ý Runtime] Tràn Stack (Stack Overflow) — Đệ quy quá sâu (vượt 8MB stack). Kiểm tra điều kiện dừng hoặc đổi sang vòng lặp / stack tường minh.';
    }
    if (low.includes('memory access out of bounds')) {
      return isEn
        ? '[WASM Hint] SIGSEGV (Memory Out-of-Bounds) — Accessed invalid pointer or array index beyond allocated memory.'
        : '[Gợi ý Runtime] SIGSEGV (Truy cập ngoài vùng nhớ) — Thường do truy cập mảng quá kích thước, chỉ số âm hoặc con trỏ null.';
    }
    if (low.includes('integer divide by zero') || low.includes('remainder by zero')) {
      return isEn
        ? '[WASM Hint] SIGFPE (Divide by Zero) — Attempted `/` or `%` with 0.'
        : '[Gợi ý Runtime] SIGFPE (Chia cho 0) — Chương trình thực hiện phép chia `/` hoặc lấy dư `%` cho 0.';
    }
    if (exitCode !== 0 && low.includes('unreachable')) {
      return isEn
        ? '[WASM Hint] SIGABRT / Trap — Often caused by failed `assert()`, out-of-range `vector::at()`, or missing return in a non-void function.'
        : '[Gợi ý Runtime] SIGABRT / Chương trình dừng đột ngột — Thường do `assert()` sai, `vector::at()` vượt biên, hoặc hàm có kiểu trả về nhưng thiếu lệnh `return`.';
    }
  }

  // 3. Standard POSIX / Linux signal exit codes (128 + signal)
  if (exitCode === 139) {
    return isEn
      ? '[Runtime Hint] Exit 139 (SIGSEGV) — Segmentation Fault: out-of-bounds array access, null pointer dereference, or stack overflow.'
      : '[Gợi ý Runtime] Mã 139 (SIGSEGV — Lỗi vùng nhớ): Thường do truy cập mảng vượt biên, con trỏ null, hoặc đệ quy tràn stack.';
  }
  if (exitCode === 136) {
    return isEn
      ? '[Runtime Hint] Exit 136 (SIGFPE) — Arithmetic error: division or modulo by zero.'
      : '[Gợi ý Runtime] Mã 136 (SIGFPE — Lỗi số học): Chia cho 0 hoặc phép lấy dư `% 0`.';
  }
  if (exitCode === 134) {
    return isEn
      ? '[Runtime Hint] Exit 134 (SIGABRT) — Program aborted: failed `assert()`, unhandled exception (e.g. `out_of_range` / `bad_alloc`).'
      : '[Gợi ý Runtime] Mã 134 (SIGABRT — Dừng bất thường): `assert()` sai, `vector::at()` / `stoi()` ném ngoại lệ, hoặc hết bộ nhớ (`bad_alloc`).';
  }
  if (exitCode === 137 && !low.includes('sigkill') && !low.includes('dừng bởi người dùng')) {
    return isEn
      ? '[Runtime Hint] Exit 137 (SIGKILL / MLE) — Process killed for exceeding memory or time ceiling.'
      : '[Gợi ý Runtime] Mã 137 (MLE / Vượt giới hạn): Chương trình dùng quá nhiều RAM (mảng quá lớn) hoặc vượt trần thời gian máy chủ.';
  }
  if (exitCode === 124) {
    return isEn
      ? '[Runtime Hint] TLE (Time Limit Exceeded) — Check for infinite loops or optimize time complexity (Big-O).'
      : '[Gợi ý Runtime] TLE (Quá thời gian) — Kiểm tra vòng lặp vô hạn hoặc tối ưu độ phức tạp thuật toán (Big-O).';
  }

  return null;
}

/**
 * Safely parse custom GCC/Clang flags from settings (only `-...` tokens without shell injection).
 */
export function sanitizeCustomCompilerFlags(raw?: string): string[] {
  if (!raw || !raw.trim()) return [];
  const tokens = raw.trim().split(/\s+/);
  const safe: string[] = [];
  for (const tok of tokens) {
    if (!tok.startsWith('-')) continue;
    if (/[;&|`$<>\\'"\r\n]/.test(tok)) continue;
    if (tok.length > 48) continue;
    safe.push(tok);
    if (safe.length >= 12) break;
  }
  return safe;
}
