import React from 'react';
import { Menu } from 'lucide-react';
import { Logo } from './Logo';
import { STRINGS } from '@/src/i18n/strings';

interface HeaderProps {
  title: string;
  onOpenDrawer: () => void;
  onLogoClick: () => void;
  activeCount?: number;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  onOpenDrawer,
  onLogoClick,
  activeCount = 0,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-[#F2F7F9]/90 dark:bg-[#071524]/90 backdrop-blur-md border-b border-[#146C94]/10 dark:border-[#7FD1E8]/10">
      <div className="max-w-5xl mx-auto px-4 py-2.5 flex items-center justify-between gap-3">
        {/* Right side in RTL: Hamburger button in white circle */}
        <button
          type="button"
          onClick={onOpenDrawer}
          aria-label="فتح القائمة الجانبية"
          className="relative min-w-[44px] min-h-[44px] w-11 h-11 rounded-full bg-white dark:bg-[#0B2239] border border-[#146C94]/15 dark:border-[#7FD1E8]/20 shadow-sm flex items-center justify-center text-[#0B2239] dark:text-[#F2F7F9] hover:border-[#19A7CE] active:scale-95 transition-all cursor-pointer shrink-0"
        >
          <Menu className="w-5 h-5" />
          {activeCount > 0 && (
            <span className="absolute -top-0.5 -left-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#19A7CE] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
              {activeCount}
            </span>
          )}
        </button>

        {/* Center: Screen Title + small gray subtitle */}
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-base sm:text-lg font-bold text-[#0B2239] dark:text-white truncate leading-tight">
            {title}
          </h1>
          <p className="text-[11px] sm:text-xs text-[#146C94]/75 dark:text-[#7FD1E8]/75 truncate">
            {STRINGS.app.subtitle}
          </p>
        </div>

        {/* Left side in RTL: Magnet logo */}
        <button
          type="button"
          onClick={onLogoClick}
          aria-label={STRINGS.nav.home}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl active:scale-95 transition-transform cursor-pointer shrink-0"
        >
          <Logo size="sm" />
        </button>
      </div>
    </header>
  );
};
