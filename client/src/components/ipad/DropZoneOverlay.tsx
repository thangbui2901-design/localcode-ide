import React, { useEffect, useRef, useState } from 'react';
import { FileUp, Sparkles } from 'lucide-react';
import { useI18n } from '../../utils/i18n';
import { useWorkspaceDropOverlayState } from '../../utils/islandDragStore';

interface DropZoneOverlayProps {
  visible?: boolean;
  dimmed?: boolean;
}

export const DropZoneOverlay: React.FC<DropZoneOverlayProps> = React.memo(
  ({ visible: visibleProp, dimmed: dimmedProp }) => {
    const { pick } = useI18n();
    const storeState = useWorkspaceDropOverlayState();
    const visible = visibleProp !== undefined ? visibleProp : storeState.visible;
    const dimmed = dimmedProp !== undefined ? dimmedProp : storeState.dimmed;

    const [phase, setPhase] = useState<'hidden' | 'enter' | 'exit'>(() =>
      visible ? 'enter' : 'hidden'
    );
    const phaseRef = useRef<'hidden' | 'enter' | 'exit'>(phase);
    const exitTimerRef = useRef<number | null>(null);

    if (visible && phaseRef.current !== 'enter') {
      phaseRef.current = 'enter';
    }

    useEffect(() => {
      if (visible) {
        if (exitTimerRef.current !== null) {
          window.clearTimeout(exitTimerRef.current);
          exitTimerRef.current = null;
        }
        phaseRef.current = 'enter';
        setPhase('enter');
        return;
      }

      if (phaseRef.current === 'enter') {
        phaseRef.current = 'exit';
        setPhase('exit');
        if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = window.setTimeout(() => {
          exitTimerRef.current = null;
          phaseRef.current = 'hidden';
          setPhase('hidden');
        }, 210);
      }
    }, [visible]);

    useEffect(() => {
      return () => {
        if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current);
      };
    }, []);

    const effectivePhase = visible ? 'enter' : phase;
    if (effectivePhase === 'hidden') return null;

    const isEntering = effectivePhase === 'enter';

    return (
      <div
        style={{ contain: 'layout style' }}
        className={`fixed inset-0 z-50 pointer-events-none p-4 sm:p-6 pt-32 flex items-center justify-center bg-black/48 backdrop-blur-[6px] ${
          isEntering ? 'dropzone-scrim-enter' : 'dropzone-scrim-exit'
        }`}
      >
        {/* Outer dim wrapper separated from GPU enter/exit keyframes so dimming never restarts entrance */}
        <div
          style={{
            opacity: dimmed ? 0.16 : 1,
            transform: dimmed ? 'scale(0.95)' : 'scale(1)',
            transition: 'opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1)'
          }}
          className="w-full max-w-lg"
        >
          <div
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-panel) 94%, transparent)',
              boxShadow:
                '0 28px 72px -16px var(--accent-glow), 0 20px 50px -14px rgba(0, 0, 0, 0.55), inset 0 1px 0.5px rgba(255, 255, 255, 0.14)'
            }}
            className={`w-full rounded-[26px] px-8 py-9 flex flex-col items-center text-center gap-3 ${
              isEntering ? 'dropzone-card-enter' : 'dropzone-card-exit'
            }`}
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
                'Thả ở đây để mở ngay trong Editor — hoặc kéo lên Đảo nổi phía trên để tải thẳng lên Google Drive, hỏi AI hay ghim Kệ tạm.',
                'Drop here to open in Editor — or drag to the Dynamic Island above to upload to Google Drive, ask AI, or pin to Shelf.'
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
      </div>
    );
  }
);
