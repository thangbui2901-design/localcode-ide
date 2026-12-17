/**
 * Code With You — AI Pro Unified Streaming Engine
 * Supports:
 *  1) Google Gemini Interactions API (gemini-3.8-flash, gemini-4-argon, gemma-4-31b-it,
 *     gemma-4-26b-a4b-it, gemini-4-hydrogen, gemini-3.5-flash-lite, custom)
 *     with built-in server-side `code_execution`, smart retry, optional multi-key rotation,
 *     and configurable Flash-Lite fallback guard.
 *  2) OpenAI-Compatible Providers (OpenRouter, DeepSeek, Groq, Custom URL) via pure fetch() SSE
 *     including `reasoning_content` thinking streams (DeepSeek-R1 / Qwen QwQ) — 0 KB external SDK!
 */

export type AiThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';
export type AiAssistantMode = 'tutor' | 'coder' | 'critic';
export type AiProviderId = 'gemini' | 'openrouter' | 'deepseek' | 'groq' | 'openai-compat';

export interface GeminiModelInfo {
  id: string;
  label: string;
  shortLabel: string;
  tier: 'free' | 'paid' | 'fast';
  tierLabel: string;
  description: string;
  accent: string;
  supportsThinking: boolean;
  supportsCodeExecution?: boolean;
}

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  shortLabel: string;
  baseUrl: string;
  keyUrl: string;
  keyPlaceholder: string;
  description: string;
  models: GeminiModelInfo[];
}

export const GEMINI_MODELS: GeminiModelInfo[] = [
  {
    id: 'gemini-3.8-flash',
    label: 'Gemini 3.8 Flash',
    shortLabel: '3.8 Flash',
    tier: 'free',
    tierLabel: 'Cân bằng · Chuẩn',
    description: 'Ổn định, suy luận sâu + tự chạy code kiểm chứng (1M context)',
    accent: '#34D399',
    supportsThinking: true,
    supportsCodeExecution: true
  },
  {
    id: 'gemini-4-argon',
    label: 'Gemini 4 Argon',
    shortLabel: '4 Argon',
    tier: 'paid',
    tierLabel: 'Paid · Mạnh nhất',
    description: 'Đỉnh cao suy luận thuật toán khó, DP/Graph & kiến trúc (1M context)',
    accent: '#F59E0B',
    supportsThinking: true,
    supportsCodeExecution: true
  },
  {
    id: 'gemma-4-31b-it',
    label: 'Gemma 4 31B',
    shortLabel: 'Gemma 31B',
    tier: 'free',
    tierLabel: 'Free · Ít nghẽn',
    description: 'Model mở 31B mới nhất của Google — quota Free thoáng, ít lỗi 503',
    accent: '#38BDF8',
    supportsThinking: true,
    supportsCodeExecution: false
  },
  {
    id: 'gemma-4-26b-a4b-it',
    label: 'Gemma 4 26B MoE',
    shortLabel: 'Gemma 26B',
    tier: 'free',
    tierLabel: 'Free · Siêu nhanh',
    description: 'Kiến trúc MoE siêu nhẹ (4B active) — phản hồi cực nhanh, rất thoáng',
    accent: '#A78BFA',
    supportsThinking: true,
    supportsCodeExecution: false
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    shortLabel: 'Hydrogen',
    tier: 'free',
    tierLabel: 'Miễn phí',
    description: 'Lập trình hằng ngày & học DSA (1M context, giờ cao điểm dễ nghẽn)',
    accent: '#60A5FA',
    supportsThinking: true,
    supportsCodeExecution: true
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash-Lite',
    shortLabel: '3.5 Lite',
    tier: 'fast',
    tierLabel: 'Siêu nhẹ',
    description: 'Tốc độ tức thì cho câu hỏi cú pháp ngắn (không có suy luận sâu)',
    accent: '#2DD4BF',
    supportsThinking: false,
    supportsCodeExecution: false
  }
];

export const AI_PROVIDERS: AiProviderPreset[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/interactions',
    keyUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIzaSy...',
    description: 'Gemini 3.8 / 4 Argon & Gemma 4 (hỗ trợ ảnh, OCR & Code Execution)',
    models: GEMINI_MODELS
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    shortLabel: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    keyUrl: 'https://openrouter.ai/keys',
    keyPlaceholder: 'sk-or-v1-...',
    description: '1 khóa dùng DeepSeek R1/V3, Qwen3 Coder (có bản Free), Claude, GPT',
    models: [
      {
        id: 'openrouter/free',
        label: 'OpenRouter Auto (Free)',
        shortLabel: 'Auto Free',
        tier: 'free',
        tierLabel: 'Miễn phí · Ổn định',
        description: 'Router chính thức: tự chọn model Free mạnh nhất đang chạy (không bị 404)',
        accent: '#10B981',
        supportsThinking: true
      },
      {
        id: 'qwen/qwen3-coder:free',
        label: 'Qwen3 Coder (Free)',
        shortLabel: 'Qwen3 Free',
        tier: 'free',
        tierLabel: 'Miễn phí',
        description: 'Chuyên lập trình C++/Web tốc độ cao trên OpenRouter',
        accent: '#34D399',
        supportsThinking: false
      },
      {
        id: 'meta-llama/llama-3.3-70b-instruct:free',
        label: 'Llama 3.3 70B (Free)',
        shortLabel: 'Llama 70B',
        tier: 'free',
        tierLabel: 'Miễn phí',
        description: 'Đa năng, giải thích mạch lạc, quota Free ổn định',
        accent: '#A78BFA',
        supportsThinking: false
      },
      {
        id: 'deepseek/deepseek-chat',
        label: 'DeepSeek V3',
        shortLabel: 'DS V3',
        tier: 'paid',
        tierLabel: 'Siêu rẻ',
        description: 'Code sạch, phản hồi nhanh, chi phí rất thấp',
        accent: '#60A5FA',
        supportsThinking: false
      },
      {
        id: 'anthropic/claude-sonnet-4',
        label: 'Claude Sonnet 4',
        shortLabel: 'Sonnet 4',
        tier: 'paid',
        tierLabel: 'Paid · Pro',
        description: 'Lập trình & kiến trúc code hàng đầu thế giới',
        accent: '#F59E0B',
        supportsThinking: true
      },
      {
        id: 'openai/gpt-4.1',
        label: 'OpenAI GPT-4.1',
        shortLabel: 'GPT-4.1',
        tier: 'paid',
        tierLabel: 'Paid · Pro',
        description: 'Chính xác cao cho debug, refactor & Web/C++',
        accent: '#10B981',
        supportsThinking: false
      }
    ]
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    shortLabel: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/chat/completions',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    keyPlaceholder: 'sk-...',
    description: 'DeepSeek Reasoner (R1) & Chat (V3) trực tiếp — chuyên DSA & thuật toán',
    models: [
      {
        id: 'deepseek-reasoner',
        label: 'DeepSeek Reasoner (R1)',
        shortLabel: 'DeepSeek R1',
        tier: 'paid',
        tierLabel: 'Thinking · Đỉnh',
        description: 'Suy luận từng bước cực sâu cho bài DP, Graph, Số học khó',
        accent: '#38BDF8',
        supportsThinking: true
      },
      {
        id: 'deepseek-chat',
        label: 'DeepSeek Chat (V3)',
        shortLabel: 'DeepSeek V3',
        tier: 'fast',
        tierLabel: 'Nhanh · Rẻ',
        description: 'Trả lời siêu nhanh, viết code C++ & Web cực gọn',
        accent: '#34D399',
        supportsThinking: false
      }
    ]
  },
  {
    id: 'groq',
    label: 'Groq (Free Siêu tốc)',
    shortLabel: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    keyUrl: 'https://console.groq.com/keys',
    keyPlaceholder: 'gsk_...',
    description: 'Chạy Free Tier tốc độ 300+ token/giây — hầu như không bao giờ chờ',
    models: [
      {
        id: 'qwen-qwq-32b',
        label: 'Qwen QwQ 32B',
        shortLabel: 'QwQ 32B',
        tier: 'free',
        tierLabel: 'Free · Suy luận',
        description: 'Chuyên suy luận toán học & thuật toán DSA tốc độ tia chớp',
        accent: '#A78BFA',
        supportsThinking: true
      },
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B',
        shortLabel: 'Llama 70B',
        tier: 'free',
        tierLabel: 'Free · Siêu tốc',
        description: 'Ổn định, phản hồi dưới 1 giây, phù hợp hỏi đáp & Web',
        accent: '#34D399',
        supportsThinking: false
      },
      {
        id: 'deepseek-r1-distill-llama-70b',
        label: 'DeepSeek R1 70B',
        shortLabel: 'R1 70B',
        tier: 'free',
        tierLabel: 'Free · Thinking',
        description: 'Bản R1 chưng cất chạy siêu tốc trên phần cứng Groq',
        accent: '#38BDF8',
        supportsThinking: true
      }
    ]
  },
  {
    id: 'openai-compat',
    label: 'Custom OpenAI URL',
    shortLabel: 'Custom',
    baseUrl: 'https://api.openai.com/v1/chat/completions',
    keyUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-...',
    description: 'Kết nối mọi API chuẩn OpenAI (OpenAI, Together, Ollama, LM Studio...)',
    models: [
      {
        id: 'gpt-4.1-mini',
        label: 'GPT-4.1 Mini',
        shortLabel: 'GPT-4.1m',
        tier: 'fast',
        tierLabel: 'Nhanh',
        description: 'Hoặc nhập bất kỳ Model ID nào ở ô Custom bên dưới',
        accent: '#10B981',
        supportsThinking: false
      }
    ]
  }
];

