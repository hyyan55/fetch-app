import React, { useState, useMemo } from 'react';
import {
  X,
  Check,
  Film,
  Music,
  Clock,
  User,
  ListVideo,
  Download,
} from 'lucide-react';
import { AnalysisResult, MediaFormatOption } from '@/src/types/media';
import { MediaThumbnail } from './MediaThumbnail';
import { STRINGS } from '@/src/i18n/strings';
import { formatMb } from '@/src/utils/format';

interface AnalysisSheetProps {
  result: AnalysisResult | null;
  onClose: () => void;
  onConfirmDownload: (
    selectedItemIds: string[],
    selectedFormat: MediaFormatOption
  ) => void;
}

export const AnalysisSheet: React.FC<AnalysisSheetProps> = ({
  result,
  onClose,
  onConfirmDownload,
}) => {
  const firstItem = result?.items[0];
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    result ? result.items.map((i) => i.id) : []
  );

  // Sync selectedIds whenever a new result opens
  const resultKey = result ? result.items.map((i) => i.id).join(',') : '';
  const [lastKey, setLastKey] = useState(resultKey);
  if (resultKey !== lastKey) {
    setLastKey(resultKey);
    setSelectedIds(result ? result.items.map((i) => i.id) : []);
  }

  const videoFormats = useMemo(
    () => firstItem?.formats.filter((f) => f.mediaType === 'video') || [],
    [firstItem]
  );
  const audioFormats = useMemo(
    () => firstItem?.formats.filter((f) => f.mediaType === 'audio') || [],
    [firstItem]
  );
  const imageFormats = useMemo(
    () => firstItem?.formats.filter((f) => f.mediaType === 'image') || [],
    [firstItem]
  );

  const [formatTab, setFormatTab] = useState<'video' | 'audio' | 'image'>(
    videoFormats.length > 0
      ? 'video'
      : audioFormats.length > 0
        ? 'audio'
        : 'image'
  );
  const [selectedFormatId, setSelectedFormatId] = useState<string>('');

  // Ensure valid active tab & default quality
  const activeTab =
    formatTab === 'video' && videoFormats.length === 0
      ? audioFormats.length > 0
        ? 'audio'
        : 'image'
      : formatTab === 'audio' && audioFormats.length === 0
        ? 'image'
        : formatTab;
  const visibleFormats =
    activeTab === 'video'
      ? videoFormats
      : activeTab === 'audio'
        ? audioFormats
        : imageFormats;
  const selectedFormat =
    firstItem?.formats.find((f) => f.id === selectedFormatId) ||
    visibleFormats[0] ||
    firstItem?.formats[0];

  if (!result || !firstItem || !selectedFormat) return null;

  const allSelected = selectedIds.length === result.items.length;

  const toggleItem = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(result.items.map((i) => i.id));
    }
  };

  const handleDownloadClick = () => {
    if (selectedIds.length === 0) return;
    onConfirmDownload(selectedIds, selectedFormat);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
      <div
        className="fixed inset-0 bg-[#0B2239]/60 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label={STRINGS.analysis.sheetTitle}
        className="relative z-10 w-full sm:max-w-xl bg-white dark:bg-[#0B2239] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#146C94]/15 dark:border-[#7FD1E8]/20 max-h-[90vh] flex flex-col overflow-hidden"
      >
        {/* Drag handle for mobile */}
        <div className="sm:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-[#146C94]/25 dark:bg-[#7FD1E8]/25" />
        </div>

        {/* Sheet Header */}
        <div className="px-5 py-3.5 border-b border-[#146C94]/10 dark:border-[#7FD1E8]/15 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-[#0B2239] dark:text-white truncate">
              {result.isPhotoPost
                ? STRINGS.analysis.photoPostTitle
                : result.isPlaylist
                  ? STRINGS.analysis.playlistTitle
                  : STRINGS.analysis.sheetTitle}
            </h2>
            <p className="text-xs text-[#146C94] dark:text-[#7FD1E8] font-medium mt-0.5">
              {result.platform} • {STRINGS.analysis.noWatermarkTag}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={STRINGS.analysis.close}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#F2F7F9] dark:bg-[#146C94]/20 text-[#0B2239] dark:text-white flex items-center justify-center hover:bg-[#146C94]/15 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Media Preview Summary */}
          {!result.isPlaylist ? (
            <div className="flex items-start gap-3.5 bg-[#F2F7F9] dark:bg-[#071524] p-3.5 rounded-2xl">
              <MediaThumbnail
                src={firstItem.thumbnail}
                alt={firstItem.title}
                mediaType={activeTab}
                className="w-24 h-20 rounded-xl"
              />
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-[#0B2239] dark:text-white leading-snug line-clamp-2">
                  {firstItem.title}
                </h3>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#0B2239]/70 dark:text-[#F2F7F9]/70 mt-2">
                  <span className="inline-flex items-center gap-1">
                    <User className="w-3.5 h-3.5 text-[#146C94] dark:text-[#7FD1E8]" />
                    {firstItem.author}
                  </span>
                  <span aria-hidden="true">•</span>
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock className="w-3.5 h-3.5 text-[#146C94] dark:text-[#7FD1E8]" />
                    {firstItem.durationLabel}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 bg-[#F2F7F9] dark:bg-[#071524] p-3.5 rounded-2xl">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl fetch-gradient text-white flex items-center justify-center shrink-0">
                    <ListVideo className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0B2239] dark:text-white truncate">
                      {result.playlistTitle}
                    </h3>
                    <p className="text-xs text-[#0B2239]/65 dark:text-[#F2F7F9]/65 mt-0.5 tabular-nums">
                      {selectedIds.length} / {result.items.length}{' '}
                      {result.isPhotoPost
                        ? STRINGS.analysis.selectedPhotosCount
                        : STRINGS.analysis.selectedItemsCount}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={toggleSelectAll}
                  className="px-3 py-2 rounded-xl text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] bg-white dark:bg-[#0B2239] border border-[#146C94]/20 dark:border-[#7FD1E8]/20 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {allSelected
                    ? STRINGS.analysis.deselectAll
                    : STRINGS.analysis.selectAll}
                </button>
              </div>

              <div className="space-y-2 max-h-44 overflow-y-auto pe-1">
                {result.items.map((item) => {
                  const checked = selectedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => toggleItem(item.id)}
                      className={`w-full p-2.5 rounded-xl border flex items-center gap-3 text-right transition-colors cursor-pointer ${
                        checked
                          ? 'bg-[#19A7CE]/10 border-[#19A7CE] dark:bg-[#19A7CE]/15'
                          : 'bg-white dark:bg-[#071524] border-[#146C94]/15 dark:border-[#7FD1E8]/15'
                      }`}
                    >
                      <span
                        className={`w-5 h-5 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
                          checked
                            ? 'bg-[#146C94] border-[#146C94] text-white'
                            : 'border-[#146C94]/35 dark:border-[#7FD1E8]/35'
                        }`}
                      >
                        {checked && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <MediaThumbnail
                        src={item.thumbnail}
                        alt={item.title}
                        className="w-12 h-10 rounded-lg"
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-[#0B2239] dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-[#0B2239]/60 dark:text-[#F2F7F9]/60 mt-0.5 tabular-nums">
                          {item.author}
                          {item.durationLabel ? ` • ${item.durationLabel}` : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Format Category Segmented Control */}
          {videoFormats.length > 0 && audioFormats.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-[#F2F7F9] dark:bg-[#071524] rounded-2xl">
              <button
                type="button"
                onClick={() => {
                  setFormatTab('video');
                  setSelectedFormatId(videoFormats[0]?.id || '');
                }}
                className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'video'
                    ? 'bg-white dark:bg-[#0B2239] text-[#146C94] dark:text-[#7FD1E8] shadow-xs'
                    : 'text-[#0B2239]/65 dark:text-[#F2F7F9]/65'
                }`}
              >
                <Film className="w-4 h-4" />
                <span>فيديو (MP4)</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFormatTab('audio');
                  setSelectedFormatId(audioFormats[0]?.id || '');
                }}
                className={`min-h-[44px] rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  activeTab === 'audio'
                    ? 'bg-white dark:bg-[#0B2239] text-[#146C94] dark:text-[#7FD1E8] shadow-xs'
                    : 'text-[#0B2239]/65 dark:text-[#F2F7F9]/65'
                }`}
              >
                <Music className="w-4 h-4" />
                <span>صوت (MP3)</span>
              </button>
            </div>
          )}

          {/* Quality Selection List */}
          <div>
            <p className="text-xs font-bold text-[#0B2239]/75 dark:text-[#F2F7F9]/75 mb-2.5">
              {activeTab === 'video'
                ? STRINGS.analysis.videoQualities
                : activeTab === 'audio'
                  ? STRINGS.analysis.audioQualities
                  : STRINGS.analysis.imageQualities}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleFormats.map((fmt) => {
                const isSelected = selectedFormat.id === fmt.id;
                return (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setSelectedFormatId(fmt.id)}
                    className={`min-h-[54px] px-3.5 py-2.5 rounded-2xl border text-right flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-[#19A7CE] bg-[#19A7CE]/10 dark:bg-[#19A7CE]/20 ring-1 ring-[#19A7CE]'
                        : 'border-[#146C94]/15 dark:border-[#7FD1E8]/15 bg-[#F2F7F9]/60 dark:bg-[#071524] hover:border-[#146C94]/35'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0B2239] dark:text-white truncate">
                        {fmt.label}
                      </p>
                      <p className="text-[11px] text-[#146C94] dark:text-[#7FD1E8] mt-0.5 tabular-nums">
                        {fmt.estimatedSizeMb > 0
                          ? fmt.resolution
                            ? `${formatMb(fmt.estimatedSizeMb)} • ${fmt.resolution}`
                            : formatMb(fmt.estimatedSizeMb)
                          : (fmt.resolution ?? '—')}
                      </p>
                    </div>
                    <span
                      className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'border-[#19A7CE] bg-[#19A7CE] text-white'
                          : 'border-[#146C94]/30 dark:border-[#7FD1E8]/30'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Bottom CTA */}
        <div className="p-4 border-t border-[#146C94]/10 dark:border-[#7FD1E8]/15 bg-white dark:bg-[#0B2239]">
          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleDownloadClick}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl fetch-btn-gradient text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99] transition-all cursor-pointer"
          >
            <Download className="w-5 h-5" />
            <span>
              {result.isPlaylist
                ? `${STRINGS.analysis.downloadPlaylist} (${selectedIds.length})`
                : `${STRINGS.analysis.downloadNow} • ${selectedFormat.shortFormat}`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
