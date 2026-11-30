import React from 'react';
import {
  Pause,
  Play,
  X,
  ArrowDownCircle,
  Wifi,
  WifiOff,
  ListVideo,
} from 'lucide-react';
import { ActiveDownloadItem } from '@/src/types/media';
import { MediaThumbnail } from '@/src/components/MediaThumbnail';
import { EmptyState } from '@/src/components/ActionModals';
import { STRINGS } from '@/src/i18n/strings';
import { formatMb } from '@/src/utils/audioSynth';

interface ActiveDownloadsScreenProps {
  items: ActiveDownloadItem[];
  concurrentLimit: number;
  wifiOnly: boolean;
  isWifiConnected: boolean;
  onToggleWifiSimulation: () => void;
  onPauseItem: (id: string) => void;
  onResumeItem: (id: string) => void;
  onCancelItem: (id: string) => void;
  onPauseAll: () => void;
  onResumeAll: () => void;
  onGoHome: () => void;
}

export const ActiveDownloadsScreen: React.FC<ActiveDownloadsScreenProps> = ({
  items,
  concurrentLimit,
  wifiOnly,
  isWifiConnected,
  onToggleWifiSimulation,
  onPauseItem,
  onResumeItem,
  onCancelItem,
  onPauseAll,
  onResumeAll,
  onGoHome,
}) => {
  const getStatusLabel = (item: ActiveDownloadItem) => {
    switch (item.status) {
      case 'downloading':
        return `${STRINGS.downloads.statusDownloading} • ${item.speedMbps.toFixed(1)} MB/s`;
      case 'paused':
        return STRINGS.downloads.statusPaused;
      case 'waiting_wifi':
        return STRINGS.downloads.statusWaitingWifi;
      case 'queued':
        return STRINGS.downloads.statusQueued;
    }
  };

  return (
    <div className="space-y-4">
      {/* Network & Concurrency Control Bar */}
      <div className="bg-white dark:bg-[#0B2239] rounded-2xl p-3.5 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs font-bold text-[#0B2239] dark:text-white">
          {isWifiConnected ? (
            <Wifi className="w-4 h-4 text-[#19A7CE]" />
          ) : (
            <WifiOff className="w-4 h-4 text-[#146C94] dark:text-[#7FD1E8]" />
          )}
          <span>
            {isWifiConnected
              ? STRINGS.active.networkLabelWifi
              : STRINGS.active.networkLabelCellular}
          </span>
          <span className="text-[#0B2239]/55 dark:text-[#F2F7F9]/55 font-normal tabular-nums">
            • {STRINGS.active.concurrentLimitNote} {concurrentLimit}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleWifiSimulation}
          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] border border-[#146C94]/15 dark:border-[#7FD1E8]/20 text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] cursor-pointer whitespace-nowrap"
        >
          {isWifiConnected
            ? STRINGS.active.switchToCellularDemo
            : STRINGS.active.switchToWifiDemo}
        </button>
      </div>

      {/* Wi-Fi Only Notice if cellular active */}
      {wifiOnly && !isWifiConnected && (
        <div className="bg-[#146C94]/10 dark:bg-[#19A7CE]/15 border border-[#19A7CE]/30 rounded-2xl p-4 flex items-start gap-3">
          <WifiOff className="w-5 h-5 text-[#146C94] dark:text-[#7FD1E8] shrink-0 mt-0.5" />
          <div>
            <h3 className="text-xs font-bold text-[#0B2239] dark:text-white">
              {STRINGS.active.wifiOnlyWarningTitle}
            </h3>
            <p className="text-xs text-[#0B2239]/75 dark:text-[#F2F7F9]/75 mt-1 leading-relaxed">
              {STRINGS.active.wifiOnlyWarningBody}
            </p>
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <EmptyState
          icon={<ArrowDownCircle className="w-7 h-7" />}
          title={STRINGS.active.emptyTitle}
          body={STRINGS.active.emptyBody}
          actionLabel={STRINGS.downloads.goToHome}
          onAction={onGoHome}
        />
      ) : (
        <>
          {/* Global Actions */}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onPauseAll}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-[#0B2239] border border-[#146C94]/20 dark:border-[#7FD1E8]/20 text-xs font-bold text-[#0B2239] dark:text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>{STRINGS.active.pauseAll}</span>
            </button>
            <button
              type="button"
              onClick={onResumeAll}
              className="min-h-[42px] px-4 py-2 rounded-xl fetch-btn-gradient text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{STRINGS.active.resumeAll}</span>
            </button>
          </div>

          {/* Active Items List */}
          <div className="space-y-3">
            {items.map((item) => (
              <div
                key={item.id}
                className="bg-white dark:bg-[#0B2239] rounded-2xl p-4 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs space-y-3"
              >
                <div className="flex items-start gap-3">
                  <MediaThumbnail
                    src={item.thumbnail}
                    alt={item.title}
                    mediaType={item.format.mediaType}
                    className="w-16 h-16 rounded-xl"
                  />

                  <div className="flex-1 min-w-0">
                    {item.playlistTitle && (
                      <div className="flex items-center gap-1 text-[11px] font-bold text-[#19A7CE] mb-0.5">
                        <ListVideo className="w-3.5 h-3.5" />
                        <span className="truncate">{item.playlistTitle}</span>
                      </div>
                    )}
                    <h3 className="text-sm font-bold text-[#0B2239] dark:text-white truncate">
                      {item.title}
                    </h3>
                    <p className="text-xs text-[#146C94] dark:text-[#7FD1E8] mt-0.5">
                      {item.platform} • {item.format.shortFormat} • {item.threads}{' '}
                      {STRINGS.active.threadsLabel}
                    </p>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center gap-1 shrink-0">
                    {item.status === 'downloading' || item.status === 'queued' ? (
                      <button
                        type="button"
                        onClick={() => onPauseItem(item.id)}
                        aria-label={STRINGS.active.pause}
                        className="w-10 h-10 rounded-full bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[#146C94] dark:text-[#7FD1E8] flex items-center justify-center hover:bg-[#19A7CE] hover:text-white transition-colors cursor-pointer"
                      >
                        <Pause className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onResumeItem(item.id)}
                        aria-label={STRINGS.active.resume}
                        className="w-10 h-10 rounded-full fetch-btn-gradient text-white flex items-center justify-center cursor-pointer"
                      >
                        <Play className="w-4 h-4 fill-current ms-0.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onCancelItem(item.id)}
                      aria-label={STRINGS.active.cancel}
                      className="w-10 h-10 rounded-full bg-[#F2F7F9] dark:bg-[#071524] text-[#0B2239]/70 dark:text-[#F2F7F9]/70 flex items-center justify-center hover:bg-[#0B2239]/10 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Progress Bar + Stats */}
                <div className="space-y-1.5">
                  <div className="w-full h-2.5 rounded-full bg-[#F2F7F9] dark:bg-[#071524] overflow-hidden">
                    <div
                      className="h-full rounded-full fetch-btn-gradient transition-all duration-200"
                      style={{ width: `${item.progress}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[11px] font-semibold text-[#0B2239]/70 dark:text-[#F2F7F9]/70 tabular-nums">
                    <span>{getStatusLabel(item)}</span>
                    <span>
                      {formatMb(item.downloadedMb)} / {formatMb(item.totalMb)} (
                      {item.progress}%)
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