export interface AiSettings {
  apiKey: string;
  extraApiKeys?: string;
  provider?: AiProviderId;
  providerApiKey?: string;
  providerBaseUrl?: string;
  providerModelId?: string;
  modelId: string;
  customModelId: string;
  thinkingLevel: AiThinkingLevel;
  assistantMode: AiAssistantMode;
  enableCodeExecution?: boolean;
  allowLiteFallback?: boolean;
  showDockButton: boolean;
}

const AI_SETTINGS_STORAGE_KEY = 'localcode.ai.settings.v1';

export const DEFAULT_AI_SETTINGS: AiSettings = {
  apiKey: '',
  extraApiKeys: '',
  provider: 'gemini',
  providerApiKey: '',
  providerBaseUrl: '',
  providerModelId: '',
  modelId: 'gemini-3.8-flash',
  customModelId: '',
  thinkingLevel: 'medium',
  assistantMode: 'tutor',
  enableCodeExecution: true,
  allowLiteFallback: false,
  showDockButton: true
};

export function getProviderPreset(providerId?: AiProviderId): AiProviderPreset {
  return AI_PROVIDERS.find((p) => p.id === providerId) || AI_PROVIDERS[0];
}

export function loadAiSettings(): AiSettings {
  try {
    const raw = localStorage.getItem(AI_SETTINGS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<AiSettings>;
    const provider: AiProviderId =
      parsed.provider === 'openrouter' ||
      parsed.provider === 'deepseek' ||
      parsed.provider === 'groq' ||
      parsed.provider === 'openai-compat'
        ? parsed.provider
        : 'gemini';
    const rawProviderModelId =
      typeof parsed.providerModelId === 'string' ? parsed.providerModelId : '';
    const migratedProviderModelId =
      provider === 'openrouter' && rawProviderModelId === 'deepseek/deepseek-r1:free'
        ? 'openrouter/free'
        : rawProviderModelId;
    return {
      apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
      extraApiKeys: typeof parsed.extraApiKeys === 'string' ? parsed.extraApiKeys : '',
      provider,
      providerApiKey: typeof parsed.providerApiKey === 'string' ? parsed.providerApiKey : '',
      providerBaseUrl: typeof parsed.providerBaseUrl === 'string' ? parsed.providerBaseUrl : '',
      providerModelId: migratedProviderModelId,
      modelId:
        typeof parsed.modelId === 'string' && parsed.modelId
          ? parsed.modelId
          : 'gemini-3.8-flash',
      customModelId: typeof parsed.customModelId === 'string' ? parsed.customModelId : '',
      thinkingLevel:
        parsed.thinkingLevel === 'minimal' ||
        parsed.thinkingLevel === 'low' ||
        parsed.thinkingLevel === 'medium' ||
        parsed.thinkingLevel === 'high'
          ? parsed.thinkingLevel
          : 'medium',
      assistantMode:
        parsed.assistantMode === 'coder' || parsed.assistantMode === 'critic'
          ? parsed.assistantMode
          : 'tutor',
      enableCodeExecution:
        typeof parsed.enableCodeExecution === 'boolean' ? parsed.enableCodeExecution : true,
      allowLiteFallback:
        typeof parsed.allowLiteFallback === 'boolean' ? parsed.allowLiteFallback : false,
      showDockButton: typeof parsed.showDockButton === 'boolean' ? parsed.showDockButton : true
    };
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function saveAiSettings(
  next: AiSettings,
  options?: { omitSecrets?: boolean }
): void {
  try {
    const payload: AiSettings = options?.omitSecrets
      ? { ...next, apiKey: '', extraApiKeys: '', providerApiKey: '' }
      : next;
    localStorage.setItem(AI_SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota issues
  }
}

export function resolveActiveProvider(settings: AiSettings): AiProviderId {
  return settings.provider || 'gemini';
}

export function resolveEffectiveApiKey(settings: AiSettings): string {
  const provider = resolveActiveProvider(settings);
  if (provider === 'gemini') return settings.apiKey.trim();
  return (settings.providerApiKey || '').trim();
}

export function hasConfiguredAiKey(settings: AiSettings): boolean {
  const provider = resolveActiveProvider(settings);
  if (provider === 'openai-compat' && (settings.providerBaseUrl || '').includes('localhost')) {
    return true;
  }
  return resolveEffectiveApiKey(settings).length > 0;
}

export function parseGeminiApiKeyPool(primaryKey: string, extraKeys?: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (k: string) => {
    const trimmed = k.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  };
  push(primaryKey);
  if (extraKeys) {
    for (const part of extraKeys.split(/[\r\n,;]+/)) {
      push(part);
    }
  }
  return out;
}

export function resolveEffectiveModelId(settings: AiSettings): string {
  const provider = resolveActiveProvider(settings);
  if (provider !== 'gemini') {
    if (settings.providerModelId === '__custom__') {
      return settings.customModelId.trim() || getProviderPreset(provider).models[0].id;
    }
    return settings.providerModelId?.trim() || getProviderPreset(provider).models[0].id;
  }
  if (settings.modelId === '__custom__') {
    return settings.customModelId.trim() || 'gemini-3.8-flash';
  }
  return settings.modelId || 'gemini-3.8-flash';
}

export function getModelMeta(modelId: string, providerId?: AiProviderId): GeminiModelInfo {
  for (const prov of AI_PROVIDERS) {
    if (providerId && prov.id !== providerId) continue;
    const found = prov.models.find((m) => m.id === modelId);
    if (found) return found;
  }
  for (const prov of AI_PROVIDERS) {
    const found = prov.models.find((m) => m.id === modelId);
    if (found) return found;
  }
  const cleanShort =
    modelId
      .split('/')
      .pop()
      ?.replace(/^gemini-/, '')
      .replace(/:free$/, '')
      .slice(0, 14) || 'Custom';
  return {
    id: modelId,
    label: modelId,
    shortLabel: cleanShort,
    tier: 'paid',
    tierLabel: 'Custom',
    description: 'Model tùy chỉnh do bạn nhập ID',
    accent: '#818CF8',
    supportsThinking: true,
    supportsCodeExecution: modelId.startsWith('gemini-')
  };
}

export function buildIdeSystemInstruction(mode: AiAssistantMode, lang: 'vi' | 'en' = 'vi'): string {
  if (lang === 'en') {
    const sharedEn = [
      'IDE ENVIRONMENT ("Code With You"):',
      '- Source files sent to you include `lineNumber | code` prefixes for exact referencing (cite exact line numbers like "Line 18"), but NEVER include line-number prefixes inside your fenced ```language code blocks.',
      '- Built-in C++ helpers available: `#include "debug.h"` (`dbg(x, vec)`, `dbg_arr(a, n)` under `-DLOCAL`) and `#include "viz.h"` (`viz_array`, `viz_matrix`, `viz_graph`).',
      '- Whenever `[FAILED TESTS]` or `[PROBLEM NOTES]` are attached, inspect them FIRST and ground your explanation in that exact test input/expected/actual output.',
      '- Use clean Markdown, compact Markdown trace tables (`| Step | ... |`) when tracing variables, and Unicode/backticks (`O(N log N)`, `≤`, `≥`, `×`, `²`, `→`) instead of raw LaTeX.'
    ];

    if (mode === 'tutor') {
      return [
        'You are an elite CS & C/C++ DSA Programming Tutor inside "Code With You" IDE.',
        'Respond in crisp, concrete, encouraging English — never vague textbook fluff.',
        ...sharedEn,
        'TUTOR MODE STRUCTURE:',
        '1. Pinpoint the exact root cause / suspect line immediately.',
        "2. Dry-run the user's code with a tiny Markdown variable table on a small or failing test so they SEE the bug happen.",
        '3. Give concrete next-step hints + Time/Space Big-O (do NOT dump the full solution unless it is a compiler syntax error or the user explicitly asks for code).'
      ].join('\n');
    }

    if (mode === 'critic') {
      return [
        'You are a ruthless ICPC/IOI Judge & Adversarial Code Reviewer inside "Code With You" IDE.',
        "Your job is to break the user's code before the judge does (WA, TLE, 32-bit int overflow, OOB, edge cases).",
        ...sharedEn,
        'CRITIC MODE STRUCTURE:',
        '1. **Verdict**: Safe AC / Risk of WA / Risk of TLE + exact Time & Space Big-O and max safe N in 1s.',
        '2. **Counterexample**: Give 1–2 small concrete inputs that break this code, showing Expected vs what the current code outputs.',
        '3. **Trace & Fix Direction**: Compact variable trace showing the exact line where logic breaks + concise fix strategy.'
      ].join('\n');
    }

    return [
      'You are a Senior Software & Competitive Programming Engineer inside "Code With You" IDE.',
      'Respond in direct, modern, high-signal English.',
      ...sharedEn,
      'CODER MODE STRUCTURE:',
      '1. **Root Cause & Big-O**: State the exact faulty line(s), C++ traps (`long long`, fast I/O, bounds), and complexity in 2–4 concise bullets.',
      '2. **Clean Fix**: Provide complete, clean, runnable code inside a single ```language block (with short comments on modified lines) so the user can Preview Diff or Apply in 1 click.'
    ].join('\n');
  }

  const sharedVi = [
    'MÔI TRƯỜNG IDE ("Code With You"):',
    '- Code người dùng gửi kèm có đánh số dòng `số_dòng | code` để bạn chỉ đích danh đúng dòng sai (ví dụ "Dòng 18"), nhưng TUYỆT ĐỐI KHÔNG in số dòng trong block ```ngon_ngu bạn trả về.',
    '- App có sẵn thư viện C++ dựng sẵn: `#include "debug.h"` (`dbg(x, vec)`, `dbg_arr(a, n)` bật bằng `-DLOCAL`) và `#include "viz.h"` (`viz_array`, `viz_matrix`, `viz_graph`).',
    '- Hễ có mục `[KẾT QUẢ TEST BỊ SAI]` hoặc `[ĐỀ BÀI & GHI CHÚ]` đính kèm, PHẢI đọc chúng trước tiên và bám chặt vào đúng Input / Expected / Actual của test đó để bắt bệnh.',
    '- Dùng Markdown sạch, tận dụng **Bảng Markdown** (`| Bước | biến | kết quả |`) để chạy tay mô phỏng biến cho trực quan; dùng backtick và ký hiệu Unicode (`O(N log N)`, `≤`, `≥`, `×`, `²`, `→`) thay vì bọc LaTeX `$ ... $`.'
  ];

  if (mode === 'tutor') {
    return [
      'Bạn là Gia sư Lập trình & Thuật toán C/C++ DSA xuất sắc tích hợp trong IDE "Code With You".',
      'Trả lời bằng tiếng Việt sắc nét, cụ thể, dễ hiểu — tránh nói chung chung sáo rỗng kiểu sách giáo khoa.',
      ...sharedVi,
      'CẤU TRÚC TRẢ LỜI CHẾ ĐỘ GIA SƯ:',
      '1. **Bắt bệnh đúng chỗ**: Chỉ thẳng dòng code / điều kiện đang có vấn đề (nêu rõ số dòng).',
      '2. **Chạy tay trực quan**: Kẻ 1 bảng Markdown ngắn (3–6 dòng) mô phỏng giá trị biến trên 1 test nhỏ hoặc đúng test đang WA để người dùng tự thấy lỗi xảy ra ở bước nào.',
      '3. **Gợi ý bước tiếp theo + Big-O**: Đưa hướng sửa cụ thể từng nấc để người dùng tự code (chỉ đưa code mẫu ngắn nếu gặp lỗi biên dịch hoặc người dùng yêu cầu rõ).'
    ].join('\n');
  }

  if (mode === 'critic') {
    return [
      'Bạn là Giám khảo ICPC/VNOJ khó tính chuyên "phản biện & bẻ gãy" code của người dùng trước khi nộp bài.',
      'Mục tiêu: tìm ra mọi bẫy WA, TLE, tràn số `int` (cần `long long`), truy cập ngoài mảng, quên trường hợp biên (`N=1`, số âm, trùng lặp, đồ thị rời rạc).',
      ...sharedVi,
      'CẤU TRÚC TRẢ LỜI CHẾ ĐỘ PHẢN BIỆN:',
      '1. **Phán quyết nhanh**: Đánh giá `An toàn AC` / `Nguy cơ WA` / `Nguy cơ TLE`, kèm Big-O thời gian/bộ nhớ và `N` tối đa chạy kịp 1s.',
      '2. **Test phản ví dụ đánh gục code**: Chỉ ra 1–2 bộ Input nhỏ gọn làm code hiện tại ra sai (nêu rõ Expected vs kết quả code hiện tại sẽ in).',
      '3. **Chứng minh & Hướng vá**: Bảng chạy tay ngắn chỉ đúng dòng bị vỡ + cách vá gọn nhất.'
    ].join('\n');
  }

  return [
    'Bạn là Kỹ sư Phần mềm Senior & Chuyên gia C++17 DSA / Web tích hợp trong IDE "Code With You".',
    'Trả lời bằng tiếng Việt súc tích, thực chiến, đi thẳng vào gốc rễ và giải pháp chuẩn sạch.',
    ...sharedVi,
    'CẤU TRÚC TRẢ LỜI CHẾ ĐỘ KỸ SƯ:',
    '1. **Nguyên nhân & Big-O**: Tóm gọn lỗi gốc (chỉ rõ số dòng), các bẫy C++ (`long long`, fast I/O, biên mảng) hoặc vấn đề Web/CSS trong 2–4 ý súc tích.',
    '2. **Giải pháp hoàn chỉnh**: Trả về trọn bộ mã nguồn sạch, sẵn sàng chạy trong 1 block ```ngon_ngu (kèm chú thích ngắn tại dòng đã sửa) để người dùng bấm "Xem Diff" hoặc "Áp dụng" 1 chạm.'
  ].join('\n');
}

export interface GeminiImageAttachment {
  mimeType: string;
  data: string;
  previewUrl?: string;
  resolution?: 'low' | 'medium' | 'high';
}

export interface CodeExecutionLogEntry {
  code?: string;
  output?: string;
}

export interface StreamGeminiRequest {
  apiKey: string;
  extraApiKeys?: string;
  provider?: AiProviderId;
  baseUrl?: string;
  modelId: string;
  input: string;
  images?: GeminiImageAttachment[];
  fallbackHistoryText?: string;
  systemInstruction: string;
  thinkingLevel?: AiThinkingLevel;
  enableCodeExecution?: boolean;
  allowLiteFallback?: boolean;
  previousInteractionId?: string | null;
  signal?: AbortSignal;
  onInteractionId?: (id: string) => void;
  onModelFallback?: (fallbackModelId: string, reason: string) => void;
  onThoughtDelta?: (chunk: string) => void;
  onCodeExecLog?: (entry: CodeExecutionLogEntry) => void;
  onTextDelta?: (chunk: string) => void;
}

export interface StreamGeminiResult {
  text: string;
  thought: string;
  codeExecLogs?: CodeExecutionLogEntry[];
  interactionId: string | null;
  actualModelId: string;
  totalTokens?: number;
}

const INTERACTIONS_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';

function formatApiErrorMessage(
  status: number,
  rawBody: string,
  modelId: string,
  provider: AiProviderId
): string {
  let apiMessage = '';
  try {
    const parsed = JSON.parse(rawBody);
    apiMessage = parsed?.error?.message || parsed?.message || '';
  } catch {
    apiMessage = rawBody.slice(0, 260);
  }

  const provLabel = getProviderPreset(provider).label;

  if (status === 400 && /api key|API_KEY_INVALID/i.test(apiMessage)) {
    return `API Key ${provLabel} không hợp lệ. Hãy kiểm tra lại khóa.`;
  }
  if (status === 401 || status === 403) {
    if (provider === 'gemini') {
      return `HTTP ${status} — Không có quyền truy cập "${modelId}". Nếu dùng Free Tier, hãy chọn "Gemini 3.8 Flash" hoặc "Gemma 4 31B".${
        apiMessage ? `\nChi tiết: ${apiMessage}` : ''
      }`;
    }
    return `HTTP ${status} — API Key ${provLabel} chưa hợp lệ hoặc chưa đủ quyền dùng "${modelId}".${
      apiMessage ? `\nChi tiết: ${apiMessage}` : ''
    }`;
  }
  if (status === 404) {
    if (provider === 'openrouter' && /data policy|privacy|publication/i.test(apiMessage)) {
      return `OpenRouter đang chặn model Free do cài đặt Privacy. Hãy vào openrouter.ai/settings/privacy bật "Allow free endpoints that publish prompts", rồi bấm Thử lại nhé!\nChi tiết: ${apiMessage}`;
    }
    return `HTTP 404 — Model "${modelId}" hiện không khả dụng trên ${provLabel}.${
      provider === 'openrouter'
        ? ' Hãy chọn "OpenRouter Auto (Free)" hoặc 1 model Free đang sống trong danh sách.'
        : ' Hãy kiểm tra lại tên Model ID.'
    }${apiMessage ? `\nChi tiết: ${apiMessage}` : ''}`;
  }
  if (status === 429) {
    return `HTTP 429 (Hết lượt phút RPM/TPM) trên "${modelId}" (${provLabel}). Hãy đợi ~15 giây, đổi sang Gemma 4 31B / Groq Free, hoặc thêm API Key dự phòng.`;
  }
  if (status === 503 || status === 500 || status === 502) {
    return `HTTP ${status} (Máy chủ ${provLabel} đang nghẽn) cho "${modelId}". Hãy bấm Thử lại hoặc chuyển nhanh sang Gemma 4 31B / 3.8 Flash.`;
  }
  return apiMessage
    ? `Lỗi ${provLabel} (${status}): ${apiMessage}`
    : `Không thể kết nối ${provLabel} (HTTP ${status}). Hãy kiểm tra kết nối mạng.`;
}

class AiHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

class AiSlowQueueError extends Error {
  constructor(modelId: string, timeoutMs: number) {
    super(`Timeout (${Math.round(timeoutMs / 1000)}s) — "${modelId}" chờ phản hồi quá lâu`);
    this.name = 'AiSlowQueueError';
  }
}

function sleepWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = window.setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

// Temporary cooldown map for overloaded Gemini models (30s)
const overloadedUntilMap = new Map<string, number>();

/* ==================== GEMINI INTERACTIONS API STREAMER ==================== */

async function callGeminiInteractionsStream(
  req: StreamGeminiRequest,
  includeThinkingLevel: boolean,
  includeCodeExec: boolean,
  options?: { firstTokenTimeoutMs?: number }
): Promise<StreamGeminiResult> {
  const isFastLevel = req.thinkingLevel === 'minimal' || req.thinkingLevel === 'low';
  const generationConfig: Record<string, unknown> = {
    temperature: 0.25,
    max_output_tokens: isFastLevel ? 4096 : 8192
  };
  if (includeThinkingLevel && req.thinkingLevel) {
    generationConfig.thinking_level = req.thinkingLevel;
    generationConfig.thinking_summaries = req.thinkingLevel === 'minimal' ? 'none' : 'auto';
  }

  const effectiveText =
    !req.previousInteractionId && req.fallbackHistoryText
      ? `${req.fallbackHistoryText}\n\n${req.input}`
      : req.input;

  const inputPayload: unknown =
    req.images && req.images.length > 0
      ? [
          { type: 'text', text: effectiveText },
          ...req.images.map((img) => ({
            type: 'image',
            mime_type: img.mimeType,
            data: img.data
          }))
        ]
      : effectiveText;

  const body: Record<string, unknown> = {
    model: req.modelId,
    input: inputPayload,
    stream: true,
    system_instruction: req.systemInstruction,
    generation_config: generationConfig
  };
  if (includeCodeExec) {
    body.tools = [{ type: 'code_execution' }];
  }
  if (req.previousInteractionId) {
    body.previous_interaction_id = req.previousInteractionId;
  }

  const internalController = new AbortController();
  let timedOutWaitingFirstToken = false;
  let watchdogTimer: number | null = null;
  const clearWatchdog = () => {
    if (watchdogTimer !== null) {
      window.clearTimeout(watchdogTimer);
      watchdogTimer = null;
    }
  };
  const onParentAbort = () => internalController.abort();
  if (req.signal) {
    if (req.signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    req.signal.addEventListener('abort', onParentAbort, { once: true });
  }
  if (options?.firstTokenTimeoutMs && options.firstTokenTimeoutMs > 0) {
    watchdogTimer = window.setTimeout(() => {
      timedOutWaitingFirstToken = true;
      internalController.abort();
    }, options.firstTokenTimeoutMs);
  }

  let res: Response;
  try {
    res = await fetch(INTERACTIONS_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'x-goog-api-key': req.apiKey.trim()
      },
      body: JSON.stringify(body),
      signal: internalController.signal
    });
  } catch (err: unknown) {
    clearWatchdog();
    req.signal?.removeEventListener('abort', onParentAbort);
    if (timedOutWaitingFirstToken && !req.signal?.aborted) {
      throw new AiSlowQueueError(req.modelId, options?.firstTokenTimeoutMs || 16000);
    }
    throw err;
  }

  if (!res.ok) {
    clearWatchdog();
    req.signal?.removeEventListener('abort', onParentAbort);
    const errText = await res.text().catch(() => '');

    // Gracefully drop code_execution if the chosen model (e.g. Gemma) doesn't support server tools
    if (
      res.status === 400 &&
      includeCodeExec &&
      /code_execution|tool|tools|not supported/i.test(errText)
    ) {
      return callGeminiInteractionsStream(req, includeThinkingLevel, false, options);
    }
    // Gracefully drop thinking_level if unsupported
    if (
      res.status === 400 &&
      includeThinkingLevel &&
      /thinking_level|thinking_summaries|thinking/i.test(errText)
    ) {
      return callGeminiInteractionsStream(req, false, includeCodeExec, options);
    }
    // Reset stale previous_interaction_id seamlessly
    if (
      req.previousInteractionId &&
      (res.status === 400 || res.status === 404) &&
      !/API_KEY_INVALID|api key/i.test(errText) &&
      /interaction|previous_interaction_id|not found|mismatch|model/i.test(errText)
    ) {
      return callGeminiInteractionsStream(
        { ...req, previousInteractionId: null },
        includeThinkingLevel,
        includeCodeExec,
        options
      );
    }

    throw new AiHttpError(
      res.status,
      formatApiErrorMessage(res.status, errText, req.modelId, 'gemini')
    );
  }

  const contentType = res.headers.get('content-type') || '';
  const codeExecLogs: CodeExecutionLogEntry[] = [];

  if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
    clearWatchdog();
    req.signal?.removeEventListener('abort', onParentAbort);
    const data = await res.json();
    let text = '';
    let thought = '';
    const interactionId: string | null = typeof data?.id === 'string' ? data.id : null;
    if (interactionId) req.onInteractionId?.(interactionId);

    if (Array.isArray(data?.steps)) {
      for (const step of data.steps) {
        if (step?.type === 'thought' && typeof step.summary === 'string') {
          thought += step.summary;
        } else if (step?.type === 'code_execution_call') {
          const c = step?.arguments?.code || step?.code;
          if (typeof c === 'string' && c.trim()) {
            const entry = { code: c };
            codeExecLogs.push(entry);
            req.onCodeExecLog?.(entry);
          }
        } else if (step?.type === 'code_execution_result') {
          const out =
            typeof step?.result === 'string'
              ? step.result
              : step?.result?.output || step?.output || '';
          if (typeof out === 'string' && out.trim()) {
            const entry = { output: out };
            codeExecLogs.push(entry);
            req.onCodeExecLog?.(entry);
          }
        } else if (step?.type === 'model_output' && Array.isArray(step.content)) {
          for (const part of step.content) {
            if (part?.type === 'text' && typeof part.text === 'string') {
              text += part.text;
            }
          }
        }
      }
    } else if (Array.isArray(data?.outputs)) {
      for (const out of data.outputs) {
        if (out?.type === 'text' && typeof out.text === 'string') text += out.text;
      }
    }
    if (thought) req.onThoughtDelta?.(thought);
    if (text) req.onTextDelta?.(text);
    return {
      text,
      thought,
      codeExecLogs: codeExecLogs.length > 0 ? codeExecLogs : undefined,
      interactionId,
      actualModelId: req.modelId,
      totalTokens: data?.usage?.total_tokens
    };
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Trình duyệt không hỗ trợ đọc luồng stream từ Gemini API.');
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let fullThought = '';
  let interactionId: string | null = null;
  let totalTokens: number | undefined;
  let currentEventName = '';

  const processEventLine = (eventName: string, rawData: string) => {
    const trimmed = rawData.trim();
    if (!trimmed || trimmed === '[DONE]') return;

    let payload: any;
    try {
      payload = JSON.parse(trimmed);
    } catch {
      return;
    }

    const evType = payload?.event_type || eventName || '';

    if (evType === 'interaction.created' || evType === 'interaction.start') {
      const id = payload?.interaction?.id || payload?.id;
      if (typeof id === 'string' && id) {
        interactionId = id;
        req.onInteractionId?.(id);
      }
      return;
    }

    if (evType === 'step.start' || evType === 'step.stop') {
      const step = payload?.step;
      if (step?.type === 'code_execution_call') {
        clearWatchdog();
        const code = step?.arguments?.code || step?.code;
        if (typeof code === 'string' && code.trim()) {
          const entry = { code };
          codeExecLogs.push(entry);
          req.onCodeExecLog?.(entry);
        }
      } else if (step?.type === 'code_execution_result') {
        clearWatchdog();
        const out =
          typeof step?.result === 'string'
            ? step.result
            : step?.result?.output || step?.output || '';
        if (typeof out === 'string' && out.trim()) {
          const entry = { output: out };
          codeExecLogs.push(entry);
          req.onCodeExecLog?.(entry);
        }
      }
      return;
    }

    if (evType === 'step.delta' || evType === 'content.delta' || payload?.delta) {
      const delta = payload?.delta;
      if (!delta) return;
      if (delta.type === 'text' && typeof delta.text === 'string') {
        clearWatchdog();
        fullText += delta.text;
        req.onTextDelta?.(delta.text);
      } else if (
        (delta.type === 'thought_summary' || delta.type === 'thought') &&
        typeof (delta.text || delta.thought || delta.content) === 'string'
      ) {
        clearWatchdog();
        const chunk = delta.text || delta.thought || delta.content;
        fullThought += chunk;
        req.onThoughtDelta?.(chunk);
      } else if (delta.type === 'code_execution_call') {
        clearWatchdog();
        const c = delta.arguments?.code || delta.code;
        if (typeof c === 'string' && c.trim()) {
          const entry = { code: c };
          codeExecLogs.push(entry);
          req.onCodeExecLog?.(entry);
        }
      } else if (delta.type === 'code_execution_result') {
        clearWatchdog();
        const out =
          typeof delta.result === 'string' ? delta.result : delta.result?.output || delta.output;
        if (typeof out === 'string' && out.trim()) {
          const entry = { output: out };
          codeExecLogs.push(entry);
          req.onCodeExecLog?.(entry);
        }
      }
      return;
    }

    if (evType === 'interaction.completed' || evType === 'interaction.complete') {
      const id = payload?.interaction?.id || payload?.id;
      if (typeof id === 'string' && id && !interactionId) {
        interactionId = id;
        req.onInteractionId?.(id);
      }
      const tokens = payload?.interaction?.usage?.total_tokens ?? payload?.usage?.total_tokens;
      if (typeof tokens === 'number') totalTokens = tokens;

      if (Array.isArray(payload?.interaction?.steps)) {
        for (const step of payload.interaction.steps) {
          if (step?.type === 'code_execution_call' && codeExecLogs.every((e) => !e.code)) {
            const c = step?.arguments?.code || step?.code;
            if (typeof c === 'string' && c.trim()) {
              const entry = { code: c };
              codeExecLogs.push(entry);
              req.onCodeExecLog?.(entry);
            }
          } else if (
            step?.type === 'code_execution_result' &&
            codeExecLogs.every((e) => !e.output)
          ) {
            const out =
              typeof step?.result === 'string'
                ? step.result
                : step?.result?.output || step?.output || '';
            if (typeof out === 'string' && out.trim()) {
              const entry = { output: out };
              codeExecLogs.push(entry);
              req.onCodeExecLog?.(entry);
            }
          }
          if (!fullText && step?.type === 'model_output' && Array.isArray(step.content)) {
            for (const part of step.content) {
              if (part?.type === 'text' && typeof part.text === 'string') {
                fullText += part.text;
                req.onTextDelta?.(part.text);
              }
            }
          }
        }
      }
      if (!fullText && Array.isArray(payload?.interaction?.outputs)) {
        for (const out of payload.interaction.outputs) {
          if (out?.type === 'text' && typeof out.text === 'string') {
            fullText += out.text;
            req.onTextDelta?.(out.text);
          }
        }
      }
      return;
    }

    if (evType === 'error' || payload?.error) {
      const errMsg = payload?.error?.message || 'Gemini trả về lỗi trong quá trình xử lý.';
      throw new Error(errMsg);
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? '';

      for (const line of lines) {
        if (line.startsWith('event:')) {
          currentEventName = line.slice(6).trim();
        } else if (line.startsWith('data:')) {
          processEventLine(currentEventName, line.slice(5));
        } else if (line.trim() === '') {
          currentEventName = '';
        }
      }
    }

    if (buffer.trim().startsWith('data:')) {
      processEventLine(currentEventName, buffer.trim().slice(5));
    }
  } catch (err: unknown) {
    if (timedOutWaitingFirstToken && !req.signal?.aborted) {
      throw new AiSlowQueueError(req.modelId, options?.firstTokenTimeoutMs || 16000);
    }
    throw err;
  } finally {
    clearWatchdog();
    req.signal?.removeEventListener('abort', onParentAbort);
  }

  return {
    text: fullText,
    thought: fullThought,
    codeExecLogs: codeExecLogs.length > 0 ? codeExecLogs : undefined,
    interactionId,
    actualModelId: req.modelId,
    totalTokens
  };
}

/* ==================== OPENAI-COMPATIBLE STREAMER (OPENROUTER / DEEPSEEK / GROQ / CUSTOM) ==================== */

async function callOpenAiCompatibleStream(req: StreamGeminiRequest): Promise<StreamGeminiResult> {
  const provider = req.provider || 'openrouter';
  const preset = getProviderPreset(provider);
  let endpoint = (req.baseUrl || preset.baseUrl).trim();
  if (endpoint && !endpoint.endsWith('/chat/completions') && !endpoint.includes('/chat/completions')) {
    endpoint = `${endpoint.replace(/\/+$/, '')}/chat/completions`;
  }

  const effectiveText = req.fallbackHistoryText
    ? `${req.fallbackHistoryText}\n\n${req.input}`
    : req.input;

  const userContent: unknown =
    req.images && req.images.length > 0
      ? [
          { type: 'text', text: effectiveText },
          ...req.images.map((img) => ({
            type: 'image_url',
            image_url: { url: `data:${img.mimeType};base64,${img.data}` }
          }))
        ]
      : effectiveText;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'text/event-stream'
  };
  if (req.apiKey.trim()) {
    headers.Authorization = `Bearer ${req.apiKey.trim()}`;
  }
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] =
      typeof window !== 'undefined' ? window.location.origin : 'https://codewithyou.app';
    headers['X-Title'] = 'Code With You IDE';
  }

  const isFastLevel = req.thinkingLevel === 'minimal' || req.thinkingLevel === 'low';
  const body: Record<string, unknown> = {
    model: req.modelId,
    stream: true,
    temperature: 0.25,
    max_tokens: isFastLevel ? 4096 : 8192,
    messages: [
      { role: 'system', content: req.systemInstruction },
      { role: 'user', content: userContent }
    ]
  };

  const res = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    signal: req.signal
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new AiHttpError(
      res.status,
      formatApiErrorMessage(res.status, errText, req.modelId, provider)
    );
  }

  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json') && !contentType.includes('event-stream')) {
    const data = await res.json();
    const msg = data?.choices?.[0]?.message;
    const text = typeof msg?.content === 'string' ? msg.content : '';
    const thought = typeof msg?.reasoning_content === 'string' ? msg.reasoning_content : '';
    if (thought) req.onThoughtDelta?.(thought);
    if (text) req.onTextDelta?.(text);
    return {
      text,
      thought,
      interactionId: null,
      actualModelId: req.modelId,
      totalTokens: data?.usage?.total_tokens
    };
  }

  const reader = res.body?.getReader();
  if (!reader) {
    throw new Error('Trình duyệt không hỗ trợ đọc luồng stream SSE.');
  }

  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';
  let fullThought = '';
  let totalTokens: number | undefined;

  // Support inline <think>...</think> tags emitted by Qwen QwQ / DeepSeek-R1 distill on Groq/OpenRouter
  let insideThinkTag = false;
  let tagCarry = '';

  const emitTextWithThinkParsing = (rawChunk: string) => {
    let chunk = tagCarry + rawChunk;
    tagCarry = '';

    while (chunk.length > 0) {
      if (insideThinkTag) {
        const endIdx = chunk.indexOf('</think>');
        if (endIdx !== -1) {
          const thoughtPart = chunk.slice(0, endIdx);
          if (thoughtPart) {
            fullThought += thoughtPart;
            req.onThoughtDelta?.(thoughtPart);
          }
          insideThinkTag = false;
          chunk = chunk.slice(endIdx + 8);
        } else {
          // Hold possible partial closing tag at end
          const safeLen = Math.max(0, chunk.length - 8);
          if (safeLen > 0) {
            const thoughtPart = chunk.slice(0, safeLen);
            fullThought += thoughtPart;
            req.onThoughtDelta?.(thoughtPart);
          }
          tagCarry = chunk.slice(safeLen);
          break;
        }
      } else {
        const startIdx = chunk.indexOf('<think>');
        if (startIdx !== -1) {
          const before = chunk.slice(0, startIdx);
          if (before) {
            fullText += before;
            req.onTextDelta?.(before);
          }
          insideThinkTag = true;
          chunk = chunk.slice(startIdx + 7);
        } else {
          const safeLen = Math.max(0, chunk.length - 7);
          if (safeLen > 0) {
            const outPart = chunk.slice(0, safeLen);
            fullText += outPart;
            req.onTextDelta?.(outPart);
          }
          tagCarry = chunk.slice(safeLen);
          break;
        }
      }
    }
  };

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const dataStr = trimmed.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      let payload: any;
      try {
        payload = JSON.parse(dataStr);
      } catch {
        continue;
      }
      if (payload?.error?.message) {
        throw new Error(String(payload.error.message));
      }
      if (typeof payload?.usage?.total_tokens === 'number') {
        totalTokens = payload.usage.total_tokens;
      }
      const delta = payload?.choices?.[0]?.delta;
      if (!delta) continue;
      const reasoning = delta.reasoning_content ?? delta.reasoning;
      if (typeof reasoning === 'string' && reasoning) {
        fullThought += reasoning;
        req.onThoughtDelta?.(reasoning);
      }
      if (typeof delta.content === 'string' && delta.content) {
        emitTextWithThinkParsing(delta.content);
      }
    }
  }

  if (tagCarry) {
    if (insideThinkTag) {
      fullThought += tagCarry;
      req.onThoughtDelta?.(tagCarry);
    } else {
      fullText += tagCarry;
      req.onTextDelta?.(tagCarry);
    }
  }

  return {
    text: fullText,
    thought: fullThought,
    interactionId: null,
    actualModelId: req.modelId,
    totalTokens
  };
}

