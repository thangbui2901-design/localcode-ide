import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  Square,
  RotateCcw,
  KeyRound,
  X,
  ChevronDown,
  Check,
  Copy,
  FileCode2,
  Terminal,
  FileText,
  GraduationCap,
  Zap,
  Bug,
  Lightbulb,
  Gauge,
  FlaskConical,
  Eye,
  EyeOff,
  ExternalLink,
  Brain,
  ChevronRight,
  GitCompare,
  ArrowDownToLine,
  Wand2,
  ImagePlus,
  Code2,
  ScanText,
  ShieldAlert,
  FolderKanban,
  Sparkles,
  CheckCircle2,
  Play,
  Globe,
  Images,
  Mic,
  MicOff
} from 'lucide-react';
import {
  authenticateNativeBiometric,
  isBiometricSecretsLockEnabled,
  isNativeIpadBridgeAvailable,
  pickImageAndRecognizeTextNative,
  scanNativeDocumentText,
  startNativeSpeechRecognition,
  stopNativeSpeechRecognition,
  subscribeNativeSpeechEvents
} from '../../utils/nativeIpadBridge';
import { hapticLight, hapticSuccess } from '../../utils/iosNative';
import {
  AI_PROVIDERS,
  AiAssistantMode,
  AiProviderId,
  AiSettings,
  AiThinkingLevel,
  CodeExecutionLogEntry,
  GeminiImageAttachment,
  GeminiModelInfo,
  buildIdeSystemInstruction,
  fetchLiveOpenRouterFreeModels,
  getModelMeta,
  getProviderPreset,
  hasConfiguredAiKey,
  resolveActiveProvider,
  resolveEffectiveApiKey,
  resolveEffectiveModelId,
  streamAiWithSettings
} from '../../services/geminiAi';
import {
  AiBigOAnalysis,
  AiEdgeCaseTest,
  analyzeCppComplexityAndRisks,
  generateAiEdgeCaseTests
} from '../../services/aiDsaCoach';
import {
  AutoFixJudgeSummary,
  AutoFixLoopResult,
  AutoFixRoundLog,
  runCppAutoFixToAcLoop
} from '../../services/aiAutoFixLoop';
import { IdeDiagnostic, TestCaseItem, TestCaseResult, WorkspaceFile } from '../../types/ide';
import type { ActiveSeason } from '../../utils/visualPrefs';
import { TerminalChunk } from '../BottomPanel';
import type { EditorCodeSelection } from '../CodeEditor';
import { useI18n } from '../../utils/i18n';
import { islandLiveActions } from '../../utils/islandLiveStore';

export interface AiAutoPromptRequest {
  id: number;
  prompt: string;
  coachAction?: 'big-o' | 'edge-tests' | 'auto-fix';
  includeCode?: boolean;
  includeConsole?: boolean;
  includeNotes?: boolean;
  includeTests?: boolean;
  forceMode?: AiAssistantMode;
  draftOnly?: boolean;
  attachedImage?: {
    mimeType: string;
    data: string;
    previewUrl: string;
    thumbUrl: string;
    resolution?: 'low' | 'medium' | 'high';
  };
  attachedImages?: Array<{
    mimeType: string;
    data: string;
    previewUrl: string;
    thumbUrl: string;
    resolution?: 'low' | 'medium' | 'high';
  }>;
}

interface AiAssistantPaneProps {
  activeFile: WorkspaceFile | null;
  activeCode: string;
  codeSelection?: EditorCodeSelection | null;
  projectKey: string;
  logs: TerminalChunk[];
  diagnostics: IdeDiagnostic[];
  testCases?: TestCaseItem[];
  testResults?: Record<string, TestCaseResult>;
  workspaceFiles?: WorkspaceFile[];
  activeSeason?: ActiveSeason;
  settings: AiSettings;
  onUpdateSettings: (patch: Partial<AiSettings>) => void;
  onApplyCodeToFile: (code: string, openDiffAfter?: boolean) => void;
  onPreviewAiDiff?: (code: string) => void;
  onInsertCodeAtCursor: (code: string) => void;
  onOpenDiffViewer: () => void;
  onClose: () => void;
  autoPrompt?: AiAutoPromptRequest | null;
  onConsumeAutoPrompt?: (id: number) => void;
  onImportAiTests?: (
    tests: Array<{ name: string; input: string; expectedOutput: string }>,
    runAfter?: boolean
  ) => void;
  onEvaluateCandidateCode?: (code: string) => Promise<AutoFixJudgeSummary>;
  onApplyVerifiedFix?: (code: string, results: Record<string, TestCaseResult>) => void;
  isSheet?: boolean;
}

interface PendingImageItem {
  id: string;
  mimeType: string;
  data: string;
  previewUrl: string;
  thumbUrl: string;
  resolution?: 'low' | 'medium' | 'high';
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  thought?: string;
  codeExecLogs?: CodeExecutionLogEntry[];
  modelId?: string;
  providerId?: AiProviderId;
  fallbackNotice?: string;
  retryPrompt?: string;
  contextTags?: string[];
  imageThumbs?: string[];
  totalTokens?: number;
  error?: string;
  streaming?: boolean;
}

interface PersistedChatSession {
  messages: ChatMessage[];
  interactionId: string | null;
  interactionModelId: string | null;
}

function chatStorageKeyFor(projectKey: string): string {
  return `localcode.ai.chat.v1::${projectKey || 'default'}`;
}

function loadPersistedChat(projectKey: string): PersistedChatSession {
  try {
    const raw = localStorage.getItem(chatStorageKeyFor(projectKey));
    if (!raw) return { messages: [], interactionId: null, interactionModelId: null };
    const parsed = JSON.parse(raw) as Partial<PersistedChatSession>;
    const msgs = Array.isArray(parsed.messages)
      ? parsed.messages
          .filter(
            (m) =>
              m &&
              (m.role === 'user' || m.role === 'assistant') &&
              (m.role === 'user' || Boolean(m.text?.trim()) || Boolean(m.error))
          )
          .map((m) => ({ ...m, streaming: false }))
          .slice(-20)
      : [];
    return {
      messages: msgs,
      interactionId: typeof parsed.interactionId === 'string' ? parsed.interactionId : null,
      interactionModelId:
        typeof parsed.interactionModelId === 'string' ? parsed.interactionModelId : null
    };
  } catch {
    return { messages: [], interactionId: null, interactionModelId: null };
  }
}

function savePersistedChat(projectKey: string, session: PersistedChatSession): void {
  try {
    const cleanMessages = session.messages
      .filter((m) => !m.streaming && (m.text.trim() || m.error || (m.imageThumbs && m.imageThumbs.length > 0)))
      .slice(-20)
      .map((m) => ({
        ...m,
        streaming: false,
        imageThumbs: m.imageThumbs?.slice(0, 2)
      }));
    localStorage.setItem(
      chatStorageKeyFor(projectKey),
      JSON.stringify({
        messages: cleanMessages,
        interactionId: session.interactionId,
        interactionModelId: session.interactionModelId
      })
    );
  } catch {
    try {
      const lite = session.messages
        .filter((m) => !m.streaming && (m.text.trim() || m.error))
        .slice(-14)
        .map(({ imageThumbs: _drop, ...rest }) => ({ ...rest, streaming: false }));
      localStorage.setItem(
        chatStorageKeyFor(projectKey),
        JSON.stringify({
          messages: lite,
          interactionId: session.interactionId,
          interactionModelId: session.interactionModelId
        })
      );
    } catch {
      // Ignore storage quota
    }
  }
}

function buildRecentHistoryContext(messages: ChatMessage[]): string {
  const recent = messages
    .filter((m) => !m.streaming && !m.error && m.text.trim().length > 0)
    .slice(-6);
  if (recent.length === 0) return '';
  const lines = recent.map((m) => {
    const speaker = m.role === 'user' ? 'Người dùng' : 'Trợ lý';
    const body = m.text.length > 1000 ? `${m.text.slice(0, 1000)}...` : m.text;
    return `${speaker}: ${body}`;
  });
  return `[TÓM TẮT NGỮ CẢNH HỘI THOẠI TRƯỚC ĐÓ]\n${lines.join('\n\n')}`;
}

/** Add exact 1-based line numbers so AI cites exact line numbers without guessing */
function formatCodeWithLineNumbers(code: string, maxChars = 14000): string {
  const truncated = code.length > maxChars ? `${code.slice(0, maxChars)}\n// ... (đã rút gọn)` : code;
  const lines = truncated.split('\n');
  const padWidth = String(lines.length).length;
  return lines.map((line, i) => `${String(i + 1).padStart(padWidth, ' ')} | ${line}`).join('\n');
}

function compressImageFileForGemini(file: File): Promise<PendingImageItem | null> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const maxDim = 1280;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * scale));
          const h = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const jpegUrl = canvas.toDataURL('image/jpeg', 0.84);
          const base64Data = jpegUrl.replace(/^data:image\/jpeg;base64,/, '');

          const thumbMax = 180;
          const tScale = Math.min(1, thumbMax / Math.max(img.width, img.height));
          const tCanvas = document.createElement('canvas');
          tCanvas.width = Math.max(1, Math.round(img.width * tScale));
          tCanvas.height = Math.max(1, Math.round(img.height * tScale));
          const tCtx = tCanvas.getContext('2d');
          let thumbUrl = jpegUrl;
          if (tCtx) {
            tCtx.fillStyle = '#FFFFFF';
            tCtx.fillRect(0, 0, tCanvas.width, tCanvas.height);
            tCtx.drawImage(img, 0, 0, tCanvas.width, tCanvas.height);
            thumbUrl = tCanvas.toDataURL('image/jpeg', 0.72);
          }

          resolve({
            id: `img_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            mimeType: 'image/jpeg',
            data: base64Data,
            previewUrl: jpegUrl,
            thumbUrl
          });
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

/** 4-point Gemini Star Mark harmonized with active theme */
const GeminiMark: React.FC<{ size?: number; className?: string }> = ({
  size = 18,
  className = ''
}) => (
  <svg viewBox="0 0 24 24" width={size} height={size} className={className} fill="none">
    <defs>
      <linearGradient id="cwyThemeAiGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="var(--accent-primary)" />
        <stop offset="100%" stopColor="var(--accent-secondary)" />
      </linearGradient>
    </defs>
    <path
      d="M12 2.2C12.88 7.25 16.75 11.12 21.8 12C16.75 12.88 12.88 16.75 12 21.8C11.12 16.75 7.25 12.88 2.2 12C7.25 11.12 11.12 7.25 12 2.2Z"
      fill="url(#cwyThemeAiGrad)"
    />
  </svg>
);

/** Animated Tech-Cartoon AI Companion Mascot (Matches HomeScreen Streak Cyber-Bot!) */
const AiCompanionMascot: React.FC<{ mode: AiAssistantMode }> = ({ mode }) => {
  const c1 = mode === 'critic' ? '#FB7185' : mode === 'coder' ? '#38BDF8' : '#34D399';
  const c2 = mode === 'critic' ? '#F59E0B' : mode === 'coder' ? '#818CF8' : '#0EA5E9';

  return (
    <svg viewBox="0 0 88 88" className="w-[74px] h-[74px] mx-auto overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id="aiBotBodyGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
        <radialGradient id="aiBotAuraGrad" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={c1} stopOpacity="0.45" />
          <stop offset="100%" stopColor={c2} stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Breathing Cyber Aura */}
      <circle cx="44" cy="46" r="35" fill="url(#aiBotAuraGrad)" className="arena-glow-pulse" />

      {/* Orbiting Hologram Ring */}
      <g className="arena-orbit-spin">
        <circle
          cx="44"
          cy="46"
          r="34"
          fill="none"
          stroke={c1}
          strokeWidth="1.4"
          strokeDasharray="6 6 2 6"
          opacity="0.52"
        />
        <circle cx="78" cy="46" r="3" fill={c1} />
        <circle cx="16" cy="26" r="2.2" fill={c2} />
      </g>

      {/* Floating Tech-Cartoon Gemini Companion */}
      <g className="arena-mascot-float">
        {/* Gemini 4-point Star Crest Antenna */}
        <path
          d="M44 7 C44.7 10.6 47.4 13.3 51 14 C47.4 14.7 44.7 17.4 44 21 C43.3 17.4 40.6 14.7 37 14 C40.6 13.3 43.3 10.6 44 7 Z"
          fill={c1}
        />

        {/* Rounded Glossy Head */}
        <rect x="22" y="23" width="44" height="39" rx="18" fill="url(#aiBotBodyGrad)" />
        {/* Specular Cartoon Shine */}
        <ellipse
          cx="34"
          cy="29.5"
          rx="6"
          ry="2.5"
          transform="rotate(-18 34 29.5)"
          fill="#FFFFFF"
          opacity="0.46"
        />

        {/* Cyber Ear Pods */}
        <rect x="17.5" y="37" width="5" height="12" rx="2.5" fill="#0F172A" opacity="0.72" />
        <rect x="65.5" y="37" width="5" height="12" rx="2.5" fill="#0F172A" opacity="0.72" />

        {/* Dark Glass Visor */}
        <rect x="27.5" y="33" width="33" height="21" rx="10" fill="#091319" />

        {/* Blinking Neon Eyes */}
        <g className="arena-mascot-blink">
          <rect x="34" y="38.5" width="5" height="7" rx="2.5" fill={c1} />
          <rect x="49" y="38.5" width="5" height="7" rx="2.5" fill={c1} />
          <circle cx="35.6" cy="40.3" r="1.2" fill="#FFFFFF" />
          <circle cx="50.6" cy="40.3" r="1.2" fill="#FFFFFF" />
        </g>

        {/* Cute Smile / Focused Visor Line */}
        {mode === 'critic' ? (
          <path
            d="M40.5 48.2 L47.5 48.2"
            stroke="#FDA4AF"
            strokeWidth="1.9"
            strokeLinecap="round"
          />
        ) : (
          <path
            d="M40.2 47.4 Q 44 50.8, 47.8 47.4"
            fill="none"
            stroke="#A7F3D0"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        )}
      </g>
    </svg>
  );
};

function readProblemNotesText(projectKey: string): string {
  try {
    const raw = localStorage.getItem(`localcode.ipad.notes.v1::${projectKey || 'default'}`);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    const md = typeof parsed?.markdown === 'string' ? parsed.markdown.trim() : '';
    if (!md || md.startsWith('# Ghi chú & Đề bài\n\nDán đề bài LeetCode')) return '';
    return md;
  } catch {
    return '';
  }
}

function formatMathText(raw: string): React.ReactNode {
  const cleaned = raw
    .trim()
    .replace(/\\text\{([^}]+)\}/g, '$1')
    .replace(/\\mathrm\{([^}]+)\}/g, '$1')
    .replace(/\\mathbf\{([^}]+)\}/g, '$1')
    .replace(/\\mathcal\{([^}]+)\}/g, '$1')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\log\b/g, 'log')
    .replace(/\\ln\b/g, 'ln')
    .replace(/\\min\b/g, 'min')
    .replace(/\\max\b/g, 'max')
    .replace(/\\bmod\b|\\mod\b/g, 'mod')
    .replace(/\\leq?|\\leqslant/g, '≤')
    .replace(/\\geq?|\\geqslant/g, '≥')
    .replace(/\\neq|\\ne\b/g, '≠')
    .replace(/\\approx/g, '≈')
    .replace(/\\times/g, '×')
    .replace(/\\cdot/g, '·')
    .replace(/\\pm/g, '±')
    .replace(/\\infty/g, '∞')
    .replace(/\\rightarrow|\\to\b/g, '→')
    .replace(/\\leftarrow/g, '←')
    .replace(/\\Rightarrow/g, '⇒')
    .replace(/\\Leftrightarrow/g, '⇔')
    .replace(/\\sum\b/g, '∑')
    .replace(/\\prod\b/g, '∏')
    .replace(/\\in\b/g, '∈')
    .replace(/\\notin\b/g, '∉')
    .replace(/\\subset/g, '⊂')
    .replace(/\\cup/g, '∪')
    .replace(/\\cap/g, '∩')
    .replace(/\\alpha/g, 'α')
    .replace(/\\beta/g, 'β')
    .replace(/\\gamma/g, 'γ')
    .replace(/\\delta/g, 'δ')
    .replace(/\\epsilon|\\varepsilon/g, 'ε')
    .replace(/\\theta/g, 'θ')
    .replace(/\\Theta/g, 'Θ')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\\omega/g, 'ω')
    .replace(/\\lambda/g, 'λ')
    .replace(/\\pi/g, 'π')
    .replace(/\\ldots|\\dots/g, '…')
    .replace(/\\left|\\right/g, '')
    .replace(/\\,|\\;|\\:|\\!/g, ' ')
    .replace(/\\([{}[\]_])/g, '$1')
    .replace(/\s+/g, ' ');

  const nodes: React.ReactNode[] = [];
  const subSupRegex = /(\^(?:\{[^}]+\}|[a-zA-Z0-9+-])|_(?:\{[^}]+\}|[a-zA-Z0-9+-]))/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = subSupRegex.exec(cleaned)) !== null) {
    if (m.index > last) nodes.push(cleaned.slice(last, m.index));
    const tok = m[0];
    const body = tok.slice(1).replace(/^\{|\}$/g, '');
    if (tok.startsWith('^')) {
      nodes.push(
        <sup key={`sup-${k++}`} className="text-[0.76em] leading-none">
          {body}
        </sup>
      );
    } else {
      nodes.push(
        <sub key={`sub-${k++}`} className="text-[0.76em] leading-none">
          {body}
        </sub>
      );
    }
    last = m.index + tok.length;
  }
  if (last < cleaned.length) nodes.push(cleaned.slice(last));
  return nodes;
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const tokenRegex = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|\$\$[^$]+\$\$|\$(?!\s)[^$\n]+?(?<!\s)\$|\\\([^)\n]+\\\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`c-${keyIdx++}`}
          style={{
            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 11%, transparent)',
            color: 'var(--accent-primary)'
          }}
          className="px-1.5 py-[1px] rounded-md font-mono text-[11.5px] font-medium"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-bold" style={{ color: 'var(--text-primary)' }}>
          {renderInlineMarkdown(token.slice(2, -2))}
        </strong>
      );
    } else if (
      (token.startsWith('$$') && token.endsWith('$$')) ||
      (token.startsWith('$') && token.endsWith('$')) ||
      (token.startsWith('\\(') && token.endsWith('\\)'))
    ) {
      const inner = token.startsWith('$$')
        ? token.slice(2, -2)
        : token.startsWith('\\(')
          ? token.slice(2, -2)
          : token.slice(1, -1);
      parts.push(
        <span
          key={`m-${keyIdx++}`}
          style={{
            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 10%, var(--bg-panel-alt))',
            color: 'var(--text-primary)'
          }}
          className="px-1.5 py-0.5 rounded-md font-mono text-[11.5px] font-semibold"
        >
          {formatMathText(inner)}
        </span>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`i-${keyIdx++}`} className="italic opacity-90">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

/** Fast zero-dependency syntax highlighter for AI code blocks (C++, Python, JS/TS, HTML/CSS) */
const CODE_KW = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return',
  'struct', 'class', 'public', 'private', 'namespace', 'using', 'template', 'typename',
  'const', 'static', 'inline', 'auto', 'sizeof', 'new', 'delete', 'true', 'false', 'nullptr',
  'def', 'elif', 'import', 'from', 'as', 'pass', 'yield', 'lambda', 'with', 'try', 'except', 'in', 'not', 'and', 'or', 'None', 'True', 'False',
  'function', 'let', 'var', 'async', 'await', 'export', 'default', 'interface', 'type', 'extends', 'implements'
]);

const CODE_TYPES = new Set([
  'int', 'long', 'short', 'char', 'bool', 'void', 'double', 'float', 'size_t', 'uint64_t', 'int64_t', 'll',
  'vector', 'string', 'pair', 'map', 'unordered_map', 'set', 'multiset', 'unordered_set', 'queue', 'deque',
  'stack', 'priority_queue', 'array', 'tuple', 'bitset', 'std', 'cin', 'cout', 'endl', 'dbg', 'dbg_arr',
  'viz_array', 'viz_arr', 'viz_matrix', 'viz_graph', 'viz_wgraph', 'document', 'window', 'console', 'Array', 'Promise'
]);

function highlightCodeLine(line: string, lang: string): React.ReactNode[] {
  const lower = lang.toLowerCase();
  const isPy = lower === 'py' || lower === 'python';
  const trimmed = line.trimStart();

  // Preprocessor directives in C/C++
  if (!isPy && trimmed.startsWith('#')) {
    return [<span key="pp" style={{ color: '#C084FC' }}>{line}</span>];
  }

  // Comment detection (// for C++/JS, # for Python)
  let codePart = line;
  let commentPart = '';
  const commentRegex = isPy ? /(#.*)$/ : /(\/\/.*)$/;
  let inStr: string | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inStr) {
      if (ch === '\\') {
        i++;
      } else if (ch === inStr) {
        inStr = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      inStr = ch;
    } else if (isPy && ch === '#') {
      codePart = line.slice(0, i);
      commentPart = line.slice(i);
      break;
    } else if (!isPy && ch === '/' && line[i + 1] === '/') {
      codePart = line.slice(0, i);
      commentPart = line.slice(i);
      break;
    }
  }
  void commentRegex;

  const tokens: React.ReactNode[] = [];
  const tokRe = /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b\d+(?:\.\d+)?(?:LL|ULL|ll|u|f)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;

  while ((m = tokRe.exec(codePart)) !== null) {
    if (m.index > last) {
      tokens.push(codePart.slice(last, m.index));
    }
    const val = m[0];
    if (val.startsWith('"') || val.startsWith("'") || val.startsWith('`')) {
      tokens.push(<span key={`s-${k++}`} style={{ color: '#34D399' }}>{val}</span>);
    } else if (/^\d/.test(val)) {
      tokens.push(<span key={`n-${k++}`} style={{ color: '#FBBF24' }}>{val}</span>);
    } else if (CODE_KW.has(val)) {
      tokens.push(<span key={`k-${k++}`} style={{ color: '#C084FC', fontWeight: 600 }}>{val}</span>);
    } else if (CODE_TYPES.has(val)) {
      tokens.push(<span key={`t-${k++}`} style={{ color: '#38BDF8' }}>{val}</span>);
    } else {
      tokens.push(val);
    }
    last = m.index + val.length;
  }

  if (last < codePart.length) {
    tokens.push(codePart.slice(last));
  }
  if (commentPart) {
    tokens.push(
      <span key="cm" style={{ color: 'var(--text-secondary)', opacity: 0.62, fontStyle: 'italic' }}>
        {commentPart}
      </span>
    );
  }
  return tokens;
}

