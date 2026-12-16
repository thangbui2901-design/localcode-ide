import {
  AiSettings,
  hasConfiguredAiKey,
  resolveActiveProvider,
  streamAiWithSettings
} from './geminiAi';

export interface AiEdgeCaseTest {
  name: string;
  reason: string;
  input: string;
  expectedOutput: string;
}

export interface AiBigOAnalysis {
  timeComplexity: string;
  spaceComplexity: string;
  maxSafeN: string;
  verdictRisk: 'safe' | 'warn' | 'tle';
  detectedPattern: string;
  summary: string;
  pitfalls: Array<{ severity: 'high' | 'medium' | 'low'; text: string }>;
  optimizationTip: string;
}

function extractJsonObject(raw: string): unknown {
  const trimmed = raw.trim();
  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenceMatch ? fenceMatch[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  }
  return JSON.parse(candidate);
}

/**
 * AI DSA Coach #1: Sinh 5 Test biên hiểm (Adversarial Edge Cases) kèm đáp án chuẩn.
 * Khi bật `enableCodeExecution` trên Gemini, AI tự chạy code Python kiểm chứng đáp án thật trước khi trả JSON!
 */
export async function generateAiEdgeCaseTests(opts: {
  settings: AiSettings;
  code: string;
  fileName: string;
  problemNotes?: string;
  lang?: 'vi' | 'en';
  signal?: AbortSignal;
}): Promise<AiEdgeCaseTest[]> {
  const { settings, code, fileName, problemNotes = '', lang = 'vi', signal } = opts;
  if (!hasConfiguredAiKey(settings)) {
    throw new Error(
      lang === 'vi'
        ? 'Chưa nhập API Key AI. Hãy nhập khóa trong AI Assistant hoặc Cài đặt.'
        : 'Missing AI API Key. Please add your key in AI Assistant or Settings.'
    );
  }

  const useServerVerify =
    resolveActiveProvider(settings) === 'gemini' && settings.enableCodeExecution !== false;

  const systemInstruction =
    'You are an ICPC/IOI adversarial judge and C++ competitive programming test author. If code_execution is available, run a small Python reference script to verify every expectedOutput with 100% mathematical accuracy before outputting the final JSON. Return ONLY valid JSON matching the requested schema in your final text output.';

  const prompt = `Analyze this C/C++ solution (${fileName})${
    problemNotes.trim() ? ` and the problem statement below` : ''
  }. Generate exactly 5 adversarial edge-case test cases that catch subtle C/C++ DSA bugs (e.g., minimum N=1, negative values, all duplicates, sorted/reverse-sorted order, disconnected components, 32-bit int overflow requiring long long, off-by-one boundaries).

CRITICAL RULES:
- Every test input MUST strictly obey the input format expected by the problem/code.
- Compute each expectedOutput with 100% mathematical accuracy (solve the underlying problem correctly even if the user's code has a bug!${
    useServerVerify ? ' Verify outputs with Python code_execution first.' : ''
  }).
- Keep inputs compact (<= 20 lines each) so the student can inspect them easily.
- Write "name" and "reason" in ${lang === 'vi' ? 'concise Vietnamese' : 'concise English'}.

Return STRICT JSON ONLY:
{
  "tests": [
    {
      "name": "Edge #1: ...",
      "reason": "1 short sentence explaining what bug this test traps",
      "input": "exact stdin string",
      "expectedOutput": "exact expected stdout string"
    }
  ]
}
${problemNotes.trim() ? `\n[PROBLEM STATEMENT]\n${problemNotes.slice(0, 3500)}\n` : ''}
[USER C/C++ CODE]
\`\`\`cpp
${code.slice(0, 8000)}
\`\`\``;

  const res = await streamAiWithSettings(settings, {
    input: prompt,
    systemInstruction,
    thinkingLevel: settings.thinkingLevel === 'minimal' ? 'low' : settings.thinkingLevel,
    enableCodeExecution: useServerVerify,
    signal
  });

  const parsed = extractJsonObject(res.text) as { tests?: unknown[] };
  if (!parsed || !Array.isArray(parsed.tests) || parsed.tests.length === 0) {
    throw new Error(
      lang === 'vi'
        ? 'AI chưa trả về danh sách test hợp lệ. Hãy bấm thử lại nhé.'
        : 'AI did not return valid test cases. Please retry.'
    );
  }

  return parsed.tests
    .slice(0, 6)
    .map((item, idx) => {
      const obj = (item || {}) as Record<string, unknown>;
      return {
        name:
          typeof obj.name === 'string' && obj.name.trim()
            ? obj.name.trim()
            : `AI Edge #${idx + 1}`,
        reason: typeof obj.reason === 'string' ? obj.reason.trim() : '',
        input: typeof obj.input === 'string' ? obj.input : String(obj.input ?? ''),
        expectedOutput:
          typeof obj.expectedOutput === 'string'
            ? obj.expectedOutput
            : String(obj.expectedOutput ?? '')
      };
    })
    .filter((t) => t.input.trim().length > 0 || t.expectedOutput.trim().length > 0);
}

