import React, { useState, useMemo } from 'react';
import {
  Folder,
  Download,
  Check,
  Share2,
  Play,
  Image as ImageIcon,
  ShieldCheck,
  X,
} from 'lucide-react';
import { WhatsAppStatusItem } from '@/src/types/media';
import { MediaThumbnail } from '@/src/components/MediaThumbnail';
import { EmptyState } from '@/src/components/ActionModals';
import { STRINGS } from '@/src/i18n/strings';
import { formatMb } from '@/src/utils/format';
import { toDisplaySrc } from '@/src/utils/mediaSrc';

interface WhatsAppStatusesScreenProps {
  statuses: WhatsAppStatusItem[];
  activeFolder: 'standard' | 'business';
  hasFolder: boolean;
  /** All Files Access granted — auto-detection of .Statuses is possible. */
  allFilesAccess: boolean;
  onChooseFolder: () => void;
  onRequestAllFilesAccess: () => void;
  onChangeFolder: (folder: 'standard' | 'business') => void;
  onSaveStatus: (status: WhatsAppStatusItem) => void;
  onShareStatus: (status: WhatsAppStatusItem) => void;
}

export const WhatsAppStatusesScreen: React.FC<WhatsAppStatusesScreenProps> = ({
  statuses,
  activeFolder,
  hasFolder,
  allFilesAccess,
  onChooseFolder,
  onRequestAllFilesAccess,
  onChangeFolder,
  onSaveStatus,
  onShareStatus,
}) => {
  const [tab, setTab] = useState<'all' | 'image' | 'video'>('all');
  const [previewItem, setPreviewItem] = useState<WhatsAppStatusItem | null>(null);

  const visibleStatuses = useMemo(() => {
    return statuses.filter((s) => {
      if (s.folder !== activeFolder) return false;
      if (tab !== 'all' && s.type !== tab) return false;
      return true;
    });
  }, [statuses, activeFolder, tab]);

  return (
    <div className="space-y-4">
      {/* Gradient Header Card */}
      <section className="fetch-gradient rounded-3xl p-5 text-white shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-lg sm:text-xl font-extrabold">
            {STRINGS.whatsapp.bannerTitle}
          </h2>
          <p className="text-xs sm:text-sm text-[#7FD1E8] mt-1">
            {STRINGS.whatsapp.bannerSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onChooseFolder}
          className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-white text-[#0B2239] text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm hover:bg-[#F2F7F9] active:scale-95 transition-all shrink-0 cursor-pointer"
        >
          <Folder className="w-4 h-4 text-[#146C94]" />
          <span>{STRINGS.whatsapp.changeFolder}</span>
        </button>
      </section>

      {/* Filter Tabs: الكل / الصور / الفيديوهات */}
      <div className="grid grid-cols-3 gap-1.5 p-1 bg-white dark:bg-[#0B2239] rounded-2xl border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs">
        {(
          [
            { id: 'all', label: STRINGS.whatsapp.tabAll },
            { id: 'image', label: STRINGS.whatsapp.tabImages },
            { id: 'video', label: STRINGS.whatsapp.tabVideos },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[42px] rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
              tab === t.id
                ? 'fetch-btn-gradient text-white shadow-xs'
                : 'text-[#0B2239]/70 dark:text-[#F2F7F9]/70 hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/20'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Folder Switcher: standard / business (each has its own picked folder) */}
      {hasFolder && (
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-white dark:bg-[#0B2239] rounded-2xl border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs">
          {(
            [
              { id: 'standard', label: STRINGS.whatsapp.folderStandard },
              { id: 'business', label: STRINGS.whatsapp.folderBusiness },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => onChangeFolder(opt.id)}
              className={`min-h-[42px] rounded-xl px-2 text-[11px] sm:text-xs font-bold transition-all cursor-pointer ${
                activeFolder === opt.id
                  ? 'fetch-btn-gradient text-white shadow-xs'
                  : 'text-[#0B2239]/70 dark:text-[#F2F7F9]/70 hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/20'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {/* Statuses 2-Column Grid */}
      {!hasFolder ? (
        allFilesAccess ? (
          <EmptyState
            icon={<Folder className="w-7 h-7" />}
            title={STRINGS.whatsapp.noFolderTitle}
            body={STRINGS.storage.noFolderAutoBody}
            actionLabel={STRINGS.whatsapp.chooseFolder}
            onAction={onChooseFolder}
          />
        ) : (
          <div className="bg-white dark:bg-[#0B2239] rounded-3xl border border-[#146C94]/15 dark:border-[#7FD1E8]/15 shadow-xs p-6 text-center space-y-3">
            <div className="mx-auto w-14 h-14 rounded-2xl bg-[#146C94]/10 flex items-center justify-center text-[#146C94]">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <h3 className="font-extrabold text-[#0B2239] dark:text-white">
              {STRINGS.storage.grantTitle}
            </h3>
            <p className="text-xs sm:text-sm text-[#0B2239]/60 dark:text-[#F2F7F9]/60 leading-7">
              {STRINGS.storage.grantBody}
            </p>
            <button
              type="button"
              onClick={onRequestAllFilesAccess}
              className="w-full min-h-[48px] rounded-2xl fetch-btn-gradient text-white text-sm font-extrabold shadow-sm hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
            >
              {STRINGS.storage.grantButton}
            </button>
            <button
              type="button"
              onClick={onChooseFolder}
              className="w-full min-h-[44px] rounded-2xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-[#0B2239] dark:text-white text-xs font-bold hover:bg-[#E8F0F3] dark:hover:bg-[#146C94]/30 active:scale-[0.98] transition-all cursor-pointer"
            >
              {STRINGS.whatsapp.chooseFolder}
            </button>
          </div>
        )
      ) : visibleStatuses.length === 0 ? (
        <EmptyState
          icon={<ImageIcon className="w-7 h-7" />}
          title={STRINGS.whatsapp.emptyTitle}
          body={STRINGS.whatsapp.emptyBody}
        />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visibleStatuses.map((status) => (
            <div
              key={status.id}
              className="bg-white dark:bg-[#0B2239] rounded-2xl overflow-hidden border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex flex-col"
            >
              {/* Status Preview Thumbnail */}
              <button
                type="button"
                onClick={() => setPreviewItem(status)}
                className="relative aspect-[4/5] w-full overflow-hidden group cursor-pointer"
              >
                <MediaThumbnail
                  src={status.thumbnail}
                  alt={status.title}
                  mediaType={status.type}
                  className="w-full h-full rounded-none"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B2239]/80 via-transparent to-[#0B2239]/30" />

                {/* Type tag */}
                <span className="absolute top-2.5 right-2.5 bg-[#0B2239]/80 text-white text-[10px] font-bold px-2 py-0.5 rounded-md">
                  {status.type === 'image'
                    ? STRINGS.whatsapp.typeImage
                    : STRINGS.whatsapp.typeVideo}
                </span>

                {status.type === 'video' && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="w-11 h-11 rounded-full bg-white/25 backdrop-blur-xs text-white flex items-center justify-center border border-white/40">
                      <Play className="w-5 h-5 fill-current ms-0.5" />
                    </span>
                  </div>
                )}

                <div className="absolute bottom-2.5 inset-x-2.5 text-right text-white">
                  <p className="text-xs font-bold truncate">{status.senderName}</p>
                  <p className="text-[10px] text-white/80 mt-0.5 tabular-nums">
                    {status.timeAgo} • {formatMb(status.sizeMb)}
                    {status.durationLabel ? ` • ${status.durationLabel}` : ''}
                  </p>
                </div>
              </button>

              {/* Save + Share Footer */}
              <div className="p-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSaveStatus(status)}
                  disabled={status.saved}
                  className={`flex-1 min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    status.saved
                      ? 'bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[#146C94] dark:text-[#7FD1E8]'
                      : 'bg-[#146C94] hover:bg-[#19A7CE] text-white active:scale-95'
                  }`}
                >
                  {status.saved ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{STRINGS.whatsapp.savedButton}</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5" />
                      <span>{STRINGS.whatsapp.saveButton}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => onShareStatus(status)}
                  aria-label="مشاركة الحالة"
                  className="w-10 h-10 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] text-[#146C94] dark:text-[#7FD1E8] flex items-center justify-center hover:bg-[#19A7CE]/15 transition-colors shrink-0 cursor-pointer"
                >
                  <Share2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Fullscreen Status Lightbox Preview */}
      {previewItem && (
        <div className="fixed inset-0 z-50 bg-[#0B2239]/90 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="relative w-full max-w-md bg-[#0B2239] rounded-3xl overflow-hidden border border-[#7FD1E8]/25 shadow-2xl">
            <button
              type="button"
              onClick={() => setPreviewItem(null)}
              aria-label="إغلاق المعاينة"
              className="absolute top-3 left-3 z-20 w-10 h-10 rounded-full bg-black/50 text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {previewItem.type === 'video' ? (
              <video
                src={toDisplaySrc(previewItem.thumbnail)}
                controls
                autoPlay
                muted
                loop
                playsInline
                className="w-full aspect-[4/5] object-contain bg-black"
              />
            ) : (
              <MediaThumbnail
                src={previewItem.thumbnail}
                alt={previewItem.title}
                mediaType={previewItem.type}
                className="w-full aspect-[4/5] rounded-none"
              />
            )}

            <div className="p-4 flex items-center justify-between gap-3 text-white">
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">
                  {previewItem.type === 'video'
                    ? STRINGS.whatsapp.typeVideo
                    : STRINGS.whatsapp.typeImage}
                </p>
                <p className="text-xs text-[#7FD1E8] mt-0.5">
                  {previewItem.senderName} • {previewItem.timeAgo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSaveStatus(previewItem);
                  setPreviewItem(null);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl fetch-btn-gradient text-xs font-bold text-white shrink-0 cursor-pointer"
              >
                {previewItem.saved
                  ? STRINGS.whatsapp.savedButton
                  : STRINGS.whatsapp.saveButton}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
