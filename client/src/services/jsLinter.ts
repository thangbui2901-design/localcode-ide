/**
 * Lazy-loaded Browser ESLint Engine (100% offline, zero backend).
 * Dynamically imports `eslint-linter-browserify` ONLY when a JavaScript file is opened,
 * so startup & non-JS editing pay zero bundle/RAM cost.
 */

import type { IdeDiagnostic } from '../types/ide';

export interface JsLintResult {
  diagnostics: IdeDiagnostic[];
  fixableCount: number;
}

export interface JsFixResult {
  output: string;
  fixed: boolean;
  remainingCount: number;
}

let cachedLinterPromise: Promise<any> | null = null;

async function getBrowserLinter(): Promise<any> {
  if (!cachedLinterPromise) {
    cachedLinterPromise = import('eslint-linter-browserify').then((mod) => new mod.Linter());
  }
  return cachedLinterPromise;
}

const BROWSER_GLOBALS: Record<string, 'readonly'> = {
  window: 'readonly',
  document: 'readonly',
  console: 'readonly',
  navigator: 'readonly',
  location: 'readonly',
  history: 'readonly',
  screen: 'readonly',
  localStorage: 'readonly',
  sessionStorage: 'readonly',
  fetch: 'readonly',
  Headers: 'readonly',
  Request: 'readonly',
  Response: 'readonly',
  FormData: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  Blob: 'readonly',
  File: 'readonly',
  FileReader: 'readonly',
  AbortController: 'readonly',
  AbortSignal: 'readonly',
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
  requestAnimationFrame: 'readonly',
  cancelAnimationFrame: 'readonly',
  queueMicrotask: 'readonly',
  alert: 'readonly',
  confirm: 'readonly',
  prompt: 'readonly',
  Event: 'readonly',
  CustomEvent: 'readonly',
  MouseEvent: 'readonly',
  KeyboardEvent: 'readonly',
  HTMLElement: 'readonly',
  Element: 'readonly',
  Node: 'readonly',
  NodeList: 'readonly',
  Document: 'readonly',
  DOMParser: 'readonly',
  MutationObserver: 'readonly',
  IntersectionObserver: 'readonly',
  ResizeObserver: 'readonly',
  Audio: 'readonly',
  Image: 'readonly',
  CanvasRenderingContext2D: 'readonly',
  WebSocket: 'readonly',
  Worker: 'readonly',
  performance: 'readonly',
  crypto: 'readonly',
  atob: 'readonly',
  btoa: 'readonly',
  structuredClone: 'readonly',
  getComputedStyle: 'readonly',
  matchMedia: 'readonly',
  Intl: 'readonly'
};

const WEB_LEARNER_CONFIG = [
  {
    languageOptions: {
      ecmaVersion: 'latest' as const,
      sourceType: 'module' as const,
      parserOptions: {
        ecmaFeatures: { jsx: true }
      },
      globals: BROWSER_GLOBALS
    },
    rules: {
      // Real bugs -> Error (red squiggle)
      'no-undef': 'error',
      'no-dupe-keys': 'error',
      'no-dupe-args': 'error',
      'no-duplicate-case': 'error',
      'no-const-assign': 'error',
      'no-redeclare': 'error',
      'no-func-assign': 'error',
      'no-import-assign': 'error',
      'no-self-assign': 'error',
      'no-unreachable': 'error',
      'use-isnan': 'error',
      'valid-typeof': 'error',
      // Best practices & clean habits -> Warning (yellow squiggle, many auto-fixable!)
      'no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      eqeqeq: ['warn', 'smart'],
      'no-var': 'warn',
      'prefer-const': 'warn',
      'no-empty': 'warn',
      'no-extra-boolean-cast': 'warn',
      'no-constant-condition': 'warn',
      'no-debugger': 'warn',
      'no-useless-return': 'warn'
    }
  }
];

function mapEslintMessages(messages: any[], fileUri: string): JsLintResult {
  let fixableCount = 0;
  const diagnostics: IdeDiagnostic[] = [];

  for (const m of messages || []) {
    if (m.fix) fixableCount++;
    const line = Math.max(1, Number(m.line || 1));
    const column = Math.max(1, Number(m.column || 1));
    const endLine = Math.max(line, Number(m.endLine || line));
    const endColumn = Math.max(column + 1, Number(m.endColumn || column + 1));
    const ruleSuffix = m.ruleId ? ` (${m.ruleId})` : '';
    diagnostics.push({
      uri: fileUri,
      line,
      column,
      endLineNumber: endLine,
      endColumn,
      severity: m.severity === 2 || m.fatal ? 'error' : 'warning',
      message: `${String(m.message || 'Lint issue')}${ruleSuffix}`,
      source: 'ESLint'
    });
  }

  return { diagnostics, fixableCount };
}

export async function lintJavaScript(code: string, fileUri: string): Promise<JsLintResult> {
  if (!code.trim()) {
    return { diagnostics: [], fixableCount: 0 };
  }
  try {
    const linter = await getBrowserLinter();
    const messages = linter.verify(code, WEB_LEARNER_CONFIG);
    return mapEslintMessages(messages, fileUri);
  } catch {
    return { diagnostics: [], fixableCount: 0 };
  }
}

export async function fixJavaScript(code: string): Promise<JsFixResult> {
  if (!code.trim()) {
    return { output: code, fixed: false, remainingCount: 0 };
  }
  try {
    const linter = await getBrowserLinter();
    const res = linter.verifyAndFix(code, WEB_LEARNER_CONFIG);
    return {
      output: typeof res.output === 'string' ? res.output : code,
      fixed: Boolean(res.fixed),
      remainingCount: Array.isArray(res.messages) ? res.messages.length : 0
    };
  } catch {
    return { output: code, fixed: false, remainingCount: 0 };
  }
}
