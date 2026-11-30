import React, { useMemo } from 'react';
import {
  Music,
  Video,
  Heart,
  Play,
  MoreVertical,
  FolderOpen,
} from 'lucide-react';
import { DownloadedMediaItem } from '@/src/types/media';
import { DownloadCard } from '@/src/components/DownloadCard';
import { MediaThumbnail } from '@/src/components/MediaThumbnail';
import { EmptyState } from '@/src/components/ActionModals';
import { STRINGS } from '@/src/i18n/strings';
import { formatMb } from '@/src/utils/audioSynth';

interface SharedCardHandlers {
  currentPlayingId?: string;
  isPlayingState: boolean;
  onPlay: (item: DownloadedMediaItem) => void;
  onToggleFavourite: (id: string) => void;
  onShare: (item: DownloadedMediaItem) => void;
  onRename: (item: DownloadedMediaItem) => void;
  onConvertToMp3: (item: DownloadedMediaItem) => void;
  onDelete: (item: DownloadedMediaItem) => void;
  onGoHome: () => void;
}

/* ---------------- 5. AUDIO SCREEN ---------------- */
interface AudioScreenProps extends SharedCardHandlers {
  downloads: DownloadedMediaItem[];
  organizeByArtist: boolean;
  onToggleOrganize: () => void;
}

