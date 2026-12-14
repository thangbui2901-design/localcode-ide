import React from 'react';
import { Home, Code2, FolderTree, Terminal, Settings } from 'lucide-react';
import { useI18n } from '../utils/i18n';
import { hapticSelection } from '../utils/iosNative';

export type MobileTab = 'editor' | 'files' | 'terminal' | 'settings';

interface MobileNavProps {
  activeTab: MobileTab;
  onSelectTab: (tab: MobileTab) => void;
  onGoHome?: () => void;
  problemCount: number;
}

export const MobileNav: React.FC<MobileNavProps> = React.memo(({
  activeTab,
  onSelectTab,
  onGoHome,
  problemCount
}) => {
  const { pick } = useI18n();
  const tabs: Array<{ id: 'home' | MobileTab; label: string }> = onGoHome
    ? [
        { id: 'home', label: pick('Trang chủ', 'Home') },
        { id: 'editor', label: 'Code' },
        { id: 'files', label: pick('Dự án', 'Files') },
        { id: 'terminal', label: pick('Chạy', 'Run') },
        { id: 'settings', label: pick('Cài đặt', 'Settings') }
      ]
    : [
        { id: 'editor', label: 'Editor' },
        { id: 'files', label: 'Files' },
        { id: 'terminal', label: 'Terminal' },
        { id: 'settings', label: 'Settings' }
      ];

  const activeIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeTab)
  );

  const renderIcon = (id: 'home' | MobileTab, active: boolean) => {
    const strokeWidth = active ? 2.2 : 1.85;
    switch (id) {
      case 'home':
        return <Home size={18} strokeWidth={strokeWidth} />;
      case 'editor':
        return <Code2 size={18} strokeWidth={strokeWidth} />;
      case 'files':
        return <FolderTree size={18} strokeWidth={strokeWidth} />;
      case 'terminal':
        return <Terminal size={18} strokeWidth={strokeWidth} />;
      case 'settings':
        return <Settings size={18} strokeWidth={strokeWidth} />;
    }
  };

  return (
    <nav
      aria-label={pick('Điều hướng', 'Navigation')}
      style={{
        paddingBottom: 'max(14px, calc(env(safe-area-inset-bottom) - 6px))',
        paddingLeft: 'max(14px, env(safe-area-inset-left))',
        paddingRight: 'max(14px, env(safe-area-inset-right))'
      }}
      className="fixed inset-x-0 bottom-0 select-none pt-1 z-30 pointer-events-none"
    >
      <div className="apple-liquid-dock pointer-events-auto relative w-fit mx-auto rounded-full p-1.5 overflow-hidden">
        {/* Ánh khúc xạ kính lỏng mảnh & quầng màu đồng bộ HomeScreen Quick Dock */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-0 h-[1px] opacity-80"
          style={{
            background:
              'linear-gradient(90deg, transparent 0%, color-mix(in srgb, var(--accent-primary) 45%, #ffffff) 50%, transparent 100%)'
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-5 w-16 h-12 rounded-full blur-xl opacity-50 transition-all duration-300"
          style={{
            left: `calc(${(activeIndex + 0.5) * (100 / tabs.length)}% - 32px)`,
            background: 'color-mix(in srgb, var(--accent-primary) 34%, transparent)'
          }}
        />

        <div className="relative z-10 flex items-center gap-0.5">
          {/* Giọt kính lỏng trượt mượt giữa các icon */}
          <div
            aria-hidden="true"
            style={{
              width: `calc((100% - ${(tabs.length - 1) * 2}px) / ${tabs.length})`,
              transform: `translate3d(calc(${activeIndex * 100}% + ${activeIndex * 2}px), 0, 0)`,
              transition: 'transform 0.38s var(--ease-ios-spring)'
            }}
            className="absolute inset-y-0 left-0 pointer-events-none"
          >
            <div className="apple-liquid-dock-active w-full h-full rounded-full" />
          </div>

          {tabs.map((tab) => {
            const active = tab.id === activeTab;
            const badge = tab.id === 'terminal' ? problemCount : 0;

            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.label}
                title={tab.label}
                onClick={() => {
                  hapticSelection();
                  if (tab.id === 'home') {
                    onGoHome?.();
                  } else {
                    onSelectTab(tab.id);
                  }
                }}
                style={{
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)'
                }}
                className="relative z-10 w-11 h-9 rounded-full flex items-center justify-center hover:text-[var(--text-primary)] transition-colors duration-200 active:scale-95"
              >
                <span className={`relative ${active ? 'ios-nav-icon-active' : ''}`}>
                  {renderIcon(tab.id, active)}
                  {badge > 0 && (
                    <span className="pointer-events-none absolute -top-1.5 -right-2 min-w-[14px] h-[14px] px-1 rounded-full bg-rose-500 text-white text-[8.5px] font-bold leading-none flex items-center justify-center tabular-nums shadow-sm">
                      {badge > 99 ? '99+' : badge}
                    </span>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
});
