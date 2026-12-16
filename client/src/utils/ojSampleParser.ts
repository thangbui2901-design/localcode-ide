export interface ParsedOjSample {
  input: string;
  expectedOutput: string;
  name?: string;
}

export interface OutputDiffRow {
  lineNo: number;
  expected: string | null;
  actual: string | null;
  status: 'same' | 'diff' | 'missing' | 'extra';
}

function cleanBlockLines(lines: string[]): string {
  const cleaned = [...lines];
  // Strip common OJ "Copy" / "Sao chép" UI button lines left from copy-paste
  while (
    cleaned.length > 0 &&
    /^(?:copy|sao chép|copied|đã chép|standard input|standard output|stdin|stdout)$/i.test(
      cleaned[0].trim()
    )
  ) {
    cleaned.shift();
  }
  while (cleaned.length > 0 && cleaned[0].trim() === '') cleaned.shift();
  while (cleaned.length > 0 && cleaned[cleaned.length - 1].trim() === '') cleaned.pop();
  return cleaned.map((l) => l.replace(/\r$/, '')).join('\n');
}

/**
 * Tách tự động nhiều cặp Input / Output từ văn bản dán vào:
 * - Markdown fenced code blocks (`Input:\n```\n...\n```\nOutput:\n```\n...\n``` `)
 * - Copy-paste trực tiếp từ Codeforces, VNOJ, CSES, AtCoder, LeetCode, hoặc text VisionKit OCR.
 */
export function parseSamplesFromText(rawText: string): ParsedOjSample[] {
  const text = (rawText || '').replace(/\r\n/g, '\n');
  if (!text.trim()) return [];

  // 1. Ưu tiên định dạng Markdown code-fence chuẩn (tương thích 100% với ProblemNotes cũ)
  const fencedResults: ParsedOjSample[] = [];
  const fenceRegex =
    /(?:sample\s+)?(?:input|đầu vào|dữ liệu vào)[^\n]*\n+```[^\n]*\n([\s\S]*?)```[\s\S]*?(?:sample\s+)?(?:output|expected|đầu ra|kết quả)[^\n]*\n+```[^\n]*\n([\s\S]*?)```/gi;
  let fm: RegExpExecArray | null;
  while ((fm = fenceRegex.exec(text)) !== null) {
    const inp = fm[1].trimEnd();
    const out = fm[2].trimEnd();
    if (inp || out) {
      fencedResults.push({
        input: inp,
        expectedOutput: out,
        name: `Sample #${fencedResults.length + 1}`
      });
    }
  }
  if (fencedResults.length > 0) return fencedResults;

  // 2. State-machine line parser cho Codeforces / VNOJ / CSES / AtCoder / LeetCode / OCR
  const lines = text.split('\n');
  const results: ParsedOjSample[] = [];

  type Mode = 'none' | 'input' | 'output';
  let mode: Mode = 'none';
  let curInput: string[] = [];
  let curOutput: string[] = [];

  const flushPair = () => {
    const inp = cleanBlockLines(curInput);
    const out = cleanBlockLines(curOutput);
    if (inp || out) {
      results.push({
        input: inp,
        expectedOutput: out,
        name: `Sample #${results.length + 1}`
      });
    }
    curInput = [];
    curOutput = [];
  };

  const inputHeaderRe =
    /^(?:[-*#>•\s]*)?(?:sample\s+input|example\s+input|test\s+input|input|đầu\s+vào|dữ\s+liệu\s+vào|ví\s+dụ\s+vào)(?:\s*#?\s*\d+)?\s*(?::|\bcopy\b)?\s*(.*)$/i;
  const outputHeaderRe =
    /^(?:[-*#>•\s]*)?(?:sample\s+output|example\s+output|expected\s+output|expected|output|đầu\s+ra|kết\s+quả(?:\s+mẫu)?|ví\s+dụ\s+ra)(?:\s*#?\s*\d+)?\s*(?::|\bcopy\b)?\s*(.*)$/i;
  const stopSectionRe =
    /^(?:[-*#>•\s]*)?(?:explanation|giải\s+thích|note|lưu\s+ý|chú\s+ý|constraints?|ràng\s+buộc|giới\s+hạn|subtasks?|scoring|chấm\s+điểm|ví\s+dụ\s+\d+|example\s+\d+|follow[- ]up)\b/i;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (/^```/.test(trimmed)) continue;

    // Bỏ qua dòng mô tả dài (VD: "Input: Dòng đầu tiên chứa số nguyên N...")
    const inMatch = inputHeaderRe.exec(trimmed);
    const looksLikeProse = (tail: string) =>
      tail.length > 52 && /[a-zà-ỹ]{4,}\s+[a-zà-ỹ]{3,}/i.test(tail);

    if (inMatch && !looksLikeProse(inMatch[1] || '')) {
      if (mode === 'output') {
        flushPair();
      } else if (mode === 'input' && curInput.length > 0) {
        // Trường hợp có 2 khối Input liên tiếp
        curInput = [];
      }
      mode = 'input';
      const inlineTail = (inMatch[1] || '').trim();
      if (inlineTail && !/^copy$/i.test(inlineTail)) {
        curInput.push(inlineTail);
      }
      continue;
    }

    const outMatch = outputHeaderRe.exec(trimmed);
    if (outMatch && !looksLikeProse(outMatch[1] || '') && (mode === 'input' || curInput.length > 0)) {
      mode = 'output';
      const inlineTail = (outMatch[1] || '').trim();
      if (inlineTail && !/^copy$/i.test(inlineTail)) {
        curOutput.push(inlineTail);
      }
      continue;
    }

    if (stopSectionRe.test(trimmed)) {
      if (mode === 'output') {
        flushPair();
      }
      mode = 'none';
      continue;
    }

    if (mode === 'input') {
      curInput.push(rawLine);
    } else if (mode === 'output') {
      curOutput.push(rawLine);
    }
  }

  if (mode === 'output') {
    flushPair();
  }

  return results;
}

/**
 * So sánh Expected Output vs Actual Output từng dòng để hiển thị Diff xanh/đỏ trực quan khi WA.
 */
export function computeLineDiff(expected: string, actual: string): OutputDiffRow[] {
  const norm = (s: string) =>
    s
      .replace(/\r\n/g, '\n')
      .split('\n')
      .map((l) => l.trimEnd());

  const expLines = norm(expected);
  const actLines = norm(actual);

  // Loại bỏ dòng trống thừa ở cuối cho khớp luật chấm OJ chuẩn
  while (expLines.length > 0 && expLines[expLines.length - 1] === '') expLines.pop();
  while (actLines.length > 0 && actLines[actLines.length - 1] === '') actLines.pop();

  const maxLen = Math.max(expLines.length, actLines.length);
  const rows: OutputDiffRow[] = [];

  for (let i = 0; i < maxLen; i++) {
    const e = i < expLines.length ? expLines[i] : null;
    const a = i < actLines.length ? actLines[i] : null;
    let status: OutputDiffRow['status'] = 'same';
    if (e !== null && a === null) status = 'missing';
    else if (e === null && a !== null) status = 'extra';
    else if (e !== a) status = 'diff';

    rows.push({
      lineNo: i + 1,
      expected: e,
      actual: a,
      status
    });
  }

  return rows;
}
