import React, { useState, useRef, useEffect } from 'react';
import {
  Play,
  MoreVertical,
  Heart,
  Share2,
  Edit3,
  Trash2,
  Music,
  Pause,
} from 'lucide-react';
import { DownloadedMediaItem } from '@/src/types/media';
import { MediaThumbnail } from './MediaThumbnail';
import { STRINGS } from '@/src/i18n/strings';
import { formatMb } from '@/src/utils/audioSynth';

interface DownloadCardProps {
  item: DownloadedMediaItem;
  isCurrentlyPlaying?: boolean;
  isPlayingState?: boolean;
  onPlay: (item: DownloadedMediaItem) => void;
  onToggleFavourite: (id: string) => void;
  onShare: (item: DownloadedMediaItem) => void;
  onRename: (item: DownloadedMediaItem) => void;
  onConvertToMp3?: (item: DownloadedMediaItem) => void;
  onDelete: (item: DownloadedMediaItem) => void;
}

export const DownloadCard: React.FC<DownloadCardProps> = ({
  item,
  isCurrentlyPlaying = false,
  isPlayingState = false,
  onPlay,
  onToggleFavourite,
  onShare,
  onRename,
  onConvertToMp3,
  onDelete,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) {
      document.addEventListener('mousedown', handleOutside);
    }
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [menuOpen]);

  return (
    <div className="bg-white dark:bg-[#0B2239] rounded-2xl p-3.5 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs hover:border-[#19A7CE]/40 transition-colors flex items-center gap-3 relative">
      {/* Thumbnail */}
      <button
        type="button"
        onClick={() => onPlay(item)}
        className="relative group cursor-pointer shrink-0 rounded-xl overflow-hidden focus-visible:outline-2 focus-visible:outline-[#19A7CE]"
        aria-label={`تشغيل ${item.title}`}
      >
        <MediaThumbnail
          src={item.thumbnail}
          alt={item.title}
          mediaType={item.mediaType}
          className="w-16 h-16 sm:w-[70px] sm:h-[70px] rounded-xl"
        />
        {item.durationLabel && (
          <span className="absolute bottom-1 right-1 bg-[#0B2239]/80 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-md tabular-nums">
            {item.durationLabel}
          </span>
        )}
      </button>

      {/* Main Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          <h3
            onClick={() => onPlay(item)}
            className="text-sm font-bold text-[#0B2239] dark:text-white truncate cursor-pointer hover:text-[#146C94] dark:hover:text-[#7FD1E8] transition-colors"
          >
            {item.title}
          </h3>
          {item.isFavourite && (
            <Heart className="w-3.5 h-3.5 text-[#19A7CE] fill-[#19A7CE] shrink-0" />
          )}
        </div>

        {/* Platform + Format (clean unboxed text) */}
        <p className="text-xs font-semibold text-[#146C94] dark:text-[#7FD1E8] mt-0.5 truncate">
          {item.platform} • {item.extension.toUpperCase()}
        </p>

        {/* Status line */}
        <p className="text-[11px] text-[#0B2239]/65 dark:text-[#F2F7F9]/65 mt-1 truncate tabular-nums">
          {STRINGS.downloads.statusCompleted} • {formatMb(item.sizeMb)} • {item.formatSummary}
        </p>
      </div>

      {/* Actions: Circular Play + 3-dot Menu */}
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => onPlay(item)}
          aria-label={isCurrentlyPlaying && isPlayingState ? 'إيقاف مؤقت' : 'تشغيل'}
          className={`w-11 h-11 rounded-full flex items-center justify-center transition-all cursor-pointer active:scale-95 ${
            isCurrentlyPlaying
              ? 'fetch-btn-gradient text-white shadow-sm'
              : 'bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[#146C94] dark:text-[#7FD1E8] hover:bg-[#19A7CE] hover:text-white'
          }`}
        >
          {isCurrentlyPlaying && isPlayingState ? (
            <Pause className="w-4 h-4 fill-current" />
          ) : (
            <Play className="w-4 h-4 fill-current ms-0.5" />
          )}
        </button>

        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-label="خيارات الملف"
            className="w-11 h-11 rounded-full flex items-center justify-center text-[#0B2239]/65 dark:text-[#F2F7F9]/75 hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/20 transition-colors cursor-pointer"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-12 z-40 w-48 bg-white dark:bg-[#0F2A44] rounded-2xl shadow-xl border border-[#146C94]/15 dark:border-[#7FD1E8]/20 py-1.5 overflow-hidden">
              <button
                type="button"
                onClick={() => {
                  onToggleFavourite(item.id);
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2.5 text-xs font-semibold text-right text-[#0B2239] dark:text-white hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/25 flex items-center gap-2.5 cursor-pointer"
              >
                <Heart
                  className={`w-4 h-4 ${
                    item.isFavourite ? 'text-[#19A7CE] fill-[#19A7CE]' : 'text-[#146C94] dark:text-[#7FD1E8]'
                  }`}
                />
                <span>
                  {item.isFavourite
                    ? STRINGS.downloads.menuFavouriteRemove
                    : STRINGS.downloads.menuFavouriteAdd}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onShare(item);
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2.5 text-xs font-semibold text-right text-[#0B2239] dark:text-white hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/25 flex items-center gap-2.5 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[#146C94] dark:text-[#7FD1E8]" />
                <span>{STRINGS.downloads.menuShare}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onRename(item);
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2.5 text-xs font-semibold text-right text-[#0B2239] dark:text-white hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/25 flex items-center gap-2.5 cursor-pointer"
              >
                <Edit3 className="w-4 h-4 text-[#146C94] dark:text-[#7FD1E8]" />
                <span>{STRINGS.downloads.menuRename}</span>
              </button>

              {item.mediaType === 'video' && onConvertToMp3 && (
                <button
                  type="button"
                  onClick={() => {
                    onConvertToMp3(item);
                    setMenuOpen(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-right text-[#0B2239] dark:text-white hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/25 flex items-center gap-2.5 cursor-pointer"
                >
                  <Music className="w-4 h-4 text-[#19A7CE]" />
                  <span>{STRINGS.downloads.menuConvertToMp3}</span>
                </button>
              )}

              <div className="my-1 border-t border-[#146C94]/10 dark:border-[#7FD1E8]/10" />

              <button
                type="button"
                onClick={() => {
                  onDelete(item);
                  setMenuOpen(false);
                }}
                className="w-full px-3.5 py-2.5 text-xs font-semibold text-right text-[#0B2239]/80 dark:text-[#7FD1E8] hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/25 flex items-center gap-2.5 cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-[#146C94] dark:text-[#7FD1E8]" />
                <span>{STRINGS.downloads.menuDelete}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
