import React, { useEffect, useRef, useState } from 'react';
import * as monaco from 'monaco-editor';
import { emmetHTML, emmetCSS } from 'emmet-monaco-es';
import { registerLoadedMonaco } from '../utils/monacoRuntime';

registerLoadedMonaco(monaco);
import {
  FileCode2,
  Blocks,
  Globe,
  Copy,
  Check,
  Image as ImageIcon,
  FolderPlus,
  ArrowUpRight
} from 'lucide-react';
import { EditorSettings, SupportedLanguage, WorkspaceFile } from '../types/ide';
import { getAllSnippets } from '../services/snippetsStore';
import { formatCodeAsync } from '../services/codeFormatter';
import { registerCurriculumLanguageCompletions } from '../utils/languageCompletions';
import { useI18n } from '../utils/i18n';
import { hapticLight } from '../utils/iosNative';

export interface EditorCodeSelection {
  filePath: string;
  fileName: string;
  text: string;
  startLine: number;
  endLine: number;
}

interface CodeEditorProps {
  file: WorkspaceFile | null;
  settings: EditorSettings;
  breakpoint: 'mobile' | 'tablet' | 'desktop';
  editorRef?: React.MutableRefObject<monaco.editor.IStandaloneCodeEditor | null>;
  initialCursor?: { line: number; column: number } | null;
  typingSound?: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onRun: () => void;
  onFocusEditor?: () => void;
  onCursorChange?: (line: number, column: number) => void;
  onSelectionChange?: (selection: EditorCodeSelection | null) => void;
  onChangeFontSize?: (nextSize: number) => void;
  onQuickCreateTemplate?: (fileName: string, content: string) => void;
  onQuickCreateWebProject?: () => void;
}

const HTML_VOID_TAGS = new Set([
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

let extensionsInitialized = false;

function ensureMonacoWebAndCppSupport() {
  if (extensionsInitialized) return;
  extensionsInitialized = true;

  try {
    emmetHTML(monaco, ['html']);
    emmetCSS(monaco, ['css']);
  } catch {
    // Bỏ qua nếu đã đăng ký
  }

  try {
    const tsLang = (monaco.languages as unknown as {
      typescript?: typeof monaco.languages.typescript;
    }).typescript;
    if (tsLang?.javascriptDefaults) {
      tsLang.javascriptDefaults.setCompilerOptions({
        target: tsLang.ScriptTarget.ES2020,
        allowNonTsExtensions: true,
        allowJs: true,
        checkJs: false,
        jsx: tsLang.JsxEmit.ReactJSX
      });
      tsLang.javascriptDefaults.setEagerModelSync(true);
    }
    if (tsLang?.typescriptDefaults) {
      tsLang.typescriptDefaults.setCompilerOptions({
        target: tsLang.ScriptTarget.ES2020,
        module: tsLang.ModuleKind.ESNext,
        moduleResolution: tsLang.ModuleResolutionKind.NodeJs,
        allowNonTsExtensions: true,
        jsx: tsLang.JsxEmit.ReactJSX,
        esModuleInterop: true,
        allowSyntheticDefaultImports: true
      });
      // Keep syntax errors highlighted, disable unresolved-module semantic squiggles (no local node_modules in browser)
      tsLang.typescriptDefaults.setDiagnosticsOptions({
        noSemanticValidation: true,
        noSyntaxValidation: false
      });
      tsLang.typescriptDefaults.setEagerModelSync(true);
    }
  } catch {
    // Bỏ qua nếu worker chưa sẵn sàng
  }

  registerCurriculumLanguageCompletions();

  // Đăng ký nhà cung cấp Snippet IntelliSense động cho C/C++, Python, Java, C#, SQL, Web & TS
  try {
    const snippetLangs = [
      'cpp',
      'c',
      'python',
      'java',
      'csharp',
      'sql',
      'html',
      'css',
      'javascript',
      'typescript'
    ] as const;
    for (const monacoLang of snippetLangs) {
      monaco.languages.registerCompletionItemProvider(monacoLang, {
        provideCompletionItems(model, position) {
          const word = model.getWordUntilPosition(position);
          const range: monaco.IRange = {
            startLineNumber: position.lineNumber,
            endLineNumber: position.lineNumber,
            startColumn: word.startColumn,
            endColumn: word.endColumn
          };
          const mappedLang =
            monacoLang === 'c'
              ? 'cpp'
              : monacoLang === 'typescript'
                ? 'javascript'
                : monacoLang;
          const matching = getAllSnippets().filter(
            (s) =>
              s.language === 'all' ||
              s.language === mappedLang ||
              s.language === monacoLang
          );
          return {
            suggestions: matching.map((s) => ({
              label: {
                label: s.prefix,
                description: s.title
              },
              kind: monaco.languages.CompletionItemKind.Snippet,
              detail: s.builtIn ? `Snippet · ${s.title}` : `Custom · ${s.title}`,
              documentation: s.description || s.body,
              insertText: s.body,
              insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
              range,
              sortText: `0_snippet_${s.prefix}`
            }))
          };
        }
      });
    }
  } catch {
    // Bỏ qua nếu đã đăng ký
  }

  // Đăng ký bộ Format Code offline (Shift+Alt+F / Format Document)
  try {
    const formattableLangs = [
      'cpp',
      'c',
      'python',
      'java',
      'csharp',
      'sql',
      'html',
      'css',
      'javascript',
      'typescript',
      'json'
    ] as const;
    for (const monacoLang of formattableLangs) {
      monaco.languages.registerDocumentFormattingEditProvider(monacoLang, {
        async provideDocumentFormattingEdits(model, options) {
          const original = model.getValue();
          const res = await formatCodeAsync(original, monacoLang, options.tabSize || 4);
          if (res.error || !res.changed) return [];
          return [
            {
              range: model.getFullModelRange(),
              text: res.formatted
            }
          ];
        }
      });
    }
  } catch {
    // Bỏ qua nếu đã đăng ký
  }
}

function mapToMonacoLanguage(lang: SupportedLanguage): string {
  switch (lang) {
    case 'c':
      return 'c';
    case 'python':
      return 'python';
    case 'java':
      return 'java';
    case 'csharp':
      return 'csharp';
    case 'sql':
      return 'sql';
    case 'markdown':
      return 'markdown';
    case 'plaintext':
      return 'plaintext';
    case 'html':
      return 'html';
    case 'css':
      return 'css';
    case 'javascript':
      return 'javascript';
    case 'typescript':
      return 'typescript';
    case 'json':
      return 'json';
    default:
      return 'cpp';
  }
}

let sharedAudioCtx: AudioContext | null = null;

function playSoftKeyClick() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume();
    }

    const now = sharedAudioCtx.currentTime;
    const osc = sharedAudioCtx.createOscillator();
    const gain = sharedAudioCtx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 + Math.random() * 90, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.025);

    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.025);

    osc.connect(gain);
    gain.connect(sharedAudioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.028);
  } catch {
    // Bỏ qua nếu trình duyệt chặn audio trước tương tác
  }
}

