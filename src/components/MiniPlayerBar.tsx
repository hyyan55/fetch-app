import React from 'react';
import { Play, Pause, SkipForward, X } from 'lucide-react';
import { DownloadedMediaItem } from '@/src/types/media';
import { MediaThumbnail } from './MediaThumbnail';
import { STRINGS } from '@/src/i18n/strings';

interface MiniPlayerBarProps {
  item: DownloadedMediaItem | null;
  isPlaying: boolean;
  progressPercent: number;
  onTogglePlay: () => void;
  onNext: () => void;
  onExpand: () => void;
  onClose: () => void;
}

export const MiniPlayerBar: React.FC<MiniPlayerBarProps> = ({
  item,
  isPlaying,
  progressPercent,
  onTogglePlay,
  onNext,
  onExpand,
  onClose,
}) => {
  if (!item) return null;

  return (
    <div className="fixed bottom-3 inset-x-3 sm:inset-x-auto sm:left-6 sm:right-auto sm:w-[380px] z-40 bg-[#0B2239] text-white rounded-2xl shadow-xl border border-[#19A7CE]/30 overflow-hidden">
      {/* Thin progress line */}
      <div className="w-full h-1 bg-white/15">
        <div
          className="h-full bg-[#19A7CE] transition-all duration-200"
          style={{ width: `${Math.min(100, Math.max(0, progressPercent))}%` }}
        />
      </div>

      <div className="px-3 py-2 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onExpand}
          className="flex items-center gap-2.5 flex-1 min-w-0 text-right cursor-pointer"
        >
          <MediaThumbnail
            src={item.thumbnail}
            alt={item.title}
            mediaType={item.mediaType}
            className="w-10 h-10 rounded-xl"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold truncate">{item.title}</p>
            <p className="text-[11px] text-[#7FD1E8] truncate">
              {item.author} • {item.formatSummary}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
            className="w-10 h-10 rounded-full bg-[#19A7CE] text-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ms-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onNext}
            aria-label="المقطع التالي"
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-[#7FD1E8] cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={STRINGS.player.closeMiniPlayer}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white/70 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
