import React, { useEffect, useMemo, useState } from 'react';
import { Command, X, Compass, Code2, Sparkles, Search } from 'lucide-react';
import { useI18n } from '../../utils/i18n';

interface KeyboardShortcutsHudProps {
  open: boolean;
  isHoldMode: boolean;
  onClose: () => void;
}

interface ShortcutGroup {
  id: string;
  title: string;
  accent: string;
  icon: React.ReactNode;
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
  const [query, setQuery] = useState('');

  const groups: ShortcutGroup[] = useMemo(
    () => [
      {
        id: 'nav',
        title: pick('Điều hướng & Tệp', 'Navigation & Files'),
        accent: '#38BDF8',
        icon: <Compass size={14} />,
        items: [
          { keys: ['⌘', 'P'], label: pick('Tìm nhanh & Command Palette', 'Quick Open & Command Palette') },
          { keys: ['⌘', 'B'], label: pick('Ẩn / Hiện thanh thư mục', 'Toggle File Explorer') },
          { keys: ['⌘', '⇧', 'F'], label: pick('Tìm kiếm toàn Workspace', 'Search Across Workspace') },
          { keys: ['⌘', '⇧', 'O'], label: pick('Mục lục cấu trúc (Outline)', 'Symbol Outline') },
          { keys: ['⌘', 'S'], label: pick('Lưu tệp hiện tại', 'Save Active File') }
        ]
      },
      {
        id: 'editor',
        title: pick('Soạn thảo & Thực thi', 'Editor & Run'),
        accent: '#34D399',
        icon: <Code2 size={14} />,
        items: [
          { keys: ['⌘', 'Enter'], label: pick('Chạy mã nguồn / Go Live', 'Run Code / Go Live') },
          { keys: ['⌘', 'J'], label: pick('Ẩn / Hiện Console & Tests', 'Toggle Console & Tests') },
          { keys: ['⌘', 'K'], label: pick('Xóa sạch nhật ký Console', 'Clear Console Output') },
          { keys: ['⌘', '+ / -'], label: pick('Phóng to / Thu nhỏ cỡ chữ', 'Zoom Font In / Out') },
          { keys: ['⌘', '0'], label: pick('Đặt lại cỡ chữ mặc định', 'Reset Font Size') }
        ]
      },
      {
        id: 'studio',
        title: pick('Không gian Studio', 'Studio Workspace'),
        accent: '#A78BFA',
        icon: <Sparkles size={14} />,
        items: [
          { keys: ['⌘', '\\'], label: pick('Chia đôi Editor (Split View)', 'Toggle Split View') },
          { keys: ['⌘', '⌥', 'J'], label: pick('Gắn Console Phải / Dưới đáy', 'Dock Console Right / Bottom') },
          { keys: ['⌘', '⇧', 'D'], label: pick('Lịch sử mốc & Diff View', 'Local Snapshots & Diff View') },
          { keys: ['⌘', '⇧', 'A'], label: pick('Bảng nháp Apple Pencil', 'Apple Pencil Scratchpad') },
          { keys: ['⌘', '⇧', 'N'], label: pick('Đề bài & Ghi chú song song', 'Problem & Notes Side Pane') },
          { keys: ['⌘', '⇧', 'I'], label: pick('Trợ lý AI Pro', 'AI Pro Assistant') },
          { keys: ['⌘', '⇧', 'G'], label: pick('GitHub Source Control', 'GitHub Source Control') },
          { keys: ['Esc'], label: pick('Thoát chế độ Tập trung (Zen)', 'Exit Zen Mode') }
        ]
      }
    ],
    [pick]
  );