export const CodeEditor: React.FC<CodeEditorProps> = ({
  file,
  settings,
  breakpoint,
  editorRef,
  initialCursor,
  typingSound = true,
  onChange,
  onSave,
  onRun,
  onFocusEditor,
  onCursorChange,
  onSelectionChange,
  onChangeFontSize,
  onQuickCreateTemplate,
  onQuickCreateWebProject
}) => {
  const { pick } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const instanceRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const suppressChangeRef = useRef(false);
  const isAutoClosingTagRef = useRef(false);
  const [copiedSnippet, setCopiedSnippet] = useState<'html' | 'css' | null>(null);
  const [zoomHudSize, setZoomHudSize] = useState<number | null>(null);
  const pinchRef = useRef<{ startDist: number; startSize: number } | null>(null);
  const zoomHudTimerRef = useRef<number | null>(null);

  const triggerZoomHud = (nextSize: number) => {
    setZoomHudSize(nextSize);
    if (zoomHudTimerRef.current) window.clearTimeout(zoomHudTimerRef.current);
    zoomHudTimerRef.current = window.setTimeout(() => setZoomHudSize(null), 750);
  };

  const handleTouchStartPinch = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && onChangeFontSize) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchRef.current = {
        startDist: Math.hypot(dx, dy),
        startSize: settings.fontSize
      };
    }
  };

  const handleTouchMovePinch = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 2 || !pinchRef.current || !onChangeFontSize) return;
    const dx = e.touches[0].clientX - e.touches[1].clientX;
    const dy = e.touches[0].clientY - e.touches[1].clientY;
    const dist = Math.hypot(dx, dy);
    const ratio = dist / Math.max(20, pinchRef.current.startDist);
    const nextSize = Math.max(11, Math.min(28, Math.round(pinchRef.current.startSize * ratio)));
    if (nextSize !== settings.fontSize) {
      onChangeFontSize(nextSize);
      triggerZoomHud(nextSize);
    }
  };

  const handleTouchEndPinch = () => {
    pinchRef.current = null;
  };

  const applyVirtualKeyboardPolicy = (suppressSoftKeyboard: boolean, dismissIfFocused = false) => {
    const dom = instanceRef.current?.getDomNode();
    if (!dom) return;
    const textareas = dom.querySelectorAll<HTMLTextAreaElement>('textarea.inputarea, textarea');
    textareas.forEach((ta) => {
      if (suppressSoftKeyboard) {
        ta.setAttribute('inputmode', 'none');
        ta.inputMode = 'none';
        ta.setAttribute('virtualkeyboardpolicy', 'manual');
        if (dismissIfFocused && document.activeElement === ta) {
          ta.blur();
          window.requestAnimationFrame(() => {
            ta.focus({ preventScroll: true });
          });
        }
      } else {
        ta.removeAttribute('inputmode');
        ta.removeAttribute('virtualkeyboardpolicy');
      }
    });
  };

  // Tự động đồng bộ chế độ Bàn phím rời (ẩn phím ảo iPad) lên textarea ẩn của Monaco
  useEffect(() => {
    const hide = Boolean(settings.hardwareKeyboardMode);
    applyVirtualKeyboardPolicy(hide, hide);
  }, [settings.hardwareKeyboardMode, file?.path]);

  // Chạm bằng chuột / trackpad rời trên iPad tự động giữ ẩn bàn phím ảo;
  // chạm ngón tay chỉ bật bàn phím ảo khi KHÔNG bật chế độ Bàn phím rời
  const handleEditorPointerDownCapture = (e: React.PointerEvent<HTMLDivElement>) => {
    const hide = Boolean(settings.hardwareKeyboardMode) || e.pointerType === 'mouse';
    applyVirtualKeyboardPolicy(hide, false);
  };

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  const onRunRef = useRef(onRun);
  onRunRef.current = onRun;

  const onFocusRef = useRef(onFocusEditor);
  onFocusRef.current = onFocusEditor;

  const onCursorRef = useRef(onCursorChange);
  onCursorRef.current = onCursorChange;

  const onSelectionRef = useRef(onSelectionChange);
  onSelectionRef.current = onSelectionChange;

  const fileMetaRef = useRef<{ path: string; name: string } | null>(null);
  fileMetaRef.current = file ? { path: file.path, name: file.name } : null;

  const typingSoundRef = useRef(typingSound);
  typingSoundRef.current = typingSound;

  const isAssetFile = Boolean(file && (file.language === 'asset' || file.content.startsWith('data:')));
  const isCodeFile = Boolean(file && !isAssetFile);

  useEffect(() => {
    if (!isCodeFile || !file || !containerRef.current) return;

    ensureMonacoWebAndCppSupport();

    const editor = monaco.editor.create(containerRef.current, {
      value: file.content,
      language: mapToMonacoLanguage(file.language),
      theme: settings.theme || 'vs-dark-modern',
      fontSize: settings.fontSize,
      lineHeight: Math.round(settings.fontSize * 1.62),
      letterSpacing: 0.15,
      fontFamily: settings.fontFamily,
      fontLigatures: true,
      tabSize: settings.tabSize,
      wordWrap: settings.wordWrap,
      minimap: { enabled: breakpoint === 'desktop' && settings.minimap },
      lineNumbers: settings.lineNumbers,
      lineNumbersMinChars: 3,
      glyphMargin: false,
      roundedSelection: true,
      renderLineHighlight: 'all',
      guides: {
        indentation: true,
        highlightActiveIndentation: true,
        bracketPairs: false
      },
      automaticLayout: true,
      fixedOverflowWidgets: true,
      useShadowDOM: false,
      scrollBeyondLastLine: false,
      smoothScrolling: true,
      overviewRulerBorder: false,
      overviewRulerLanes: 0,
      hideCursorInOverviewRuler: true,
      scrollbar: {
        verticalScrollbarSize: 8,
        horizontalScrollbarSize: 8,
        verticalSliderSize: 5,
        horizontalSliderSize: 5,
        useShadows: false,
        alwaysConsumeMouseWheel: false
      },
      cursorBlinking: 'smooth',
      cursorSmoothCaretAnimation: 'on',
      padding: { top: 14, bottom: 20 },
      quickSuggestions: settings.quickSuggestions
        ? { other: 'on', comments: 'off', strings: 'on' }
        : false,
      quickSuggestionsDelay: 40,
      suggestOnTriggerCharacters: settings.suggestOnTriggerCharacters,
      acceptSuggestionOnEnter: 'on',
      acceptSuggestionOnCommitCharacter: true,
      tabCompletion: 'on',
      wordBasedSuggestions: 'currentDocument',
      snippetSuggestions: 'inline',
      parameterHints: { enabled: true, cycle: true },
      suggest: {
        preview: true,
        filterGraceful: true,
        snippetsPreventQuickSuggestions: false,
        showIcons: true,
        showStatusBar: true,
        showKeywords: true,
        showSnippets: true,
        showFunctions: true,
        showMethods: true,
        showClasses: true,
        showVariables: true,
        showProperties: true
      },
      linkedEditing: true,
      colorDecorators: true,
      defaultColorDecorators: true,
      autoClosingBrackets: 'always',
      autoClosingQuotes: 'always',
      formatOnType: true,
      bracketPairColorization: { enabled: true }
    });

    instanceRef.current = editor;
    if (editorRef) editorRef.current = editor;

    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      onSaveRef.current();
    });
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
      onRunRef.current();
    });
    editor.addCommand(monaco.KeyCode.F5, () => {
      onRunRef.current();
    });

    const changeSub = editor.onDidChangeModelContent((e) => {
      if (suppressChangeRef.current) return;

      // Tự động đóng thẻ HTML khi vừa gõ dấu '>' (ví dụ: <div> -> <div></div>)
      if (
        !isAutoClosingTagRef.current &&
        e.changes.length === 1 &&
        e.changes[0].text === '>'
      ) {
        const model = editor.getModel();
        const pos = editor.getPosition();
        if (model && model.getLanguageId() === 'html' && pos) {
          const startLine = Math.max(1, pos.lineNumber - 8);
          const textBefore = model.getValueInRange({
            startLineNumber: startLine,
            startColumn: 1,
            endLineNumber: pos.lineNumber,
            endColumn: pos.column
          });

          if (!/\/\s*>$/.test(textBefore)) {
            const openTagMatch = textBefore.match(/<([a-zA-Z][a-zA-Z0-9-]*)(?:\s[^<>]*)?>$/);
            if (openTagMatch) {
              const tagName = openTagMatch[1];
              if (!HTML_VOID_TAGS.has(tagName.toLowerCase())) {
                const lineAfter = model.getValueInRange({
                  startLineNumber: pos.lineNumber,
                  startColumn: pos.column,
                  endLineNumber: pos.lineNumber,
                  endColumn: model.getLineMaxColumn(pos.lineNumber)
                });
                if (!lineAfter.trimStart().toLowerCase().startsWith(`</${tagName.toLowerCase()}>`)) {
                  isAutoClosingTagRef.current = true;
                  try {
                    editor.executeEdits('html-auto-close-tag', [
                      {
                        range: new monaco.Range(pos.lineNumber, pos.column, pos.lineNumber, pos.column),
                        text: `</${tagName}>`,
                        forceMoveMarkers: false
                      }
                    ]);
                    editor.setPosition(pos);
                  } finally {
                    isAutoClosingTagRef.current = false;
                  }
                }
              }
            }
          }
        }
      }

      if (typingSoundRef.current && !isAutoClosingTagRef.current) {
        playSoftKeyClick();
      }
      onChangeRef.current(editor.getValue());
    });

    const cursorSub = editor.onDidChangeCursorPosition((e) => {
      onCursorRef.current?.(e.position.lineNumber, e.position.column);
    });

    let selectionTimer: number | null = null;
    let lastSelectionKey = '';
    const selectionSub = editor.onDidChangeCursorSelection((e) => {
      if (!onSelectionRef.current) return;
      const sel = e.selection;
      const isEmpty = sel.isEmpty();
      const key = isEmpty
        ? ''
        : `${sel.startLineNumber}:${sel.startColumn}-${sel.endLineNumber}:${sel.endColumn}`;
      if (key === lastSelectionKey) return;
      lastSelectionKey = key;

      if (selectionTimer) window.clearTimeout(selectionTimer);
      selectionTimer = window.setTimeout(() => {
        const cb = onSelectionRef.current;
        if (!cb) return;
        const model = editor.getModel();
        const meta = fileMetaRef.current;
        if (isEmpty || !model || !meta) {
          cb(null);
          return;
        }
        const selectedText = model.getValueInRange(sel);
        if (!selectedText.trim()) {
          cb(null);
          return;
        }
        cb({
          filePath: meta.path,
          fileName: meta.name,
          text: selectedText.slice(0, 8000),
          startLine: sel.startLineNumber,
          endLine: sel.endLineNumber
        });
      }, 120);
    });

    const focusSub = editor.onDidFocusEditorWidget(() => {
      onFocusRef.current?.();
    });

    return () => {
      if (selectionTimer) window.clearTimeout(selectionTimer);
      changeSub.dispose();
      cursorSub.dispose();
      selectionSub.dispose();
      focusSub.dispose();
      editor.dispose();
      instanceRef.current = null;
      if (editorRef) editorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCodeFile]);

  useEffect(() => {
    const editor = instanceRef.current;
    if (!editor || !file || isAssetFile) return;

    const model = editor.getModel();
    const targetLang = mapToMonacoLanguage(file.language);
    if (model && model.getLanguageId() !== targetLang) {
      monaco.editor.setModelLanguage(model, targetLang);
    }

    if (editor.getValue() !== file.content) {
      suppressChangeRef.current = true;
      const pos = editor.getPosition();
      editor.setValue(file.content);
      if (pos) editor.setPosition(pos);
      suppressChangeRef.current = false;
    }
  }, [file?.path, file?.content, file?.language, isAssetFile]);

  // Restore saved cursor position whenever switching to a different file path
  const lastRestoredPathRef = useRef<string | null>(null);
  useEffect(() => {
    const editor = instanceRef.current;
    if (!editor || !file || isAssetFile) return;
    if (lastRestoredPathRef.current === file.path) return;
    lastRestoredPathRef.current = file.path;
    if (!initialCursor) return;
    const model = editor.getModel();
    if (!model) return;
    const clampedLine = Math.min(Math.max(1, initialCursor.line), model.getLineCount());
    const clampedCol = Math.min(Math.max(1, initialCursor.column), model.getLineMaxColumn(clampedLine));
    editor.setPosition({ lineNumber: clampedLine, column: clampedCol });
    editor.revealPositionInCenterIfOutsideViewport({ lineNumber: clampedLine, column: clampedCol });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.path, isCodeFile, isAssetFile]);

  useEffect(() => {
    const editor = instanceRef.current;
    if (!editor) return;

    const applyPerfOptions = () => {
      const perf = document.documentElement.getAttribute('data-perf-mode') === 'true';
      editor.updateOptions({
        smoothScrolling: !perf,
        cursorSmoothCaretAnimation: perf ? 'off' : 'on',
        cursorBlinking: perf ? 'solid' : 'smooth'
      });
    };

    applyPerfOptions();
    const obs = new MutationObserver(applyPerfOptions);
    obs.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-perf-mode']
    });
    return () => obs.disconnect();
  }, [isCodeFile]);

  useEffect(() => {
    const editor = instanceRef.current;
    if (!editor) return;

    editor.updateOptions({
      fontSize: settings.fontSize,
      lineHeight: Math.round(settings.fontSize * 1.62),
      fontFamily: settings.fontFamily,
      fontLigatures: true,
      tabSize: settings.tabSize,
      wordWrap: settings.wordWrap,
      minimap: { enabled: breakpoint === 'desktop' && settings.minimap },
      lineNumbers: settings.lineNumbers,
      colorDecorators: true,
      defaultColorDecorators: true,
      quickSuggestions: settings.quickSuggestions
        ? { other: 'on', comments: 'off', strings: 'on' }
        : false,
      suggestOnTriggerCharacters: settings.suggestOnTriggerCharacters
    });

    const primaryFont = settings.fontFamily.split(',')[0]?.trim().replace(/^['"]|['"]$/g, '');
    if (primaryFont && document.fonts?.load) {
      void document.fonts.load(`${settings.fontSize}px "${primaryFont}"`).then(() => {
        monaco.editor.remeasureFonts();
      });
    }
  }, [settings, breakpoint]);

  if (file && isAssetFile) {
    const isImage = file.content.startsWith('data:image/');
    const htmlTag = `<img src="./${file.path}" alt="${file.name}" />`;
    const cssUrl = `url("./${file.path}")`;
    const sizeKb = Math.max(1, Math.round((file.content.length * 0.75) / 1024));

    const copyText = (text: string, kind: 'html' | 'css') => {
      navigator.clipboard?.writeText(text);
      setCopiedSnippet(kind);
      window.setTimeout(() => setCopiedSnippet(null), 1500);
    };

    return (
      <div
        style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
        className="flex-1 min-h-0 flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
      >
        <div
          style={{ backgroundColor: 'var(--bg-panel-alt)', boxShadow: 'var(--shadow-card)' }}
          className="w-full max-w-md rounded-3xl p-5 space-y-4 tab-content-enter"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-9 h-9 rounded-xl accent-btn flex items-center justify-center shrink-0">
                <ImageIcon size={17} />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm font-bold truncate">{file.name}</h3>
                <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Tài nguyên cục bộ • ~{sizeKb} KB
                </p>
              </div>
            </div>
          </div>

          {isImage && (
            <div
              style={{ backgroundColor: 'var(--bg-elevated)' }}
              className="rounded-2xl p-4 flex items-center justify-center max-h-60 overflow-hidden"
            >
              <img
                src={file.content}
                alt={file.name}
                className="max-h-52 max-w-full object-contain rounded-lg shadow-md"
              />
            </div>
          )}

          <div className="space-y-2 text-xs">
            <div
              style={{ backgroundColor: 'var(--bg-elevated)' }}
              className="p-2.5 rounded-xl flex items-center justify-between gap-2"
            >
              <code className="font-mono text-[11px] truncate">{htmlTag}</code>
              <button
                type="button"
                onClick={() => copyText(htmlTag, 'html')}
                className="px-2.5 py-1 rounded-lg accent-btn text-[11px] font-semibold flex items-center gap-1 shrink-0 btn-lift"
              >
                {copiedSnippet === 'html' ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedSnippet === 'html' ? 'Đã chép' : 'HTML'}</span>
              </button>
            </div>

            <div
              style={{ backgroundColor: 'var(--bg-elevated)' }}
              className="p-2.5 rounded-xl flex items-center justify-between gap-2"
            >
              <code className="font-mono text-[11px] truncate">{cssUrl}</code>
              <button
                type="button"
                onClick={() => copyText(cssUrl, 'css')}
                style={{ backgroundColor: 'var(--bg-panel)', color: 'var(--text-primary)' }}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold flex items-center gap-1 shrink-0 btn-lift"
              >
                {copiedSnippet === 'css' ? <Check size={12} /> : <Copy size={12} />}
                <span>{copiedSnippet === 'css' ? 'Đã chép' : 'CSS'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!file) {
    const isApplePlatform =
      typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
    const modKey = isApplePlatform ? '⌘' : 'Ctrl';

    const starterTiles: Array<{
      id: string;
      title: string;
      subtitle: string;
      ext: string;
      accent: string;
      icon: React.ReactNode;
      featured?: boolean;
      onClick: () => void;
    }> = [];

    if (onQuickCreateTemplate) {
      starterTiles.push(
        {
          id: 'cpp-dsa',
          title: pick('C++ Mẫu', 'C++ Starter'),
          subtitle: 'Fast I/O · STL ready',
          ext: '.cpp',
          accent: 'var(--accent-primary)',
          featured: true,
          icon: <FileCode2 size={18} />,
          onClick: () => {
            hapticLight();
            onQuickCreateTemplate(
              `main_${Date.now().toString().slice(-3)}.cpp`,
              `#include <iostream>\n#include <vector>\n#include <algorithm>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    cout << "Hello Code With You!\\n";\n    return 0;\n}\n`
            );
          }
        },
        {
          id: 'cpp-oop',
          title: pick('Class OOP', 'C++ Class OOP'),
          subtitle: pick('Đóng gói · Nhập/Xuất', 'Class · Encapsulation'),
          ext: '.cpp',
          accent: '#A78BFA',
          icon: <Blocks size={18} />,
          onClick: () => {
            hapticLight();
            onQuickCreateTemplate(
              `oop_${Date.now().toString().slice(-3)}.cpp`,
              `#include <iostream>\n#include <string>\nusing namespace std;\n\nclass SinhVien {\nprivate:\n    string maSV;\n    string hoTen;\npublic:\n    void nhap() {\n        getline(cin, maSV);\n        getline(cin, hoTen);\n    }\n    void xuat() const {\n        cout << maSV << " - " << hoTen << "\\n";\n    }\n};\n\nint main() {\n    SinhVien sv;\n    sv.nhap();\n    sv.xuat();\n    return 0;\n}\n`
            );
          }
        },
        {
          id: 'html-single',
          title: pick('HTML Đơn lẻ', 'Single HTML'),
          subtitle: pick('Xem trước Live Server', 'Instant Live Preview'),
          ext: '.html',
          accent: '#10B981',
          icon: <Globe size={18} />,
          onClick: () => {
            hapticLight();
            onQuickCreateTemplate(
              `index_${Date.now().toString().slice(-3)}.html`,
              `<!DOCTYPE html>\n<html lang="vi">\n<head>\n  <meta charset="UTF-8" />\n  <meta name="viewport" content="width=device-width, initial-scale=1.0" />\n  <title>Live Server Demo</title>\n</head>\n<body>\n  <h1>Xin chào Live Server!</h1>\n  <script>\n    console.log("Web đã chạy!");\n  </script>\n</body>\n</html>\n`
            );
          }
        }
      );

      if (onQuickCreateWebProject) {
        starterTiles.push({
          id: 'web-starter',
          title: pick('Web Starter', 'Web Project'),
          subtitle: pick('HTML · CSS · JS (3 tệp)', 'HTML · CSS · JS (3 files)'),
          ext: '3 files',
          accent: '#38BDF8',
          icon: <FolderPlus size={18} />,
          onClick: () => {
            hapticLight();
            onQuickCreateWebProject();
          }
        });
      }
    }

    const quickHints = [
      { keys: [modKey, '↵'], label: pick('Chạy code', 'Run') },
      { keys: [modKey, 'S'], label: pick('Lưu tệp', 'Save') },
      { keys: [modKey, 'K'], label: pick('Bảng lệnh', 'Commands') }
    ];

    return (
      <div
        style={{
          background:
            'radial-gradient(520px circle at 50% 18%, color-mix(in srgb, var(--accent-primary) 11%, transparent), transparent 68%), radial-gradient(380px circle at 82% 85%, rgba(56, 189, 248, 0.07), transparent 65%), var(--bg-panel)',
          color: 'var(--text-primary)'
        }}
        className="flex-1 min-h-0 flex items-center justify-center p-5 sm:p-8 select-none overflow-y-auto no-scrollbar"
      >
        <div className="w-full max-w-[540px] flex flex-col items-center gap-7 tab-content-enter">
          {/* HANDCRAFTED BORDERLESS STUDIO EMBLEM + EDITORIAL TITLE */}
          <div className="flex flex-col items-center text-center gap-3.5">
            <div className="relative flex items-center justify-center">
              <div
                style={{
                  background:
                    'radial-gradient(circle, color-mix(in srgb, var(--accent-primary) 30%, transparent) 0%, transparent 70%)'
                }}
                className="absolute -inset-4 rounded-full blur-xl opacity-80 pointer-events-none"
              />
              <div
                style={{
                  background:
                    'radial-gradient(110px circle at 25% 15%, color-mix(in srgb, var(--accent-primary) 24%, transparent), transparent 72%), var(--bg-panel-alt)',
                  boxShadow: '0 20px 44px -18px rgba(0, 0, 0, 0.55)'
                }}
                className="relative w-[76px] h-[66px] rounded-[22px] flex items-center justify-center"
              >
                <svg viewBox="0 0 72 58" className="w-[54px] h-[44px] arena-sticker-bob" aria-hidden="true">
                  {/* Soft floating code card backdrop */}
                  <rect x="6" y="7" width="60" height="44" rx="11" fill="var(--accent-primary)" opacity="0.14" />
                  {/* Top traffic dots */}
                  <circle cx="15" cy="15" r="2.1" fill="#FB7185" opacity="0.85" />
                  <circle cx="22" cy="15" r="2.1" fill="#FBBF24" opacity="0.85" />
                  <circle cx="29" cy="15" r="2.1" fill="#34D399" opacity="0.85" />
                  {/* Crisp geometric code brackets </> */}
                  <path
                    d="M25 27 L18 33 L25 39"
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M47 27 L54 33 L47 39"
                    fill="none"
                    stroke="var(--accent-primary)"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <line
                    x1="39.5"
                    y1="24.5"
                    x2="32.5"
                    y2="41.5"
                    stroke="#38BDF8"
                    strokeWidth="3"
                    strokeLinecap="round"
                    opacity="0.92"
                  />
                </svg>
              </div>
            </div>

            <div className="space-y-1.5">
              <h3 className="text-[21px] sm:text-[23px] font-bold tracking-[-0.03em]">
                {pick('Sẵn sàng viết code', 'Ready to code')}
              </h3>
              <p
                className="text-[12.5px] sm:text-[13px] leading-relaxed max-w-[380px] opacity-70"
                style={{ color: 'var(--text-secondary)' }}
              >
                {pick(
                  'Chọn tệp ở thanh bên trái hoặc khởi tạo nhanh một khung mẫu bên dưới',
                  'Pick a file from Explorer or spin up a fresh starter template below'
                )}
              </p>
            </div>
          </div>

          {/* 2x2 BORDERLESS BENTO STARTER TILES */}
          {starterTiles.length > 0 && (
            <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-3">
              {starterTiles.map((tile, idx) => (
                <button
                  key={tile.id}
                  type="button"
                  onClick={tile.onClick}
                  style={{
                    background: tile.featured
                      ? `radial-gradient(210px circle at 0% 0%, color-mix(in srgb, ${tile.accent} 24%, transparent), transparent 72%), var(--bg-panel-alt)`
                      : `radial-gradient(190px circle at 0% 0%, color-mix(in srgb, ${tile.accent} 16%, transparent), transparent 72%), var(--bg-panel-alt)`,
                    boxShadow: '0 14px 32px -18px rgba(0, 0, 0, 0.45)',
                    animationDelay: `${idx * 45}ms`
                  }}
                  className="arena-card-rise arena-sheen-card group relative rounded-[20px] p-4 text-left flex items-center gap-3.5 hover:-translate-y-1 hover:brightness-105 active:scale-[0.98] transition-all duration-200 overflow-hidden"
                >
                  <div
                    style={{
                      backgroundColor: `color-mix(in srgb, ${tile.accent} 16%, var(--bg-panel))`,
                      color: tile.accent
                    }}
                    className="w-11 h-11 rounded-[15px] flex items-center justify-center shrink-0 group-hover:scale-110 group-hover:-rotate-3 transition-transform duration-200"
                  >
                    {tile.icon}
                  </div>

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[13.5px] font-bold tracking-tight truncate">
                        {tile.title}
                      </span>
                      <span
                        style={{
                          backgroundColor: `color-mix(in srgb, ${tile.accent} 14%, transparent)`,
                          color: tile.accent
                        }}
                        className="px-1.5 py-[1px] rounded-md font-mono text-[9.5px] font-bold shrink-0"
                      >
                        {tile.ext}
                      </span>
                    </div>
                    <div
                      className="text-[11px] font-mono truncate opacity-65"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {tile.subtitle}
                    </div>
                  </div>

                  <ArrowUpRight
                    size={15}
                    style={{ color: tile.accent }}
                    className="opacity-45 group-hover:opacity-100 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                  />
                </button>
              ))}
            </div>
          )}

          {/* AIRY HORIZONTAL TACTILE 3D KEYCAP SHORTCUT DOCK */}
          <div className="flex items-center justify-center flex-wrap gap-x-5 gap-y-2.5 pt-1">
            {quickHints.map((hint) => (
              <div key={hint.label} className="inline-flex items-center gap-2 text-[11.5px]">
                <span className="inline-flex items-center gap-1">
                  {hint.keys.map((k) => (
                    <kbd
                      key={k}
                      style={{
                        backgroundColor: 'var(--bg-panel-alt)',
                        color: 'var(--text-primary)',
                        boxShadow:
                          'inset 0 -2px 0 rgba(0, 0, 0, 0.28), 0 4px 10px -4px rgba(0, 0, 0, 0.35)'
                      }}
                      className="min-w-[24px] h-[24px] px-1.5 rounded-[8px] font-mono text-[11px] font-bold inline-flex items-center justify-center"
                    >
                      {k}
                    </kbd>
                  ))}
                </span>
                <span style={{ color: 'var(--text-secondary)' }} className="opacity-70 font-medium">
                  {hint.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      onPointerDownCapture={handleEditorPointerDownCapture}
      onTouchStart={handleTouchStartPinch}
      onTouchMove={handleTouchMovePinch}
      onTouchEnd={handleTouchEndPinch}
      onTouchCancel={handleTouchEndPinch}
      className="flex-1 min-h-0 min-w-0 w-full h-full relative"
    >
      <div ref={containerRef} className="w-full h-full" />
      {zoomHudSize !== null && (
        <div
          style={{
            backgroundColor: 'var(--bg-panel)',
            color: 'var(--text-primary)',
            boxShadow: '0 18px 42px -12px rgba(0, 0, 0, 0.5)'
          }}
          className="pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-30 px-4 py-2 rounded-full backdrop-blur-xl flex items-center gap-2 ios-popover-enter"
        >
          <span className="text-xs font-bold opacity-60">Aa</span>
          <span className="font-mono text-base font-extrabold" style={{ color: 'var(--accent-primary)' }}>
            {zoomHudSize}px
          </span>
        </div>
      )}
    </div>
  );
};