export const AudioScreen: React.FC<AudioScreenProps> = ({
  downloads,
  organizeByArtist,
  onToggleOrganize,
  currentPlayingId,
  isPlayingState,
  onPlay,
  onToggleFavourite,
  onShare,
  onRename,
  onDelete,
  onGoHome,
}) => {
  const audioItems = useMemo(
    () => downloads.filter((d) => d.mediaType === 'audio'),
    [downloads]
  );

  const grouped = useMemo(() => {
    const map = new Map<string, DownloadedMediaItem[]>();
    for (const item of audioItems) {
      const key = `${item.author || STRINGS.audio.unknownArtist} — ${
        item.album || STRINGS.audio.unknownAlbum
      }`;
      const list = map.get(key) || [];
      list.push(item);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [audioItems]);

  return (
    <div className="space-y-4">
      <div className="bg-white dark:bg-[#0B2239] rounded-2xl p-3.5 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <FolderOpen className="w-4 h-4 text-[#146C94] dark:text-[#7FD1E8] shrink-0" />
          <span className="text-xs sm:text-sm font-bold text-[#0B2239] dark:text-white truncate">
            {STRINGS.audio.groupByArtistAlbum}
          </span>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={organizeByArtist}
          onClick={onToggleOrganize}
          className={`w-12 h-7 rounded-full p-1 transition-colors cursor-pointer shrink-0 ${
            organizeByArtist
              ? 'bg-[#19A7CE]'
              : 'bg-[#146C94]/25 dark:bg-[#7FD1E8]/25'
          }`}
        >
          <span
            className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
              organizeByArtist ? '-translate-x-5' : 'translate-x-0'
            }`}
          />
        </button>
      </div>

      {audioItems.length === 0 ? (
        <EmptyState
          icon={<Music className="w-7 h-7" />}
          title={STRINGS.audio.emptyTitle}
          body={STRINGS.audio.emptyBody}
          actionLabel={STRINGS.downloads.goToHome}
          onAction={onGoHome}
        />
      ) : organizeByArtist ? (
        <div className="space-y-5">
          {grouped.map(([groupName, groupItems]) => (
            <section key={groupName} className="space-y-2.5">
              <div className="flex items-center justify-between px-1">
                <h2 className="text-xs sm:text-sm font-extrabold text-[#146C94] dark:text-[#7FD1E8]">
                  {groupName}
                </h2>
                <span className="text-xs text-[#0B2239]/55 dark:text-[#F2F7F9]/55 tabular-nums">
                  {groupItems.length} {STRINGS.home.filesCountSuffix}
                </span>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {groupItems.map((item) => (
                  <DownloadCard
                    key={item.id}
                    item={item}
                    isCurrentlyPlaying={currentPlayingId === item.id}
                    isPlayingState={isPlayingState}
                    onPlay={onPlay}
                    onToggleFavourite={onToggleFavourite}
                    onShare={onShare}
                    onRename={onRename}
                    onDelete={onDelete}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {audioItems.map((item) => (
            <DownloadCard
              key={item.id}
              item={item}
              isCurrentlyPlaying={currentPlayingId === item.id}
              isPlayingState={isPlayingState}
              onPlay={onPlay}
              onToggleFavourite={onToggleFavourite}
              onShare={onShare}
              onRename={onRename}
              onDelete={onDelete}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/* ---------------- 6. VIDEOS SCREEN ---------------- */
interface VideosScreenProps extends SharedCardHandlers {
  downloads: DownloadedMediaItem[];
}

export const VideosScreen: React.FC<VideosScreenProps> = ({
  downloads,
  onPlay,
  onToggleFavourite,
  onConvertToMp3,
  onDelete,
  onGoHome,
}) => {
  const videoItems = useMemo(
    () => downloads.filter((d) => d.mediaType === 'video'),
    [downloads]
  );

  if (videoItems.length === 0) {
    return (
      <EmptyState
        icon={<Video className="w-7 h-7" />}
        title={STRINGS.videos.emptyTitle}
        body={STRINGS.videos.emptyBody}
        actionLabel={STRINGS.downloads.goToHome}
        onAction={onGoHome}
      />
    );
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
      {videoItems.map((item) => (
        <div
          key={item.id}
          className="bg-white dark:bg-[#0B2239] rounded-2xl overflow-hidden border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex flex-col"
        >
          {/* Thumbnail with duration & quality */}
          <button
            type="button"
            onClick={() => onPlay(item)}
            className="relative aspect-video w-full overflow-hidden group cursor-pointer"
          >
            <MediaThumbnail
              src={item.thumbnail}
              alt={item.title}
              mediaType="video"
              className="w-full h-full rounded-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0B2239]/75 via-transparent to-transparent" />

            <span className="absolute top-2 right-2 bg-[#0B2239]/80 text-[#7FD1E8] text-[10px] font-bold px-2 py-0.5 rounded-md">
              {item.qualityLabel}
            </span>

            <span className="absolute bottom-2 left-2 bg-[#0B2239]/85 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-md tabular-nums">
              {item.durationLabel}
            </span>

            <div className="absolute inset-0 flex items-center justify-center">
              <span className="w-11 h-11 rounded-full bg-[#19A7CE]/90 text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                <Play className="w-5 h-5 fill-current ms-0.5" />
              </span>
            </div>
          </button>

          {/* Details */}
          <div className="p-3 flex-1 flex flex-col justify-between gap-2">
            <div>
              <h3
                onClick={() => onPlay(item)}
                className="text-xs sm:text-sm font-bold text-[#0B2239] dark:text-white line-clamp-2 leading-snug cursor-pointer"
              >
                {item.title}
              </h3>
              <p className="text-[11px] text-[#146C94] dark:text-[#7FD1E8] mt-1 tabular-nums">
                {item.platform} • {formatMb(item.sizeMb)}
              </p>
            </div>

            <div className="flex items-center justify-between gap-1 pt-2 border-t border-[#146C94]/10 dark:border-[#7FD1E8]/10">
              <button
                type="button"
                onClick={() => onConvertToMp3(item)}
                className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[11px] font-bold text-[#146C94] dark:text-[#7FD1E8] hover:bg-[#19A7CE] hover:text-white transition-colors flex items-center gap-1 cursor-pointer truncate"
              >
                <Music className="w-3 h-3 shrink-0" />
                <span className="truncate">{STRINGS.videos.extractAudio}</span>
              </button>

              <div className="flex items-center shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleFavourite(item.id)}
                  aria-label="مفضلة"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-[#146C94] dark:text-[#7FD1E8] cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      item.isFavourite ? 'fill-[#19A7CE] text-[#19A7CE]' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(item)}
                  aria-label="خيارات"
                  className="w-8 h-9 rounded-full flex items-center justify-center text-[#0B2239]/55 dark:text-[#F2F7F9]/55 cursor-pointer"
                >
                  <MoreVertical className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};

/* ---------------- 7. FAVOURITES SCREEN ---------------- */
interface FavouritesScreenProps extends SharedCardHandlers {
  downloads: DownloadedMediaItem[];
}

export const FavouritesScreen: React.FC<FavouritesScreenProps> = ({
  downloads,
  currentPlayingId,
  isPlayingState,
  onPlay,
  onToggleFavourite,
  onShare,
  onRename,
  onConvertToMp3,
  onDelete,
  onGoHome,
}) => {
  const favItems = useMemo(
    () => downloads.filter((d) => d.isFavourite),
    [downloads]
  );

  if (favItems.length === 0) {
    return (
      <EmptyState
        icon={<Heart className="w-7 h-7" />}
        title={STRINGS.favourites.emptyTitle}
        body={STRINGS.favourites.emptyBody}
        actionLabel={STRINGS.downloads.goToHome}
        onAction={onGoHome}
      />
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
      {favItems.map((item) => (
        <DownloadCard
          key={item.id}
          item={item}
          isCurrentlyPlaying={currentPlayingId === item.id}
          isPlayingState={isPlayingState}
          onPlay={onPlay}
          onToggleFavourite={onToggleFavourite}
          onShare={onShare}
          onRename={onRename}
          onConvertToMp3={onConvertToMp3}
          onDelete={onDelete}
        />
      ))}
    </div>
  );
};
