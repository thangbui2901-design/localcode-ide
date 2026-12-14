import React, { useEffect, useState } from 'react';
import { Command, X } from 'lucide-react';
import { useI18n } from '../../utils/i18n';

interface KeyboardShortcutsHudProps {
  open: boolean;
  isHoldMode: boolean;
  onClose: () => void;
}

interface ShortcutGroup {
  title: string;
  items: Array<{ keys: string[]; label: string }>;
}

export const KeyboardShortcutsHud: React.FC<KeyboardShortcutsHudProps> = ({
  open,
  isHoldMode,
  onClose
}) => {
  const { pick } = useI18n();
  const [mounted, setMounted] = useState(open);
  const [visible, setVisible] = useState(false);

  const groups: ShortcutGroup[] = [
    {
      title: pick('Điều hướng & Tệp', 'Navigation & Files'),
      items: [
        { keys: ['⌘', 'P'], label: pick('Tìm nhanh & Command Palette', 'Quick Open & Command Palette') },
        { keys: ['⌘', 'B'], label: pick('Ẩn / Hiện thanh thư mục', 'Toggle File Explorer') },
        { keys: ['⌘', '⇧', 'F'], label: pick('Tìm kiếm toàn Workspace', 'Search Across Workspace') },
        { keys: ['⌘', '⇧', 'O'], label: pick('Mục lục cấu trúc (Outline)', 'Symbol Outline') },
        { keys: ['⌘', 'S'], label: pick('Lưu tệp hiện tại', 'Save Active File') }
      ]
    },
    {
      title: pick('Soạn thảo & Thực thi', 'Editor & Run'),
      items: [
        { keys: ['⌘', 'Enter'], label: pick('Chạy mã nguồn / Go Live', 'Run Code / Go Live') },
        { keys: ['⌘', 'J'], label: pick('Ẩn / Hiện Console & Tests', 'Toggle Console & Tests') },
        { keys: ['⌘', 'K'], label: pick('Xóa sạch nhật ký Console', 'Clear Console Output') },
        { keys: ['⌘', '+ / -'], label: pick('Phóng to / Thu nhỏ cỡ chữ', 'Zoom Font In / Out') },
        { keys: ['⌘', '0'], label: pick('Đặt lại cỡ chữ mặc định', 'Reset Font Size') }
      ]
    },
    {
      title: pick('Không gian iPad Pro', 'iPad Pro Studio'),
      items: [
        { keys: ['⌘', '\\'], label: pick('Chia đôi Editor (Split View)', 'Toggle Split View') },
        { keys: ['⌘', '⌥', 'J'], label: pick('Gắn Console Phải / Dưới đáy', 'Dock Console Right / Bottom') },
        { keys: ['⌘', '⇧', 'D'], label: pick('Lịch sử mốc & Diff View', 'Local Snapshots & Diff View') },
        { keys: ['⌘', '⇧', 'A'], label: pick('Bảng nháp Apple Pencil', 'Apple Pencil Scratchpad') },
        { keys: ['⌘', '⇧', 'N'], label: pick('Đề bài & Ghi chú song song', 'Problem & Notes Side Pane') },
        { keys: ['⌘', '⇧', 'I'], label: pick('Trợ lý AI Gemini 4', 'Gemini 4 AI Assistant') },
        { keys: ['⌘', '⇧', 'G'], label: pick('GitHub Source Control (Push / Pull)', 'GitHub Source Control (Push / Pull)') },
        { keys: ['Esc'], label: pick('Thoát chế độ Tập trung (Zen)', 'Exit Zen Mode') }
      ]
    }
  ];

  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => setVisible(true));
      });
      return () => window.cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = window.setTimeout(() => setMounted(false), 280);
    return () => window.clearTimeout(t);
  }, [open]);

  if (!mounted) return null;

  return (
    <div
      style={{
        opacity: visible ? 1 : 0,
        transition: 'opacity 0.26s var(--ease-ios-out)'
      }}
      className={`fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4 ${
        visible ? '' : 'pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: 'color-mix(in srgb, var(--bg-panel) 90%, transparent)',
          backdropFilter: 'blur(36px) saturate(190%)',
          WebkitBackdropFilter: 'blur(36px) saturate(190%)',
          boxShadow: '0 28px 72px -16px rgba(0, 0, 0, 0.58), inset 0 1px 0.5px rgba(255, 255, 255, 0.14)',
          color: 'var(--text-primary)',
          opacity: visible ? 1 : 0,
          transform: visible
            ? 'translate3d(0, 0, 0) scale(1)'
            : 'translate3d(0, 18px, 0) scale(0.93)',
          filter: visible ? 'blur(0px)' : 'blur(3px)',
          transition:
            'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease, filter 0.24s ease'
        }}
        className="w-full max-w-4xl rounded-[26px] p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-2.5">
            <div
              style={{ backgroundColor: 'var(--bg-active)', color: 'var(--accent-primary)' }}
              className="w-9 h-9 rounded-2xl flex items-center justify-center"
            >
              <Command size={18} />
            </div>
            <div>
              <h2 className="text-base font-bold tracking-tight">
                {pick('Phím tắt Magic Keyboard (iPadOS)', 'Keyboard Shortcuts')}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {isHoldMode
                  ? pick('Thả phím ⌘ để đóng nhanh', 'Release ⌘ to dismiss')
                  : pick(
                      'Nhấn giữ phím ⌘ (hoặc Alt trên Windows) khoảng 0.5s để xem bất cứ lúc nào',
                      'Hold ⌘ (or Alt on Windows) for 0.5s to preview shortcuts anytime'
                    )}
              </p>
            </div>
          </div>

          {!isHoldMode && (
            <button
              type="button"
              onClick={onClose}
              style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:text-[var(--text-primary)]"
            >
              <X size={15} />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {groups.map((group) => (
            <div
              key={group.title}
              style={{ backgroundColor: 'var(--bg-panel-alt)' }}
              className="rounded-2xl p-3.5 space-y-2.5"
            >
              <h3
                className="text-[11px] font-bold uppercase tracking-wider px-1"
                style={{ color: 'var(--accent-primary)' }}
              >
                {group.title}
              </h3>

              <div className="space-y-1.5">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-2 px-1 py-1 rounded-lg"
                  >
                    <span className="text-xs leading-snug" style={{ color: 'var(--text-primary)' }}>
                      {item.label}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k) => (
                        <kbd
                          key={k}
                          style={{
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)'
                          }}
                          className="min-w-[22px] h-5 px-1.5 rounded-md font-mono text-[10px] font-semibold flex items-center justify-center"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
