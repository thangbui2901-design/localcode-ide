import React from 'react';
import { Undo2, Redo2, ChevronLeft, ChevronRight } from 'lucide-react';
import { SupportedLanguage } from '../types/ide';
import { useI18n } from '../utils/i18n';

interface MobileCodingToolbarProps {
  language: SupportedLanguage;
  onInsertToken: (token: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onMoveCursor?: (delta: -1 | 1) => void;
}

const COMMON_TOKENS = ['{', '}', '(', ')', '[', ']', ';', ':', '=', '"', "'"];
const CPP_TOKENS = ['#include', 'std::', 'cout', 'cin', '->', '<<', '>>', 'return'];
const PYTHON_TOKENS = ['def', 'if', 'else', 'for', 'while', 'import', 'return', 'print()'];
const WEB_TOKENS = ['<', '>', '</', '/>', '=>', 'const', 'class=""', '#'];
const TS_REACT_TOKENS = ['const', '=>', 'interface', 'type', 'className=""', '</', '/>', '?.', '??'];
const JAVA_TOKENS = ['public', 'class', 'System.out.println()', 'new', 'void', 'return', '->', '::'];
const CSHARP_TOKENS = ['Console.WriteLine()', 'var', '=>', '?.', '??', 'async', 'await', 'new'];
const SQL_TOKENS = ['SELECT', 'FROM', 'WHERE', 'JOIN', 'ON', 'GROUP BY', 'ORDER BY', '*', ';'];

export const MobileCodingToolbar: React.FC<MobileCodingToolbarProps> = ({
  language,
  onInsertToken,
  onUndo,
  onRedo,
  onMoveCursor
}) => {
  const { pick } = useI18n();
  const isWeb =
    language === 'html' || language === 'css' || language === 'javascript' || language === 'json';
  const langTokens =
    language === 'python'
      ? PYTHON_TOKENS
      : language === 'java'
        ? JAVA_TOKENS
        : language === 'csharp'
          ? CSHARP_TOKENS
          : language === 'sql'
            ? SQL_TOKENS
            : language === 'typescript'
              ? TS_REACT_TOKENS
              : isWeb
                ? WEB_TOKENS
                : CPP_TOKENS;
  const baseCommon =
    language === 'sql' ? ['(', ')', ',', '=', '<', '>', "'", '"', '%', '_'] : COMMON_TOKENS;
  const allTokens = [...langTokens, ...baseCommon.filter((t) => !langTokens.includes(t))];

  const handleAction = (e: React.PointerEvent, fn: () => void) => {
    e.preventDefault();
    fn();
  };

  return (
    <div
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-panel) 88%, transparent)',
        backdropFilter: 'blur(28px) saturate(180%)',
        WebkitBackdropFilter: 'blur(28px) saturate(180%)',
        boxShadow: '0 -8px 24px -14px rgba(0, 0, 0, 0.28)'
      }}
      className="h-12 flex items-center gap-1.5 px-2.5 overflow-x-auto no-scrollbar shrink-0 select-none ios-sheet-enter"
    >
      <button
        type="button"
        onPointerDown={(e) => handleAction(e, () => onInsertToken('    '))}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--accent-primary) 16%, var(--bg-panel-alt))',
          color: 'var(--accent-primary)'
        }}
        className="h-8 px-3 rounded-full font-mono text-xs font-semibold shrink-0 active:scale-95 transition-transform"
        title={pick('Chèn Tab', 'Insert Tab')}
      >
        ⇥ Tab
      </button>

      {onUndo && (
        <button
          type="button"
          onPointerDown={(e) => handleAction(e, onUndo)}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform"
          title={pick('Hoàn tác (Undo)', 'Undo')}
        >
          <Undo2 size={14} />
        </button>
      )}

      {onRedo && (
        <button
          type="button"
          onPointerDown={(e) => handleAction(e, onRedo)}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
          className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform"
          title={pick('Làm lại (Redo)', 'Redo')}
        >
          <Redo2 size={14} />
        </button>
      )}

      {onMoveCursor && (
        <>
          <button
            type="button"
            onPointerDown={(e) => handleAction(e, () => onMoveCursor(-1))}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform"
            title={pick('Con trỏ sang trái', 'Move cursor left')}
          >
            <ChevronLeft size={15} />
          </button>
          <button
            type="button"
            onPointerDown={(e) => handleAction(e, () => onMoveCursor(1))}
            style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
            className="w-8 h-8 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform"
            title={pick('Con trỏ sang phải', 'Move cursor right')}
          >
            <ChevronRight size={15} />
          </button>
        </>
      )}

      {allTokens.map((tok) => (
        <button
          key={tok}
          type="button"
          onPointerDown={(e) => handleAction(e, () => onInsertToken(tok))}
          style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-primary)' }}
          className="min-w-[38px] h-8 px-2.5 rounded-full font-mono text-xs font-medium shrink-0 active:scale-95 transition-transform"
        >
          {tok}
        </button>
      ))}
    </div>
  );
};
