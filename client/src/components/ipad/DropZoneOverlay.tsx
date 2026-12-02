import React from 'react';
import { FileUp, Sparkles } from 'lucide-react';
import { useI18n } from '../../utils/i18n';

interface DropZoneOverlayProps {
  visible: boolean;
}

export const DropZoneOverlay: React.FC<DropZoneOverlayProps> = ({ visible }) => {
  const { pick } = useI18n();
  if (!visible) return null;

  return (
    <div className="fixed inset-0 z-50 pointer-events-none p-4 sm:p-6 flex items-center justify-center bg-black/45 backdrop-blur-md ios-backdrop-enter">
      <div
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-panel) 90%, transparent)',
          backdropFilter: 'blur(32px) saturate(185%)',
          WebkitBackdropFilter: 'blur(32px) saturate(185%)',
          boxShadow: '0 28px 72px -16px var(--accent-glow), inset 0 1px 0.5px rgba(255, 255, 255, 0.14)'
        }}
        className="w-full max-w-lg rounded-[26px] px-8 py-10 flex flex-col items-center text-center gap-3 ios-modal-enter"
      >
        <div
          style={{ backgroundColor: 'var(--bg-active)', color: 'var(--accent-primary)' }}
          className="w-16 h-16 rounded-2xl flex items-center justify-center shadow-inner"
        >
          <FileUp size={30} />
        </div>
        <h3 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          {pick('Thả tệp hoặc đoạn code vào Workspace', 'Drop files or code into Workspace')}
        </h3>
        <p className="text-xs leading-relaxed max-w-sm" style={{ color: 'var(--text-secondary)' }}>
          {pick(
            'Hỗ trợ kéo thả trực tiếp từ ứng dụng Tệp (iPadOS Split View) hoặc kéo đoạn văn bản code (.cpp, .c, .py, .html, .css, .js, ảnh tài nguyên...)',
            'Supports dragging directly from Files app (iPadOS Split View) or dropping code & assets (.cpp, .c, .py, .html, .css, .js, images...)'
          )}
        </p>
        <span
          style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--accent-primary)' }}
          className="mt-1 px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5"
        >
          <Sparkles size={12} />
          {pick('Tự động lưu & mở ngay trong trình soạn thảo', 'Auto-saved & opened immediately in Editor')}
        </span>
      </div>
    </div>
  );
};