/**
 * AI DSA Coach #2: Phân tích độ phức tạp Big-O (Time / Space), ước lượng N an toàn trong 1s & soi bẫy C++.
 */
export async function analyzeCppComplexityAndRisks(opts: {
  settings: AiSettings;
  code: string;
  fileName: string;
  problemNotes?: string;
  lang?: 'vi' | 'en';
  signal?: AbortSignal;
}): Promise<AiBigOAnalysis> {
  const { settings, code, fileName, problemNotes = '', lang = 'vi', signal } = opts;
  if (!hasConfiguredAiKey(settings)) {
    throw new Error(
      lang === 'vi'
        ? 'Chưa nhập API Key AI. Hãy nhập khóa trong AI Assistant hoặc Cài đặt.'
        : 'Missing AI API Key. Please add your key in AI Assistant or Settings.'
    );
  }

  const systemInstruction =
    'You are an expert C++17/20 competitive programming static analyzer and DSA coach. Return ONLY valid JSON with no extra text.';

  const prompt = `Perform a deep Time & Space Complexity analysis and C++ pitfall audit on ${fileName}.
Check specifically for:
- Exact Big-O Time and Space complexity (worst-case).
- Realistic max N passing in 1.0 second (~10^8 ops in C++).
- verdictRisk: "safe" (good for constraints or O(N log N)/O(N)), "warn" (borderline or missing fast I/O/overflow risk), "tle" (likely TLE or exponential/O(N^2) against large constraints).
- Specific C++ DSA traps: 32-bit int overflow (needs long long), std::endl flushing inside loop, passing vector by value (O(N) copy), unordered_map hash collision, recursion stack overflow, uninitialized memory, out-of-bounds access, or logic bugs.
- Write summary, pitfalls, and optimizationTip in ${lang === 'vi' ? 'crisp Vietnamese' : 'crisp English'}.

Return STRICT JSON ONLY:
{
  "timeComplexity": "O(N log N)",
  "spaceComplexity": "O(N)",
  "maxSafeN": "N ≤ 2×10^5 (1s)",
  "verdictRisk": "safe",
  "detectedPattern": "Two Pointers / Sorting",
  "summary": "1-2 concise sentences summarizing how the code works and its performance.",
  "pitfalls": [
    { "severity": "high", "text": "Specific risk found in this exact code (with line/variable name if applicable)" }
  ],
  "optimizationTip": "Concrete next improvement or confirmation that complexity is already optimal."
}
${problemNotes.trim() ? `\n[PROBLEM NOTES / CONSTRAINTS]\n${problemNotes.slice(0, 2500)}\n` : ''}
[USER C/C++ CODE]
\`\`\`cpp
${code.slice(0, 8000)}
\`\`\``;

  const res = await streamAiWithSettings(settings, {
    input: prompt,
    systemInstruction,
    thinkingLevel: settings.thinkingLevel === 'minimal' ? 'low' : settings.thinkingLevel,
    enableCodeExecution: false,
    signal
  });

  const parsed = extractJsonObject(res.text) as Record<string, unknown>;
  const rawRisk = String(parsed?.verdictRisk || 'safe').toLowerCase();
  const verdictRisk: 'safe' | 'warn' | 'tle' =
    rawRisk === 'tle' ? 'tle' : rawRisk === 'warn' ? 'warn' : 'safe';

  const rawPitfalls = Array.isArray(parsed?.pitfalls) ? parsed.pitfalls : [];
  const pitfalls = rawPitfalls
    .slice(0, 5)
    .map((p) => {
      const obj = (p || {}) as Record<string, unknown>;
      const sev = String(obj.severity || 'medium').toLowerCase();
      return {
        severity: (sev === 'high' ? 'high' : sev === 'low' ? 'low' : 'medium') as
          | 'high'
          | 'medium'
          | 'low',
        text: typeof obj.text === 'string' ? obj.text.trim() : String(p ?? '')
      };
    })
    .filter((p) => p.text.length > 0);

  return {
    timeComplexity: String(parsed?.timeComplexity || 'O(?)'),
    spaceComplexity: String(parsed?.spaceComplexity || 'O(?)'),
    maxSafeN: String(parsed?.maxSafeN || '—'),
    verdictRisk,
    detectedPattern: String(parsed?.detectedPattern || 'C++ Algorithm'),
    summary: String(parsed?.summary || ''),
    pitfalls,
    optimizationTip: String(parsed?.optimizationTip || '')
  };
}