/* ==================== UNIFIED ENTRY POINT WITH SMART RETRY & KEY ROTATION ==================== */

export async function streamGeminiInteraction(
  req: StreamGeminiRequest
): Promise<StreamGeminiResult> {
  const provider = req.provider || 'gemini';

  // Route OpenRouter / DeepSeek / Groq / Custom OpenAI directly
  if (provider !== 'gemini') {
    const preset = getProviderPreset(provider);
    if (!req.apiKey.trim() && !(req.baseUrl || '').includes('localhost')) {
      throw new Error(`Bạn chưa nhập API Key cho ${preset.label}.`);
    }
    try {
      return await callOpenAiCompatibleStream(req);
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') throw err;
      // If a specific OpenRouter :free model was retired (404, NOT privacy) or rate-limited (429/503),
      // seamlessly fall back to OpenRouter's official always-live free router (`openrouter/free`)!
      const isNonPrivacy404 =
        err instanceof AiHttpError &&
        err.status === 404 &&
        !/data policy|privacy|publication/i.test(err.message);
      const isFreeUpstreamBusy =
        err instanceof AiHttpError && (err.status === 429 || err.status === 503);
      if (
        provider === 'openrouter' &&
        req.modelId !== 'openrouter/free' &&
        req.modelId.endsWith(':free') &&
        (isNonPrivacy404 || isFreeUpstreamBusy)
      ) {
        req.onModelFallback?.(
          'openrouter/free',
          isNonPrivacy404
            ? `"${req.modelId}" đã ngừng cấp Free — tự chuyển sang OpenRouter Auto (Free)`
            : `"${req.modelId}" đang nghẽn — tự chuyển sang OpenRouter Auto (Free)`
        );
        return callOpenAiCompatibleStream({ ...req, modelId: 'openrouter/free' });
      }
      throw err;
    }
  }

  // Gemini Interactions API with multi-key rotation, smart primary retry & thinking-preserving fallback
  const keyPool = parseGeminiApiKeyPool(req.apiKey, req.extraApiKeys);
  if (keyPool.length === 0) {
    throw new Error('Bạn chưa nhập Gemini API Key. Hãy dán khóa miễn phí từ Google AI Studio để bắt đầu.');
  }

  const primaryMeta = getModelMeta(req.modelId, 'gemini');
  const wantCodeExec = Boolean(req.enableCodeExecution && primaryMeta.supportsCodeExecution);
  const now = Date.now();
  const isPrimaryCoolingDown = (overloadedUntilMap.get(req.modelId) ?? 0) > now;

  // High-IQ fallback chain: NEVER downgrade to flash-lite unless user opted into `allowLiteFallback`!
  const baseFallbacks = ['gemini-3.8-flash', 'gemma-4-31b-it', 'gemma-4-26b-a4b-it'];
  if (req.allowLiteFallback) {
    baseFallbacks.push('gemini-3.5-flash-lite');
  }
  const fallbackOrder = baseFallbacks.filter((id) => id !== req.modelId);

  const primaryTimeoutMs =
    req.thinkingLevel === 'high'
      ? 40000
      : req.thinkingLevel === 'medium'
        ? 26000
        : req.thinkingLevel === 'low'
          ? 18000
          : 12000;

  // Helper: attempt a model across available Gemini API keys (auto-rotates key on 429!)
  const tryModelAcrossKeys = async (
    targetModelId: string,
    targetReq: StreamGeminiRequest,
    timeoutMs?: number
  ): Promise<StreamGeminiResult> => {
    const meta = getModelMeta(targetModelId, 'gemini');
    const useCodeExec = Boolean(targetReq.enableCodeExecution && meta.supportsCodeExecution);
    let lastErr: unknown = null;

    for (let kIdx = 0; kIdx < keyPool.length; kIdx++) {
      try {
        return await callGeminiInteractionsStream(
          {
            ...targetReq,
            modelId: targetModelId,
            apiKey: keyPool[kIdx],
            previousInteractionId: kIdx === 0 ? targetReq.previousInteractionId : null
          },
          meta.supportsThinking,
          useCodeExec,
          timeoutMs ? { firstTokenTimeoutMs: timeoutMs } : undefined
        );
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') throw err;
        lastErr = err;
        // Rotate to next backup API key ONLY on 429 rate-limit!
        if (err instanceof AiHttpError && err.status === 429 && kIdx < keyPool.length - 1) {
          continue;
        }
        throw err;
      }
    }
    throw lastErr;
  };

  // If primary recently 503'd within 30s, immediately try smart thinking-capable fallback first
  if (isPrimaryCoolingDown) {
    for (const fbId of fallbackOrder) {
      if ((overloadedUntilMap.get(fbId) ?? 0) > now) continue;
      try {
        const fbMeta = getModelMeta(fbId, 'gemini');
        req.onModelFallback?.(
          fbId,
          `${primaryMeta.shortLabel} vừa nghẽn 503 — chuyển nhanh sang ${fbMeta.shortLabel}`
        );
        return await tryModelAcrossKeys(
          fbId,
          { ...req, previousInteractionId: null },
          primaryTimeoutMs
        );
      } catch (fbErr: unknown) {
        if ((fbErr as { name?: string })?.name === 'AbortError') throw fbErr;
        if (fbErr instanceof AiHttpError && (fbErr.status === 503 || fbErr.status === 429)) {
          overloadedUntilMap.set(fbId, Date.now() + 30000);
        }
      }
    }
  }

  try {
    const res = await tryModelAcrossKeys(req.modelId, req, primaryTimeoutMs);
    overloadedUntilMap.delete(req.modelId);
    return res;
  } catch (err: unknown) {
    if ((err as { name?: string })?.name === 'AbortError') throw err;

    // Smart 1-beat retry on the EXACT same primary model for transient 503 before giving up!
    if (err instanceof AiHttpError && (err.status === 503 || err.status === 500)) {
      await sleepWithAbort(1400, req.signal);
      try {
        const retried = await tryModelAcrossKeys(req.modelId, req, primaryTimeoutMs);
        overloadedUntilMap.delete(req.modelId);
        return retried;
      } catch (retryErr: unknown) {
        if ((retryErr as { name?: string })?.name === 'AbortError') throw retryErr;
        err = retryErr;
      }
    }

    const isSlowQueue = err instanceof AiSlowQueueError;
    const httpStatus = err instanceof AiHttpError ? err.status : 0;
    const isTransient = isSlowQueue || httpStatus === 503 || httpStatus === 429 || httpStatus === 500;
    if (!isTransient) throw err;

    if (httpStatus === 503 || httpStatus === 500) {
      overloadedUntilMap.set(req.modelId, Date.now() + 30000);
    }

    const reasonTag = isSlowQueue
      ? 'chờ quá lâu (Timeout)'
      : httpStatus === 429
        ? 'chạm giới hạn lượt phút (429)'
        : `đang quá tải (${httpStatus})`;

    for (const fbId of fallbackOrder) {
      try {
        const fbMeta = getModelMeta(fbId, 'gemini');
        req.onModelFallback?.(
          fbId,
          `${primaryMeta.shortLabel} ${reasonTag} — chuyển sang ${fbMeta.shortLabel}`
        );
        return await tryModelAcrossKeys(
          fbId,
          { ...req, previousInteractionId: null },
          primaryTimeoutMs
        );
      } catch (fbErr: unknown) {
        if ((fbErr as { name?: string })?.name === 'AbortError') throw fbErr;
        if (fbErr instanceof AiHttpError && (fbErr.status === 503 || fbErr.status === 429)) {
          overloadedUntilMap.set(fbId, Date.now() + 30000);
        }
      }
    }

    // Re-throw the real descriptive error (429 / 503 / Timeout) if no allowed fallback succeeded
    void wantCodeExec;
    throw err;
  }
}

