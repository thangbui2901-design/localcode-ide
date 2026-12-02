import React, { useEffect, useState } from 'react';
import type * as monacoEditor from 'monaco-editor';
import { useI18n } from '../utils/i18n';

interface IPadAccessoryBarProps {
  editor: monacoEditor.editor.IStandaloneCodeEditor | null;
  onRun: () => void;
  isRunning?: boolean;
}

const QUICK_TOKENS = [
  { label: '⇥ Tab', value: '    ' },
  { label: '{', value: '{' },
  { label: '}', value: '}' },
  { label: '(', value: '(' },
  { label: ')', value: ')' },
  { label: '[', value: '[' },
  { label: ']', value: ']' },
  { label: ';', value: ';' },
  { label: '<<', value: ' << ' },
  { label: '>>', value: ' >> ' },
  { label: '->', value: '->' },
  { label: '#', value: '#' },
  { label: '&', value: '&' },
  { label: '*', value: '*' },
  { label: ':', value: ':' },
  { label: '"', value: '"' }
];

export const IPadAccessoryBar: React.FC<IPadAccessoryBarProps> = ({
  editor,
  onRun,
  isRunning = false
}) => {
  const { pick } = useI18n();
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

      {QUICK_TOKENS.map((token) => (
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