/**
 * Prompt thông minh để AI tự chèn `#include "viz.h"` và các lệnh `viz_array` / `viz_matrix` / `viz_graph`.
 */
export function buildAutoVizPrompt(lang: 'vi' | 'en' = 'vi'): string {
  if (lang === 'en') {
    return `Instrument my current C++ file with Code With You's built-in \`#include "viz.h"\` so I can animate the algorithm step-by-step.
Available helpers in \`"viz.h"\`:
- \`viz_array(vec, hi1, hi2, "short label")\` (for 1D vectors/sorting/two pointers/binary search)
- \`viz_arr(rawArr, n, hi1, hi2, "short label")\` (for raw C arrays)
- \`viz_matrix(dp2d, activeR, activeC, "short label")\` (for 2D DP / grid)
- \`viz_graph(adj, dist, activeNode, "short label")\` (for BFS/DFS unweighted graphs)
- \`viz_wgraph(adjPairs, dist, activeNode, "short label")\` (for Dijkstra weighted graphs)

Rules:
1. Keep the program's stdout and core algorithm 100% intact.
2. Add sample fallback input ONLY if stdin is empty, OR keep standard cin so I can run with Input.
3. Place \`viz_*\` calls at the key state transitions (aim for ~10–40 frames).
4. Return the complete updated C++ file in a single \`\`\`cpp block so I can click Apply immediately.`;
  }

  return `Hãy gắn thư viện dựng sẵn \`#include "viz.h"\` của Code With You vào tệp C++ hiện tại để tôi bấm Run là xem được mô phỏng thuật toán chuyển động từng bước.
Các hàm có sẵn trong \`"viz.h"\`:
- \`viz_array(vec, hi1, hi2, "nhãn ngắn")\` (cho mảng 1D / sắp xếp / 2 con trỏ / chặt nhị phân)
- \`viz_arr(mangC, n, hi1, hi2, "nhãn ngắn")\` (cho mảng C thuần)
- \`viz_matrix(dp2d, activeR, activeC, "nhãn ngắn")\` (cho bảng DP 2D / lưới)
- \`viz_graph(adj, dist, activeNode, "nhãn ngắn")\` (cho đồ thị BFS/DFS không trọng số)
- \`viz_wgraph(adjPairs, dist, activeNode, "nhãn ngắn")\` (cho Dijkstra có trọng số)

Yêu cầu:
1. Giữ nguyên thuật toán và kết quả \`cout\` của tôi.
2. Chèn \`viz_*\` ở các bước chuyển trạng thái quan trọng nhất (khoảng 10–40 bước để xem mượt).
3. Trả về trọn bộ tệp C++ hoàn chỉnh trong 1 khối \`\`\`cpp duy nhất để tôi bấm "Áp dụng" và chạy ngay.`;
}
