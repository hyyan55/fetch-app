import React, { useEffect } from 'react';
import {
  Home,
  Download,
  ArrowDownCircle,
  Music,
  Video,
  Heart,
  Clock,
  Folder,
  Settings,
  Info,
  X,
} from 'lucide-react';
import { Logo } from './Logo';
import { ScreenId, STRINGS } from '@/src/i18n/strings';

interface SideDrawerProps {
  isOpen: boolean;
  currentScreen: ScreenId;
  activeDownloadsCount: number;
  onClose: () => void;
  onNavigate: (screen: ScreenId) => void;
}

const WhatsAppGlyph: React.FC<{ className?: string }> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.391c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-1.984 1.422-.531.078-1.203.109-1.938-.125-.453-.141-1.031-.344-1.766-.656-3.094-1.344-5.109-4.484-5.266-4.688-.156-.203-1.266-1.688-1.266-3.219 0-1.531.797-2.281 1.078-2.594.281-.313.625-.391.828-.391.203 0 .422.016.609.016.188 0 .453-.078.703.531.266.625.891 2.172.969 2.328.078.156.125.344.031.547-.094.203-.141.328-.297.5-.156.172-.328.391-.469.516-.156.156-.313.328-.141.641.172.313.781 1.297 1.688 2.109 1.156 1.031 2.141 1.359 2.453 1.516.313.156.484.125.672-.078.188-.203.781-.906.984-1.219.203-.313.422-.266.703-.156.281.109 1.813.859 2.125 1.016.313.156.516.234.594.359.078.125.078.734-.172 1.438z" />
  </svg>
);

export const SideDrawer: React.FC<SideDrawerProps> = ({
  isOpen,
  currentScreen,
  activeDownloadsCount,
  onClose,
  onNavigate,
}) => {
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Exact 11 items in the exact order specified
  const items: Array<{
    id: ScreenId;
    label: string;
    icon: React.ReactNode;
    isWhatsApp?: boolean;
    badge?: number;
  }> = [
    { id: 'home', label: STRINGS.nav.home, icon: <Home className="w-5 h-5" /> },
    { id: 'all_downloads', label: STRINGS.nav.allDownloads, icon: <Download className="w-5 h-5" /> },
    {
      id: 'active_downloads',
      label: STRINGS.nav.activeDownloads,
      icon: <ArrowDownCircle className="w-5 h-5" />,
      badge: activeDownloadsCount > 0 ? activeDownloadsCount : undefined,
    },
    { id: 'audio', label: STRINGS.nav.audio, icon: <Music className="w-5 h-5" /> },
    { id: 'videos', label: STRINGS.nav.videos, icon: <Video className="w-5 h-5" /> },
    { id: 'favourites', label: STRINGS.nav.favourites, icon: <Heart className="w-5 h-5" /> },
    { id: 'history', label: STRINGS.nav.history, icon: <Clock className="w-5 h-5" /> },
    { id: 'file_manager', label: STRINGS.nav.fileManager, icon: <Folder className="w-5 h-5" /> },
    { id: 'settings', label: STRINGS.nav.settings, icon: <Settings className="w-5 h-5" /> },
    { id: 'about', label: STRINGS.nav.about, icon: <Info className="w-5 h-5" /> },
    {
      id: 'whatsapp_statuses',
      label: STRINGS.nav.whatsappStatuses,
      icon: <WhatsAppGlyph className="w-5 h-5 text-[#25D366]" />,
      isWhatsApp: true,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#0B2239]/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel (RTL starts on right side) */}
      <aside
        className="relative z-10 w-[84%] max-w-[320px] h-full bg-white dark:bg-[#0B2239] shadow-2xl flex flex-col overflow-hidden border-l border-[#146C94]/15 dark:border-[#7FD1E8]/15"
        aria-label="القائمة الجانبية"
      >
        {/* Gradient Header Card */}
        <div className="p-4 pt-5 pb-5 fetch-gradient text-white relative">
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق القائمة"
            className="absolute top-3 left-3 min-w-[40px] min-h-[40px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3.5 mt-1">
            <Logo size="lg" className="border-white/25" />
            <div className="min-w-0">
              <div className="text-xl font-extrabold tracking-tight leading-none">
                {STRINGS.app.name}
              </div>
              <p className="text-xs text-[#7FD1E8] mt-1.5 leading-snug">
                {STRINGS.app.subtitle}
              </p>
            </div>
          </div>
        </div>

        {/* 11 Menu Items */}
        <nav className="flex-1 overflow-y-auto py-3 px-3 space-y-1">
          {items.map((item) => {
            const isActive = currentScreen === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  onClose();
                }}
                className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-3 text-right transition-all cursor-pointer ${
                  isActive
                    ? 'bg-[#146C94]/12 dark:bg-[#19A7CE]/20 text-[#146C94] dark:text-[#7FD1E8] font-bold'
                    : 'text-[#0B2239] dark:text-[#F2F7F9]/90 hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/15 font-medium'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <span
                    className={`shrink-0 ${
                      item.isWhatsApp
                        ? ''
                        : isActive
                        ? 'text-[#146C94] dark:text-[#7FD1E8]'
                        : 'text-[#146C94]/80 dark:text-[#7FD1E8]/80'
                    }`}
                  >
                    {item.icon}
                  </span>
                  <span className="text-sm truncate">{item.label}</span>
                </span>

                {item.badge !== undefined && (
                  <span className="min-w-[24px] h-6 px-2 rounded-full bg-[#19A7CE] text-white text-xs font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </aside>
    </div>
  );
};
