import React, { useState } from 'react';
import {
  Clock,
  RotateCcw,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Folder,
  Check,
  Share2,
  HardDrive,
  FileAudio,
  FileVideo,
  FileImage,
} from 'lucide-react';
import { DownloadHistoryEntry, DownloadedMediaItem } from '@/src/types/media';
import { MediaThumbnail } from '@/src/components/MediaThumbnail';
import { ConfirmModal, EmptyState } from '@/src/components/ActionModals';
import { STRINGS } from '@/src/i18n/strings';
import { formatMb } from '@/src/utils/format';
import { Clipboard } from '@capacitor/clipboard';
import { isNativeAndroid } from '@/src/native/downloader';

/* ---------------- 8. HISTORY SCREEN ---------------- */
interface HistoryScreenProps {
  history: DownloadHistoryEntry[];
  onRetry: (entry: DownloadHistoryEntry) => void;
  onClearHistory: () => void;
}

export const HistoryScreen: React.FC<HistoryScreenProps> = ({
  history,
  onRetry,
  onClearHistory,
}) => {
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [errorEntry, setErrorEntry] = useState<DownloadHistoryEntry | null>(null);
  const [detailsCopied, setDetailsCopied] = useState(false);

  const copyErrorDetails = async (text: string) => {
    try {
      if (isNativeAndroid()) {
        await Clipboard.write({ string: text });
      } else {
        await navigator.clipboard.writeText(text);
      }
      setDetailsCopied(true);
    } catch {
      // Clipboard unavailable; the text stays visible to screenshot.
    }
  };

  const renderStatus = (status: DownloadHistoryEntry['status']) => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#146C94] dark:text-[#7FD1E8]">
          <CheckCircle2 className="w-3.5 h-3.5 text-[#19A7CE]" />
          <span>{STRINGS.downloads.statusCompleted}</span>
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0B2239] dark:text-[#F2F7F9]">
          <AlertTriangle className="w-3.5 h-3.5 text-[#146C94] dark:text-[#7FD1E8]" />
          <span>{STRINGS.downloads.statusFailed}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#0B2239]/65 dark:text-[#F2F7F9]/65">
        <XCircle className="w-3.5 h-3.5" />
        <span>{STRINGS.downloads.statusCancelled}</span>
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {history.length > 0 && (
        <div className="flex items-center justify-between bg-white dark:bg-[#0B2239] rounded-2xl px-4 py-3 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs">
          <span className="text-xs font-bold text-[#0B2239] dark:text-white tabular-nums">
            إجمالي العمليات: {history.length}
          </span>
          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-xs font-bold text-[#0B2239] dark:text-[#7FD1E8] hover:bg-[#146C94]/15 flex items-center gap-1.5 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{STRINGS.history.clearHistory}</span>
          </button>
        </div>
      )}

      {history.length === 0 ? (
        <EmptyState
          icon={<Clock className="w-7 h-7" />}
          title={STRINGS.history.emptyTitle}
          body={STRINGS.history.emptyBody}
        />
      ) : (
        <div className="space-y-2.5">
          {history.map((entry) => (
            <div
              key={entry.id}
              className="bg-white dark:bg-[#0B2239] rounded-2xl p-3.5 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex items-center gap-3"
            >
              <MediaThumbnail
                src={entry.thumbnail}
                alt={entry.title}
                className="w-14 h-14 rounded-xl"
              />

              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-[#0B2239] dark:text-white truncate">
                  {entry.title}
                </h3>
                <p className="text-xs text-[#146C94] dark:text-[#7FD1E8] mt-0.5 truncate tabular-nums">
                  {entry.platform} • {entry.formatSummary} • {formatMb(entry.sizeMb)}
                </p>
                <div className="flex flex-wrap items-center gap-2 mt-1">
                  {renderStatus(entry.status)}
                  <span className="text-[11px] text-[#0B2239]/55 dark:text-[#F2F7F9]/55">
                    • {entry.dateLabel}
                  </span>
                </div>
              </div>

              {(entry.status === 'failed' || entry.status === 'cancelled') && (
                <div className="flex flex-col gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onRetry(entry)}
                    className="min-h-[40px] px-3 py-2 rounded-xl fetch-btn-gradient text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{STRINGS.history.retry}</span>
                  </button>
                  {entry.status === 'failed' && entry.errorDetail && (
                    <button
                      type="button"
                      onClick={() => {
                        setErrorEntry(entry);
                        setDetailsCopied(false);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-[#0B2239] dark:text-[#7FD1E8] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                    >
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>{STRINGS.history.showDetails}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmClearOpen}
        title={STRINGS.history.clearConfirmTitle}
        body={STRINGS.history.clearConfirmBody}
        confirmLabel={STRINGS.history.confirm}
        onClose={() => setConfirmClearOpen(false)}
        onConfirm={() => {
          onClearHistory();
          setConfirmClearOpen(false);
        }}
      />

      {/* Failed-download error details: the raw technical reason, so the
          exact failure can be diagnosed instead of guessed at. */}
      {errorEntry && (
        <div
          className="fixed inset-0 z-50 bg-[#0B2239]/85 backdrop-blur-sm flex items-center justify-center p-5"
          onClick={() => setErrorEntry(null)}
        >
          <div
            className="w-full max-w-sm bg-white dark:bg-[#0B2239] rounded-3xl border border-[#146C94]/20 dark:border-[#7FD1E8]/20 shadow-2xl p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-extrabold text-[#0B2239] dark:text-white">
              {STRINGS.history.errorDetailsTitle}
            </h3>
            <p className="text-xs text-[#0B2239]/70 dark:text-[#F2F7F9]/70 leading-6">
              {STRINGS.history.errorDetailsBody}
            </p>
            <p className="text-xs font-bold text-[#0B2239] dark:text-white truncate">
              {errorEntry.title}
            </p>
            <pre
              dir="ltr"
              className="text-[11px] leading-5 whitespace-pre-wrap break-words max-h-64 overflow-y-auto bg-[#F2F7F9] dark:bg-[#071524] text-[#0B2239] dark:text-[#F2F7F9] rounded-2xl p-3 text-left"
            >
              {errorEntry.errorDetail}
            </pre>
            <button
              type="button"
              onClick={() => void copyErrorDetails(errorEntry.errorDetail ?? '')}
              className="w-full min-h-[44px] rounded-2xl fetch-btn-gradient text-white text-xs font-extrabold cursor-pointer active:scale-[0.98] transition-all"
            >
              {detailsCopied ? STRINGS.history.detailsCopied : STRINGS.history.copyDetails}
            </button>
            <button
              type="button"
              onClick={() => setErrorEntry(null)}
              className="w-full min-h-[44px] rounded-2xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-[#0B2239] dark:text-white text-xs font-bold cursor-pointer active:scale-[0.98] transition-all"
            >
              {STRINGS.history.close}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

/* ---------------- 9. FILE MANAGER SCREEN ---------------- */
interface FileManagerScreenProps {
  downloads: DownloadedMediaItem[];
  folderPath: string;
  onPlay: (item: DownloadedMediaItem) => void;
  onDeleteMultiple: (ids: string[]) => void;
  onShareMultiple: (items: DownloadedMediaItem[]) => void;
  onOpenFolderSettings: () => void;
}

export const FileManagerScreen: React.FC<FileManagerScreenProps> = ({
  downloads,
  folderPath,
  onPlay,
  onDeleteMultiple,
  onShareMultiple,
  onOpenFolderSettings,
}) => {
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const usedMb = downloads.reduce((sum, d) => sum + d.sizeMb, 0);
  const simulatedCapacityMb = 2048; // 2 GB allocated media workspace indicator
  const usagePercent = Math.min(100, Math.max(2, Math.round((usedMb / simulatedCapacityMb) * 100)));

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selectedIds.length === downloads.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(downloads.map((d) => d.id));
    }
  };

  const getFileIcon = (item: DownloadedMediaItem) => {
    if (item.mediaType === 'audio') return <FileAudio className="w-5 h-5 text-[#19A7CE]" />;
    if (item.mediaType === 'image') return <FileImage className="w-5 h-5 text-[#146C94] dark:text-[#7FD1E8]" />;
    return <FileVideo className="w-5 h-5 text-[#146C94] dark:text-[#7FD1E8]" />;
  };

  return (
    <div className="space-y-4">
      {/* Folder & Storage Usage Card */}
      <div className="bg-white dark:bg-[#0B2239] rounded-2xl p-4 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[#146C94] dark:text-[#7FD1E8] flex items-center justify-center shrink-0">
              <Folder className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#0B2239] dark:text-white">
                {STRINGS.fileManager.folderLabel}
              </p>
              <p dir="ltr" className="text-xs text-[#146C94] dark:text-[#7FD1E8] truncate mt-0.5">
                {folderPath}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenFolderSettings}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] shrink-0 cursor-pointer"
          >
            تغيير
          </button>
        </div>

        {/* Storage bar */}
        <div className="pt-2 border-t border-[#146C94]/10 dark:border-[#7FD1E8]/10 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#0B2239]/75 dark:text-[#F2F7F9]/75 tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-[#146C94] dark:text-[#7FD1E8]" />
              {STRINGS.fileManager.storageSummary}
            </span>
            <span>
              {formatMb(usedMb)} • {downloads.length} {STRINGS.home.filesCountSuffix}
            </span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#F2F7F9] dark:bg-[#071524] overflow-hidden">
            <div
              className="h-full rounded-full fetch-btn-gradient transition-all"
              style={{ width: `${usagePercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Multi-select Action Bar */}
      {downloads.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectMode((prev) => !prev);
                setSelectedIds([]);
              }}
              className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                selectMode
                  ? 'bg-[#0B2239] text-white dark:bg-[#19A7CE]'
                  : 'bg-white dark:bg-[#0B2239] border border-[#146C94]/20 dark:border-[#7FD1E8]/20 text-[#0B2239] dark:text-white'
              }`}
            >
              {selectMode
                ? STRINGS.fileManager.cancelSelect
                : STRINGS.fileManager.selectMode}
            </button>

            {selectMode && (
              <button
                type="button"
                onClick={toggleAll}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#F2F7F9] dark:bg-[#146C94]/25 text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] cursor-pointer"
              >
                {STRINGS.fileManager.selectAll}
              </button>
            )}
          </div>

          {selectMode && selectedIds.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const chosen = downloads.filter((d) => selectedIds.includes(d.id));
                  onShareMultiple(chosen);
                }}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white dark:bg-[#0B2239] border border-[#146C94]/20 dark:border-[#7FD1E8]/20 text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] flex items-center gap-1.5 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>{STRINGS.fileManager.shareSelected}</span>
              </button>

              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#0B2239] dark:bg-[#146C94] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {STRINGS.fileManager.deleteSelected} ({selectedIds.length})
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Files List */}
      {downloads.length === 0 ? (
        <EmptyState
          icon={<Folder className="w-7 h-7" />}
          title={STRINGS.fileManager.emptyTitle}
          body={STRINGS.fileManager.emptyBody}
        />
      ) : (
        <div className="bg-white dark:bg-[#0B2239] rounded-2xl border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs divide-y divide-[#146C94]/10 dark:divide-[#7FD1E8]/10 overflow-hidden">
          {downloads.map((item) => {
            const checked = selectedIds.includes(item.id);
            return (
              <div
                key={item.id}
                onClick={() => (selectMode ? toggleSelect(item.id) : onPlay(item))}
                className={`px-4 py-3 flex items-center gap-3 transition-colors cursor-pointer ${
                  checked
                    ? 'bg-[#19A7CE]/10'
                    : 'hover:bg-[#F2F7F9]/70 dark:hover:bg-[#146C94]/10'
                }`}
              >
                {selectMode ? (
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 ${
                      checked
                        ? 'bg-[#146C94] border-[#146C94] text-white'
                        : 'border-[#146C94]/35 dark:border-[#7FD1E8]/35'
                    }`}
                  >
                    {checked && <Check className="w-3.5 h-3.5" />}
                  </span>
                ) : (
                  <div className="w-10 h-10 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] flex items-center justify-center shrink-0">
                    {getFileIcon(item)}
                  </div>
                )}

                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[#0B2239] dark:text-white truncate">
                    {item.title}.{item.extension}
                  </p>
                  <p className="text-[11px] text-[#0B2239]/60 dark:text-[#F2F7F9]/60 mt-0.5 truncate tabular-nums">
                    {item.platform} • {item.qualityLabel} • {formatMb(item.sizeMb)}
                  </p>
                </div>

                <span className="text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] tabular-nums shrink-0">
                  {formatMb(item.sizeMb)}
                </span>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmModal
        isOpen={confirmDeleteOpen}
        title={STRINGS.modals.deleteTitle}
        body={STRINGS.modals.deleteMultiBody}
        confirmLabel={STRINGS.modals.deleteConfirm}
        onClose={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          onDeleteMultiple(selectedIds);
          setSelectedIds([]);
          setSelectMode(false);
          setConfirmDeleteOpen(false);
        }}
      />
    </div>
  );
};