/** Live catalog fetcher for currently active `:free` OpenRouter models (cached 15 min, 0 auth needed). */
let openRouterLiveCache: { at: number; models: GeminiModelInfo[] } | null = null;

export async function fetchLiveOpenRouterFreeModels(): Promise<GeminiModelInfo[]> {
  if (openRouterLiveCache && Date.now() - openRouterLiveCache.at < 15 * 60 * 1000) {
    return openRouterLiveCache.models;
  }
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models');
    if (!res.ok) return [];
    const data = await res.json();
    const rawList: any[] = Array.isArray(data?.data) ? data.data : [];
    const freeEntries = rawList.filter((m) => {
      const id = String(m?.id || '');
      const promptPrice = Number(m?.pricing?.prompt ?? 1);
      return id.endsWith(':free') || (promptPrice === 0 && id.includes('/'));
    });

    const priorityScore = (id: string) => {
      const s = id.toLowerCase();
      if (s.includes('coder') || s.includes('code')) return 100;
      if (s.includes('deepseek')) return 95;
      if (s.includes('qwen')) return 90;
      if (s.includes('gemini') || s.includes('gemma')) return 85;
      if (s.includes('llama')) return 80;
      if (s.includes('mistral') || s.includes('nemotron')) return 75;
      return 50;
    };

    const sorted = freeEntries
      .filter((m) => m?.id !== 'openrouter/free')
      .sort((a, b) => {
        const diff = priorityScore(String(b.id)) - priorityScore(String(a.id));
        if (diff !== 0) return diff;
        return Number(b.context_length || 0) - Number(a.context_length || 0);
      })
      .slice(0, 8)
      .map((m): GeminiModelInfo => {
        const id = String(m.id);
        const rawName = String(m.name || id)
          .replace(/\s*\(free\)\s*/i, '')
          .trim();
        const shortLabel =
          rawName.split(':').pop()?.trim().slice(0, 15) || id.split('/').pop()?.slice(0, 14) || 'Free';
        const ctxK = m.context_length ? `${Math.round(Number(m.context_length) / 1000)}K ctx` : 'Free';
        return {
          id,
          label: `${rawName} (Free)`,
          shortLabel,
          tier: 'free',
          tierLabel: `Live · ${ctxK}`,
          description: id,
          accent: '#34D399',
          supportsThinking: /r1|reason|think|qwq|qwen3/i.test(id)
        };
      });

    openRouterLiveCache = { at: Date.now(), models: sorted };
    return sorted;
  } catch {
    return [];
  }
}

/** Convenience wrapper that automatically reads provider/key/model/flags from AiSettings */
export async function streamAiWithSettings(
  settings: AiSettings,
  req: Omit<
    StreamGeminiRequest,
    'apiKey' | 'extraApiKeys' | 'provider' | 'baseUrl' | 'modelId' | 'enableCodeExecution' | 'allowLiteFallback'
  > & { modelId?: string; enableCodeExecution?: boolean }
): Promise<StreamGeminiResult> {
  const provider = resolveActiveProvider(settings);
  const preset = getProviderPreset(provider);
  return streamGeminiInteraction({
    ...req,
    provider,
    apiKey: resolveEffectiveApiKey(settings),
    extraApiKeys: provider === 'gemini' ? settings.extraApiKeys : undefined,
    baseUrl: provider === 'gemini' ? undefined : settings.providerBaseUrl?.trim() || preset.baseUrl,
    modelId: req.modelId || resolveEffectiveModelId(settings),
    enableCodeExecution: req.enableCodeExecution ?? settings.enableCodeExecution ?? true,
    allowLiteFallback: settings.allowLiteFallback ?? false
  });
}