function parseTableRowCells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const cells = parseTableRowCells(line);
  return cells.length >= 2 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

interface MarkdownBlockProps {
  content: string;
  hasActiveFile: boolean;
  onApplyCode: (code: string) => void;
  onPreviewDiff?: (code: string) => void;
  onInsertCode: (code: string) => void;
  onOpenDiff: () => void;
}

const AiMarkdownView: React.FC<MarkdownBlockProps> = React.memo(
  ({ content, hasActiveFile, onApplyCode, onPreviewDiff, onInsertCode, onOpenDiff }) => {
    const { pick } = useI18n();
    const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
    const [appliedIdx, setAppliedIdx] = useState<number | null>(null);

    const blocks = useMemo(() => {
      const result: Array<
        | { kind: 'text'; text: string }
        | { kind: 'code'; lang: string; code: string }
      > = [];
      const regex = /```([a-zA-Z0-9+#._-]*)\r?\n([\s\S]*?)```/g;
      let lastIdx = 0;
      let match: RegExpExecArray | null;

      while ((match = regex.exec(content)) !== null) {
        if (match.index > lastIdx) {
          result.push({ kind: 'text', text: content.slice(lastIdx, match.index) });
        }
        result.push({
          kind: 'code',
          lang: (match[1] || 'code').trim(),
          code: match[2].replace(/\n$/, '')
        });
        lastIdx = match.index + match[0].length;
      }

      if (lastIdx < content.length) {
        const rest = content.slice(lastIdx);
        const openFenceIdx = rest.indexOf('```');
        if (openFenceIdx !== -1) {
          if (openFenceIdx > 0) {
            result.push({ kind: 'text', text: rest.slice(0, openFenceIdx) });
          }
          const afterFence = rest.slice(openFenceIdx + 3);
          const nlIdx = afterFence.indexOf('\n');
          if (nlIdx !== -1) {
            result.push({
              kind: 'code',
              lang: afterFence.slice(0, nlIdx).trim() || 'code',
              code: afterFence.slice(nlIdx + 1)
            });
          } else {
            result.push({ kind: 'text', text: rest.slice(openFenceIdx) });
          }
        } else {
          result.push({ kind: 'text', text: rest });
        }
      }
      return result;
    }, [content]);

    const handleCopy = async (code: string, idx: number) => {
      try {
        await navigator.clipboard.writeText(code);
        setCopiedIdx(idx);
        window.setTimeout(() => setCopiedIdx((cur) => (cur === idx ? null : cur)), 1600);
      } catch {
        // Ignore
      }
    };

    const renderTextSegment = (segment: string, segIdx: number) => {
      const lines = segment.split('\n');
      const nodes: React.ReactNode[] = [];
      let i = 0;

      while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();
        const key = `${segIdx}-${i}`;

        // Detect Markdown Table (header | separator | rows...)
        if (
          trimmed.includes('|') &&
          i + 1 < lines.length &&
          isTableSeparatorLine(lines[i + 1])
        ) {
          const headers = parseTableRowCells(line);
          const bodyRows: string[][] = [];
          let j = i + 2;
          while (j < lines.length && lines[j].trim().includes('|') && lines[j].trim() !== '') {
            bodyRows.push(parseTableRowCells(lines[j]));
            j++;
          }
          nodes.push(
            <div
              key={`tbl-${key}`}
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel-alt))'
              }}
              className="my-2.5 rounded-2xl overflow-x-auto no-scrollbar"
            >
              <table className="w-full text-left border-collapse text-[11.5px]">
                <thead>
                  <tr
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--accent-primary) 11%, var(--bg-panel-alt))'
                    }}
                  >
                    {headers.map((h, hi) => (
                      <th
                        key={hi}
                        className="px-3 py-2 font-semibold whitespace-nowrap"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {renderInlineMarkdown(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bodyRows.map((row, ri) => (
                    <tr
                      key={ri}
                      style={{
                        backgroundColor:
                          ri % 2 === 1
                            ? 'color-mix(in srgb, var(--text-primary) 3%, transparent)'
                            : 'transparent'
                      }}
                    >
                      {headers.map((_, ci) => (
                        <td
                          key={ci}
                          className="px-3 py-1.5 font-mono text-[11px] whitespace-nowrap"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {renderInlineMarkdown(row[ci] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
          i = j;
          continue;
        }

        if (!trimmed) {
          nodes.push(<div key={key} className="h-1.5" />);
          i++;
          continue;
        }

        if (trimmed.startsWith('### ')) {
          nodes.push(
            <h4
              key={key}
              className="text-[12.5px] font-bold mt-3 mb-1 tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {renderInlineMarkdown(trimmed.slice(4))}
            </h4>
          );
        } else if (trimmed.startsWith('## ')) {
          nodes.push(
            <h3
              key={key}
              className="text-[13.5px] font-extrabold mt-3 mb-1 tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {renderInlineMarkdown(trimmed.slice(3))}
            </h3>
          );
        } else if (trimmed.startsWith('# ')) {
          nodes.push(
            <h2
              key={key}
              className="text-sm font-extrabold mt-2.5 mb-1 tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {renderInlineMarkdown(trimmed.slice(2))}
            </h2>
          );
        } else if (trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
          nodes.push(
            <div key={key} className="flex items-start gap-2 text-[13px] leading-relaxed my-0.5 pl-0.5">
              <span
                className="mt-2 w-1.5 h-1.5 rounded-full shrink-0 opacity-80"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              />
              <span className="min-w-0 flex-1">{renderInlineMarkdown(trimmed.slice(2))}</span>
            </div>
          );
        } else {
          const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/);
          if (numMatch) {
            nodes.push(
              <div key={key} className="flex items-start gap-2 text-[13px] leading-relaxed my-0.5 pl-0.5">
                <span
                  className="text-[11.5px] font-bold shrink-0 mt-0.5 min-w-[16px]"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {numMatch[1]}.
                </span>
                <span className="min-w-0 flex-1">{renderInlineMarkdown(numMatch[2])}</span>
              </div>
            );
          } else if (trimmed.startsWith('> ')) {
            nodes.push(
              <blockquote
                key={key}
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  color: 'var(--text-secondary)'
                }}
                className="my-2 px-3.5 py-2.5 rounded-2xl text-[12px] leading-relaxed"
              >
                {renderInlineMarkdown(trimmed.slice(2))}
              </blockquote>
            );
          } else {
            nodes.push(
              <p key={key} className="text-[13px] leading-relaxed my-0.5">
                {renderInlineMarkdown(line)}
              </p>
            );
          }
        }
        i++;
      }

      return nodes;
    };

    return (
      <div className="space-y-1.5 min-w-0 break-words">
        {blocks.map((block, idx) => {
          if (block.kind === 'text') {
            return <div key={`t-${idx}`}>{renderTextSegment(block.text, idx)}</div>;
          }

          const isCopied = copiedIdx === idx;
          const isApplied = appliedIdx === idx;
          const isRealCode = block.code.trim().length > 0 && block.lang.toLowerCase() !== 'text';
          const codeLines = block.code.split('\n');

          return (
            <div
              key={`c-${idx}`}
              style={{
                backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 72%, var(--bg-panel-alt))'
              }}
              className="my-2.5 rounded-[18px] overflow-hidden"
            >
              <div
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--bg-panel-alt) 82%, transparent)'
                }}
                className="px-3 py-1.5 flex items-center justify-between gap-2"
              >
                <span
                  className="text-[10px] font-mono font-bold uppercase tracking-wider opacity-70"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {block.lang || 'code'}
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopy(block.code, idx)}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      color: isCopied ? '#10B981' : 'var(--text-secondary)'
                    }}
                    className="h-6 px-2 rounded-full text-[10px] font-semibold flex items-center gap-1 hover:text-[var(--text-primary)] active:scale-95 transition-all"
                    title={pick('Sao chép đoạn code', 'Copy code')}
                  >
                    {isCopied ? <Check size={10.5} /> : <Copy size={10.5} />}
                    <span>{isCopied ? pick('Đã chép', 'Copied') : pick('Chép', 'Copy')}</span>
                  </button>

                  {hasActiveFile && isRealCode && (
                    <>
                      <button
                        type="button"
                        onClick={() => onInsertCode(block.code)}
                        style={{
                          backgroundColor: 'var(--bg-panel)',
                          color: 'var(--text-secondary)'
                        }}
                        className="h-6 px-2 rounded-full text-[10px] font-semibold flex items-center gap-1 hover:text-[var(--text-primary)] active:scale-95 transition-all"
                        title={pick('Chèn vào vị trí con trỏ hiện tại', 'Insert at cursor')}
                      >
                        <ArrowDownToLine size={10.5} />
                        <span className="hidden sm:inline">{pick('Chèn', 'Insert')}</span>
                      </button>

                      {onPreviewDiff && (
                        <button
                          type="button"
                          onClick={() => onPreviewDiff(block.code)}
                          style={{
                            backgroundColor: 'var(--bg-panel)',
                            color: 'var(--accent-primary)'
                          }}
                          className="h-6 px-2 rounded-full text-[10px] font-semibold flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                          title={pick('Xem trước Diff xanh/đỏ trước khi áp dụng', 'Preview side-by-side Diff')}
                        >
                          <GitCompare size={10.5} />
                          <span>Diff</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          onApplyCode(block.code);
                          setAppliedIdx(idx);
                        }}
                        style={{
                          backgroundColor: isApplied
                            ? 'rgba(16, 185, 129, 0.16)'
                            : 'var(--accent-primary)',
                          color: isApplied ? '#10B981' : '#FFFFFF'
                        }}
                        className="h-6 px-2.5 rounded-full text-[10px] font-bold flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                        title={pick('Lưu Snapshot rồi áp dụng vào tệp hiện tại', 'Auto-save Snapshot & apply')}
                      >
                        {isApplied ? <Check size={10.5} /> : <Wand2 size={10.5} />}
                        <span>{isApplied ? pick('Đã áp dụng', 'Applied') : pick('Áp dụng', 'Apply')}</span>
                      </button>

                      {isApplied && !onPreviewDiff && (
                        <button
                          type="button"
                          onClick={onOpenDiff}
                          style={{
                            backgroundColor: 'var(--bg-panel)',
                            color: 'var(--accent-primary)'
                          }}
                          className="h-6 px-2 rounded-full text-[10px] font-semibold flex items-center gap-1"
                        >
                          <GitCompare size={10.5} />
                          <span>Diff</span>
                        </button>
                      )}
                    </>
                  )}
                </div>
              </div>

              <pre
                style={{ color: 'var(--text-primary)' }}
                className="p-3 font-mono text-[11.5px] leading-[1.6] overflow-x-auto select-text"
              >
                <code>
                  {codeLines.map((ln, li) => (
                    <div key={li} className="whitespace-pre">
                      {isRealCode ? highlightCodeLine(ln, block.lang) : ln}
                    </div>
                  ))}
                </code>
              </pre>
            </div>
          );
        })}
      </div>
    );
  }
);