  const filteredGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return groups;
    return groups
      .map((g) => ({
        ...g,
        items: g.items.filter(
          (item) =>
            item.label.toLowerCase().includes(q) ||
            item.keys.join(' ').toLowerCase().includes(q)
        )
      }))
      .filter((g) => g.items.length > 0);
  }, [groups, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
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

  useEffect(() => {
    if (!open || isHoldMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, isHoldMode, onClose]);

  if (!mounted) return null;

  return (
    <div
      style={{
        opacity: visible ? 1 : 0,
        transition: 'opacity 0.24s var(--ease-ios-out)'
      }}
      className={`fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-4 ${
        visible ? '' : 'pointer-events-none'
      }`}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background:
            'radial-gradient(440px circle at 10% 0%, color-mix(in srgb, var(--accent-primary) 16%, transparent), transparent 68%), radial-gradient(360px circle at 92% 4%, rgba(167, 139, 250, 0.14), transparent 66%), color-mix(in srgb, var(--bg-panel) 94%, transparent)',
          backdropFilter: 'blur(36px) saturate(190%)',
          WebkitBackdropFilter: 'blur(36px) saturate(190%)',
          boxShadow: '0 34px 92px -20px rgba(0, 0, 0, 0.68)',
          color: 'var(--text-primary)',
          opacity: visible ? 1 : 0,
          transform: visible
            ? 'translate3d(0, 0, 0) scale(1)'
            : 'translate3d(0, 18px, 0) scale(0.94)',
          filter: visible ? 'blur(0px)' : 'blur(3px)',
          transition:
            'transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.24s ease, filter 0.24s ease'
        }}
        className="w-full max-w-[920px] max-h-[86vh] rounded-[28px] p-5 sm:p-6 flex flex-col gap-5 overflow-hidden"
      >
        {/* Borderless Sculpted Header */}
        <div className="flex items-center justify-between gap-3 flex-wrap shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              style={{
                background:
                  'radial-gradient(36px circle at 30% 20%, color-mix(in srgb, var(--accent-primary) 30%, transparent), transparent 75%), var(--bg-panel-alt)',
                color: 'var(--accent-primary)',
                boxShadow: '0 10px 24px -12px rgba(0, 0, 0, 0.45)'
              }}
              className="w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0"
            >
              <Command size={18} />
            </div>
            <div className="min-w-0">
              <h2 className="text-[16px] font-bold tracking-[-0.02em] truncate">
                {pick('Phím tắt bàn phím', 'Keyboard Shortcuts')}
              </h2>
              <p className="text-[11.5px] opacity-75 truncate" style={{ color: 'var(--text-secondary)' }}>
                {isHoldMode
                  ? pick('Thả phím ⌘ để đóng nhanh', 'Release ⌘ to dismiss')
                  : pick(
                      'Nhấn giữ ⌘ (hoặc Alt trên Windows) 0.5s để xem bất cứ lúc nào',
                      'Hold ⌘ (or Alt on Windows) for 0.5s to preview anytime'
                    )}
              </p>
            </div>
          </div>

          {!isHoldMode && (
            <div className="flex items-center gap-2 shrink-0">
              <div
                style={{ backgroundColor: 'var(--bg-panel-alt)' }}
                className="h-8 px-3 rounded-full flex items-center gap-1.5 w-44 sm:w-52"
              >
                <Search size={12.5} style={{ color: 'var(--text-secondary)' }} className="opacity-60 shrink-0" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={pick('Tìm phím tắt...', 'Filter shortcuts...')}
                  style={{ color: 'var(--text-primary)' }}
                  className="flex-1 min-w-0 bg-transparent text-[11.5px] outline-none placeholder:opacity-50"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    style={{ color: 'var(--text-secondary)' }}
                    className="hover:text-[var(--text-primary)]"
                  >
                    <X size={11.5} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={onClose}
                style={{ backgroundColor: 'var(--bg-panel-alt)', color: 'var(--text-secondary)' }}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] hover:brightness-110 active:scale-90 transition-all shrink-0"
                aria-label={pick('Đóng', 'Close')}
              >
                <X size={15} />
              </button>
            </div>
          )}
        </div>

        {/* 3 Color-Accented Borderless Bento Shortcut Groups */}
        <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar">
          {filteredGroups.length === 0 ? (
            <div
              className="py-12 text-center text-[12.5px] opacity-65"
              style={{ color: 'var(--text-secondary)' }}
            >
              {pick('Không tìm thấy phím tắt nào phù hợp.', 'No matching shortcuts found.')}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {filteredGroups.map((group) => (
                <div
                  key={group.id}
                  style={{
                    background: `radial-gradient(180px circle at 10% 0%, color-mix(in srgb, ${group.accent} 14%, transparent), transparent 72%), var(--bg-panel-alt)`,
                    boxShadow: '0 12px 28px -18px rgba(0, 0, 0, 0.45)'
                  }}
                  className="rounded-[22px] p-4 space-y-3"
                >
                  <div className="flex items-center gap-2 px-0.5">
                    <span
                      style={{
                        backgroundColor: `color-mix(in srgb, ${group.accent} 16%, var(--bg-panel))`,
                        color: group.accent
                      }}
                      className="w-7 h-7 rounded-xl flex items-center justify-center shrink-0"
                    >
                      {group.icon}
                    </span>
                    <h3 className="text-[12.5px] font-bold tracking-tight truncate">
                      {group.title}
                    </h3>
                  </div>

                  <div className="space-y-1">
                    {group.items.map((item) => (
                      <div
                        key={item.label}
                        className="flex items-center justify-between gap-2.5 px-2 py-1.5 rounded-xl hover:bg-[var(--bg-panel)] transition-colors"
                      >
                        <span
                          className="text-[12px] leading-snug font-medium"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {item.label}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {item.keys.map((k) => (
                            <kbd
                              key={k}
                              style={{
                                backgroundColor:
                                  'color-mix(in srgb, var(--bg-canvas) 68%, var(--bg-panel))',
                                color: 'var(--text-primary)',
                                boxShadow: '0 2px 0 rgba(0, 0, 0, 0.32)'
                              }}
                              className="min-w-[23px] h-[22px] px-1.5 rounded-[7px] font-mono text-[10.5px] font-bold flex items-center justify-center"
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
          )}
        </div>
      </div>
    </div>
  );
};
