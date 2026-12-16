import { TestCaseItem, TestCaseResult } from '../types/ide';
import { AiSettings, hasConfiguredAiKey, streamAiWithSettings } from './geminiAi';

export interface AutoFixJudgeSummary {
  passed: number;
  total: number;
  results: Record<string, TestCaseResult>;
  compileError?: string;
}

export interface AutoFixRoundLog {
  round: number;
  phase: 'generating' | 'judging' | 'passed' | 'failed';
  passed: number;
  total: number;
  summary: string;
  code?: string;
}

export interface AutoFixLoopResult {
  achievedAc: boolean;
  alreadyAc?: boolean;
  bestCode: string;
  bestPassed: number;
  totalTests: number;
  bestResults: Record<string, TestCaseResult>;
  rounds: AutoFixRoundLog[];
  explanation: string;
}

function extractFirstCodeBlock(raw: string): string | null {
  const match = /```(?:cpp|c\+\+|cc|cxx|c)?\r?\n([\s\S]*?)```/i.exec(raw);
  if (match && match[1].trim().length > 0) {
    return match[1].replace(/\n$/, '');
  }
  return null;
}

function extractShortExplanation(raw: string): string {
  const withoutCode = raw.replace(/```[\s\S]*?```/g, '').trim();
  const lines = withoutCode
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  return lines.slice(0, 4).join('\n').slice(0, 420);
}

function formatFailuresForPrompt(
  testCases: TestCaseItem[],
  judge: AutoFixJudgeSummary
): string {
  if (judge.compileError) {
    return `[LỖI BIÊN DỊCH (CE)]\n\`\`\`text\n${judge.compileError.slice(0, 1800)}\n\`\`\``;
  }

  const lines: string[] = [];
  for (const tc of testCases) {
    const r = judge.results[tc.id];
    if (!r || r.status === 'ac') continue;
    const verdict = r.status.toUpperCase();
    const ms = r.elapsedMs !== undefined ? ` (${r.elapsedMs}ms)` : '';
    lines.push(
      [
        `### ${tc.name} — ${verdict}${ms}`,
        `Input:\n${tc.input.slice(0, 450)}`,
        `Expected Output:\n${tc.expectedOutput.slice(0, 450)}`,
        `Actual Output:\n${(r.actualOutput || r.stderr || '(empty)').slice(0, 450)}`
      ].join('\n')
    );
    if (lines.length >= 4) break;
  }
  return `[KẾT QUẢ CHẤM: ${judge.passed}/${judge.total} AC — CÁC TEST ĐANG SAI]\n${lines.join('\n\n')}`;
}

/**
 * Vòng lặp AI Tự biên dịch & Sửa C++ tới khi AC (tối đa 3 vòng, an toàn RAM trên iPad Gen 10/11).
 * Tái sử dụng đúng bộ Judge C++ WASM/Cloud hiện có trong App.
 */