export const AiAssistantPane: React.FC<AiAssistantPaneProps> = ({
  activeFile,
  activeCode,
  codeSelection = null,
  projectKey,
  logs,
  diagnostics,
  testCases = [],
  testResults = {},
  workspaceFiles = [],
  activeSeason = 'none',
  settings,
  onUpdateSettings,
  onApplyCodeToFile,
  onPreviewAiDiff,
  onInsertCodeAtCursor,
  onOpenDiffViewer,
  onClose,
  autoPrompt = null,
  onConsumeAutoPrompt,
  onImportAiTests,
  onEvaluateCandidateCode,
  onApplyVerifiedFix,
  isSheet = false
}) => {
  const { lang, pick } = useI18n();
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadPersistedChat(projectKey).messages);
  const [sessionKey, setSessionKey] = useState(projectKey);
  const [input, setInput] = useState('');
  const [pendingImages, setPendingImages] = useState<PendingImageItem[]>([]);
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const voiceBaseInputRef = useRef('');
  const webSpeechRecRef = useRef<{ stop: () => void } | null>(null);
  const [isStreaming, setIsStreaming] = useState(false);
  const [coachBusy, setCoachBusy] = useState<'idle' | 'big-o' | 'edge-tests' | 'auto-fix'>('idle');
  const [coachError, setCoachError] = useState<string | null>(null);
  const [bigOResult, setBigOResult] = useState<AiBigOAnalysis | null>(null);
  const [edgeTestsResult, setEdgeTestsResult] = useState<AiEdgeCaseTest[] | null>(null);
  const [edgeTestsImported, setEdgeTestsImported] = useState(false);
  const [autoFixRounds, setAutoFixRounds] = useState<AutoFixRoundLog[]>([]);
  const [autoFixStatus, setAutoFixStatus] = useState<string>('');
  const [autoFixResult, setAutoFixResult] = useState<AutoFixLoopResult | null>(null);
  const autoFixAbortRef = useRef<AbortController | null>(null);
  const isCppActive = activeFile?.language === 'cpp' || activeFile?.language === 'c';
  const isJavaActive = activeFile?.language === 'java';
  const isCsharpActive = activeFile?.language === 'csharp';
  const isSqlActive = activeFile?.language === 'sql';
  const isTsReactActive =
    activeFile?.language === 'typescript' ||
    Boolean(activeFile && /\.(?:tsx|jsx)$/i.test(activeFile.name));
  const isWebActive =
    activeFile?.language === 'html' ||
    activeFile?.language === 'css' ||
    activeFile?.language === 'javascript' ||
    activeFile?.language === 'typescript';
  const nativeOcrAvailable = isNativeIpadBridgeAvailable();
  const webSpeechAvailable =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition
    );
  const voiceSupported = nativeOcrAvailable || webSpeechAvailable;
  const [waitSeconds, setWaitSeconds] = useState(0);

  useEffect(() => {
    if (!nativeOcrAvailable) return;
    const unsubscribe = subscribeNativeSpeechEvents({
      onTranscript: (ev) => {
        const spoken = (ev.text || '').trim();
        if (!spoken) return;
        const base = voiceBaseInputRef.current;
        setInput(base ? `${base} ${spoken}` : spoken);
      },
      onStateChange: (ev) => {
        setIsListeningVoice(ev.listening);
        if (ev.error) {
          setVoiceError(ev.error);
        }
      }
    });
    return () => {
      unsubscribe();
      void stopNativeSpeechRecognition();
    };
  }, [nativeOcrAvailable]);

  useEffect(() => {
    return () => {
      try {
        webSpeechRecRef.current?.stop();
      } catch {
        // Ignore
      }
      webSpeechRecRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!voiceError) return;
    const t = window.setTimeout(() => setVoiceError(null), 4200);
    return () => window.clearTimeout(t);
  }, [voiceError]);

  const handleToggleVoiceInput = useCallback(async () => {
    setVoiceError(null);
    hapticLight();

    if (isListeningVoice) {
      if (nativeOcrAvailable) {
        await stopNativeSpeechRecognition();
      } else {
        try {
          webSpeechRecRef.current?.stop();
        } catch {
          // Ignore
        }
        webSpeechRecRef.current = null;
      }
      setIsListeningVoice(false);
      return;
    }

    voiceBaseInputRef.current = input.trim();
    const locale = lang === 'en' ? 'en-US' : 'vi-VN';

    if (nativeOcrAvailable) {
      const res = await startNativeSpeechRecognition(locale);
      if (res.started) {
        setIsListeningVoice(true);
      } else {
        setIsListeningVoice(false);
        if (res.error) setVoiceError(res.error);
      }
      return;
    }

    // Graceful Web Speech API fallback on Desktop / Safari / Chrome
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        continuous: boolean;
        onresult: ((e: { results: ArrayLike<{ 0?: { transcript?: string } }> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
        start: () => void;
        stop: () => void;
      };
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechCtor) {
      setVoiceError(pick('Trình duyệt không hỗ trợ nhận diện giọng nói.', 'Speech recognition is unavailable.'));
      return;
    }

    try {
      const rec = new SpeechCtor();
      rec.lang = locale;
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (event) => {
        let joined = '';
        for (let i = 0; i < event.results.length; i++) {
          const piece = event.results[i]?.[0]?.transcript || '';
          if (piece) joined += piece;
        }
        const clean = joined.trim();
        if (clean) {
          const base = voiceBaseInputRef.current;
          setInput(base ? `${base} ${clean}` : clean);
        }
      };
      rec.onerror = (event) => {
        setIsListeningVoice(false);
        if (event.error && event.error !== 'aborted' && event.error !== 'no-speech') {
          setVoiceError(
            pick(`Lỗi micro: ${event.error}`, `Microphone error: ${event.error}`)
          );
        }
      };
      rec.onend = () => {
        setIsListeningVoice(false);
        webSpeechRecRef.current = null;
      };
      webSpeechRecRef.current = rec;
      setIsListeningVoice(true);
      rec.start();
    } catch {
      setIsListeningVoice(false);
      setVoiceError(pick('Không thể khởi động nhận diện giọng nói.', 'Could not start voice input.'));
    }
  }, [isListeningVoice, nativeOcrAvailable, input, lang, pick]);

  const handleAlbumOcr = useCallback(async () => {
    if (isScanningOcr) return;
    setIsScanningOcr(true);
    try {
      const res = await pickImageAndRecognizeTextNative();
      if (!res || !res.picked) return;
      const scannedText = (res.text || '').trim();
      if (res.imageBase64) {
        const mime = res.mimeType || 'image/jpeg';
        const previewUrl = `data:${mime};base64,${res.imageBase64}`;
        setPendingImages((prev) => [
          ...prev.slice(-2),
          {
            id: `album_ocr_${Date.now()}`,
            mimeType: mime,
            data: res.imageBase64!,
            previewUrl,
            thumbUrl: previewUrl,
            resolution: 'high'
          }
        ]);
      }
      if (scannedText) {
        setInput((prev) => {
          const base = prev.trim();
          if (!base) {
            return pick(
              `Hãy giải thích và gợi ý thuật toán cho đề bài sau:\n\n${scannedText}`,
              `Explain and suggest an algorithm for this problem:\n\n${scannedText}`
            );
          }
          return `${base}\n\n${scannedText}`;
        });
      }
      hapticSuccess();
      textareaRef.current?.focus();
    } finally {
      setIsScanningOcr(false);
    }
  }, [isScanningOcr, pick]);

  useEffect(() => {
    if (!isStreaming) {
      setWaitSeconds(0);
      return;
    }
    setWaitSeconds(0);
    const id = window.setInterval(() => {
      setWaitSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isStreaming]);

  const activeProvider = resolveActiveProvider(settings);
  const activeProviderPreset = useMemo(() => getProviderPreset(activeProvider), [activeProvider]);
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const [modelMenuMounted, setModelMenuMounted] = useState(false);
  const [modelMenuExpanded, setModelMenuExpanded] = useState(false);
  const [modelMorphPulse, setModelMorphPulse] = useState(false);
  const [modelPillSize, setModelPillSize] = useState<{ w: number; h: number }>({ w: 148, h: 32 });
  const [modelContentHeight, setModelContentHeight] = useState<number>(360);
  const [liveOrFreeModels, setLiveOrFreeModels] = useState<GeminiModelInfo[]>([]);
  const [loadingOrFreeModels, setLoadingOrFreeModels] = useState(false);
  const [keyEditorOpen, setKeyEditorOpen] = useState(false);
  const [keyEditorMounted, setKeyEditorMounted] = useState(false);
  const [keyEditorExpanded, setKeyEditorExpanded] = useState(false);
  const [keyEditorHeight, setKeyEditorHeight] = useState<number>(130);

  // Auto-fetch currently active `:free` models live from OpenRouter when picker opens
  useEffect(() => {
    if (!modelMenuOpen || activeProvider !== 'openrouter' || liveOrFreeModels.length > 0) return;
    let cancelled = false;
    setLoadingOrFreeModels(true);
    fetchLiveOpenRouterFreeModels()
      .then((models) => {
        if (!cancelled && models.length > 0) {
          setLiveOrFreeModels(models);
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingOrFreeModels(false);
      });
    return () => {
      cancelled = true;
    };
  }, [modelMenuOpen, activeProvider, liveOrFreeModels.length]);

  const displayedProviderModels = useMemo(() => {
    if (activeProvider !== 'openrouter' || liveOrFreeModels.length === 0) {
      return activeProviderPreset.models;
    }
    const autoFree = activeProviderPreset.models.find((m) => m.id === 'openrouter/free');
    const paidModels = activeProviderPreset.models.filter((m) => m.tier === 'paid');
    const merged: GeminiModelInfo[] = [];
    const seen = new Set<string>();
    for (const item of [...(autoFree ? [autoFree] : []), ...liveOrFreeModels, ...paidModels]) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
    return merged;
  }, [activeProvider, activeProviderPreset.models, liveOrFreeModels]);
  const [draftApiKey, setDraftApiKey] = useState(() => resolveEffectiveApiKey(settings));
  const [draftExtraKeys, setDraftExtraKeys] = useState(settings.extraApiKeys || '');
  const [draftBaseUrl, setDraftBaseUrl] = useState(settings.providerBaseUrl || '');
  const [showKeyText, setShowKeyText] = useState(false);
  const [draftCustomModel, setDraftCustomModel] = useState(settings.customModelId);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [expandedCodeExec, setExpandedCodeExec] = useState<Record<string, boolean>>({});

  // Smart Live Context toggles (AI 2.0 auto-attaches Notes & Failed Tests!)
  const [attachFile, setAttachFile] = useState(true);
  const [attachSelection, setAttachSelection] = useState(true);
  const [attachConsole, setAttachConsole] = useState(false);
  const [attachNotes, setAttachNotes] = useState(() => readProblemNotesText(projectKey).length > 0);
  const [attachTests, setAttachTests] = useState(false);
  const [attachSiblings, setAttachSiblings] = useState(false);

  const interactionIdRef = useRef<string | null>(null);
  const interactionModelRef = useRef<string | null>(null);
  const hydratedProjectRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const modelMenuRef = useRef<HTMLDivElement | null>(null);
  const modelTriggerRef = useRef<HTMLButtonElement | null>(null);
  const modelInnerRef = useRef<HTMLDivElement | null>(null);
  const modelUnmountRef = useRef<number | null>(null);
  const modelPulseRef = useRef<number | null>(null);
  const keyInnerRef = useRef<HTMLDivElement | null>(null);
  const keyUnmountRef = useRef<number | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const handledAutoPromptIdRef = useRef<number>(0);

  // Hydrate per-project chat history
  useEffect(() => {
    if (hydratedProjectRef.current === projectKey) return;
    const isProjectSwitch = hydratedProjectRef.current !== null;
    hydratedProjectRef.current = projectKey;
    const saved = loadPersistedChat(projectKey);
    interactionIdRef.current = saved.interactionId;
    interactionModelRef.current = saved.interactionModelId;
    if (isProjectSwitch) {
      abortRef.current?.abort();
      abortRef.current = null;
      setIsStreaming(false);
      setMessages(saved.messages);
      setPendingImages([]);
      setSessionKey(projectKey);
      setAttachNotes(readProblemNotesText(projectKey).length > 0);
    }
  }, [projectKey]);

  useEffect(() => {
    if (isStreaming || sessionKey !== projectKey) return;
    savePersistedChat(projectKey, {
      messages,
      interactionId: interactionIdRef.current,
      interactionModelId: interactionModelRef.current
    });
  }, [messages, isStreaming, projectKey, sessionKey]);

  const activeSelection = useMemo(() => {
    if (!codeSelection || !codeSelection.text.trim()) return null;
    if (activeFile && codeSelection.filePath !== activeFile.path) return null;
    return codeSelection;
  }, [codeSelection, activeFile]);

  const selectionRangeKey = activeSelection
    ? `${activeSelection.filePath}:${activeSelection.startLine}-${activeSelection.endLine}`
    : '';

  useEffect(() => {
    if (selectionRangeKey) setAttachSelection(true);
  }, [selectionRangeKey]);

  useEffect(() => {
    setDraftApiKey(resolveEffectiveApiKey(settings));
    setDraftExtraKeys(settings.extraApiKeys || '');
    setDraftBaseUrl(settings.providerBaseUrl || '');
  }, [settings.apiKey, settings.providerApiKey, settings.extraApiKeys, settings.providerBaseUrl, activeProvider]);

  useEffect(() => {
    setDraftCustomModel(settings.customModelId);
  }, [settings.customModelId]);

  const effectiveModelId = resolveEffectiveModelId(settings);
  const activeModelMeta = useMemo(
    () =>
      liveOrFreeModels.find((m) => m.id === effectiveModelId) ||
      getModelMeta(effectiveModelId, activeProvider),
    [effectiveModelId, activeProvider, liveOrFreeModels]
  );

  const consoleText = useMemo(() => {
    const joined = logs
      .map((l) => l.text)
      .join('')
      .trim();
    if (joined.length <= 3500) return joined;
    return joined.slice(-3500);
  }, [logs]);

  const hasConsoleError = useMemo(() => {
    return (
      diagnostics.some((d) => d.severity === 'error') ||
      logs.some(
        (l) =>
          l.type === 'stderr' &&
          l.text
            .split('\n')
            .some((line) => line.trim().length > 0 && !line.trim().startsWith('[DBG]'))
      )
    );
  }, [diagnostics, logs]);

  const hasNotesContent = useMemo(
    () => readProblemNotesText(projectKey).length > 0,
    [projectKey, messages.length]
  );

  // Auto-enable Đề bài whenever problem notes exist!
  useEffect(() => {
    if (hasNotesContent) {
      setAttachNotes(true);
    }
  }, [hasNotesContent]);

  // Live Failed Tests detection (WA / TLE / RE / CE / ERR)
  const failedTests = useMemo(() => {
    return testCases
      .map((tc) => ({ tc, res: testResults[tc.id] }))
      .filter(
        (pair): pair is { tc: TestCaseItem; res: TestCaseResult } =>
          Boolean(pair.res) &&
          (pair.res.status === 'wa' ||
            pair.res.status === 'tle' ||
            pair.res.status === 're' ||
            pair.res.status === 'ce' ||
            pair.res.status === 'err')
      );
  }, [testCases, testResults]);

  useEffect(() => {
    if (failedTests.length > 0) {
      setAttachTests(true);
    }
  }, [failedTests.length]);

  useEffect(() => {
    if (hasConsoleError) {
      setAttachConsole(true);
    }
  }, [hasConsoleError]);

  // Sibling files in the same folder/project for multi-file context (HTML/CSS/JS or C++ headers)
  const siblingFiles = useMemo(() => {
    if (!activeFile || workspaceFiles.length <= 1) return [];
    const activeDir = activeFile.path.includes('/')
      ? activeFile.path.slice(0, activeFile.path.lastIndexOf('/'))
      : '';
    return workspaceFiles
      .filter((f) => {
        if (f.path === activeFile.path || f.language === 'asset') return false;
        const dir = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : '';
        return dir === activeDir;
      })
      .slice(0, 4);
  }, [activeFile, workspaceFiles]);

  // 2-way elastic spring morph lifecycle for AI Model Picker popover
  useEffect(() => {
    const triggerPulse = () => {
      if (modelPulseRef.current) window.clearTimeout(modelPulseRef.current);
      setModelMorphPulse(true);
      modelPulseRef.current = window.setTimeout(() => setModelMorphPulse(false), 400);
    };

    if (modelMenuOpen) {
      if (modelUnmountRef.current) {
        window.clearTimeout(modelUnmountRef.current);
        modelUnmountRef.current = null;
      }
      if (modelTriggerRef.current) {
        setModelPillSize({
          w: Math.max(110, Math.round(modelTriggerRef.current.offsetWidth)),
          h: Math.max(30, Math.round(modelTriggerRef.current.offsetHeight))
        });
      }
      setModelMenuMounted(true);
      triggerPulse();
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (modelInnerRef.current && modelInnerRef.current.scrollHeight > 100) {
          setModelContentHeight(modelInnerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => setModelMenuExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (modelMenuMounted) {
      triggerPulse();
      setModelMenuExpanded(false);
      modelUnmountRef.current = window.setTimeout(() => {
        modelUnmountRef.current = null;
        setModelMenuMounted(false);
      }, 340);
    }

    return () => {
      if (modelUnmountRef.current) {
        window.clearTimeout(modelUnmountRef.current);
        modelUnmountRef.current = null;
      }
    };
  }, [modelMenuOpen]);

  useEffect(() => {
    if (!modelMenuMounted) return;
    const el = modelInnerRef.current;
    if (!el) return;
    const measure = () => {
      if (el.scrollHeight > 100) setModelContentHeight(el.scrollHeight);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [modelMenuMounted, activeProvider, displayedProviderModels.length, loadingOrFreeModels]);

  // 2-way elastic spring reveal for inline API Key drawer
  useEffect(() => {
    if (keyEditorOpen) {
      if (keyUnmountRef.current) {
        window.clearTimeout(keyUnmountRef.current);
        keyUnmountRef.current = null;
      }
      setKeyEditorMounted(true);
      let raf2 = 0;
      const raf1 = window.requestAnimationFrame(() => {
        if (keyInnerRef.current && keyInnerRef.current.scrollHeight > 0) {
          setKeyEditorHeight(keyInnerRef.current.scrollHeight);
        }
        raf2 = window.requestAnimationFrame(() => setKeyEditorExpanded(true));
      });
      return () => {
        window.cancelAnimationFrame(raf1);
        if (raf2) window.cancelAnimationFrame(raf2);
      };
    }

    if (keyEditorMounted) {
      if (keyInnerRef.current && keyInnerRef.current.scrollHeight > 0) {
        setKeyEditorHeight(keyInnerRef.current.scrollHeight);
      }
      const raf = window.requestAnimationFrame(() => setKeyEditorExpanded(false));
      keyUnmountRef.current = window.setTimeout(() => {
        keyUnmountRef.current = null;
        setKeyEditorMounted(false);
      }, 320);
      return () => {
        window.cancelAnimationFrame(raf);
        if (keyUnmountRef.current) {
          window.clearTimeout(keyUnmountRef.current);
          keyUnmountRef.current = null;
        }
      };
    }
  }, [keyEditorOpen]);

  useEffect(() => {
    if (!keyEditorMounted) return;
    const el = keyInnerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      if (el.scrollHeight > 0) setKeyEditorHeight(el.scrollHeight);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [keyEditorMounted, activeProvider]);

  useEffect(() => {
    return () => {
      if (modelPulseRef.current) window.clearTimeout(modelPulseRef.current);
      if (modelUnmountRef.current) window.clearTimeout(modelUnmountRef.current);
      if (keyUnmountRef.current) window.clearTimeout(keyUnmountRef.current);
    };
  }, []);

  useEffect(() => {
    if (!modelMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (modelMenuRef.current && !modelMenuRef.current.contains(e.target as Node)) {
        setModelMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModelMenuOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onEsc);
    };
  }, [modelMenuOpen]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(120, Math.max(36, el.scrollHeight))}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      autoFixAbortRef.current?.abort();
    };
  }, []);

  const handleStopStream = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setMessages((prev) => prev.map((m) => (m.streaming ? { ...m, streaming: false } : m)));
    islandLiveActions.clearAi();
  }, []);

  const handleResetChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    interactionIdRef.current = null;
    interactionModelRef.current = null;
    setIsStreaming(false);
    setMessages([]);
    setPendingImages([]);
    try {
      localStorage.removeItem(chatStorageKeyFor(projectKey));
    } catch {
      // Ignore
    }
  }, [projectKey]);

  const appendImageFiles = useCallback(async (fileList: FileList | File[]) => {
    const rawFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (rawFiles.length === 0) return;
    const processed = await Promise.all(rawFiles.slice(0, 3).map(compressImageFileForGemini));
    const valid = processed.filter((item): item is PendingImageItem => item !== null);
    if (valid.length === 0) return;
    setPendingImages((prev) => [...prev, ...valid].slice(0, 3));
  }, []);

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageFiles: File[] = [];
      for (let i = 0; i < items.length; i += 1) {
        const item = items[i];
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) imageFiles.push(f);
        }
      }
      if (imageFiles.length > 0) {
        e.preventDefault();
        void appendImageFiles(imageFiles);
      }
    },
    [appendImageFiles]
  );

  const sendMessage = useCallback(
    async (
      rawPrompt: string,
      opts?: {
        includeCode?: boolean;
        includeConsole?: boolean;
        includeNotes?: boolean;
        includeTests?: boolean;
        includeSiblings?: boolean;
        overrideMode?: AiAssistantMode;
        extraImages?: PendingImageItem[];
      }
    ) => {
      const promptText = rawPrompt.trim();
      const imagesToSend =
        opts?.extraImages && opts.extraImages.length > 0
          ? [...opts.extraImages, ...pendingImages].slice(0, 3)
          : pendingImages;
      if ((!promptText && imagesToSend.length === 0) || isStreaming) return;

      if (!hasConfiguredAiKey(settings)) {
        setKeyEditorOpen(true);
        return;
      }

      const effectivePromptText =
        promptText ||
        pick(
          'Hãy đọc kỹ đề bài / nội dung trong ảnh này, giải thích rõ yêu cầu và gợi ý hướng cài đặt code.',
          'Read the problem / content in this image carefully, explain the requirements clearly, and suggest how to implement the code.'
        );

      const useCode = opts?.includeCode ?? attachFile;
      const useConsole = opts?.includeConsole ?? attachConsole;
      const useNotes = opts?.includeNotes ?? attachNotes;
      const useTests = opts?.includeTests ?? attachTests;
      const useSiblings = opts?.includeSiblings ?? attachSiblings;
      const modeToUse = opts?.overrideMode ?? settings.assistantMode;

      const contextSections: string[] = [];
      const contextTags: string[] = [];

      if (imagesToSend.length > 0) {
        contextTags.push(imagesToSend.length === 1 ? 'Ảnh' : `Ảnh ×${imagesToSend.length}`);
      }

      // 1. Problem Notes / Statement FIRST so AI knows constraints & I/O format
      if (useNotes) {
        const noteMd = readProblemNotesText(projectKey);
        if (noteMd) {
          contextSections.push(`[ĐỀ BÀI & GHI CHÚ]\n${noteMd.slice(0, 4800)}`);
          contextTags.push('Đề bài');
        }
      }

      // 2. Failed Tests (WA / TLE / RE) with exact Input / Expected / Actual
      if (useTests && failedTests.length > 0) {
        const summary = failedTests
          .slice(0, 4)
          .map(({ tc, res }) => {
            const verdict = res.status.toUpperCase();
            const ms = res.elapsedMs !== undefined ? ` (${res.elapsedMs}ms)` : '';
            return [
              `### ${tc.name} — ${verdict}${ms}`,
              `Input:\n${tc.input.slice(0, 600)}`,
              `Expected Output:\n${tc.expectedOutput.slice(0, 600)}`,
              `Actual Output:\n${(res.actualOutput || res.stderr || '(trống)').slice(0, 600)}`
            ].join('\n');
          })
          .join('\n\n');
        contextSections.push(`[KẾT QUẢ TEST BỊ SAI (WA/TLE/RE)]\n${summary}`);
        contextTags.push(`Test sai ×${failedTests.length}`);
      }

      // 3. Highlighted selection
      if (activeSelection && attachSelection) {
        const selSnippet =
          activeSelection.text.length > 6000
            ? `${activeSelection.text.slice(0, 6000)}\n// ... (đã rút gọn)`
            : activeSelection.text;
        contextSections.push(
          `[ĐOẠN CODE ĐANG BÔI ĐEN: ${activeSelection.fileName} (dòng ${activeSelection.startLine}–${activeSelection.endLine})]\n\`\`\`${activeFile?.language || ''}\n${selSnippet}\n\`\`\``
        );
        contextTags.push(`L${activeSelection.startLine}–${activeSelection.endLine}`);
      }

      // 4. Active file WITH exact line numbers
      if (useCode && activeFile) {
        const numberedCode = formatCodeWithLineNumbers(activeCode, 14000);
        contextSections.push(
          `[TỆP ĐANG MỞ (CÓ ĐÁNH SỐ DÒNG): ${activeFile.path} (${activeFile.language})]\n\`\`\`${activeFile.language}\n${numberedCode}\n\`\`\``
        );
        contextTags.push(activeFile.name);
      }

      // 5. Optional Multi-File Sibling Project Context
      if (useSiblings && siblingFiles.length > 0) {
        let budget = 9500;
        const sibParts: string[] = [];
        for (const sf of siblingFiles) {
          if (budget <= 0) break;
          const body = sf.content.slice(0, Math.min(3500, budget));
          budget -= body.length;
          sibParts.push(`--- ${sf.path} (${sf.language}) ---\n\`\`\`${sf.language}\n${body}\n\`\`\``);
        }
        if (sibParts.length > 0) {
          contextSections.push(`[CÁC TỆP LIÊN QUAN TRONG DỰ ÁN]\n${sibParts.join('\n\n')}`);
          contextTags.push(`+${sibParts.length} tệp`);
        }
      }

      // 6. Console / Diagnostics
      if (useConsole && (consoleText || diagnostics.length > 0)) {
        const diagLines = diagnostics
          .slice(0, 12)
          .map((d) => `Dòng ${d.line}:${d.column} [${d.severity}]: ${d.message}`)
          .join('\n');
        const combinedLog = [diagLines, consoleText].filter(Boolean).join('\n\n');
        if (combinedLog) {
          contextSections.push(`[CONSOLE / LỖI BIÊN DỊCH]\n\`\`\`text\n${combinedLog}\n\`\`\``);
          contextTags.push('Console');
        }
      }

      const fullPrompt =
        contextSections.length > 0
          ? `${contextSections.join('\n\n')}\n\n[YÊU CẦU CỦA NGƯỜI DÙNG]\n${effectivePromptText}`
          : effectivePromptText;

      const userMsgId = `u_${Date.now()}`;
      const aiMsgId = `a_${Date.now() + 1}`;
      const modelUsed = resolveEffectiveModelId(settings);

      const canReuseInteraction = Boolean(
        activeProvider === 'gemini' &&
          interactionIdRef.current &&
          interactionModelRef.current === modelUsed
      );
      const fallbackHistoryText = buildRecentHistoryContext(messages);

      const imageAttachments: GeminiImageAttachment[] = imagesToSend.map(
        ({ mimeType, data, resolution }) => ({ mimeType, data, resolution })
      );
      const imageThumbs = imagesToSend.map((img) => img.thumbUrl);

      setMessages((prev) => [
        ...prev,
        {
          id: userMsgId,
          role: 'user',
          text: effectivePromptText,
          contextTags,
          imageThumbs: imageThumbs.length > 0 ? imageThumbs : undefined
        },
        {
          id: aiMsgId,
          role: 'assistant',
          text: '',
          thought: '',
          codeExecLogs: [],
          modelId: modelUsed,
          providerId: activeProvider,
          retryPrompt: effectivePromptText,
          streaming: true
        }
      ]);
      setInput('');
      setPendingImages([]);
      setIsStreaming(true);
      islandLiveActions.startAi(
        pick('AI đang suy nghĩ...', 'AI is thinking...'),
        effectivePromptText.slice(0, 48),
        handleStopStream
      );

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        let activeStreamModel = modelUsed;
        let aiPhase: 'thinking' | 'reasoning' | 'writing' = 'thinking';
        const result = await streamAiWithSettings(settings, {
          modelId: modelUsed,
          input: fullPrompt,
          images: imageAttachments.length > 0 ? imageAttachments : undefined,
          fallbackHistoryText,
          systemInstruction: buildIdeSystemInstruction(modeToUse, lang),
          thinkingLevel: settings.thinkingLevel,
          previousInteractionId: canReuseInteraction ? interactionIdRef.current : null,
          signal: controller.signal,
          onInteractionId: (id) => {
            interactionIdRef.current = id;
            interactionModelRef.current = activeStreamModel;
          },
          onModelFallback: (fbId, notice) => {
            activeStreamModel = fbId;
            interactionModelRef.current = fbId;
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId ? { ...m, modelId: fbId, fallbackNotice: notice } : m
              )
            );
          },
          onThoughtDelta: (chunk) => {
            if (aiPhase === 'thinking') {
              aiPhase = 'reasoning';
              islandLiveActions.updateAi({
                label: pick('AI đang lập luận...', 'AI is reasoning...')
              });
            }
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId ? { ...m, thought: (m.thought || '') + chunk } : m
              )
            );
          },
          onCodeExecLog: (entry) => {
            setMessages((prev) =>
              prev.map((m) =>
                m.id === aiMsgId
                  ? { ...m, codeExecLogs: [...(m.codeExecLogs || []), entry] }
                  : m
              )
            );
          },
          onTextDelta: (chunk) => {
            if (aiPhase !== 'writing') {
              aiPhase = 'writing';
              islandLiveActions.updateAi({
                label: pick('AI đang viết câu trả lời...', 'AI is writing...')
              });
            }
            setMessages((prev) =>
              prev.map((m) => (m.id === aiMsgId ? { ...m, text: m.text + chunk } : m))
            );
          }
        });

        interactionModelRef.current = result.actualModelId;
        if (result.interactionId) {
          interactionIdRef.current = result.interactionId;
        }

        setMessages((prev) =>
          prev.map((m) =>
            m.id === aiMsgId
              ? {
                  ...m,
                  modelId: result.actualModelId,
                  text: result.text || m.text || '(Không có nội dung phản hồi từ mô hình.)',
                  thought: result.thought || m.thought,
                  codeExecLogs:
                    result.codeExecLogs && result.codeExecLogs.length > 0
                      ? result.codeExecLogs
                      : m.codeExecLogs && m.codeExecLogs.length > 0
                        ? m.codeExecLogs
                        : undefined,
                  totalTokens: result.totalTokens,
                  streaming: false
                }
              : m
          )
        );
        islandLiveActions.finishAi(
          pick('AI đã trả lời xong', 'AI response ready'),
          activeFile?.name
        );
      } catch (err: unknown) {
        if ((err as { name?: string })?.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((m) => (m.streaming ? { ...m, streaming: false } : m))
          );
          islandLiveActions.clearAi();
        } else {
          const message = err instanceof Error ? err.message : 'Đã xảy ra lỗi khi gọi Gemini API.';
          setMessages((prev) =>
            prev.map((m) => (m.id === aiMsgId ? { ...m, error: message, streaming: false } : m))
          );
          islandLiveActions.failAi(message);
        }
      } finally {
        abortRef.current = null;
        setIsStreaming(false);
      }
    },
    [
      isStreaming,
      pendingImages,
      messages,
      settings,
      attachFile,
      attachSelection,
      attachConsole,
      attachNotes,
      attachTests,
      attachSiblings,
      failedTests,
      siblingFiles,
      activeSelection,
      activeFile,
      activeCode,
      consoleText,
      diagnostics,
      activeProvider,
      projectKey,
      lang,
      pick,
      handleStopStream
    ]
  );

  const handleRunBigOCoach = useCallback(async () => {
    if (!activeFile || !activeCode.trim()) return;
    if (!hasConfiguredAiKey(settings)) {
      setKeyEditorOpen(true);
      return;
    }
    setCoachBusy('big-o');
    setCoachError(null);
    setEdgeTestsResult(null);
    setAutoFixResult(null);
    islandLiveActions.startAi(pick('AI đang phân tích Big-O...', 'Analyzing Big-O...'), activeFile.name);
    try {
      const notesText = readProblemNotesText(projectKey);
      const res = await analyzeCppComplexityAndRisks({
        settings,
        code: activeCode,
        fileName: activeFile.name,
        problemNotes: notesText,
        lang
      });
      setBigOResult(res);
      hapticSuccess();
      islandLiveActions.finishAi(pick('Đã xong phân tích Big-O', 'Big-O analysis ready'), activeFile.name);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setCoachError(msg);
      islandLiveActions.failAi(msg);
    } finally {
      setCoachBusy('idle');
    }
  }, [activeFile, activeCode, settings, projectKey, lang, pick]);

  const handleRunEdgeTestsCoach = useCallback(async () => {
    if (!activeFile || !activeCode.trim()) return;
    if (!hasConfiguredAiKey(settings)) {
      setKeyEditorOpen(true);
      return;
    }
    setCoachBusy('edge-tests');
    setCoachError(null);
    setBigOResult(null);
    setAutoFixResult(null);
    setEdgeTestsImported(false);
    islandLiveActions.startAi(pick('AI đang sinh Edge Tests...', 'Generating Edge Tests...'), activeFile.name);
    try {
      const notesText = readProblemNotesText(projectKey);
      const tests = await generateAiEdgeCaseTests({
        settings,
        code: activeCode,
        fileName: activeFile.name,
        problemNotes: notesText,
        lang
      });
      setEdgeTestsResult(tests);
      hapticSuccess();
      islandLiveActions.finishAi(pick('Đã sinh xong Edge Tests', 'Edge Tests ready'), activeFile.name);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setCoachError(msg);
      islandLiveActions.failAi(msg);
    } finally {
      setCoachBusy('idle');
    }
  }, [activeFile, activeCode, settings, projectKey, lang, pick]);

  const handleStopAutoFixLoop = useCallback(() => {
    autoFixAbortRef.current?.abort();
    autoFixAbortRef.current = null;
    setCoachBusy('idle');
    setAutoFixStatus('');
    islandLiveActions.clearAi();
  }, []);

  const handleRunAutoFixLoop = useCallback(async () => {
    if (!activeFile || !activeCode.trim() || !onEvaluateCandidateCode) return;
    if (!hasConfiguredAiKey(settings)) {
      setKeyEditorOpen(true);
      return;
    }
    autoFixAbortRef.current?.abort();
    const controller = new AbortController();
    autoFixAbortRef.current = controller;

    setCoachBusy('auto-fix');
    setCoachError(null);
    setBigOResult(null);
    setEdgeTestsResult(null);
    setAutoFixResult(null);
    setAutoFixRounds([]);
    const startLabel = pick('AI đang tự sửa C++...', 'Auto-fixing C++...');
    setAutoFixStatus(pick('Khởi động vòng lặp tự sửa C++...', 'Starting C++ Auto-Fix loop...'));
    islandLiveActions.startAi(startLabel, activeFile.name, handleStopAutoFixLoop);

    try {
      const notesText = readProblemNotesText(projectKey);
      const res = await runCppAutoFixToAcLoop({
        settings,
        initialCode: activeCode,
        fileName: activeFile.name,
        problemNotes: notesText,
        testCases,
        maxRounds: 3,
        lang,
        signal: controller.signal,
        evaluateCandidate: onEvaluateCandidateCode,
        onProgress: (rList, statusTxt) => {
          setAutoFixRounds(rList);
          setAutoFixStatus(statusTxt);
          islandLiveActions.updateAi({ label: statusTxt });
        }
      });
      setAutoFixResult(res);
      if (res.achievedAc) hapticSuccess();
      islandLiveActions.finishAi(
        res.achievedAc
          ? pick('Auto-Fix đạt AC 100%!', 'Auto-Fix reached AC!')
          : pick('Auto-Fix đã hoàn tất', 'Auto-Fix finished'),
        activeFile.name
      );
    } catch (err: unknown) {
      if ((err as { name?: string })?.name === 'AbortError') {
        islandLiveActions.clearAi();
      } else {
        const msg = err instanceof Error ? err.message : String(err);
        setCoachError(msg);
        islandLiveActions.failAi(msg);
      }
    } finally {
      autoFixAbortRef.current = null;
      setCoachBusy('idle');
      setAutoFixStatus('');
    }
  }, [activeFile, activeCode, onEvaluateCandidateCode, settings, projectKey, testCases, lang, pick, handleStopAutoFixLoop]);

  const coachRef = useRef({
    runBigO: handleRunBigOCoach,
    runEdgeTests: handleRunEdgeTestsCoach,
    runAutoFix: handleRunAutoFixLoop
  });
  coachRef.current = {
    runBigO: handleRunBigOCoach,
    runEdgeTests: handleRunEdgeTestsCoach,
    runAutoFix: handleRunAutoFixLoop
  };

  const sendMessageRef = useRef(sendMessage);
  sendMessageRef.current = sendMessage;

  const onConsumeAutoPromptRef = useRef(onConsumeAutoPrompt);
  onConsumeAutoPromptRef.current = onConsumeAutoPrompt;

  useEffect(() => {
    if (!autoPrompt || autoPrompt.id === handledAutoPromptIdRef.current) return;

    const timer = window.setTimeout(() => {
      if (autoPrompt.id === handledAutoPromptIdRef.current) return;
      handledAutoPromptIdRef.current = autoPrompt.id;
      onConsumeAutoPromptRef.current?.(autoPrompt.id);

      if (autoPrompt.coachAction === 'big-o') {
        void coachRef.current.runBigO();
        return;
      }
      if (autoPrompt.coachAction === 'edge-tests') {
        void coachRef.current.runEdgeTests();
        return;
      }
      if (autoPrompt.coachAction === 'auto-fix') {
        void coachRef.current.runAutoFix();
        return;
      }

      const incomingImages: PendingImageItem[] = [
        ...(autoPrompt.attachedImages || []).map((img, idx) => ({
          id: `drop_${autoPrompt.id}_${idx}`,
          mimeType: img.mimeType,
          data: img.data,
          previewUrl: img.previewUrl,
          thumbUrl: img.thumbUrl,
          resolution: img.resolution
        })),
        ...(autoPrompt.attachedImage
          ? [
              {
                id: `sketch_${autoPrompt.id}`,
                mimeType: autoPrompt.attachedImage.mimeType,
                data: autoPrompt.attachedImage.data,
                previewUrl: autoPrompt.attachedImage.previewUrl,
                thumbUrl: autoPrompt.attachedImage.thumbUrl,
                resolution: autoPrompt.attachedImage.resolution
              }
            ]
          : [])
      ];

      if (autoPrompt.draftOnly || !hasConfiguredAiKey(settings)) {
        if (!hasConfiguredAiKey(settings)) {
          setKeyEditorOpen(true);
        }
        if (autoPrompt.prompt) {
          setInput(autoPrompt.prompt);
        }
        if (incomingImages.length > 0) {
          setPendingImages((prev) => [...incomingImages, ...prev].slice(0, 3));
        }
        window.setTimeout(() => textareaRef.current?.focus(), 60);
        return;
      }

      void sendMessageRef.current(autoPrompt.prompt, {
        includeCode: autoPrompt.includeCode ?? true,
        includeConsole: autoPrompt.includeConsole ?? true,
        includeNotes: autoPrompt.includeNotes ?? readProblemNotesText(projectKey).length > 0,
        includeTests: autoPrompt.includeTests ?? true,
        overrideMode: autoPrompt.forceMode,
        extraImages: incomingImages.length > 0 ? incomingImages : undefined
      });
    }, 0);

    return () => window.clearTimeout(timer);
  }, [autoPrompt, settings, lang, projectKey]);

  const handleSaveApiKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (activeProvider === 'gemini') {
      onUpdateSettings({
        apiKey: draftApiKey.trim(),
        extraApiKeys: draftExtraKeys.trim()
      });
    } else {
      onUpdateSettings({
        providerApiKey: draftApiKey.trim(),
        providerBaseUrl: draftBaseUrl.trim()
      });
    }
    setKeyEditorOpen(false);
  };

  // Sculpted 2×2 Bento Quick Actions (HomeScreen aesthetic!)
  const bentoQuickActions = useMemo(() => {
    const firstCard =
      failedTests.length > 0
        ? {
            id: 'wa-debug',
            icon: <Bug size={16} />,
            accent: '#FB7185',
            title: pick(`Soi ${failedTests.length} Test sai`, `Debug ${failedTests.length} Failed Tests`),
            subtitle: pick('Chạy tay bảng biến tìm dòng sai', 'Dry-run table on failing test'),
            action: () =>
              void sendMessage(
                pick(
                  'Hãy đọc kết quả các test bị WA/TLE đính kèm, chạy tay bằng bảng biến trên test sai đầu tiên để chỉ rõ dòng code sai và cách sửa.',
                  'Inspect the attached failed tests, dry-run the first failing test with a variable table to pinpoint the faulty line and fix.'
                ),
                { includeCode: true, includeNotes: true, includeTests: true, includeConsole: true }
              )
          }
        : hasConsoleError
          ? {
              id: 'err-debug',
              icon: <Bug size={16} />,
              accent: '#FB7185',
              title: pick('Sửa lỗi Console', 'Fix Console Error'),
              subtitle: pick('Bắt đúng dòng & giải thích', 'Pinpoint line & root cause'),
              action: () =>
                void sendMessage(
                  pick(
                    'Hãy giải thích bản chất lỗi trong Console, chỉ rõ dòng bị sai và hướng dẫn cách sửa gọn nhất.',
                    'Explain the Console error, pinpoint the faulty line, and show the cleanest fix.'
                  ),
                  { includeCode: true, includeConsole: true }
                )
            }
          : isWebActive
            ? {
                id: 'web-polish',
                icon: <Sparkles size={16} />,
                accent: '#38BDF8',
                title: pick('Nâng cấp UI/UX Web', 'Polish Web UI/UX'),
                subtitle: pick('Bố cục, màu sắc & mượt hơn', 'Layout, responsive & polish'),
                action: () =>
                  void sendMessage(
                    pick(
                      'Hãy rà soát dự án Web hiện tại và đề xuất nâng cấp giao diện đẹp, hiện đại, responsive mượt trên cả iPad và điện thoại.',
                      'Review my Web project and suggest clean, modern, responsive UI/UX improvements.'
                    ),
                    { includeCode: true, includeSiblings: true, overrideMode: 'coder' }
                  )
              }
            : {
                id: 'critic',
                icon: <ShieldAlert size={16} />,
                accent: '#FB7185',
                title: pick('Phản biện tìm lỗi', 'Break My Code'),
                subtitle: pick('Tìm test đánh gục & bẫy C++', 'Hunt WA, TLE & overflow'),
                action: () =>
                  void sendMessage(
                    pick(
                      'Hãy đóng vai giám khảo ICPC phản biện code hiện tại: tìm test phản ví dụ làm sai, kiểm tra tràn số long long, biên mảng và nguy cơ TLE.',
                      'Act as an ICPC judge: try to break my code with counterexamples, check overflow, bounds, and TLE risks.'
                    ),
                    { includeCode: true, includeNotes: true, overrideMode: 'critic' }
                  )
              };

    if (isCppActive) {
      return [
        firstCard,
        {
          id: 'bigo',
          icon: <Gauge size={16} />,
          accent: '#10B981',
          title: pick('Phân tích Big-O', 'Big-O Audit'),
          subtitle: pick('Time · Space · Max N (1s)', 'Complexity & safe N'),
          action: () => void handleRunBigOCoach()
        },
        {
          id: 'edgetests',
          icon: <FlaskConical size={16} />,
          accent: '#F59E0B',
          title: pick('Sinh 5 Test biên', '5 Edge-Case Tests'),
          subtitle: pick('Nạp thẳng vào tab Tests', 'Auto-load into Tests tab'),
          action: () => void handleRunEdgeTestsCoach()
        },
        {
          id: 'algo',
          icon: <Lightbulb size={16} />,
          accent: '#38BDF8',
          title: pick('Gợi ý thuật toán', 'Algorithm Guide'),
          subtitle: pick('Tư duy & bảng chạy tay', 'Step-by-step trace & hints'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy gợi ý thuật toán tối ưu cho bài này, phân tích Big-O và kẻ 1 bảng chạy tay minh họa trên ví dụ nhỏ.',
                'Suggest an optimal algorithm for this problem, analyze Big-O, and include a small dry-run trace table.'
              ),
              { includeCode: true, includeNotes: true, overrideMode: 'tutor' }
            )
        }
      ];
    }

    if (isJavaActive) {
      return [
        firstCard,
        {
          id: 'java-oop',
          icon: <GraduationCap size={16} />,
          accent: '#F97316',
          title: pick('Soi thiết kế OOP & SOLID', 'Audit Java OOP & SOLID'),
          subtitle: pick('Đóng gói, kế thừa & clean code', 'Encapsulation & clean OOP'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy đánh giá thiết kế hướng đối tượng (OOP & SOLID) của dự án Java hiện tại: tính đóng gói, constructor, toString/equals, đặt tên và gợi ý tái cấu trúc chuẩn hơn.',
                'Review the Java OOP & SOLID design across the project files and suggest clean improvements.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'tutor' }
            )
        },
        {
          id: 'java-collections',
          icon: <Gauge size={16} />,
          accent: '#10B981',
          title: pick('Tối ưu Collections / Stream', 'Optimize Collections'),
          subtitle: pick('ArrayList, HashMap & Stream API', 'Modern Java 21 refactor'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy tối ưu code Java hiện tại dùng Java Collections / Stream API gọn sạch hơn (Java 17/21), kèm bản Diff 1 chạm.',
                'Optimize this Java code using modern Collections / Stream API with a clean Diff.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'coder' }
            )
        },
        {
          id: 'java-edge',
          icon: <FlaskConical size={16} />,
          accent: '#38BDF8',
          title: pick('Bắt bẫy Null & Scanner', 'Hunt Null & Input Traps'),
          subtitle: pick('Soi NPE, trôi lệnh nextLine()', 'Catch NPE & Scanner pitfalls'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy soi các lỗi kinh điển trong code Java này: NullPointerException, trôi lệnh Scanner.nextLine() sau nextInt(), so sánh chuỗi bằng ==, hoặc tràn mảng.',
                'Check this Java code for classic traps: NullPointerException, Scanner nextLine() skip, == on Strings, and bounds.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'critic' }
            )
        }
      ];
    }

    if (isCsharpActive) {
      return [
        firstCard,
        {
          id: 'cs-linq',
          icon: <Sparkles size={16} />,
          accent: '#8B5CF6',
          title: pick('Viết gọn bằng LINQ', 'Refactor with LINQ'),
          subtitle: pick('Where · Select · GroupBy · OrderBy', 'Clean .NET 8 LINQ'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy tái cấu trúc vòng lặp và xử lý dữ liệu trong code C# hiện tại sang LINQ & cú pháp .NET 8 hiện đại (record, pattern matching) gọn sạch hơn.',
                'Refactor this C# code to idiomatic .NET 8 with LINQ, records, and clean null handling.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'coder' }
            )
        },
        {
          id: 'cs-oop',
          icon: <GraduationCap size={16} />,
          accent: '#38BDF8',
          title: pick('Đánh giá OOP & .NET', 'Review C# OOP & Async'),
          subtitle: pick('Property, Interface & Nullable', 'Properties, DI & null-safety'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy rà soát thiết kế lớp C# (Property, Interface, Nullable reference types, xử lý ngoại lệ) và giải thích cách viết chuẩn .NET.',
                'Review the C# OOP architecture, properties, null-safety, and .NET best practices.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'tutor' }
            )
        },
        {
          id: 'cs-bugs',
          icon: <FlaskConical size={16} />,
          accent: '#F59E0B',
          title: pick('Soi lỗi Null & Parse', 'Check Null & Parsing'),
          subtitle: pick('ReadLine null, FormatException', 'Catch null & TryParse traps'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy kiểm tra các lỗi runtime dễ gặp trong code C# này: Console.ReadLine() trả về null, int.Parse thiếu TryParse, truy cập phần tử rỗng hoặc CS8803.',
                'Audit this C# code for null references, unsafe parsing, and runtime edge cases.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'critic' }
            )
        }
      ];
    }

    if (isSqlActive) {
      return [
        firstCard,
        {
          id: 'sql-explain',
          icon: <Lightbulb size={16} />,
          accent: '#06B6D4',
          title: pick('Giải thích JOIN & GROUP BY', 'Explain SQL Query'),
          subtitle: pick('Luồng lọc WHERE → GROUP → HAVING', 'Step-by-step execution flow'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy đọc cả schema.sql (nếu có) và giải thích chi tiết từng mệnh đề trong truy vấn SQL hiện tại theo thứ tự thực thi (FROM → JOIN → WHERE → GROUP BY → HAVING → SELECT → ORDER BY).',
                'Read the schema and explain this SQL query step by step in logical execution order.'
              ),
              { includeCode: true, includeSiblings: true, includeConsole: true, overrideMode: 'tutor' }
            )
        },
        {
          id: 'sql-opt',
          icon: <Gauge size={16} />,
          accent: '#10B981',
          title: pick('Tối ưu truy vấn & Index', 'Optimize SQL & Indexes'),
          subtitle: pick('Tránh lặp dòng, đề xuất CTE / Index', 'Cleaner joins, CTEs & indexes'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy tối ưu câu lệnh SQL hiện tại (dùng CTE/JOIN chuẩn, tránh subquery chậm hoặc sai lệch khi có NULL/LEFT JOIN) và đề xuất Index phù hợp cho bảng.',
                'Optimize this SQL query (clean JOIN/CTE, safe NULL handling) and recommend useful indexes.'
              ),
              { includeCode: true, includeSiblings: true, includeConsole: true, overrideMode: 'coder' }
            )
        },
        {
          id: 'sql-norm',
          icon: <FlaskConical size={16} />,
          accent: '#F59E0B',
          title: pick('Kiểm tra chuẩn hóa 3NF', 'Audit Schema & 3NF'),
          subtitle: pick('Khóa chính, khóa ngoại & ràng buộc', 'Check PK, FK & edge cases'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy kiểm tra thiết kế bảng SQL (PK, FK, chuẩn 1NF/2NF/3NF, dữ liệu trùng/NULL) và gợi ý các truy vấn bài tập hay gặp trên lược đồ này.',
                'Audit the SQL schema for PK/FK integrity, 3NF normalization, and tricky edge cases.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'critic' }
            )
        }
      ];
    }

    if (isTsReactActive) {
      return [
        firstCard,
        {
          id: 'ts-hooks',
          icon: <Bug size={16} />,
          accent: '#38BDF8',
          title: pick('Soi React Hooks & State', 'Audit React Hooks'),
          subtitle: pick('Stale state, re-render & deps', 'Catch Hook & render bugs'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy rà soát toàn bộ React Hooks (useState, useEffect, useMemo, key trong list) và luồng state của component hiện tại xem có lỗi re-render thừa hay stale closure không.',
                'Audit React Hooks, dependency arrays, list keys, and state updates in this component.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'critic' }
            )
        },
        {
          id: 'ts-types',
          icon: <Gauge size={16} />,
          accent: '#10B981',
          title: pick('Chuẩn hóa TypeScript', 'Strengthen TS Types'),
          subtitle: pick('Interface, Generic & bỏ any', 'Clean interfaces & strict types'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy cải thiện kiểu dữ liệu TypeScript (Interface, Type, Generic, Event type), loại bỏ `any` và làm mã gọn sạch chuẩn React + TS.',
                'Strengthen TypeScript types, remove any, and polish this React + TS code cleanly.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'coder' }
            )
        },
        {
          id: 'ts-ui',
          icon: <Sparkles size={16} />,
          accent: '#A855F7',
          title: pick('Nâng cấp UI/UX Component', 'Polish React UI/UX'),
          subtitle: pick('Responsive, animation & đẹp hơn', 'Modern layout & micro-polish'),
          action: () =>
            void sendMessage(
              pick(
                'Hãy nâng cấp giao diện component React này đẹp, hiện đại, responsive mượt mà (có thể dùng icon từ lucide-react vì Live Preview hỗ trợ esm.sh).',
                'Upgrade this React component UI/UX to feel crisp, responsive, and modern.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'coder' }
            )
        }
      ];
    }

    return [
      firstCard,
      {
        id: 'explain',
        icon: <Lightbulb size={16} />,
        accent: '#38BDF8',
        title: pick('Giải thích chi tiết', 'Explain Code'),
        subtitle: pick('Từng bước + bảng chạy tay', 'Step-by-step walkthrough'),
        action: () =>
          void sendMessage(
            pick(
              'Hãy giải thích luồng chạy của tệp đang mở bằng cách trực quan, dễ hiểu nhất.',
              'Explain how the active file works step by step clearly.'
            ),
            { includeCode: true, includeSiblings: isWebActive, overrideMode: 'tutor' }
          )
      },
      {
        id: 'refactor',
        icon: <Gauge size={16} />,
        accent: '#10B981',
        title: pick('Tối ưu & Làm sạch', 'Optimize & Clean'),
        subtitle: pick('Đề xuất Diff 1 chạm', '1-tap clean Diff preview'),
        action: () =>
          void sendMessage(
            pick(
              'Hãy tối ưu hiệu năng và viết lại mã nguồn gọn sạch, hiện đại hơn.',
              'Optimize performance and refactor this code cleaner.'
            ),
            { includeCode: true, includeSiblings: isWebActive, overrideMode: 'coder' }
          )
      },
      {
        id: 'tests',
        icon: <FlaskConical size={16} />,
        accent: '#F59E0B',
        title: pick('Kiểm tra biên & bug', 'Find Edge Bugs'),
        subtitle: pick('Soi case hiểm bỏ sót', 'Hunt tricky edge cases'),
        action: () =>
          void sendMessage(
            pick(
              'Hãy tìm các trường hợp biên hoặc lỗi tiềm ẩn có thể làm chương trình chạy sai.',
              'Find edge cases or hidden bugs that could break this program.'
            ),
            { includeCode: true, overrideMode: 'critic' }
          )
      }
    ];
  }, [
    failedTests.length,
    hasConsoleError,
    isCppActive,
    isJavaActive,
    isCsharpActive,
    isSqlActive,
    isTsReactActive,
    isWebActive,
    pick,
    sendMessage,
    handleRunBigOCoach,
    handleRunEdgeTestsCoach
  ]);

  // Context-aware 1-click Follow-Up chips beneath the latest completed AI response
  const followUpChips = useMemo(() => {
    if (isCppActive) {
      return [
        {
          label: pick('Chạy tay bảng biến', 'Dry-run table'),
          onClick: () =>
            void sendMessage(
              pick(
                'Hãy kẻ 1 bảng Markdown chạy tay từng bước giá trị các biến chính trên 1 ví dụ nhỏ để mình dễ hình dung.',
                'Draw a compact Markdown trace table stepping through key variables on a small example.'
              ),
              { includeCode: true, includeTests: true }
            )
        },
        {
          label: pick('Tìm test làm sai', 'Find counterexample'),
          onClick: () =>
            void sendMessage(
              pick(
                'Hãy thử tìm 1 bộ test biên nhỏ làm code hiện tại bị WA hoặc TLE.',
                'Find a small adversarial input that breaks this code (WA or TLE).'
              ),
              { includeCode: true, includeNotes: true, overrideMode: 'critic' }
            )
        },
        {
          label: pick('Sửa & xem Diff', 'Fix & Diff'),
          onClick: () =>
            void sendMessage(
              pick(
                'Hãy viết trọn bộ bản sửa sạch, chuẩn C++17 tối ưu Big-O để mình bấm Xem Diff và áp dụng ngay.',
                'Provide the complete clean C++17 optimized fix so I can preview Diff and apply.'
              ),
              { includeCode: true, includeNotes: true, includeTests: true, overrideMode: 'coder' }
            )
        }
      ];
    }
    if (isSqlActive) {
      return [
        {
          label: pick('Viết thêm truy vấn mẫu', 'More practice queries'),
          onClick: () =>
            void sendMessage(
              pick(
                'Dựa trên lược đồ bảng hiện tại, hãy gợi ý thêm 3 truy vấn SQL từ cơ bản đến nâng cao (JOIN, GROUP BY, CTE) kèm lời giải.',
                'Suggest 3 SQL practice queries (JOIN, GROUP BY, CTE) with solutions for this schema.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'tutor' }
            )
        },
        {
          label: pick('Tối ưu & xem Diff', 'Optimize & Diff'),
          onClick: () =>
            void sendMessage(
              pick(
                'Hãy trả về trọn bộ tệp SQL đã tối ưu và định dạng sạch sẽ để mình bấm Xem Diff và áp dụng.',
                'Return the complete optimized SQL file so I can preview Diff and apply.'
              ),
              { includeCode: true, includeSiblings: true, overrideMode: 'coder' }
            )
        }
      ];
    }

    const multiFileLang = isWebActive || isJavaActive || isCsharpActive;
    return [
      {
        label: pick('Giải thích kỹ hơn', 'Explain deeper'),
        onClick: () =>
          void sendMessage(
            pick('Giải thích kỹ hơn bằng ví dụ trực quan nhé.', 'Explain deeper with a concrete example.'),
            { includeCode: true, includeSiblings: multiFileLang, overrideMode: 'tutor' }
          )
      },
      {
        label: pick('Áp dụng bản sửa', 'Give clean fix'),
        onClick: () =>
          void sendMessage(
            pick(
              'Hãy trả về trọn bộ code đã sửa hoàn chỉnh để mình bấm Xem Diff và áp dụng.',
              'Return the complete updated file so I can preview Diff and apply.'
            ),
            { includeCode: true, includeSiblings: multiFileLang, overrideMode: 'coder' }
          )
      }
    ];
  }, [isCppActive, isJavaActive, isCsharpActive, isSqlActive, isWebActive, pick, sendMessage]);

  const panelAmbientBg =
    activeSeason === 'christmas'
      ? 'radial-gradient(360px circle at 88% 4%, rgba(56, 189, 248, 0.12), transparent 68%), radial-gradient(300px circle at 8% 92%, rgba(16, 185, 129, 0.09), transparent 68%), var(--bg-panel)'
      : activeSeason === 'tet'
        ? 'radial-gradient(360px circle at 88% 4%, rgba(244, 63, 94, 0.12), transparent 68%), radial-gradient(300px circle at 8% 92%, rgba(251, 191, 36, 0.1), transparent 68%), var(--bg-panel)'
        : 'radial-gradient(380px circle at 86% 4%, color-mix(in srgb, var(--accent-primary) 12%, transparent), transparent 68%), var(--bg-panel)';

  const hasApiKey = hasConfiguredAiKey(settings);
  const canSend = Boolean(input.trim() || pendingImages.length > 0);
  const lastAssistantId = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === 'assistant') return messages[i].id;
    }
    return null;
  }, [messages]);

  return (
    <div
      onPaste={handlePaste}
      style={{ background: panelAmbientBg, color: 'var(--text-primary)' }}
      className={`h-full flex flex-col overflow-hidden relative select-none ${
        isSheet ? 'rounded-t-3xl' : ''
      }`}
    >
      {/* ==================== BORDERLESS HOMSCREEN-MATCHED HEADER ==================== */}
      <div className="relative z-20 px-3.5 pt-3 pb-2 flex items-center justify-between gap-2 shrink-0">
        {/* Left: Model Picker Pill (Borderless Sculpted) */}
        <div className="relative min-w-0 flex items-center gap-1.5" ref={modelMenuRef}>
          <button
            ref={modelTriggerRef}
            type="button"
            onClick={() => {
              hapticLight();
              setModelMenuOpen((v) => !v);
            }}
            style={{
              backgroundColor: 'var(--bg-panel-alt)',
              color: 'var(--text-primary)',
              boxShadow: modelMenuOpen
                ? '0 0 0 1px color-mix(in srgb, var(--accent-primary) 36%, transparent), 0 8px 20px -10px rgba(0, 0, 0, 0.35)'
                : '0 8px 20px -10px rgba(0, 0, 0, 0.35)',
              transform: modelMorphPulse ? 'scale(0.96)' : 'scale(1)',
              transition: 'transform 0.32s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.24s ease'
            }}
            className="arena-sheen-card relative z-10 h-8 pl-2.5 pr-2.5 rounded-full flex items-center gap-1.5 max-w-[195px] overflow-hidden hover:brightness-110 active:scale-[0.97]"
            title={pick('Chọn mô hình AI & mức suy luận', 'Select AI model & thinking level')}
          >
            <GeminiMark size={14} className="shrink-0" />
            <span className="text-[12px] font-semibold tracking-tight truncate">
              {activeModelMeta.shortLabel}
            </span>
            <span
              style={{
                backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, transparent)',
                color: 'var(--accent-primary)'
              }}
              className="px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase shrink-0"
            >
              {settings.thinkingLevel === 'high'
                ? 'Deep'
                : settings.thinkingLevel === 'medium'
                  ? 'Pro'
                  : settings.thinkingLevel === 'low'
                    ? 'Fast'
                    : 'Lite'}
            </span>
            <ChevronDown
              size={12}
              style={{
                color: modelMenuOpen ? 'var(--accent-primary)' : 'var(--text-secondary)',
                transform: modelMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1), color 0.2s ease'
              }}
              className="shrink-0"
            />
          </button>

          {/* FLUID 2-WAY ELASTIC SPRING MORPH AI MODEL PICKER */}
          {modelMenuMounted && (() => {
            const vw = typeof window !== 'undefined' ? window.innerWidth : 1024;
            const vh = typeof window !== 'undefined' ? window.innerHeight : 768;
            const expandedW = Math.min(314, Math.max(274, vw - 24));
            const maxH = Math.max(260, vh - 110);
            const expandedH = Math.min(modelContentHeight, maxH);
            const needsScroll = modelContentHeight > maxH;

            return (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: 'absolute',
                  left: '0px',
                  top: modelMenuExpanded ? `${modelPillSize.h + 8}px` : '0px',
                  width: modelMenuExpanded ? `${expandedW}px` : `${modelPillSize.w}px`,
                  height: modelMenuExpanded ? `${expandedH}px` : `${modelPillSize.h}px`,
                  borderRadius: modelMenuExpanded ? '24px' : '16px',
                  opacity: modelMenuExpanded ? 1 : 0,
                  pointerEvents: modelMenuExpanded ? 'auto' : 'none',
                  background:
                    'radial-gradient(240px circle at 15% 0%, color-mix(in srgb, var(--accent-primary) 18%, transparent), transparent 72%), color-mix(in srgb, var(--bg-panel) 95%, transparent)',
                  backdropFilter: 'blur(34px) saturate(195%)',
                  WebkitBackdropFilter: 'blur(34px) saturate(195%)',
                  border: modelMorphPulse
                    ? '1px solid color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                    : '1px solid color-mix(in srgb, var(--text-primary) 11%, transparent)',
                  boxShadow: modelMorphPulse
                    ? '0 26px 66px -12px rgba(0, 0, 0, 0.72), 0 0 26px -8px color-mix(in srgb, var(--accent-primary) 40%, transparent), inset 0 1px 0 rgba(255, 255, 255, 0.08)'
                    : '0 26px 64px -14px rgba(0, 0, 0, 0.68), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
                  overflowX: 'hidden',
                  overflowY: modelMenuExpanded && needsScroll ? 'auto' : 'hidden',
                  transition: modelMenuExpanded
                    ? [
                        'top 0.38s cubic-bezier(0.22, 1, 0.36, 1)',
                        'width 0.42s cubic-bezier(0.32, 1.16, 0.38, 1)',
                        'height 0.42s cubic-bezier(0.32, 1.12, 0.38, 1)',
                        'border-radius 0.36s cubic-bezier(0.22, 1, 0.36, 1)',
                        'opacity 0.18s ease',
                        'box-shadow 0.32s ease',
                        'border-color 0.32s ease'
                      ].join(', ')
                    : [
                        'top 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                        'width 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                        'height 0.3s cubic-bezier(0.32, 0.72, 0, 1)',
                        'border-radius 0.28s cubic-bezier(0.32, 0.72, 0, 1)',
                        'opacity 0.18s ease 0.1s',
                        'box-shadow 0.24s ease',
                        'border-color 0.24s ease'
                      ].join(', ')
                }}
                className="liquid-glass-surface absolute z-50 no-scrollbar"
              >
                <div
                  ref={modelInnerRef}
                  style={{
                    width: `${expandedW}px`,
                    opacity: modelMenuExpanded ? 1 : 0,
                    transform: modelMenuExpanded
                      ? 'scale(1) translate3d(0, 0, 0)'
                      : 'scale(0.88) translate3d(0, -10px, 0)',
                    filter: modelMenuExpanded ? 'blur(0px)' : 'blur(6px)',
                    transformOrigin: 'top left',
                    transition: modelMenuExpanded
                      ? 'opacity 0.24s ease 0.06s, transform 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.03s, filter 0.24s ease 0.05s'
                      : 'opacity 0.14s ease, transform 0.24s cubic-bezier(0.32, 0.72, 0, 1), filter 0.14s ease'
                  }}
                  className="p-2.5 space-y-2.5"
                >
                  {/* 5-Provider Switcher Pills — Compact, Zero Clipping */}
                  <div
                    style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                    className="p-0.5 rounded-full flex items-center justify-between gap-0.5"
                  >
                    {AI_PROVIDERS.map((prov) => {
                      const active = activeProvider === prov.id;
                      return (
                        <button
                          key={prov.id}
                          type="button"
                          onClick={() => {
                            hapticLight();
                            onUpdateSettings({
                              provider: prov.id,
                              providerModelId:
                                prov.id === 'gemini'
                                  ? settings.providerModelId
                                  : prov.models[0]?.id || ''
                            });
                          }}
                          style={
                            active
                              ? {
                                  backgroundColor: 'var(--bg-panel)',
                                  color: 'var(--text-primary)',
                                  boxShadow: '0 2px 6px rgba(0, 0, 0, 0.22)'
                                }
                              : { color: 'var(--text-secondary)' }
                          }
                          className={`h-6 px-2 rounded-full text-[9.5px] flex-1 truncate transition-all ${
                            active ? 'font-bold' : 'font-medium opacity-75 hover:opacity-100'
                          }`}
                        >
                          {prov.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div className="px-1.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="text-[10px] font-bold uppercase tracking-wider opacity-65 truncate"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {activeProviderPreset.label}
                      </span>
                      {activeProvider === 'openrouter' && (loadingOrFreeModels || liveOrFreeModels.length > 0) && (
                        <span
                          style={{
                            backgroundColor: 'rgba(16, 185, 129, 0.14)',
                            color: '#10B981'
                          }}
                          className="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0"
                        >
                          {loadingOrFreeModels
                            ? pick('Đang tải...', 'Loading...')
                            : pick(`${liveOrFreeModels.length} Free`, `${liveOrFreeModels.length} Live`)}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setModelMenuOpen(false);
                        setKeyEditorOpen(true);
                      }}
                      style={{ color: hasApiKey ? '#10B981' : '#F59E0B' }}
                      className="text-[10px] font-semibold shrink-0 hover:underline"
                    >
                      {hasApiKey ? pick('Đã có Key', 'Key OK') : pick('+ Nhập Key', '+ Add Key')}
                    </button>
                  </div>

                  {/* Clean Single-Line Model List (Zero Small Truncated Descriptions) */}
                  <div className="space-y-1 max-h-[210px] overflow-y-auto no-scrollbar">
                    {displayedProviderModels.map((m) => {
                      const selected = effectiveModelId === m.id;
                      return (
                        <button
                          key={m.id}
                          type="button"
                          title={m.description}
                          onClick={() => {
                            hapticLight();
                            if (activeProvider === 'gemini') {
                              onUpdateSettings({ modelId: m.id });
                            } else {
                              onUpdateSettings({ providerModelId: m.id });
                            }
                            setModelMenuOpen(false);
                          }}
                          style={{
                            backgroundColor: selected
                              ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))'
                              : 'transparent'
                          }}
                          className="w-full h-9 px-3 rounded-[13px] text-left hover:bg-[var(--bg-panel-alt)] active:scale-[0.985] transition-all flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`text-[12px] truncate ${selected ? 'font-bold' : 'font-semibold'}`}
                              style={{ color: selected ? 'var(--text-primary)' : 'var(--text-primary)' }}
                            >
                              {m.label}
                            </span>
                            <span
                              style={{
                                backgroundColor: 'color-mix(in srgb, var(--text-primary) 6%, transparent)',
                                color: 'var(--text-secondary)'
                              }}
                              className="px-1.5 py-0.5 rounded-full text-[9.5px] font-medium shrink-0 opacity-80"
                            >
                              {m.tierLabel}
                            </span>
                          </div>
                          {selected && (
                            <span
                              style={{
                                backgroundColor: 'var(--accent-primary)',
                                boxShadow: '0 4px 10px -3px var(--accent-glow)'
                              }}
                              className="w-4 h-4 rounded-full text-white flex items-center justify-center shrink-0"
                            >
                              <Check size={9.5} strokeWidth={3} />
                            </span>
                          )}
                        </button>
                      );
                    })}

                    {/* Custom Model ID */}
                    <div
                      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                      className="mt-1 p-1.5 rounded-full flex items-center gap-1.5"
                    >
                      <input
                        type="text"
                        value={draftCustomModel}
                        onChange={(e) => setDraftCustomModel(e.target.value)}
                        placeholder="Custom Model ID..."
                        style={{ color: 'var(--text-primary)' }}
                        className="flex-1 min-w-0 h-6 px-2.5 bg-transparent font-mono text-[10.5px] outline-none select-text"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!draftCustomModel.trim()) return;
                          if (activeProvider === 'gemini') {
                            onUpdateSettings({
                              modelId: '__custom__',
                              customModelId: draftCustomModel.trim()
                            });
                          } else {
                            onUpdateSettings({
                              providerModelId: '__custom__',
                              customModelId: draftCustomModel.trim()
                            });
                          }
                          setModelMenuOpen(false);
                        }}
                        style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                        className="h-6 px-3 rounded-full text-[10.5px] font-semibold shrink-0 hover:brightness-110"
                      >
                        {pick('Dùng', 'Use')}
                      </button>
                    </div>
                  </div>

                  {/* Thinking Level */}
                  <div className="pt-0.5 space-y-1.5">
                    <span
                      className="px-1.5 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1 opacity-65"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <Brain size={10.5} />
                      <span>{pick('Độ sâu suy luận', 'Thinking Depth')}</span>
                    </span>
                    <div
                      style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                      className="p-0.5 rounded-full grid grid-cols-4 gap-0.5"
                    >
                      {(
                        [
                          { id: 'minimal', label: pick('Tức thì', 'Instant') },
                          { id: 'low', label: pick('Nhanh', 'Fast') },
                          { id: 'medium', label: pick('Chuẩn', 'Pro') },
                          { id: 'high', label: pick('Sâu', 'Deep') }
                        ] as Array<{ id: AiThinkingLevel; label: string }>
                      ).map((lv) => {
                        const active = settings.thinkingLevel === lv.id;
                        return (
                          <button
                            key={lv.id}
                            type="button"
                            onClick={() => {
                              hapticLight();
                              onUpdateSettings({ thinkingLevel: lv.id });
                            }}
                            style={{
                              backgroundColor: active ? 'var(--bg-panel)' : 'transparent',
                              color: active ? 'var(--text-primary)' : 'var(--text-secondary)'
                            }}
                            className={`py-1 rounded-full text-[10.5px] transition-all ${
                              active ? 'font-bold shadow-sm' : 'font-medium opacity-75 hover:opacity-100'
                            }`}
                          >
                            {lv.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Gemini AI Pro Switches: Code Execution & Lock Out Flash-Lite */}
                  {activeProvider === 'gemini' && (
                    <div className="pt-0.5 flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          onUpdateSettings({ enableCodeExecution: !(settings.enableCodeExecution ?? true) });
                        }}
                        style={{
                          backgroundColor:
                            settings.enableCodeExecution !== false
                              ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))'
                              : 'var(--bg-panel-alt)',
                          color:
                            settings.enableCodeExecution !== false
                              ? 'var(--accent-primary)'
                              : 'var(--text-secondary)'
                        }}
                        className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 flex-1 justify-center transition-all"
                        title={pick(
                          'Cho phép Gemini tự chạy code Python kiểm chứng đáp án & test trên máy chủ Google',
                          'Allow Gemini server-side Python code execution to verify answers'
                        )}
                      >
                        <Play size={10} fill="currentColor" />
                        <span>{pick('Tự chạy kiểm chứng', 'Code Exec')}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          hapticLight();
                          onUpdateSettings({ allowLiteFallback: !Boolean(settings.allowLiteFallback) });
                        }}
                        style={{
                          backgroundColor: !settings.allowLiteFallback
                            ? 'rgba(16, 185, 129, 0.15)'
                            : 'var(--bg-panel-alt)',
                          color: !settings.allowLiteFallback ? '#10B981' : 'var(--text-secondary)'
                        }}
                        className="h-7 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 flex-1 justify-center transition-all"
                        title={pick(
                          'Bật = Không bao giờ tự hạ cấp xuống Flash-Lite (chỉ đổi sang 3.8 Flash / Gemma 4 31B)',
                          'ON = Never silently downgrade to Flash-Lite'
                        )}
                      >
                        <ShieldAlert size={10.5} />
                        <span>
                          {!settings.allowLiteFallback
                            ? pick('Chặn tụt Lite', 'No Lite Drop')
                            : pick('Cho phép Lite', 'Allow Lite')}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        {/* Right Borderless Utility Pills */}
        <div className="flex items-center gap-1 shrink-0">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={handleResetChat}
              style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
              className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 flex items-center justify-center transition-all active:scale-95"
              title={pick('Cuộc trò chuyện mới', 'New conversation')}
            >
              <RotateCcw size={13} />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              hapticLight();
              setKeyEditorOpen((v) => !v);
            }}
            style={{
              backgroundColor: keyEditorOpen
                ? 'color-mix(in srgb, var(--accent-primary) 18%, var(--bg-panel-alt))'
                : 'var(--bg-panel-alt)',
              color: keyEditorOpen ? 'var(--accent-primary)' : 'var(--text-secondary)'
            }}
            className="relative w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 flex items-center justify-center transition-all active:scale-95"
            title={
              hasApiKey
                ? pick('Quản lý Gemini API Key (đã lưu)', 'Manage Gemini API Key (saved)')
                : pick('Nhập Gemini API Key', 'Enter Gemini API Key')
            }
          >
            <KeyRound size={13} />
            <span
              className={`absolute top-1 right-1 w-1.5 h-1.5 rounded-full ${
                hasApiKey ? 'bg-emerald-400' : 'bg-amber-400 animate-pulse'
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
            className="w-7 h-7 rounded-full hover:text-[var(--text-primary)] hover:brightness-110 flex items-center justify-center transition-all active:scale-95"
            title={pick('Đóng Trợ lý AI', 'Close AI Assistant')}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      {/* ==================== 2-WAY SPRING MULTI-PROVIDER API KEY DRAWER ==================== */}
      {keyEditorMounted && (
        <div
          style={{
            height: keyEditorExpanded ? `${keyEditorHeight}px` : '0px',
            opacity: keyEditorExpanded ? 1 : 0,
            overflow: 'hidden',
            transition: keyEditorExpanded
              ? 'height 0.4s cubic-bezier(0.32, 1.14, 0.38, 1), opacity 0.22s ease'
              : 'height 0.28s cubic-bezier(0.32, 0.72, 0, 1), opacity 0.16s ease'
          }}
          className="relative z-10 shrink-0"
        >
          <div
            ref={keyInnerRef}
            style={{
              transform: keyEditorExpanded
                ? 'scale(1) translate3d(0, 0, 0)'
                : 'scale(0.92) translate3d(0, -10px, 0)',
              filter: keyEditorExpanded ? 'blur(0px)' : 'blur(5px)',
              transformOrigin: 'top center',
              transition: keyEditorExpanded
                ? 'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1) 0.03s, filter 0.24s ease 0.03s'
                : 'transform 0.22s cubic-bezier(0.32, 0.72, 0, 1), filter 0.16s ease'
            }}
            className="pb-2"
          >
            <form
              onSubmit={handleSaveApiKey}
              style={{
                background:
                  'radial-gradient(200px circle at 12% 0%, color-mix(in srgb, var(--accent-primary) 14%, transparent), transparent 72%), var(--bg-panel-alt)',
                border: '1px solid color-mix(in srgb, var(--text-primary) 9%, transparent)',
                boxShadow: '0 14px 32px -16px rgba(0, 0, 0, 0.45)'
              }}
              className="liquid-glass-surface mx-3.5 p-3.5 rounded-[20px] space-y-2.5"
            >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-semibold flex items-center gap-1.5">
              <KeyRound size={12.5} style={{ color: 'var(--accent-primary)' }} />
              <span>{activeProviderPreset.label} API Key</span>
            </span>
            <a
              href={activeProviderPreset.keyUrl}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--accent-primary)' }}
              className="text-[11px] font-semibold hover:underline flex items-center gap-1"
            >
              <span>{pick('Lấy Key', 'Get Key')}</span>
              <ExternalLink size={10} />
            </a>
          </div>

          <div className="flex items-center gap-1.5">
            <div
              style={{ backgroundColor: 'var(--bg-panel)' }}
              className="flex-1 h-8 px-3 rounded-full flex items-center gap-1.5"
            >
              <input
                type={showKeyText ? 'text' : 'password'}
                value={draftApiKey}
                onChange={(e) => setDraftApiKey(e.target.value)}
                placeholder={`Dán khóa ${activeProviderPreset.keyPlaceholder}`}
                style={{ color: 'var(--text-primary)' }}
                className="flex-1 min-w-0 bg-transparent font-mono text-[11.5px] outline-none select-text"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!showKeyText && isNativeIpadBridgeAvailable() && isBiometricSecretsLockEnabled()) {
                    const auth = await authenticateNativeBiometric(
                      pick('Xác thực để xem API Key', 'Authenticate to reveal API Key')
                    );
                    if (!auth.authenticated) return;
                  }
                  setShowKeyText((v) => !v);
                }}
                style={{ color: 'var(--text-secondary)' }}
                className="p-0.5 hover:text-[var(--text-primary)]"
              >
                {showKeyText ? <EyeOff size={12.5} /> : <Eye size={12.5} />}
              </button>
            </div>

            <button
              type="submit"
              style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
              className="h-8 px-4 rounded-full text-[11.5px] font-semibold shrink-0 hover:brightness-110 active:scale-95 transition-all"
            >
              {pick('Lưu', 'Save')}
            </button>
          </div>

          {activeProvider === 'gemini' ? (
            <div className="space-y-1">
              <input
                type="password"
                value={draftExtraKeys}
                onChange={(e) => setDraftExtraKeys(e.target.value)}
                placeholder={pick(
                  'Key Gemini dự phòng xoay vòng khi 429 (cách nhau dấu phẩy, tùy chọn)',
                  'Optional backup Gemini keys (comma-separated) for 429 rotation'
                )}
                style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                className="w-full h-7 px-3 rounded-full font-mono text-[10.5px] outline-none select-text placeholder:opacity-55"
              />
            </div>
          ) : activeProvider === 'openai-compat' ? (
            <div
              style={{ backgroundColor: 'var(--bg-panel)' }}
              className="h-7 px-3 rounded-full flex items-center gap-1.5"
            >
              <Globe size={11} style={{ color: 'var(--text-secondary)' }} className="shrink-0 opacity-60" />
              <input
                type="text"
                value={draftBaseUrl}
                onChange={(e) => setDraftBaseUrl(e.target.value)}
                placeholder="https://api.openai.com/v1/chat/completions"
                style={{ color: 'var(--text-primary)' }}
                className="flex-1 min-w-0 bg-transparent font-mono text-[10.5px] outline-none select-text"
              />
            </div>
          ) : null}
            </form>
          </div>
        </div>
      )}

      {/* ==================== MAIN STREAM OR HOMSCREEN-STYLE BENTO WELCOME ==================== */}
      <div
        ref={scrollRef}
        style={{
          WebkitMaskImage:
            'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.7) 8px, black 16px, black 100%)',
          maskImage:
            'linear-gradient(to bottom, transparent 0px, rgba(0, 0, 0, 0.7) 8px, black 16px, black 100%)'
        }}
        className="relative z-10 flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 pt-3 pb-3 space-y-4 select-text"
      >
        {messages.length === 0 ? (
          <div className="min-h-full flex flex-col justify-center gap-5 py-3 max-w-[430px] mx-auto">
            {/* Tech-Cartoon Animated Companion Hero (Matches HomeScreen Streak Mascot!) */}
            <div className="text-center space-y-2.5 px-2 arena-stage-enter">
              <AiCompanionMascot mode={settings.assistantMode} />

              <div className="space-y-1">
                <h3
                  className="text-[17px] font-bold tracking-[-0.02em]"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeFile
                    ? pick(`Cùng gỡ rối ${activeFile.name}`, `Let's work on ${activeFile.name}`)
                    : pick('Trợ lý AI Code & DSA', 'AI Code & DSA Companion')}
                </h3>
                <p
                  className="text-[11.5px] opacity-70"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {settings.assistantMode === 'tutor'
                    ? pick('Chế độ Gia sư · Bảng chạy tay & gợi ý đúng dòng', 'Tutor · Variable trace tables & exact hints')
                    : settings.assistantMode === 'critic'
                      ? pick('Chế độ Phản biện · Săn test đánh gục & bẫy C++', 'Critic · Counterexamples & C++ traps')
                      : pick('Chế độ Kỹ sư · Sửa gốc rễ & xem Diff 1 chạm', 'Coder · Clean fixes & 1-tap Diff')}
                </p>
              </div>

              {/* Compact Missing Key Pill */}
              {!hasApiKey && !keyEditorOpen && (
                <div
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    boxShadow: '0 10px 26px -14px rgba(0, 0, 0, 0.4)'
                  }}
                  className="mt-2 p-2.5 px-3.5 rounded-2xl flex items-center justify-between gap-2.5 text-left"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <KeyRound size={13.5} style={{ color: 'var(--accent-primary)' }} className="shrink-0" />
                    <span className="text-[11.5px] font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                      {pick('Dán Gemini API Key miễn phí để mở khóa AI', 'Add free Gemini API Key to unlock AI')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setKeyEditorOpen(true)}
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                    className="h-7 px-3 rounded-full text-[11px] font-semibold shrink-0 hover:brightness-110 active:scale-95 transition-all"
                  >
                    {pick('Nhập Key', 'Add Key')}
                  </button>
                </div>
              )}
            </div>

            {/* 2×2 Borderless HomeScreen-Matched Bento Quick Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              {bentoQuickActions.map((qa, idx) => (
                <button
                  key={qa.id}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    qa.action();
                  }}
                  style={{
                    background: `radial-gradient(140px circle at 12% 12%, color-mix(in srgb, ${qa.accent} 18%, transparent), transparent 72%), var(--bg-panel-alt)`,
                    boxShadow: '0 12px 28px -16px rgba(0, 0, 0, 0.45)',
                    animationDelay: `${idx * 45}ms`
                  }}
                  className="arena-card-rise arena-sheen-card group relative rounded-[20px] p-3.5 text-left overflow-hidden flex flex-col justify-between gap-3 hover:-translate-y-1 active:scale-[0.98] transition-all duration-300"
                >
                  <div
                    style={{
                      backgroundColor: `color-mix(in srgb, ${qa.accent} 16%, var(--bg-panel))`,
                      color: qa.accent
                    }}
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform duration-300"
                  >
                    {qa.icon}
                  </div>
                  <div className="space-y-0.5 min-w-0">
                    <div
                      className="text-[12.5px] font-bold leading-snug tracking-tight truncate"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {qa.title}
                    </div>
                    <div
                      className="text-[10.5px] leading-snug opacity-65 line-clamp-2"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {qa.subtitle}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            if (msg.role === 'user') {
              return (
                <div key={msg.id} className="arena-problem-swap flex flex-col items-end gap-1.5">
                  {msg.imageThumbs && msg.imageThumbs.length > 0 && (
                    <div className="flex items-center justify-end gap-1.5 flex-wrap max-w-[88%]">
                      {msg.imageThumbs.map((thumb, idx) => (
                        <img
                          key={`${msg.id}-img-${idx}`}
                          src={thumb}
                          alt={`Ảnh đính kèm ${idx + 1}`}
                          style={{ boxShadow: '0 10px 24px -10px rgba(0,0,0,0.45)' }}
                          className="h-16 w-auto max-w-[120px] rounded-2xl object-cover"
                        />
                      ))}
                    </div>
                  )}
                  <div
                    style={{
                      background:
                        'radial-gradient(180px circle at 100% 0%, color-mix(in srgb, var(--accent-primary) 22%, transparent), transparent 72%), var(--bg-panel-alt)',
                      color: 'var(--text-primary)',
                      boxShadow: '0 10px 26px -14px rgba(0, 0, 0, 0.35)'
                    }}
                    className="max-w-[88%] px-3.5 py-2.5 rounded-[20px] rounded-tr-md text-[13px] leading-relaxed whitespace-pre-wrap"
                  >
                    {msg.text}
                  </div>
                  {msg.contextTags && msg.contextTags.length > 0 && (
                    <div className="flex items-center justify-end flex-wrap gap-1 px-1">
                      {msg.contextTags.map((tag) => (
                        <span
                          key={tag}
                          style={{
                            backgroundColor: tag.startsWith('Test sai')
                              ? 'rgba(244, 63, 94, 0.14)'
                              : 'var(--bg-panel-alt)',
                            color: tag.startsWith('Test sai') ? '#FB7185' : 'var(--text-secondary)'
                          }}
                          className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              );
            }

            const msgMeta = getModelMeta(msg.modelId || effectiveModelId, msg.providerId || activeProvider);
            const thoughtOpen = Boolean(expandedThoughts[msg.id]);
            const codeExecOpen = Boolean(expandedCodeExec[msg.id]);
            const showFollowUps =
              !isStreaming && !msg.streaming && !msg.error && msg.id === lastAssistantId && Boolean(msg.text);

            return (
              <div key={msg.id} className="arena-problem-swap space-y-2">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GeminiMark size={13.5} className={msg.streaming ? 'animate-spin shrink-0' : 'shrink-0'} />
                    <span className="text-[11px] font-bold truncate" style={{ color: 'var(--text-secondary)' }}>
                      {msgMeta.label}
                    </span>
                    {msg.fallbackNotice && (
                      <span
                        style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                        className="px-2 py-0.5 rounded-full text-[9.5px] font-medium truncate"
                        title={msg.fallbackNotice}
                      >
                        {pick('Dự phòng', 'Fallback')}
                      </span>
                    )}
                  </div>
                  {typeof msg.totalTokens === 'number' && !msg.streaming && (
                    <span className="text-[9.5px] font-mono opacity-55" style={{ color: 'var(--text-secondary)' }}>
                      {msg.totalTokens.toLocaleString()} tok
                    </span>
                  )}
                </div>

                {/* Borderless Collapsible Thinking Pill */}
                {msg.thought && (
                  <div
                    style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                    className="rounded-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedThoughts((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                      }
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span className="flex items-center gap-1.5">
                        <Brain size={12} style={{ color: 'var(--accent-primary)' }} />
                        <span>
                          {msg.streaming && !msg.text
                            ? pick('Đang suy luận sâu...', 'Thinking deeply...')
                            : pick('Quá trình suy luận', 'Thinking process')}
                        </span>
                      </span>
                      <ChevronRight
                        size={12}
                        className={`transition-transform duration-200 ${thoughtOpen ? 'rotate-90' : ''}`}
                      />
                    </button>
                    {thoughtOpen && (
                      <div
                        style={{ color: 'var(--text-secondary)' }}
                        className="px-3 pb-2.5 text-[11.5px] leading-relaxed whitespace-pre-wrap max-h-44 overflow-y-auto opacity-85"
                      >
                        {msg.thought}
                      </div>
                    )}
                  </div>
                )}

                {/* Borderless Collapsible Server Code Execution Verification Log */}
                {msg.codeExecLogs && msg.codeExecLogs.length > 0 && (
                  <div
                    style={{
                      backgroundColor: 'color-mix(in srgb, #10B981 9%, var(--bg-panel-alt))'
                    }}
                    className="rounded-2xl overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCodeExec((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                      }
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-semibold text-emerald-400"
                    >
                      <span className="flex items-center gap-1.5">
                        <CheckCircle2 size={12} />
                        <span>
                          {pick(
                            `Đã tự chạy code kiểm chứng (${msg.codeExecLogs.length} bước)`,
                            `Verified via server code execution (${msg.codeExecLogs.length} steps)`
                          )}
                        </span>
                      </span>
                      <ChevronRight
                        size={12}
                        className={`transition-transform duration-200 ${codeExecOpen ? 'rotate-90' : ''}`}
                      />
                    </button>
                    {codeExecOpen && (
                      <div className="px-3 pb-2.5 space-y-2 max-h-48 overflow-y-auto no-scrollbar">
                        {msg.codeExecLogs.map((entry, eIdx) => (
                          <div key={eIdx} className="space-y-1">
                            {entry.code && (
                              <pre
                                style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
                                className="p-2 rounded-xl font-mono text-[10.5px] overflow-x-auto whitespace-pre-wrap"
                              >
                                {entry.code}
                              </pre>
                            )}
                            {entry.output && (
                              <pre
                                style={{ backgroundColor: 'var(--bg-panel)', color: '#34D399' }}
                                className="p-2 rounded-xl font-mono text-[10.5px] overflow-x-auto whitespace-pre-wrap"
                              >
                                {entry.output}
                              </pre>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {msg.error ? (
                  <div
                    style={{ backgroundColor: 'rgba(244, 63, 94, 0.12)' }}
                    className="p-3.5 rounded-2xl space-y-2.5 text-[12px] text-rose-400 leading-relaxed"
                  >
                    <div className="whitespace-pre-wrap">{msg.error}</div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {msg.retryPrompt && (
                        <button
                          type="button"
                          onClick={() => void sendMessage(msg.retryPrompt!)}
                          style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                          className="h-7 px-3 rounded-full text-[11px] font-bold hover:brightness-110"
                        >
                          {pick('Thử lại', 'Retry')}
                        </button>
                      )}
                      {activeProvider === 'gemini' && settings.modelId !== 'gemma-4-31b-it' && (
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ modelId: 'gemma-4-31b-it' })}
                          className="h-7 px-3 rounded-full bg-sky-500/15 text-sky-400 text-[11px] font-bold hover:bg-sky-500/25"
                        >
                          Gemma 4 31B
                        </button>
                      )}
                      {activeProvider === 'gemini' && settings.modelId !== 'gemini-3.8-flash' && (
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ modelId: 'gemini-3.8-flash' })}
                          className="h-7 px-3 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-bold hover:bg-emerald-500/25"
                        >
                          3.8 Flash
                        </button>
                      )}
                      {activeProvider === 'openrouter' && effectiveModelId !== 'openrouter/free' && (
                        <button
                          type="button"
                          onClick={() => onUpdateSettings({ providerModelId: 'openrouter/free' })}
                          className="h-7 px-3 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-bold hover:bg-emerald-500/25"
                        >
                          {pick('Dùng Auto (Free)', 'Use Auto (Free)')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setKeyEditorOpen(true)}
                        style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                        className="h-7 px-3 rounded-full text-[11px] font-semibold"
                      >
                        API Key
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="px-0.5 py-0.5">
                    {msg.text ? (
                      <AiMarkdownView
                        content={msg.text}
                        hasActiveFile={Boolean(activeFile && activeFile.language !== 'asset')}
                        onApplyCode={(code) => onApplyCodeToFile(code, false)}
                        onPreviewDiff={onPreviewAiDiff}
                        onInsertCode={onInsertCodeAtCursor}
                        onOpenDiff={onOpenDiffViewer}
                      />
                    ) : msg.streaming ? (
                      <div
                        className="flex items-center gap-2 py-1.5 text-[12px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span className="flex items-center gap-1">
                          <span
                            className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:0ms]"
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                          />
                          <span
                            className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:120ms]"
                            style={{ backgroundColor: 'var(--accent-secondary)' }}
                          />
                          <span
                            className="w-1.5 h-1.5 rounded-full animate-bounce [animation-delay:240ms]"
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                          />
                        </span>
                        <span>
                          {msgMeta.shortLabel} {pick('đang phân tích...', 'analyzing...')}
                          {waitSeconds > 0 ? ` (${waitSeconds}s)` : ''}
                        </span>
                      </div>
                    ) : (
                      <div
                        className="flex items-center gap-2 py-1 text-[12px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span>{pick('Đã dừng trước khi có phản hồi.', 'Stopped before response.')}</span>
                        {msg.retryPrompt && (
                          <button
                            type="button"
                            onClick={() => void sendMessage(msg.retryPrompt!)}
                            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--accent-primary)' }}
                            className="h-6 px-2.5 rounded-full text-[11px] font-semibold hover:brightness-110"
                          >
                            {pick('Thử lại', 'Retry')}
                          </button>
                        )}
                      </div>
                    )}

                    {msg.streaming && msg.text && (
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: 'var(--accent-primary)' }}
                        className="inline-block w-1.5 h-3.5 ml-1 align-middle rounded-full animate-pulse"
                      />
                    )}

                    {/* Smart 1-Tap Follow-Up Action Pills */}
                    {showFollowUps && (
                      <div className="pt-2.5 flex items-center gap-1.5 flex-wrap">
                        {followUpChips.map((chip) => (
                          <button
                            key={chip.label}
                            type="button"
                            onClick={() => {
                              hapticLight();
                              chip.onClick();
                            }}
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              color: 'var(--text-secondary)'
                            }}
                            className="h-7 px-3 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 hover:text-[var(--text-primary)] hover:brightness-110 active:scale-95 transition-all"
                          >
                            <Sparkles size={10.5} style={{ color: 'var(--accent-primary)' }} />
                            <span>{chip.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* ==================== BORDERLESS FLOATING COMPOSER & COACH DRAWER ==================== */}
      <div
        style={{
          paddingBottom: isSheet ? 'max(14px, env(safe-area-inset-bottom))' : '12px'
        }}
        className="relative z-10 px-3 pt-1.5 space-y-2 shrink-0"
      >
        {/* BORDERLESS AI DSA COACH STRUCTURED CARD (BIG-O / 5 EDGE TESTS / AUTO-FIX TO AC) */}
        {(coachBusy !== 'idle' || coachError || bigOResult || edgeTestsResult || autoFixResult) && (
          <div
            style={{
              background:
                'radial-gradient(240px circle at 90% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 72%), var(--bg-panel-alt)',
              boxShadow: '0 14px 36px -14px rgba(0, 0, 0, 0.45)'
            }}
            className="arena-stage-enter rounded-[20px] p-3.5 space-y-2.5 max-h-[280px] overflow-y-auto no-scrollbar"
          >
            {coachBusy !== 'idle' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-[12px]" style={{ color: 'var(--text-secondary)' }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                      className="w-2 h-2 rounded-full animate-pulse shrink-0"
                    />
                    <span className="truncate">
                      {coachBusy === 'big-o'
                        ? pick('Đang phân tích Big-O & soi bẫy C++...', 'Analyzing Big-O & C++ pitfalls...')
                        : coachBusy === 'edge-tests'
                          ? pick('Đang thiết kế 5 Test biên hiểm & kiểm chứng...', 'Crafting & verifying 5 edge-case tests...')
                          : autoFixStatus || pick('Đang chạy vòng lặp tự sửa C++ tới khi AC...', 'Running C++ Auto-Fix loop...')}
                    </span>
                  </div>
                  {coachBusy === 'auto-fix' && (
                    <button
                      type="button"
                      onClick={handleStopAutoFixLoop}
                      className="h-6 px-2.5 rounded-full bg-rose-500/15 text-rose-400 text-[10.5px] font-semibold shrink-0 hover:bg-rose-500/25"
                    >
                      {pick('Dừng', 'Stop')}
                    </button>
                  )}
                </div>

                {coachBusy === 'auto-fix' && autoFixRounds.length > 0 && (
                  <div className="space-y-1">
                    {autoFixRounds.map((r) => (
                      <div
                        key={r.round}
                        style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))' }}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] flex items-center justify-between gap-2"
                      >
                        <span className="truncate">{r.summary}</span>
                        <span className="font-mono text-[10px] opacity-70 shrink-0">
                          {r.passed}/{r.total}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {autoFixResult && coachBusy === 'idle' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      size={14}
                      className={autoFixResult.achievedAc ? 'text-emerald-400 shrink-0' : 'text-amber-400 shrink-0'}
                    />
                    <span className="text-[12px] font-bold truncate">
                      {autoFixResult.alreadyAc
                        ? pick(
                            `Code đã đạt ${autoFixResult.bestPassed}/${autoFixResult.totalTests} AC sẵn!`,
                            `Already passing ${autoFixResult.bestPassed}/${autoFixResult.totalTests} AC!`
                          )
                        : autoFixResult.achievedAc
                          ? pick(
                              `Đã xác minh ${autoFixResult.bestPassed}/${autoFixResult.totalTests} AC xanh 100%!`,
                              `Verified ${autoFixResult.bestPassed}/${autoFixResult.totalTests} AC 100%!`
                            )
                          : pick(
                              `Tốt nhất: ${autoFixResult.bestPassed}/${autoFixResult.totalTests} AC sau ${autoFixResult.rounds.length} vòng`,
                              `Best: ${autoFixResult.bestPassed}/${autoFixResult.totalTests} AC after ${autoFixResult.rounds.length} rounds`
                            )}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAutoFixResult(null)}
                    style={{ color: 'var(--text-secondary)' }}
                    className="p-0.5 hover:text-[var(--text-primary)]"
                  >
                    <X size={13} />
                  </button>
                </div>

                {autoFixResult.rounds.length > 0 && (
                  <div className="space-y-1">
                    {autoFixResult.rounds.map((r) => (
                      <div
                        key={r.round}
                        style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))' }}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] flex items-center justify-between gap-2"
                      >
                        <span className="truncate opacity-85">{r.summary}</span>
                        <span
                          className={`font-mono text-[10px] font-bold shrink-0 ${
                            r.phase === 'passed' ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {r.passed}/{r.total}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {autoFixResult.explanation && !autoFixResult.alreadyAc && (
                  <p className="text-[11px] leading-relaxed opacity-80 whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
                    {autoFixResult.explanation}
                  </p>
                )}

                {!autoFixResult.alreadyAc && (
                  <div className="flex items-center justify-end gap-1.5 pt-0.5">
                    {onPreviewAiDiff && (
                      <button
                        type="button"
                        onClick={() => onPreviewAiDiff(autoFixResult.bestCode)}
                        style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                        className="h-7 px-3 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                      >
                        <GitCompare size={11} />
                        <span>{pick('Xem Diff', 'Diff')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (onApplyVerifiedFix) {
                          onApplyVerifiedFix(autoFixResult.bestCode, autoFixResult.bestResults);
                        } else {
                          onApplyCodeToFile(autoFixResult.bestCode, false);
                        }
                        setAutoFixResult(null);
                      }}
                      style={{
                        backgroundColor: autoFixResult.achievedAc ? '#10B981' : 'var(--accent-primary)',
                        color: '#FFFFFF'
                      }}
                      className="h-7 px-3.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <Check size={11.5} strokeWidth={2.5} />
                      <span>
                        {autoFixResult.achievedAc
                          ? pick('Áp dụng bản đã AC', 'Apply Verified AC')
                          : pick('Áp dụng bản tốt nhất', 'Apply Best Fix')}
                      </span>
                    </button>
                  </div>
                )}
              </div>
            )}

            {coachError && (
              <div className="flex items-start justify-between gap-2 text-[11.5px] text-rose-400">
                <span>{coachError}</span>
                <button
                  type="button"
                  onClick={() => setCoachError(null)}
                  className="p-0.5 hover:text-rose-300 shrink-0"
                >
                  <X size={13} />
                </button>
              </div>
            )}

            {bigOResult && coachBusy === 'idle' && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[12px] font-bold tracking-tight truncate">
                      {bigOResult.detectedPattern}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase shrink-0 ${
                        bigOResult.verdictRisk === 'safe'
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : bigOResult.verdictRisk === 'warn'
                            ? 'bg-amber-500/15 text-amber-400'
                            : 'bg-rose-500/15 text-rose-400'
                      }`}
                    >
                      {bigOResult.verdictRisk === 'safe'
                        ? 'OK'
                        : bigOResult.verdictRisk === 'warn'
                          ? pick('Chú ý', 'Watch')
                          : 'Nguy cơ TLE'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBigOResult(null)}
                    style={{ color: 'var(--text-secondary)' }}
                    className="p-0.5 hover:text-[var(--text-primary)]"
                  >
                    <X size={13} />
                  </button>
                </div>

                <div
                  style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))' }}
                  className="grid grid-cols-3 rounded-2xl py-2.5 text-center"
                >
                  <div className="px-1.5">
                    <div className="text-[9.5px] uppercase opacity-55">Time</div>
                    <div className="font-mono text-[11.5px] font-bold" style={{ color: 'var(--accent-primary)' }}>
                      {bigOResult.timeComplexity}
                    </div>
                  </div>
                  <div className="px-1.5">
                    <div className="text-[9.5px] uppercase opacity-55">Space</div>
                    <div className="font-mono text-[11.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      {bigOResult.spaceComplexity}
                    </div>
                  </div>
                  <div className="px-1.5">
                    <div className="text-[9.5px] uppercase opacity-55">Max N (1s)</div>
                    <div className="font-mono text-[11px] font-semibold text-emerald-400 truncate">
                      {bigOResult.maxSafeN}
                    </div>
                  </div>
                </div>

                {bigOResult.summary && (
                  <p className="text-[11.5px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {bigOResult.summary}
                  </p>
                )}

                {bigOResult.pitfalls.length > 0 && (
                  <div className="space-y-1">
                    {bigOResult.pitfalls.map((p, idx) => (
                      <div key={idx} className="flex items-start gap-1.5 text-[11px] leading-snug">
                        <span
                          className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                            p.severity === 'high'
                              ? 'bg-rose-400'
                              : p.severity === 'medium'
                                ? 'bg-amber-400'
                                : 'bg-sky-400'
                          }`}
                        />
                        <span style={{ color: 'var(--text-primary)' }}>{p.text}</span>
                      </div>
                    ))}
                  </div>
                )}

                {bigOResult.optimizationTip && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] opacity-80 leading-snug flex-1">
                      {bigOResult.optimizationTip}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const tip = bigOResult.optimizationTip;
                        setBigOResult(null);
                        void sendMessage(
                          pick(
                            `Hãy tối ưu code C++ hiện tại theo gợi ý này và sửa các rủi ro đã phát hiện: ${tip}`,
                            `Optimize my C++ code based on this advice and fix detected risks: ${tip}`
                          ),
                          { includeCode: true, overrideMode: 'coder' }
                        );
                      }}
                      style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                      className="h-7 px-3 rounded-full text-[10.5px] font-semibold shrink-0 hover:brightness-110 active:scale-95 transition-all"
                    >
                      {pick('Tối ưu ngay', 'Optimize')}
                    </button>
                  </div>
                )}
              </div>
            )}

            {edgeTestsResult && coachBusy === 'idle' && (
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold">
                    {pick(
                      `AI đã tạo ${edgeTestsResult.length} Test biên hiểm`,
                      `AI generated ${edgeTestsResult.length} Edge-Case Tests`
                    )}
                  </span>
                  <button
                    type="button"
                    onClick={() => setEdgeTestsResult(null)}
                    style={{ color: 'var(--text-secondary)' }}
                    className="p-0.5 hover:text-[var(--text-primary)]"
                  >
                    <X size={13} />
                  </button>
                </div>

                <div className="space-y-1.5">
                  {edgeTestsResult.map((t, idx) => (
                    <div
                      key={idx}
                      style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))' }}
                      className="px-3 py-2 rounded-xl text-[11px] space-y-0.5"
                    >
                      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {t.name}
                      </div>
                      {t.reason && (
                        <div className="text-[10.5px] opacity-70" style={{ color: 'var(--text-secondary)' }}>
                          {t.reason}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {onImportAiTests && (
                  <div className="flex items-center justify-end gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        onImportAiTests(edgeTestsResult, false);
                        setEdgeTestsImported(true);
                      }}
                      style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                      className="h-7 px-3 rounded-full text-[10.5px] font-semibold hover:brightness-110 active:scale-95 transition-all"
                    >
                      {edgeTestsImported ? pick('Đã nạp', 'Added') : pick('Chỉ nạp Tests', 'Add Tests')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onImportAiTests(edgeTestsResult, true);
                        setEdgeTestsResult(null);
                      }}
                      style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                      className="h-7 px-3.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 hover:brightness-110 active:scale-95 transition-all"
                    >
                      <FlaskConical size={11} />
                      <span>{pick('Nạp & Chấm ngay', 'Add & Run')}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Live Context & Coach Pills Row (Clean, Scrollable, Borderless) */}
        <div className="flex items-center gap-1 px-0.5 overflow-x-auto no-scrollbar">
          {failedTests.length > 0 && (
            <button
              type="button"
              onClick={() => setAttachTests((v) => !v)}
              style={{
                backgroundColor: attachTests
                  ? 'rgba(244, 63, 94, 0.16)'
                  : 'var(--bg-panel-alt)',
                color: attachTests ? '#FB7185' : 'var(--text-secondary)'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 transition-all"
              title={pick('Đính kèm chi tiết các test bị WA/TLE/RE để AI soi đúng chỗ sai', 'Attach failed tests (WA/TLE/RE)')}
            >
              <Bug size={11} />
              <span>{pick(`Test sai (${failedTests.length})`, `Failed (${failedTests.length})`)}</span>
            </button>
          )}

          {activeSelection && (
            <button
              type="button"
              onClick={() => setAttachSelection((v) => !v)}
              style={{
                backgroundColor: attachSelection
                  ? 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-panel-alt))'
                  : 'var(--bg-panel-alt)',
                color: attachSelection ? 'var(--accent-primary)' : 'var(--text-secondary)'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 transition-all"
            >
              <Code2 size={11} />
              <span>
                L{activeSelection.startLine}–L{activeSelection.endLine}
              </span>
            </button>
          )}

          {activeFile && activeFile.language !== 'asset' && (
            <button
              type="button"
              onClick={() => setAttachFile((v) => !v)}
              style={{
                backgroundColor: attachFile
                  ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))'
                  : 'transparent',
                color: attachFile ? 'var(--accent-primary)' : 'var(--text-secondary)'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1 shrink-0 hover:bg-[var(--bg-panel-alt)] transition-all"
              title={pick('Đính kèm tệp đang mở (kèm số dòng)', 'Attach active file with line numbers')}
            >
              <FileCode2 size={11} />
              <span className="max-w-[92px] truncate">{activeFile.name}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAttachNotes((v) => !v)}
            style={{
              backgroundColor: attachNotes
                ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))'
                : 'transparent',
              color: attachNotes ? 'var(--accent-primary)' : 'var(--text-secondary)'
            }}
            className="h-6 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1 shrink-0 hover:bg-[var(--bg-panel-alt)] transition-all"
            title={pick('Đính kèm Đề bài / Ghi chú (tự bật khi có đề)', 'Attach Problem Notes')}
          >
            <FileText size={11} />
            <span>{pick('Đề bài', 'Notes')}</span>
            {hasNotesContent && !attachNotes && (
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--accent-primary)' }} />
            )}
          </button>

          <button
            type="button"
            onClick={() => setAttachConsole((v) => !v)}
            style={{
              backgroundColor: attachConsole
                ? hasConsoleError
                  ? 'rgba(244, 63, 94, 0.14)'
                  : 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))'
                : 'transparent',
              color: attachConsole
                ? hasConsoleError
                  ? '#FB7185'
                  : 'var(--accent-primary)'
                : 'var(--text-secondary)'
            }}
            className="h-6 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1 shrink-0 hover:bg-[var(--bg-panel-alt)] transition-all"
          >
            <Terminal size={11} />
            <span>Console</span>
            {hasConsoleError && <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />}
          </button>

          {siblingFiles.length > 0 && (
            <button
              type="button"
              onClick={() => setAttachSiblings((v) => !v)}
              style={{
                backgroundColor: attachSiblings
                  ? 'color-mix(in srgb, var(--accent-primary) 14%, var(--bg-panel-alt))'
                  : 'transparent',
                color: attachSiblings ? 'var(--accent-primary)' : 'var(--text-secondary)'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-medium inline-flex items-center gap-1 shrink-0 hover:bg-[var(--bg-panel-alt)] transition-all"
              title={pick(
                `Đính kèm ${siblingFiles.length} tệp liên quan cùng thư mục (HTML/CSS/JS hoặc .h)`,
                `Attach ${siblingFiles.length} sibling files in project`
              )}
            >
              <FolderKanban size={11} />
              <span>{pick(`Dự án +${siblingFiles.length}`, `Project +${siblingFiles.length}`)}</span>
            </button>
          )}

          {isCppActive && activeCode.trim().length > 0 && testCases.length > 0 && onEvaluateCandidateCode && (
            <button
              type="button"
              disabled={coachBusy !== 'idle' || isStreaming}
              onClick={() => void handleRunAutoFixLoop()}
              style={{
                backgroundColor: 'rgba(16, 185, 129, 0.15)',
                color: '#10B981'
              }}
              className="h-6 px-2.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 hover:brightness-110 active:scale-95 transition-all disabled:opacity-45"
              title={pick(
                'AI tự biên dịch & chấm thử tối đa 3 vòng cho tới khi toàn bộ Test xanh AC',
                'AI auto-compiles & verifies up to 3 rounds until all tests pass AC'
              )}
            >
              <CheckCircle2 size={11} />
              <span>{pick('Tự sửa → AC', 'Auto-Fix AC')}</span>
            </button>
          )}

          {isCppActive && activeCode.trim().length > 0 && messages.length > 0 && (
            <>
              <button
                type="button"
                disabled={coachBusy !== 'idle' || isStreaming}
                onClick={() => void handleRunBigOCoach()}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--accent-primary)' }}
                className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 hover:brightness-110 transition-all disabled:opacity-45"
              >
                <Gauge size={11} />
                <span>Big-O</span>
              </button>
              <button
                type="button"
                disabled={coachBusy !== 'idle' || isStreaming}
                onClick={() => void handleRunEdgeTestsCoach()}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: '#F59E0B' }}
                className="h-6 px-2.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 hover:brightness-110 transition-all disabled:opacity-45"
              >
                <FlaskConical size={11} />
                <span>{pick('5 Test', '5 Tests')}</span>
              </button>
            </>
          )}
        </div>

        {/* BORDERLESS FLOATING COMPOSER DOCK (MATCHES HOMSCREEN BENTO DEPTH) */}
        <div
          onDragOver={(e) => {
            if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
          }}
          onDrop={(e) => {
            if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
              e.preventDefault();
              void appendImageFiles(e.dataTransfer.files);
            }
          }}
          style={{
            backgroundColor: 'var(--bg-panel-alt)',
            boxShadow: '0 14px 36px -14px rgba(0, 0, 0, 0.45)'
          }}
          className="rounded-[22px] p-2.5 flex flex-col gap-2 transition-all focus-within:ring-2 focus-within:ring-[var(--accent-primary)]/30"
        >
          {pendingImages.length > 0 && (
            <div className="flex items-center gap-2 px-1 pt-0.5 overflow-x-auto no-scrollbar">
              {pendingImages.map((img) => (
                <div key={img.id} className="relative shrink-0 group">
                  <img
                    src={img.previewUrl}
                    alt={pick('Ảnh sắp gửi', 'Attached image')}
                    className="w-14 h-14 rounded-xl object-cover shadow-sm"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPendingImages((prev) => prev.filter((item) => item.id !== img.id))
                    }
                    className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-rose-500 transition-colors"
                  >
                    <X size={10} strokeWidth={2.5} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {voiceError && (
            <div className="px-2 py-1 rounded-[10px] text-[10.5px] font-medium text-rose-400 bg-rose-500/10">
              {voiceError}
            </div>
          )}

          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendMessage(input);
              }
            }}
            placeholder={
              !hasApiKey
                ? pick('Nhập Gemini API Key để bắt đầu...', 'Enter Gemini API Key to start...')
                : failedTests.length > 0 && attachTests
                  ? pick('Hỏi vì sao bị WA/TLE hoặc nhờ chạy tay...', 'Ask why tests failed or dry-run...')
                  : activeSelection && attachSelection
                    ? pick(`Hỏi về đoạn L${activeSelection.startLine}–L${activeSelection.endLine}...`, `Ask about L${activeSelection.startLine}–L${activeSelection.endLine}...`)
                    : pick(`Hỏi ${activeModelMeta.shortLabel}...`, `Ask ${activeModelMeta.shortLabel}...`)
            }
            style={{ color: 'var(--text-primary)' }}
            className="w-full bg-transparent px-1.5 pt-0.5 text-[13px] leading-snug outline-none resize-none max-h-[120px] select-text placeholder:opacity-55"
          />

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                void appendImageFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />

          {/* Bottom Row: Media + 3-Mode Borderless Switcher + Glowing Send */}
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1 min-w-0">
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                style={{
                  backgroundColor:
                    pendingImages.length > 0
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))'
                      : 'transparent',
                  color:
                    pendingImages.length > 0 ? 'var(--accent-primary)' : 'var(--text-secondary)'
                }}
                className="relative h-7 w-7 rounded-full flex items-center justify-center shrink-0 hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-95 transition-all"
                title={pick('Đính kèm ảnh (hoặc Ctrl+V)', 'Attach image (or Ctrl+V)')}
              >
                <ImagePlus size={14} />
                {pendingImages.length > 0 && (
                  <span
                    style={{ backgroundColor: 'var(--accent-primary)', color: '#FFFFFF' }}
                    className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 rounded-full text-[8.5px] font-bold flex items-center justify-center"
                  >
                    {pendingImages.length}
                  </span>
                )}
              </button>

              {nativeOcrAvailable && (
                <button
                  type="button"
                  disabled={isScanningOcr}
                  onClick={async () => {
                    if (isScanningOcr) return;
                    setIsScanningOcr(true);
                    try {
                      const res = await scanNativeDocumentText();
                      if (!res || !res.scanned) return;
                      const scannedText = (res.text || '').trim();
                      if (res.imageBase64) {
                        const mime = res.mimeType || 'image/jpeg';
                        const previewUrl = `data:${mime};base64,${res.imageBase64}`;
                        setPendingImages((prev) => [
                          ...prev.slice(-2),
                          {
                            id: `ocr_${Date.now()}`,
                            mimeType: mime,
                            data: res.imageBase64!,
                            previewUrl,
                            thumbUrl: previewUrl,
                            resolution: 'high'
                          }
                        ]);
                      }
                      if (scannedText) {
                        setInput((prev) => {
                          const base = prev.trim();
                          if (!base) {
                            return pick(
                              `Hãy giải thích và gợi ý thuật toán cho đề bài sau:\n\n${scannedText}`,
                              `Explain and suggest an algorithm for this scanned problem:\n\n${scannedText}`
                            );
                          }
                          return `${base}\n\n${scannedText}`;
                        });
                      }
                      hapticSuccess();
                      textareaRef.current?.focus();
                    } finally {
                      setIsScanningOcr(false);
                    }
                  }}
                  style={{
                    backgroundColor: isScanningOcr
                      ? 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel))'
                      : 'transparent',
                    color: isScanningOcr ? 'var(--accent-primary)' : 'var(--text-secondary)'
                  }}
                  className="h-7 w-7 rounded-full flex items-center justify-center shrink-0 hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-95 transition-all disabled:opacity-50"
                  title={pick('Quét đề bài từ giấy/bảng (Apple VisionKit OCR)', 'Scan problem text (VisionKit OCR)')}
                >
                  <ScanText size={14} />
                </button>
              )}

              {nativeOcrAvailable && (
                <button
                  type="button"
                  disabled={isScanningOcr}
                  onClick={() => void handleAlbumOcr()}
                  style={{
                    backgroundColor: 'transparent',
                    color: 'var(--text-secondary)'
                  }}
                  className="h-7 w-7 rounded-full flex items-center justify-center shrink-0 hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-95 transition-all disabled:opacity-50"
                  title={pick('Chọn ảnh từ Thư viện & trích xuất chữ Offline (Apple Vision)', 'Pick photo from Album & extract text offline (Apple Vision)')}
                >
                  <Images size={14} />
                </button>
              )}

              {voiceSupported && (
                <button
                  type="button"
                  onClick={() => void handleToggleVoiceInput()}
                  style={{
                    backgroundColor: isListeningVoice
                      ? 'rgba(244, 63, 94, 0.2)'
                      : 'transparent',
                    color: isListeningVoice ? '#FB7185' : 'var(--text-secondary)'
                  }}
                  className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 hover:bg-[var(--bg-panel)] hover:text-[var(--text-primary)] active:scale-95 transition-all ${
                    isListeningVoice ? 'animate-pulse ring-1 ring-rose-400/60' : ''
                  }`}
                  title={
                    isListeningVoice
                      ? pick('Đang nghe giọng nói... Bấm để dừng', 'Listening... Tap to stop')
                      : pick('Hỏi AI bằng giọng nói (Tiếng Việt / English)', 'Voice input for AI (Vietnamese / English)')
                  }
                >
                  {isListeningVoice ? <MicOff size={13.5} /> : <Mic size={14} />}
                </button>
              )}

              {/* Borderless 3-Mode Pill Switcher: Gia sư · Kỹ sư · Phản biện */}
              <div
                style={{ backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 55%, var(--bg-panel))' }}
                className="p-0.5 rounded-full inline-flex items-center gap-0.5 overflow-x-auto no-scrollbar"
              >
                {(
                  [
                    { id: 'tutor', icon: <GraduationCap size={10.5} />, label: pick('Gia sư', 'Tutor') },
                    { id: 'coder', icon: <Zap size={10.5} />, label: pick('Kỹ sư', 'Coder') },
                    { id: 'critic', icon: <ShieldAlert size={10.5} />, label: pick('Phản biện', 'Critic') }
                  ] as Array<{ id: AiAssistantMode; icon: React.ReactNode; label: string }>
                ).map((m) => {
                  const active = settings.assistantMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        hapticLight();
                        onUpdateSettings({ assistantMode: m.id });
                      }}
                      style={
                        active
                          ? {
                              backgroundColor: 'var(--bg-panel-alt)',
                              color:
                                m.id === 'critic'
                                  ? '#FB7185'
                                  : m.id === 'coder'
                                    ? '#38BDF8'
                                    : 'var(--accent-primary)'
                            }
                          : { color: 'var(--text-secondary)' }
                      }
                      className={`h-6 px-2 rounded-full text-[10.5px] inline-flex items-center gap-1 shrink-0 transition-all ${
                        active ? 'font-bold shadow-sm' : 'font-medium opacity-75 hover:opacity-100'
                      }`}
                    >
                      {m.icon}
                      <span>{m.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {isStreaming ? (
              <button
                type="button"
                onClick={handleStopStream}
                className="w-8 h-8 rounded-full bg-rose-500 text-white flex items-center justify-center shrink-0 hover:brightness-110 active:scale-95 transition-all"
                title={pick('Dừng phản hồi', 'Stop')}
              >
                <Square size={10.5} fill="currentColor" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void sendMessage(input)}
                disabled={!canSend}
                style={{
                  backgroundColor: canSend ? 'var(--accent-primary)' : 'var(--bg-panel)',
                  color: canSend ? '#FFFFFF' : 'var(--text-secondary)',
                  boxShadow: canSend
                    ? '0 6px 18px -4px color-mix(in srgb, var(--accent-primary) 75%, transparent)'
                    : undefined
                }}
                className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 disabled:opacity-45 hover:brightness-110 active:scale-95 transition-all"
                title={pick('Gửi (Enter)', 'Send (Enter)')}
              >
                <ArrowUp size={14.5} strokeWidth={2.6} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AiAssistantPane;
