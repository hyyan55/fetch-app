import { Extractor } from './extractor';
import {
  AnalysedMediaItem,
  AnalysisResult,
  DownloadedMediaItem,
  DownloadProgressEvent,
  DownloadRequest,
  MediaFormatOption,
  PlatformName,
} from '@/src/types/media';
import {
  Downloader,
  isNativeAndroid,
  pluginErrorMessage,
  describeError,
  type NativeVideoFormat,
  type NativeVideoInfo,
} from '@/src/native/downloader';
import { formatDuration } from '@/src/utils/format';

const MB = 1024 * 1024;

function mapExtractor(extractor: string, url: string): PlatformName {
  const e = (extractor || '').toLowerCase();
  const u = url.toLowerCase();
  if (e.includes('youtube') || u.includes('youtube.com') || u.includes('youtu.be')) return 'YouTube';
  if (e.includes('tiktok') || u.includes('tiktok.com')) return 'TikTok';
  if (e.includes('instagram') || u.includes('instagram.com') || u.includes('instagr.am')) return 'Instagram';
  if (e.includes('facebook') || u.includes('facebook.com') || u.includes('fb.watch')) return 'Facebook';
  if (e.includes('smule') || u.includes('smule.com')) return 'Smule';
  if (e.includes('twitter') || u.includes('x.com') || u.includes('twitter.com')) return 'X';
  if (e.includes('pinterest') || u.includes('pinterest.com') || u.includes('pin.it')) return 'Pinterest';
  if (e.includes('reddit') || u.includes('reddit.com') || u.includes('redd.it')) return 'Reddit';
  if (e.includes('snapchat') || u.includes('snapchat.com')) return 'Snapchat';
  return 'رابط مباشر';
}

function bytesToMb(bytes: number): number {
  if (!bytes || bytes <= 0) return 0;
  return Number((bytes / MB).toFixed(1));
}

/** Size estimate from a bitrate (kbps) and the video duration, used when
 * yt-dlp reports no filesize at all (e.g. Facebook DASH formats):
 * bytes = kilobits/sec × 1000 × seconds / 8. */
function bytesFromBitrate(kbps: number, durationSeconds: number): number {
  if (!kbps || kbps <= 0 || !durationSeconds || durationSeconds <= 0) return 0;
  return (kbps * 1000 * durationSeconds) / 8;
}

/**
 * Builds the quality picker from the REAL formats yt-dlp reported.
 * Video-only DASH formats are paired with bestaudio (merged by FFmpeg);
 * combined formats are used as-is; audio-only formats become MP3 options.
 * Sizes come from filesize first, then from bitrate × duration — a quality
 * with neither shows no size instead of a fake one.
 */
