import React, { useEffect, useState } from 'react';
import {
  Clipboard,
  Sparkles,
  Smartphone,
  Music,
  Video,
  Loader2,
  AlertCircle,
  ArrowLeft,
} from 'lucide-react';
import { Logo } from '@/src/components/Logo';
import { DownloadCard } from '@/src/components/DownloadCard';
import { EmptyState } from '@/src/components/ActionModals';
import { DownloadedMediaItem } from '@/src/types/media';
import { STRINGS } from '@/src/i18n/strings';
import { formatMb } from '@/src/utils/format';
import { Clipboard as CapacitorClipboard } from '@capacitor/clipboard';
import { isNativeAndroid } from '@/src/native/downloader';

interface HomeScreenProps {
  urlInput: string;
  onUrlChange: (value: string) => void;
  onPasteClick: () => void;
  onAnalyzeClick: (overrideUrl?: string) => void;
  isAnalyzing: boolean;
  analysisError: string | null;
  /** Raw technical reason behind the analysis error (same pattern as the
   * failed-download details) — without it, a failed analysis is a dead
   * end: the user sees "check connection" and nobody knows why. */
  analysisErrorDetail?: string | null;
  downloads: DownloadedMediaItem[];
  currentPlayingId?: string;
  isPlayingState: boolean;
  onPlay: (item: DownloadedMediaItem) => void;
  onToggleFavourite: (id: string) => void;
  onShare: (item: DownloadedMediaItem) => void;
  onRename: (item: DownloadedMediaItem) => void;
  onConvertToMp3: (item: DownloadedMediaItem) => void;
  onDelete: (item: DownloadedMediaItem) => void;
  onViewAll: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  urlInput,
  onUrlChange,
  onPasteClick,
  onAnalyzeClick,
  isAnalyzing,
  analysisError,
  analysisErrorDetail,
  downloads,
  currentPlayingId,
  isPlayingState,
  onPlay,
  onToggleFavourite,
  onShare,
  onRename,
  onConvertToMp3,
  onDelete,
  onViewAll,
}) => {
  const totalMb = downloads.reduce((acc, item) => acc + item.sizeMb, 0);
  const audioCount = downloads.filter((d) => d.mediaType === 'audio').length;
  const videoCount = downloads.filter((d) => d.mediaType === 'video').length;
  const recentDownloads = downloads.slice(0, 4);

  // Analysis error details: collapsed by default; reset whenever a new
  // error (or a cleared error) arrives.
  const [showAnalysisDetail, setShowAnalysisDetail] = useState(false);
  const [analysisDetailsCopied, setAnalysisDetailsCopied] = useState(false);
  useEffect(() => {
    setShowAnalysisDetail(false);
    setAnalysisDetailsCopied(false);
  }, [analysisErrorDetail]);

  const copyAnalysisDetail = async () => {
    if (!analysisErrorDetail) return;
    try {
      if (isNativeAndroid()) {
        await CapacitorClipboard.write({ string: analysisErrorDetail });
      } else {
        await navigator.clipboard.writeText(analysisErrorDetail);
      }
      setAnalysisDetailsCopied(true);
    } catch {
      // Clipboard unavailable; the text stays visible to screenshot.
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAnalyzeClick();
  };

  return (
    <div className="space-y-5">
      {/* Top 2-Column Desktop Balance: Hero + Link Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Gradient Hero Card */}
        <section className="lg:col-span-5 fetch-gradient rounded-3xl p-5 sm:p-6 text-white shadow-md flex flex-col justify-between relative overflow-hidden">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#7FD1E8] tracking-wide">
                {STRINGS.app.studioTitle}
              </p>
              <h2 className="text-2xl sm:text-3xl font-extrabold mt-2 leading-tight text-balance">
                {STRINGS.app.engineReady}
              </h2>
              <p className="text-xs sm:text-sm text-white/85 mt-2 leading-relaxed">
                {STRINGS.app.slogan} — بدون علامة مائية وبأعلى جودة.
              </p>
            </div>
            <Logo size="md" className="border-white/20 shrink-0" />
          </div>

          <div className="mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[#7FD1E8]">
            <span>YouTube</span>
            <span aria-hidden="true">·</span>
            <span>TikTok</span>
            <span aria-hidden="true">·</span>
            <span>Instagram</span>
            <span aria-hidden="true">·</span>
            <span>Facebook</span>
            <span aria-hidden="true">·</span>
            <span>Smule</span>
            <span aria-hidden="true">·</span>
            <span>X</span>
            <span aria-hidden="true">·</span>
            <span>Snapchat</span>
          </div>
        </section>

        {/* Link Input White Card */}
        <section className="lg:col-span-7 bg-white dark:bg-[#0B2239] rounded-3xl p-5 sm:p-6 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex flex-col justify-between">
          <form onSubmit={handleSubmit} className="space-y-3.5">
            <label htmlFor="fetch-link-input" className="block text-sm font-bold text-[#0B2239] dark:text-white">
              الصق رابط المقطع أو قائمة التشغيل
            </label>

            <input
              id="fetch-link-input"
              type="url"
              dir="ltr"
              value={urlInput}
              onChange={(e) => onUrlChange(e.target.value)}
              placeholder={STRINGS.home.inputPlaceholder}
              className="w-full min-h-[50px] px-4 py-3 rounded-2xl bg-[#F2F7F9] dark:bg-[#071524] border border-[#146C94]/20 dark:border-[#7FD1E8]/20 text-sm text-[#0B2239] dark:text-white placeholder:text-right placeholder:text-[#0B2239]/45 dark:placeholder:text-[#F2F7F9]/45 focus:outline-none focus:border-[#19A7CE] transition-colors"
            />

            {analysisError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl bg-[#0B2239]/5 dark:bg-[#146C94]/20 border border-[#146C94]/25 text-xs font-semibold text-[#0B2239] dark:text-[#7FD1E8] space-y-2"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-[#146C94] dark:text-[#7FD1E8]" />
                  <span>{analysisError}</span>
                </div>
                {analysisErrorDetail && (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowAnalysisDetail((v) => !v)}
                      className="text-[11px] font-bold text-[#146C94] dark:text-[#7FD1E8] underline underline-offset-2 cursor-pointer"
                    >
                      {showAnalysisDetail
                        ? STRINGS.history.close
                        : STRINGS.history.showDetails}
                    </button>
                    {showAnalysisDetail && (
                      <div className="space-y-2">
                        <pre
                          dir="ltr"
                          className="text-[11px] leading-5 whitespace-pre-wrap break-words max-h-48 overflow-y-auto bg-white dark:bg-[#071524] text-[#0B2239] dark:text-[#F2F7F9] rounded-xl p-3 text-left font-normal"
                        >
                          {analysisErrorDetail}
                        </pre>
                        <button
                          type="button"
                          onClick={() => void copyAnalysisDetail()}
                          className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-[#0B2239] dark:text-[#7FD1E8] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer active:scale-95 transition-transform"
                        >
                          <Clipboard className="w-3.5 h-3.5" />
                          <span>
                            {analysisDetailsCopied
                              ? STRINGS.history.detailsCopied
                              : STRINGS.history.copyDetails}
                          </span>
                        </button>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="flex items-center gap-2.5">
              <button
                type="submit"
                disabled={isAnalyzing}
                className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl fetch-btn-gradient text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm disabled:opacity-70 active:scale-[0.99] transition-all cursor-pointer"
              >
                {isAnalyzing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{STRINGS.home.analyzingButton}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>{STRINGS.home.analyzeButton}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onPasteClick}
                className="min-h-[48px] px-5 py-3 rounded-2xl bg-[#F2F7F9] dark:bg-[#146C94]/25 hover:bg-[#7FD1E8]/25 text-[#146C94] dark:text-[#7FD1E8] font-bold text-sm flex items-center justify-center gap-2 border border-[#146C94]/15 dark:border-[#7FD1E8]/20 active:scale-95 transition-all cursor-pointer shrink-0"
              >
                <Clipboard className="w-4 h-4" />
                <span>{STRINGS.home.pasteButton}</span>
              </button>
            </div>
          </form>
        </section>
      </div>

      {/* Storage & Media Counts Row */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Used Space Card */}
        <div className="sm:col-span-2 bg-white dark:bg-[#0B2239] rounded-2xl p-4 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[#146C94] dark:text-[#7FD1E8] flex items-center justify-center shrink-0">
              <Smartphone className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0B2239]/65 dark:text-[#F2F7F9]/65">
                {STRINGS.home.usedSpace}
              </p>
              <p className="text-xl font-extrabold text-[#0B2239] dark:text-white mt-0.5 tabular-nums">
                {formatMb(totalMb)}
              </p>
            </div>
          </div>

          <div className="px-3 py-1.5 rounded-xl bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[#146C94] dark:text-[#7FD1E8] text-xs font-bold tabular-nums shrink-0">
            {downloads.length} {STRINGS.home.filesCountSuffix}
          </div>
        </div>

        {/* Audio Files Count Card */}
        <div className="bg-white dark:bg-[#0B2239] rounded-2xl p-4 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#19A7CE]/12 text-[#146C94] dark:text-[#7FD1E8] flex items-center justify-center shrink-0">
            <Music className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0B2239]/65 dark:text-[#F2F7F9]/65 truncate">
              {STRINGS.home.audioFiles}
            </p>
            <p className="text-xl font-extrabold text-[#0B2239] dark:text-white tabular-nums">
              {audioCount}
            </p>
          </div>
        </div>

        {/* Video Files Count Card */}
        <div className="bg-white dark:bg-[#0B2239] rounded-2xl p-4 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-2xl bg-[#146C94]/12 dark:bg-[#19A7CE]/20 text-[#146C94] dark:text-[#7FD1E8] flex items-center justify-center shrink-0">
            <Video className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0B2239]/65 dark:text-[#F2F7F9]/65 truncate">
              {STRINGS.home.videoFiles}
            </p>
            <p className="text-xl font-extrabold text-[#0B2239] dark:text-white tabular-nums">
              {videoCount}
            </p>
          </div>
        </div>
      </section>

      {/* Recent Downloads Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="text-base font-extrabold text-[#0B2239] dark:text-white">
            {STRINGS.home.recentDownloads}
          </h2>
          {downloads.length > 0 && (
            <button
              type="button"
              onClick={onViewAll}
              className="min-h-[40px] px-2 flex items-center gap-1 text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] hover:underline cursor-pointer"
            >
              <span>{STRINGS.home.viewAll}</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {recentDownloads.length === 0 ? (
          <EmptyState
            icon={<Smartphone className="w-7 h-7" />}
            title={STRINGS.downloads.emptyAllTitle}
            body={STRINGS.home.noRecentDownloads}
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            {recentDownloads.map((item) => (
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
      </section>
    </div>
  );
};
