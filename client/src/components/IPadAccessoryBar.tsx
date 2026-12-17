import React, { useEffect, useState } from 'react';
import type * as monacoEditor from 'monaco-editor';
import { SupportedLanguage } from '../types/ide';
import { useI18n } from '../utils/i18n';

interface IPadAccessoryBarProps {
  editor: monacoEditor.editor.IStandaloneCodeEditor | null;
  language?: SupportedLanguage;
  onRun: () => void;
  isRunning?: boolean;
}

type TokenDef = { label: string; value: string };

const BASE_TOKENS: TokenDef[] = [
  { label: '⇥ Tab', value: '    ' },
  { label: '{', value: '{' },
  { label: '}', value: '}' },
  { label: '(', value: '(' },
  { label: ')', value: ')' },
  { label: '[', value: '[' },
  { label: ']', value: ']' },
  { label: ';', value: ';' }
];

const CPP_EXTRA: TokenDef[] = [
  { label: '<<', value: ' << ' },
  { label: '>>', value: ' >> ' },
  { label: '->', value: '->' },
  { label: '#', value: '#' },
  { label: '&', value: '&' },
  { label: '*', value: '*' },
  { label: ':', value: ':' },
  { label: '"', value: '"' }
];

const JAVA_EXTRA: TokenDef[] = [
  { label: 'println', value: 'System.out.println(' },
  { label: 'public', value: 'public ' },
  { label: 'new', value: 'new ' },
  { label: '->', value: ' -> ' },
  { label: '::', value: '::' },
  { label: '<>', value: '<>' },
  { label: '"', value: '"' }
];

const CSHARP_EXTRA: TokenDef[] = [
  { label: 'WriteLine', value: 'Console.WriteLine(' },
  { label: '=>', value: ' => ' },
  { label: '?.', value: '?.' },
  { label: '??', value: ' ?? ' },
  { label: 'var', value: 'var ' },
  { label: '$""', value: '$""' },
  { label: '"', value: '"' }
];

const SQL_TOKENS_BAR: TokenDef[] = [
  { label: '⇥ Tab', value: '    ' },
  { label: 'SELECT', value: 'SELECT ' },
  { label: 'FROM', value: 'FROM ' },
  { label: 'WHERE', value: 'WHERE ' },
  { label: 'JOIN', value: 'JOIN ' },
  { label: 'ON', value: 'ON ' },
  { label: 'GROUP BY', value: 'GROUP BY ' },
  { label: 'ORDER BY', value: 'ORDER BY ' },
  { label: '*', value: '*' },
  { label: '(', value: '(' },
  { label: ')', value: ')' },
  { label: "'", value: "'" },
  { label: ';', value: ';' }
];

const TS_REACT_EXTRA: TokenDef[] = [
  { label: '=>', value: ' => ' },
  { label: 'const', value: 'const ' },
  { label: 'interface', value: 'interface ' },
  { label: '</', value: '</' },
  { label: '/>', value: '/>' },
  { label: '?.', value: '?.' },
  { label: ':', value: ': ' },
  { label: '"', value: '"' }
];

function getAccessoryTokens(language?: SupportedLanguage): TokenDef[] {
  if (language === 'sql') return SQL_TOKENS_BAR;
  if (language === 'java') return [...BASE_TOKENS, ...JAVA_EXTRA];
  if (language === 'csharp') return [...BASE_TOKENS, ...CSHARP_EXTRA];
  if (language === 'typescript' || language === 'javascript' || language === 'html') {
    return [...BASE_TOKENS, ...TS_REACT_EXTRA];
  }
  return [...BASE_TOKENS, ...CPP_EXTRA];
}

export const IPadAccessoryBar: React.FC<IPadAccessoryBarProps> = ({
  editor,
  language,
  onRun,
  isRunning = false
}) => {
  const { pick } = useI18n();
  const quickTokens = getAccessoryTokens(language);
  const [bottomOffset, setBottomOffset] = useState<number>(0);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(false);

  useEffect(() => {
    const hasTouch =
      typeof window !== 'undefined' &&
      (navigator.maxTouchPoints > 0 || 'ontouchstart' in window);
    setIsTouchDevice(hasTouch);

    if (!hasTouch || !window.visualViewport) return;

    const updatePosition = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const keyboardHeight = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      setBottomOffset(keyboardHeight);
    };

    window.visualViewport.addEventListener('resize', updatePosition);
    window.visualViewport.addEventListener('scroll', updatePosition);
    updatePosition();

    return () => {
      window.visualViewport?.removeEventListener('resize', updatePosition);
      window.visualViewport?.removeEventListener('scroll', updatePosition);
    };
  }, []);

  if (!isTouchDevice) return null;

  const insertText = (text: string) => {
    if (!editor) return;
    editor.focus();
    editor.trigger('ipad-accessory', 'type', { text });
  };

  return (
    <div
      style={{
        bottom: `${bottomOffset}px`,
        backgroundColor: 'color-mix(in srgb, var(--bg-panel) 86%, transparent)',
        backdropFilter: 'blur(32px) saturate(185%)',
        WebkitBackdropFilter: 'blur(32px) saturate(185%)',
        boxShadow: '0 -10px 30px -14px rgba(0, 0, 0, 0.32)'
      }}
      className="fixed left-0 right-0 z-50 flex items-center gap-1.5 overflow-x-auto no-scrollbar px-2.5 py-2 select-none"
    >
      <button
        type="button"
        onMouseDown={(e) => e.preventDefault()}
        onClick={onRun}
        disabled={isRunning}
        className="shrink-0 h-8 rounded-full run-btn px-3.5 text-xs font-semibold active:scale-95 transition-transform disabled:opacity-50"
      >
        {isRunning ? pick('Đang chạy...', 'Running...') : '▶ Run'}
      </button>

      {quickTokens.map((token) => (
        <button
          key={token.label}
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => insertText(token.value)}
          style={{
            backgroundColor: 'var(--bg-panel-alt)',
            color: 'var(--text-primary)'
          }}
          className="min-w-[36px] h-8 shrink-0 rounded-full px-2.5 font-mono text-xs font-medium active:scale-95 hover:bg-[var(--bg-elevated)] transition-all"
        >
          {token.label}
        </button>
      ))}
    </div>
  );
};