function buildFormats(formats: NativeVideoFormat[], durationSeconds: number): MediaFormatOption[] {
  const out: MediaFormatOption[] = [];

  const videoOnly = formats.filter(
    (f) => f.height > 0 && f.vcodec && f.vcodec !== 'none' && (!f.acodec || f.acodec === 'none'),
  );
  const combined = formats.filter(
    (f) => f.height > 0 && f.vcodec && f.vcodec !== 'none' && f.acodec && f.acodec !== 'none',
  );
  const audioOnly = formats.filter(
    (f) => (!f.vcodec || f.vcodec === 'none') && f.acodec && f.acodec !== 'none',
  );

  const bestAudioBytes = audioOnly.reduce(
    (max, f) =>
      Math.max(
        max,
        f.filesize || bytesFromBitrate(f.abr || f.tbr, durationSeconds),
      ),
    0,
  );

  // One entry per distinct quality, best (largest) stream wins.
  // Quality is the SHORTER edge: a vertical 1080x1920 video is 1080p,
  // not "1920p" — labelling by raw height mislabels every vertical video
  // (Facebook/TikTok/Shorts) as a higher quality than it really is.
  const byQuality = new Map<number, NativeVideoFormat>();
  for (const f of [...videoOnly, ...combined]) {
    const q = f.width > 0 ? Math.min(f.width, f.height) : f.height;
    const prev = byQuality.get(q);
    if (!prev || (f.filesize || 0) > (prev.filesize || 0)) byQuality.set(q, f);
  }
  const qualities = [...byQuality.keys()].sort((a, b) => b - a).slice(0, 5);
  for (const q of qualities) {
    const f = byQuality.get(q)!;
    const hasAudio = f.acodec && f.acodec !== 'none';
    const videoBytes = f.filesize || bytesFromBitrate(f.tbr, durationSeconds);
    const size = bytesToMb(videoBytes + (hasAudio ? 0 : bestAudioBytes));
    out.push({
      id: hasAudio ? f.formatId : `${f.formatId}+bestaudio`,
      mediaType: 'video',
      label: `${q}p • MP4`,
      shortFormat: `MP4 (${q}p)`,
      extension: 'mp4',
      quality: `${q}p`,
      estimatedSizeMb: size,
      resolution: f.width > 0 && f.height > 0 ? `${f.width}×${f.height}` : undefined,
    });
  }

  // Audio options: one per distinct bitrate, best stream wins.
  const byAbr = new Map<number, NativeVideoFormat>();
  for (const f of audioOnly) {
    const abr = f.formatNote?.match(/(\d+)\s*k/)?.[1]
      ? Number(f.formatNote.match(/(\d+)\s*k/)![1])
      : 0;
    const key = abr || 0;
    const prev = byAbr.get(key);
    if (!prev || (f.filesize || 0) > (prev.filesize || 0)) byAbr.set(key, f);
  }
  const abrs = [...byAbr.keys()].sort((a, b) => b - a).slice(0, 3);
  for (const abr of abrs) {
    const f = byAbr.get(abr)!;
    const label = abr > 0 ? `${abr} kbps` : 'أفضل جودة';
    out.push({
      id: f.formatId,
      mediaType: 'audio',
      label: `MP3 • ${label}`,
      shortFormat: `MP3 (${label})`,
      extension: 'mp3',
      quality: label,
      estimatedSizeMb: bytesToMb(
        f.filesize || bytesFromBitrate(f.abr || f.tbr, durationSeconds),
      ),
    });
  }
  if (audioOnly.length > 0 && out.every((o) => o.mediaType === 'video')) {
    // Audio streams exist but had no parseable bitrate: offer a generic MP3.
    out.push({
      id: 'bestaudio',
      mediaType: 'audio',
      label: 'MP3 • أفضل جودة',
      shortFormat: 'MP3 (أفضل جودة)',
      extension: 'mp3',
      quality: 'أفضل جودة',
      estimatedSizeMb: 0,
    });
  }

  return out;
}

/** Generic "best" options used for playlist items (sizes unknown until download). */
function playlistFormats(): MediaFormatOption[] {
  return [
    {
      id: 'bestvideo+bestaudio',
      mediaType: 'video',
      label: 'فيديو • أفضل جودة متاحة',
      shortFormat: 'MP4 (أفضل جودة)',
      extension: 'mp4',
      quality: 'أفضل جودة',
      estimatedSizeMb: 0,
    },
    {
      id: 'bestaudio',
      mediaType: 'audio',
      label: 'MP3 • أفضل جودة',
      shortFormat: 'MP3 (أفضل جودة)',
      extension: 'mp3',
      quality: 'أفضل جودة',
      estimatedSizeMb: 0,
    },
  ];
}

export class NativeExtractor implements Extractor {
  async analyse(rawUrl: string): Promise<AnalysisResult> {
    const url = rawUrl.trim();
    if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
      throw new Error('يرجى إدخال رابط صحيح يبدأ بـ http أو https.');
    }
    if (!isNativeAndroid()) {
      throw new Error('التنزيل الحقيقي يعمل داخل تطبيق FETCH على أندرويد فقط.');
    }
    let info: NativeVideoInfo;
    try {
      info = await Downloader.extractInfo({ url });
    } catch (err) {
      // TikTok photo posts: yt-dlp rejects them outright, so they get
      // their own extractor (page HTML -> image + music URLs). The
      // plugin detects them first; a direct /photo/ link is also tried
      // here when the error arrived empty (no code).
      const code = (err as { code?: string } | null)?.code;
      const looksLikePhotoPost =
        code === 'tiktok_photo_unsupported' ||
        /tiktok\.com\/@[^/]+\/photo\//i.test(url);
      if (looksLikePhotoPost) {
        try {
          return await this.analysePhotoPost(url);
        } catch (photoErr) {
          const e = new Error(
            pluginErrorMessage(
              photoErr,
              'تعذّر تحميل منشور الصور هذا. تأكد من الاتصال وحاول مجدداً.'
            )
          );
          (e as Error & { errorDetail?: string }).errorDetail = describeError(photoErr);
          throw e;
        }
      }
      const e = new Error(
        pluginErrorMessage(err, 'تعذر تحليل هذا الرابط حالياً. تأكد من الاتصال وحاول مجدداً.')
      );
      (e as Error & { errorDetail?: string }).errorDetail = describeError(err);
      throw e;
    }