export async function runCppAutoFixToAcLoop(opts: {
  settings: AiSettings;
  initialCode: string;
  fileName: string;
  problemNotes?: string;
  testCases: TestCaseItem[];
  maxRounds?: number;
  lang?: 'vi' | 'en';
  signal?: AbortSignal;
  evaluateCandidate: (code: string) => Promise<AutoFixJudgeSummary>;
  onProgress?: (rounds: AutoFixRoundLog[], statusText: string) => void;
}): Promise<AutoFixLoopResult> {
  const {
    settings,
    initialCode,
    fileName,
    problemNotes = '',
    testCases,
    maxRounds = 3,
    lang = 'vi',
    signal,
    evaluateCandidate,
    onProgress
  } = opts;

  const pick = (vi: string, en: string) => (lang === 'en' ? en : vi);

  if (!hasConfiguredAiKey(settings)) {
    throw new Error(
      pick(
        'Chưa nhập API Key AI. Hãy nhập khóa trong AI Assistant hoặc Cài đặt.',
        'Missing AI API Key. Please add your key in AI Assistant or Settings.'
      )
    );
  }
  if (testCases.length === 0) {
    throw new Error(
      pick(
        'Chưa có Test Case nào trong tab Tests để kiểm chứng. Hãy thêm test hoặc bấm "5 Test biên" trước nhé.',
        'No test cases found in Tests tab to verify against. Add tests or run "5 Edge Tests" first.'
      )
    );
  }

  const rounds: AutoFixRoundLog[] = [];
  const checkAborted = () => {
    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
  };

  // Round 0: Evaluate current user code first so we get real failing diagnostics
  onProgress?.(
    rounds,
    pick(
      `Đang chấm code hiện tại trên ${testCases.length} test...`,
      `Judging current code on ${testCases.length} tests...`
    )
  );
  const baseline = await evaluateCandidate(initialCode);
  checkAborted();

  if (baseline.total > 0 && baseline.passed === baseline.total && !baseline.compileError) {
    return {
      achievedAc: true,
      alreadyAc: true,
      bestCode: initialCode,
      bestPassed: baseline.passed,
      totalTests: baseline.total,
      bestResults: baseline.results,
      rounds: [
        {
          round: 0,
          phase: 'passed',
          passed: baseline.passed,
          total: baseline.total,
          summary: pick(
            `Code hiện tại đã đạt ${baseline.passed}/${baseline.total} AC sẵn rồi!`,
            `Current code already passes ${baseline.passed}/${baseline.total} AC!`
          )
        }
      ],
      explanation: pick('Tất cả test đều đã xanh AC.', 'All tests already pass AC.')
    };
  }

  let currentCode = initialCode;
  let currentJudge = baseline;
  let bestCode = initialCode;
  let bestPassed = baseline.passed;
  let bestResults = baseline.results;
  let lastExplanation = '';

  const systemInstruction =
    'You are an ICPC Grandmaster C++17 automated bug-fixer. Given failing C/C++ code and exact compiler/judge failure outputs, fix the root cause cleanly with optimal Big-O complexity (use long long to prevent overflow, fast I/O, valid C++17 standard headers without non-standard bugs). Output 1–2 concise sentences explaining the fix followed by ONE complete runnable ```cpp code block. Never use line-number prefixes inside the code block.';

  const clampedRounds = Math.max(1, Math.min(3, maxRounds));

  for (let round = 1; round <= clampedRounds; round++) {
    checkAborted();

    const logEntry: AutoFixRoundLog = {
      round,
      phase: 'generating',
      passed: currentJudge.passed,
      total: testCases.length,
      summary: pick(
        `Vòng ${round}/${clampedRounds}: AI đang phân tích & viết bản sửa...`,
        `Round ${round}/${clampedRounds}: AI crafting fix...`
      )
    };
    rounds.push(logEntry);
    onProgress?.([...rounds], logEntry.summary);

    const failureReport = formatFailuresForPrompt(testCases, currentJudge);
    const prompt = [
      `Fix file \`${fileName}\` (Attempt ${round}/${clampedRounds}) so it compiles cleanly with C++17 and passes ALL ${testCases.length} tests without WA, TLE, or RE.`,
      problemNotes.trim() ? `[PROBLEM STATEMENT]\n${problemNotes.slice(0, 3200)}` : '',
      failureReport,
      `[CURRENT CODE]\n\`\`\`cpp\n${currentCode.slice(0, 10000)}\n\`\`\``,
      lang === 'vi'
        ? 'Hãy nêu ngắn gọn 1–2 câu nguyên nhân lỗi rồi trả về TRỌN BỘ tệp C++ đã sửa trong 1 block ```cpp duy nhất.'
        : 'Briefly state the root cause in 1–2 sentences, then return the COMPLETE fixed C++ file in a single ```cpp block.'
    ]
      .filter(Boolean)
      .join('\n\n');

    const aiRes = await streamAiWithSettings(settings, {
      input: prompt,
      systemInstruction,
      thinkingLevel: settings.thinkingLevel === 'minimal' ? 'low' : settings.thinkingLevel,
      enableCodeExecution: false,
      signal
    });
    checkAborted();

    const candidate = extractFirstCodeBlock(aiRes.text);
    lastExplanation = extractShortExplanation(aiRes.text);

    if (!candidate) {
      logEntry.phase = 'failed';
      logEntry.summary = pick(
        `Vòng ${round}: AI không trả về block code C++ hợp lệ.`,
        `Round ${round}: AI returned no valid C++ block.`
      );
      onProgress?.([...rounds], logEntry.summary);
      continue;
    }

    logEntry.phase = 'judging';
    logEntry.code = candidate;
    logEntry.summary = pick(
      `Vòng ${round}/${clampedRounds}: Đang biên dịch & chấm ${testCases.length} test...`,
      `Round ${round}/${clampedRounds}: Compiling & judging ${testCases.length} tests...`
    );
    onProgress?.([...rounds], logEntry.summary);

    const judged = await evaluateCandidate(candidate);
    checkAborted();

    logEntry.passed = judged.passed;
    logEntry.total = judged.total;

    if (judged.passed > bestPassed || (judged.passed === bestPassed && !judged.compileError)) {
      bestPassed = judged.passed;
      bestCode = candidate;
      bestResults = judged.results;
    }

    if (judged.total > 0 && judged.passed === judged.total && !judged.compileError) {
      logEntry.phase = 'passed';
      logEntry.summary = pick(
        `Vòng ${round}: ĐẠT ${judged.passed}/${judged.total} AC XANH 100%!`,
        `Round ${round}: PASSED ${judged.passed}/${judged.total} AC 100%!`
      );
      onProgress?.([...rounds], logEntry.summary);
      return {
        achievedAc: true,
        bestCode: candidate,
        bestPassed: judged.passed,
        totalTests: judged.total,
        bestResults: judged.results,
        rounds: [...rounds],
        explanation: lastExplanation
      };
    }

    logEntry.phase = 'failed';
    logEntry.summary = judged.compileError
      ? pick(`Vòng ${round}: Còn lỗi biên dịch (CE) — tự gửi AI sửa tiếp`, `Round ${round}: Compile Error — retrying`)
      : pick(
          `Vòng ${round}: Đạt ${judged.passed}/${judged.total} AC — gửi lỗi WA/TLE cho AI vá tiếp`,
          `Round ${round}: ${judged.passed}/${judged.total} AC — feeding failures back to AI`
        );
    onProgress?.([...rounds], logEntry.summary);

    currentCode = candidate;
    currentJudge = judged;
  }

  return {
    achievedAc: false,
    bestCode,
    bestPassed,
    totalTests: testCases.length,
    bestResults,
    rounds: [...rounds],
    explanation: lastExplanation
  };
}
