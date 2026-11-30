import React, { useState, useMemo } from 'react';
import { Search, ArrowUpDown, Download } from 'lucide-react';
import { DownloadedMediaItem } from '@/src/types/media';
import { DownloadCard } from '@/src/components/DownloadCard';
import { EmptyState } from '@/src/components/ActionModals';
import { STRINGS } from '@/src/i18n/strings';

interface AllDownloadsScreenProps {
  downloads: DownloadedMediaItem[];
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

export const AllDownloadsScreen: React.FC<AllDownloadsScreenProps> = ({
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
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'video' | 'audio'>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'size'>('newest');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return downloads
      .filter((item) => {
        if (filter !== 'all' && item.mediaType !== filter) return false;
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          item.platform.toLowerCase().includes(q) ||
          item.author.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.title.localeCompare(b.title, 'ar');
        if (sortBy === 'size') return b.sizeMb - a.sizeMb;
        return b.createdAt - a.createdAt;
      });
  }, [downloads, search, filter, sortBy]);

  return (
    <div className="space-y-4">
      {/* Search + Filter + Sort Toolbar */}
      <div className="bg-white dark:bg-[#0B2239] rounded-2xl p-3.5 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#146C94] dark:text-[#7FD1E8] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={STRINGS.downloads.searchPlaceholder}
            className="w-full min-h-[44px] pr-10 pl-4 py-2 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] border border-[#146C94]/15 dark:border-[#7FD1E8]/20 text-xs sm:text-sm text-[#0B2239] dark:text-white focus:outline-none focus:border-[#19A7CE]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Filter Segmented Buttons */}
          <div className="flex items-center gap-1 p-1 bg-[#F2F7F9] dark:bg-[#071524] rounded-xl">
            {(
              [
                { id: 'all', label: STRINGS.downloads.filterAll },
                { id: 'video', label: STRINGS.downloads.filterVideo },
                { id: 'audio', label: STRINGS.downloads.filterAudio },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-white dark:bg-[#0B2239] text-[#146C94] dark:text-[#7FD1E8] shadow-xs'
                    : 'text-[#0B2239]/65 dark:text-[#F2F7F9]/65'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Sort Select */}
          <div className="flex items-center gap-1.5 bg-[#F2F7F9] dark:bg-[#071524] px-3 py-1.5 rounded-xl border border-[#146C94]/10 dark:border-[#7FD1E8]/15">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#146C94] dark:text-[#7FD1E8]" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'newest' | 'name' | 'size')}
              aria-label="ترتيب التنزيلات"
              className="bg-transparent text-xs font-bold text-[#0B2239] dark:text-white focus:outline-none cursor-pointer"
            >
              <option value="newest" className="dark:bg-[#0B2239]">
                {STRINGS.downloads.sortNewest}
              </option>
              <option value="name" className="dark:bg-[#0B2239]">
                {STRINGS.downloads.sortName}
              </option>
              <option value="size" className="dark:bg-[#0B2239]">
                {STRINGS.downloads.sortSize}
              </option>
            </select>
          </div>
        </div>
      </div>

      {/* Results List */}
      {downloads.length === 0 ? (
        <EmptyState
          icon={<Download className="w-7 h-7" />}
          title={STRINGS.downloads.emptyAllTitle}
          body={STRINGS.downloads.emptyAllBody}
          actionLabel={STRINGS.downloads.goToHome}
          onAction={onGoHome}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Search className="w-7 h-7" />}
          title={STRINGS.downloads.emptySearchTitle}
          body={STRINGS.downloads.emptySearchBody}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {filtered.map((item) => (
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
      )}
    </div>
  );
};