    const platform = mapExtractor(info.extractor || '', url);

    if (info.isPlaylist) {
      const items: AnalysedMediaItem[] = (info.items || []).map((entry) => ({
        id: `pl-item-${entry.id || entry.webpageUrl}`,
        videoId: entry.id,
        title: entry.title || 'مقطع بدون عنوان',
        author: entry.uploader || '',
        platform,
        sourceUrl: entry.webpageUrl || url,
        durationSeconds: entry.duration || 0,
        durationLabel: formatDuration(entry.duration || 0),
        thumbnail: entry.thumbnail || '',
        isPlaylistItem: true,
        formats: playlistFormats(),
      }));
      if (items.length === 0) {
        throw new Error('القائمة فارغة أو تعذّر قراءة مقاطعها.');
      }
      return {
        isPlaylist: true,
        playlistTitle: info.playlistTitle || 'قائمة تشغيل',
        platform,
        items,
      };
    }

    const formats = buildFormats(info.formats || [], info.duration || 0);
    if (formats.length === 0) {
      throw new Error('تعذّر استخراج أي صيغة قابلة للتنزيل من هذا الرابط.');
    }
    const item: AnalysedMediaItem = {
      id: `media-${info.id || Date.now()}`,
      videoId: info.id,
      title: info.title || 'مقطع بدون عنوان',
      author: info.uploader || '',
      platform,
      sourceUrl: info.webpageUrl || url,
      durationSeconds: info.duration || 0,
      durationLabel: formatDuration(info.duration || 0),
      thumbnail: info.thumbnail || '',
      formats,
    };
    return { isPlaylist: false, platform, items: [item] };
  }

  /** TikTok photo post: one selectable item per photo plus one for the
   * music, so the sheet's select-all UI applies (pick one photo, all of
   * them, or the audio alone). Presented as a playlist-shaped result. */
  private async analysePhotoPost(url: string): Promise<AnalysisResult> {
    const post = await Downloader.extractPhotoPost({ url });
    const postId = post.id || `photo-${Date.now()}`;
    const title = (post.title || '').trim();
    const author = post.author || '';
    const platform = mapExtractor('', url);
    const items: AnalysedMediaItem[] = post.images.map((imageUrl, i) => ({
      id: `photo-${i + 1}`,
      videoId: postId,
      title: `صورة ${i + 1}`,
      author,
      album: title,
      platform,
      sourceUrl: url,
      durationSeconds: 0,
      durationLabel: '',
      thumbnail: imageUrl,
      isPlaylistItem: true,
      formats: [
        {
          id: 'direct-image',
          mediaType: 'image',
          label: 'صورة • JPG',
          shortFormat: 'JPG',
          extension: 'jpg',
          quality: 'أصلية',
          estimatedSizeMb: 0,
          directUrl: imageUrl,
          directFileName: `${postId}_${i + 1}.jpg`,
        },
      ],
    }));
    if (post.musicUrl) {
      items.push({
        id: 'photo-music',
        videoId: postId,
        title: post.musicTitle || 'موسيقى المنشور',
        author,
        album: title,
        platform,
        sourceUrl: url,
        durationSeconds: 0,
        durationLabel: '',
        thumbnail: post.images[0] || '',
        isPlaylistItem: true,
        formats: [
          {
            id: 'direct-audio',
            mediaType: 'audio',
            label: 'MP3 • موسيقى المنشور',
            shortFormat: 'MP3',
            extension: 'mp3',
            quality: 'موسيقى',
            estimatedSizeMb: 0,
            directUrl: post.musicUrl,
            directFileName: `${postId}_music.mp3`,
          },
        ],
      });
    }
    if (items.length === 0) {
      throw new Error('لم أجد صوراً في هذا المنشور.');
    }
    return {
      isPlaylist: true,
      isPhotoPost: true,
      playlistTitle: title || 'منشور صور تيك توك',
      platform,
      items,
    };
  }

  async download(
    request: DownloadRequest,
    onProgress: (event: DownloadProgressEvent) => void,
    signal?: AbortSignal,
  ): Promise<Omit<DownloadedMediaItem, 'folderPath' | 'coverArtEmbedded'>> {
    if (!isNativeAndroid()) {
      throw new Error('التنزيل الحقيقي يعمل داخل تطبيق FETCH على أندرويد فقط.');
    }
    const taskId = request.id;
    const audioOnly = request.format.mediaType === 'audio';
    const totalMb = request.format.estimatedSizeMb || 0;

    let lastTime = Date.now();
    let lastDownloadedMb = 0;
    let handle: { remove: () => Promise<void> } | null = null;
    try {
      handle = await Downloader.addListener('downloadProgress', (payload) => {
        if (payload.taskId !== taskId) return;
        const now = Date.now();
        const elapsedSec = Math.max(0.1, (now - lastTime) / 1000);
        // Real byte counts from yt-dlp win over the estimate: they are
        // exact and cumulative across merged video+audio parts. The
        // estimate is only the fallback before the first sized progress
        // line arrives (so the row shows a size immediately, not "—").
        const realTotalMb = payload.totalBytes ? payload.totalBytes / MB : 0;
        const realDownloadedMb = payload.downloadedBytes
          ? payload.downloadedBytes / MB
          : 0;
        const effectiveTotalMb = realTotalMb > 0 ? realTotalMb : totalMb;
        const downloadedMb =
          realDownloadedMb > 0
            ? realDownloadedMb
            : effectiveTotalMb > 0
              ? (payload.progress / 100) * effectiveTotalMb
              : 0;
        const realSpeedMbps = payload.speedBytesPerSec
          ? payload.speedBytesPerSec / MB
          : 0;
        const speedMbps =
          realSpeedMbps > 0
            ? realSpeedMbps
            : effectiveTotalMb > 0
              ? Math.max(0, (downloadedMb - lastDownloadedMb) / elapsedSec)
              : 0;
        lastTime = now;
        lastDownloadedMb = downloadedMb;
        onProgress({
          progress: Math.round(payload.progress),
          speedMbps: Number(speedMbps.toFixed(1)),
          downloadedMb: Number(downloadedMb.toFixed(1)),
          totalMb: Number(effectiveTotalMb.toFixed(1)),
        });
      });

      if (signal?.aborted) throw new Error('ABORTED');
      const abortListener = () => {
        void Downloader.cancel({ taskId }).catch(() => undefined);
      };
      signal?.addEventListener('abort', abortListener);

      let result;
      try {
        if (request.format.directUrl) {
          // TikTok photo/music: direct CDN file, no yt-dlp.
          result = await Downloader.downloadFile({
            url: request.format.directUrl,
            taskId,
            fileName:
              request.format.directFileName ||
              `${request.item.videoId || 'file'}.${request.format.extension}`,
          });
        } else {
          result = await Downloader.download({
            url: request.item.sourceUrl,
            taskId,
            videoId: request.item.videoId || '',
            formatId: request.format.id,
            audioOnly,
            embedThumbnail: true,
          });
        }
      } finally {
        signal?.removeEventListener('abort', abortListener);
      }

      if (signal?.aborted) throw new Error('ABORTED');

      const mediaType = request.format.mediaType;
      const ext = (result.name.split('.').pop() || request.format.extension) as
        | 'mp4'
        | 'mp3'
        | 'jpg';
      return {
        id: `dl-${Date.now()}`,
        title: request.item.title,
        author: request.item.author,
        album: request.item.album || '',
        platform: request.item.platform,
        sourceUrl: request.item.sourceUrl,
        mediaType,
        extension: ext,
        qualityLabel: request.format.quality,
        formatSummary:
          mediaType === 'image'
            ? `صورة JPG (${request.format.quality})`
            : mediaType === 'audio'
              ? `صوت MP3 (${request.format.quality})`
              : `فيديو MP4 (${request.format.quality})`,
        sizeMb: Number((result.size / MB).toFixed(1)),
        durationSeconds: request.item.durationSeconds,
        durationLabel: request.item.durationLabel,
        thumbnail: result.thumbPath || request.item.thumbnail,
        createdAt: Date.now(),
        isFavourite: false,
        accentSeed: 2,
        filePath: result.path,
        thumbPath: result.thumbPath || undefined,
      };
    } catch (err) {
      if (err instanceof Error && err.message === 'ABORTED') throw err;
      if (signal?.aborted) throw new Error('ABORTED');
      // Keep the human message for the toast, but carry the raw detail
      // along so the failed history entry can show exactly what happened.
      const e = new Error(pluginErrorMessage(err, 'فشل التنزيل. تأكد من الاتصال وحاول مجدداً.'));
      (e as Error & { errorDetail?: string }).errorDetail = describeError(err);
      throw e;
    } finally {
      await handle?.remove().catch(() => undefined);
    }
  }
}
