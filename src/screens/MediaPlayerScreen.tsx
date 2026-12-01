import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Repeat,
  Repeat1,
  Shuffle,
  Heart,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Music,
  Share2,
} from 'lucide-react';
import { DownloadedMediaItem } from '@/src/types/media';
import { MediaThumbnail } from '@/src/components/MediaThumbnail';
import { EmptyState } from '@/src/components/ActionModals';
import { STRINGS } from '@/src/i18n/strings';
import { formatDuration } from '@/src/utils/format';
import { toDisplaySrc } from '@/src/utils/mediaSrc';

export type RepeatMode = 'off' | 'all' | 'one';

interface MediaPlayerScreenProps {
  item: DownloadedMediaItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  repeatMode: RepeatMode;
  shuffle: boolean;
  isMuted: boolean;
  /** Resolved local file URL for the video element ('' for audio items). */
  videoSrc: string;
  onVideoRef: (el: HTMLVideoElement | null) => void;
  onVideoTimeUpdate: (time: number) => void;
  onVideoLoaded: (duration: number) => void;
  onVideoEnded: () => void;
  onTogglePlay: () => void;
  onSeek: (timeSeconds: number) => void;
  onNext: () => void;
  onPrev: () => void;
  onChangeRate: (rate: number) => void;
  onCycleRepeat: () => void;
  onToggleShuffle: () => void;
  onToggleMute: () => void;
  onToggleFavourite: (id: string) => void;
  onConvertToMp3: (item: DownloadedMediaItem) => void;
  onShare: (item: DownloadedMediaItem) => void;
  onGoHome: () => void;
}

const RATES = [0.75, 1, 1.25, 1.5, 2];

export const MediaPlayerScreen: React.FC<MediaPlayerScreenProps> = ({
  item,
  isPlaying,
  currentTime,
  duration,
  playbackRate,
  repeatMode,
  shuffle,
  isMuted,
  videoSrc,
  onVideoRef,
  onVideoTimeUpdate,
  onVideoLoaded,
  onVideoEnded,
  onTogglePlay,
  onSeek,
  onNext,
  onPrev,
  onChangeRate,
  onCycleRepeat,
  onToggleShuffle,
  onToggleMute,
  onToggleFavourite,
  onConvertToMp3,
  onShare,
  onGoHome,
}) => {
  const [expandedViewport, setExpandedViewport] = useState(false);
  /** Tap the video to hide/show the on-video buttons while it plays. */
  const [controlsVisible, setControlsVisible] = useState(true);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  // When the video pauses or ends, bring the controls back so the
  // play button is never hidden while the video is stopped.
  useEffect(() => {
    if (!isPlaying) setControlsVisible(true);
  }, [isPlaying]);

  // Keep the real <video> element in sync with the shared playback state.
  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;
    el.playbackRate = playbackRate;
    el.muted = isMuted;
  }, [playbackRate, isMuted]);

  useEffect(() => {
    const el = videoElRef.current;
    if (!el) return;
    if (isPlaying) {
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [isPlaying, videoSrc]);

  if (!item) {
    return (
      <EmptyState
        icon={<Music className="w-7 h-7" />}
        title={STRINGS.player.noMediaTitle}
        body={STRINGS.player.noMediaBody}
        actionLabel={STRINGS.downloads.goToHome}
        onAction={onGoHome}
      />
    );
  }

  const safeDuration = Math.max(1, duration || item.durationSeconds || 30);
  const nextRate = () => {
    const idx = RATES.indexOf(playbackRate);
    onChangeRate(RATES[(idx + 1) % RATES.length]);
  };

  const isVideo = item.mediaType === 'video';
  const isImage = item.mediaType === 'image';

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <div className="bg-white dark:bg-[#0B2239] rounded-3xl p-4 sm:p-6 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-sm space-y-5">
        {/* Visual Stage: real <video> element OR audio cover art */}
        {isVideo ? (
          <>
          <div
            className={`relative rounded-2xl overflow-hidden bg-[#0B2239] ${
              expandedViewport ? 'aspect-video sm:aspect-[16/9]' : 'aspect-video'
            }`}
            onClick={() => setControlsVisible((v) => !v)}
          >
            {videoSrc ? (
              <video
                ref={(el) => {
                  videoElRef.current = el;
                  onVideoRef(el);
                }}
                src={videoSrc}
                poster={toDisplaySrc(item.thumbnail) || undefined}
                playsInline
                preload="metadata"
                className="w-full h-full object-contain bg-black"
                onTimeUpdate={(e) => onVideoTimeUpdate(e.currentTarget.currentTime)}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration;
                  if (Number.isFinite(d)) onVideoLoaded(d);
                }}
                onEnded={onVideoEnded}
              />
            ) : (
              <MediaThumbnail
                src={item.thumbnail}
                alt={item.title}
                mediaType="video"
                className="w-full h-full rounded-none"
              />
            )}
            <div
              className={`absolute inset-0 bg-gradient-to-t from-[#0B2239]/80 via-transparent to-transparent pointer-events-none transition-opacity duration-300 ${
                controlsVisible ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Subtle animated motion indicator while playing video */}
            {isPlaying && (
              <div
                className={`absolute top-3 right-3 px-2.5 py-1 rounded-lg bg-[#0B2239]/75 text-[#7FD1E8] text-[11px] font-bold flex items-center gap-1.5 transition-opacity duration-300 ${
                  controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                <span className="w-1.5 h-3 bg-[#19A7CE] rounded-full animate-pulse" />
                <span>{STRINGS.player.nowPlaying}</span>
              </div>
            )}

            {/* Center Play/Pause overlay — only the circle itself is a
              button; taps anywhere else on the video toggle the controls
              (the stage onClick), so hiding the buttons never blocks
              play/pause. */}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onTogglePlay();
              }}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              className={`absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-opacity duration-300 ${
                controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <span className="w-16 h-16 rounded-full bg-[#19A7CE]/90 text-white flex items-center justify-center shadow-xl hover:scale-105 transition-transform">
                {isPlaying ? (
                  <Pause className="w-7 h-7 fill-current" />
                ) : (
                  <Play className="w-7 h-7 fill-current ms-1" />
                )}
              </span>
            </button>

            {/* Video bottom corner controls */}
            <div
              className={`absolute bottom-2.5 inset-x-3 flex items-center justify-between text-white transition-opacity duration-300 ${
                controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleMute();
                }}
                aria-label="كتم الصوت"
                className="w-9 h-9 rounded-full bg-[#0B2239]/75 flex items-center justify-center cursor-pointer"
              >
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-[#7FD1E8]" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const el = videoElRef.current;
                  if (el && document.fullscreenElement) {
                    void document.exitFullscreen();
                  } else if (el) {
                    void el.requestFullscreen().catch(() => {
                      setExpandedViewport((v) => !v);
                    });
                  } else {
                    setExpandedViewport((v) => !v);
                  }
                }}
                aria-label={
                  expandedViewport
                    ? STRINGS.player.exitFullscreen
                    : STRINGS.player.fullscreen
                }
                className="w-9 h-9 rounded-full bg-[#0B2239]/75 flex items-center justify-center cursor-pointer"
              >
                {expandedViewport ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            </div>
          </div>
          {controlsVisible && (
            <p className="text-[11px] text-center text-[#0B2239]/55 dark:text-[#F2F7F9]/55 -mt-3">
              {STRINGS.player.tapToHideControls}
            </p>
          )}
          </>
        ) : isImage ? (
          <div className="rounded-2xl overflow-hidden bg-black">
            <img
              src={toDisplaySrc(item.filePath) || toDisplaySrc(item.thumbnail) || ''}
              alt={item.title}
              className="w-full max-h-[65vh] object-contain"
            />
          </div>
        ) : (
          <div className="flex flex-col items-center pt-2">
            <div className="relative w-56 h-56 sm:w-64 sm:h-64 rounded-3xl overflow-hidden shadow-xl border border-[#19A7CE]/25">
              <MediaThumbnail
                src={item.thumbnail}
                alt={item.title}
                mediaType="audio"
                className="w-full h-full rounded-none"
              />
            </div>

            {/* Subtle 5-bar equalizer when playing */}
            <div className="mt-4 h-5 flex items-end justify-center gap-1.5">
              {[0.55, 0.9, 0.7, 1, 0.6].map((h, i) => (
                <span
                  key={i}
                  className={`w-1.5 rounded-full bg-[#19A7CE] transition-all duration-300 ${
                    isPlaying ? 'animate-pulse' : 'opacity-40'
                  }`}
                  style={{
                    height: isPlaying ? `${Math.round(h * 18)}px` : '5px',
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Metadata & Quick Actions */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-base sm:text-lg font-extrabold text-[#0B2239] dark:text-white leading-snug">
              {item.title}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-[#146C94] dark:text-[#7FD1E8] mt-1">
              {item.author} • {item.album} • {item.formatSummary}
            </p>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onToggleFavourite(item.id)}
              aria-label="إضافة للمفضلة"
              className="w-11 h-11 rounded-full bg-[#F2F7F9] dark:bg-[#146C94]/25 flex items-center justify-center text-[#146C94] dark:text-[#7FD1E8] cursor-pointer"
            >
              <Heart
                className={`w-5 h-5 ${
                  item.isFavourite ? 'fill-[#19A7CE] text-[#19A7CE]' : ''
                }`}
              />
            </button>
            <button
              type="button"
              onClick={() => onShare(item)}
              aria-label="مشاركة"
              className="w-11 h-11 rounded-full bg-[#F2F7F9] dark:bg-[#146C94]/25 flex items-center justify-center text-[#146C94] dark:text-[#7FD1E8] cursor-pointer"
            >
              <Share2 className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Seek Bar, Transport & Speed — hidden for photos, which have
          no playback. */}
        {!isImage && (
          <>
        <div className="space-y-1.5">
          <input
            type="range"
            min={0}
            max={safeDuration}
            step={0.5}
            value={Math.min(safeDuration, currentTime)}
            onChange={(e) => onSeek(Number(e.target.value))}
            aria-label="شريط التقديم"
            className="w-full accent-[#19A7CE] cursor-pointer h-2 rounded-lg bg-[#F2F7F9] dark:bg-[#071524]"
          />
          <div className="flex items-center justify-between text-xs font-bold text-[#0B2239]/65 dark:text-[#F2F7F9]/65 tabular-nums">
            <span>{formatDuration(currentTime)}</span>
            <span>{formatDuration(safeDuration)}</span>
          </div>
        </div>

        {/* Transport Controls */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onToggleShuffle}
            aria-label={STRINGS.player.shuffle}
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              shuffle
                ? 'bg-[#19A7CE]/15 text-[#19A7CE]'
                : 'text-[#0B2239]/60 dark:text-[#F2F7F9]/60 hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/20'
            }`}
          >
            <Shuffle className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onPrev}
              aria-label="السابق"
              className="w-12 h-12 rounded-full bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[#0B2239] dark:text-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <SkipForward className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'إيقاف مؤقت' : 'تشغيل'}
              className="w-16 h-16 rounded-full fetch-btn-gradient text-white flex items-center justify-center shadow-lg cursor-pointer active:scale-95 transition-transform"
            >
              {isPlaying ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current ms-1" />
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="التالي"
              className="w-12 h-12 rounded-full bg-[#F2F7F9] dark:bg-[#146C94]/25 text-[#0B2239] dark:text-white flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
            >
              <SkipBack className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onCycleRepeat}
            aria-label="تكرار"
            className={`w-11 h-11 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
              repeatMode !== 'off'
                ? 'bg-[#19A7CE]/15 text-[#19A7CE]'
                : 'text-[#0B2239]/60 dark:text-[#F2F7F9]/60 hover:bg-[#F2F7F9] dark:hover:bg-[#146C94]/20'
            }`}
          >
            {repeatMode === 'one' ? (
              <Repeat1 className="w-5 h-5" />
            ) : (
              <Repeat className="w-5 h-5" />
            )}
          </button>
        </div>

        {/* Speed & Video->MP3 Bar */}
        <div className="pt-3 border-t border-[#146C94]/10 dark:border-[#7FD1E8]/10 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={nextRate}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] text-xs font-extrabold text-[#146C94] dark:text-[#7FD1E8] tabular-nums cursor-pointer"
            >
              {STRINGS.player.speed}: {playbackRate}x
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] text-[#146C94] dark:text-[#7FD1E8] flex items-center justify-center cursor-pointer"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          </div>

          {isVideo && (
            <button
              type="button"
              onClick={() => onConvertToMp3(item)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#19A7CE]/12 text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] flex items-center gap-1.5 cursor-pointer"
            >
              <Music className="w-4 h-4" />
              <span>{STRINGS.player.extractMp3}</span>
            </button>
          )}
        </div>

        <p className="text-[11px] text-center text-[#0B2239]/55 dark:text-[#F2F7F9]/55">
          {STRINGS.player.backgroundHint}
        </p>
          </>
        )}
      </div>
    </div>
  );
};
