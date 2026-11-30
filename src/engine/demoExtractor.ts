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
import { STRINGS } from '@/src/i18n/strings';

// Generated static local assets from /src/assets/images/
export const DEMO_IMAGES = {
  nile: '/src/assets/images/thumb_khartoum_nile_1796066008018.jpg',
  oud: '/src/assets/images/thumb_sudanese_oud_1796066008383.jpg',
  podcast: '/src/assets/images/thumb_arabic_podcast_1796066009160.jpg',
  tech: '/src/assets/images/thumb_tech_review_1796066008022.jpg',
  desert: '/src/assets/images/thumb_desert_stars_1796066009533.jpg',
  coffee: '/src/assets/images/thumb_arabic_coffee_1796066010267.jpg',
} as const;

function buildFormats(baseMinutes: number, audioOnly = false): MediaFormatOption[] {
  const factor = Math.max(0.8, baseMinutes / 3);
  const audioFormats: MediaFormatOption[] = [
    {
      id: 'mp3-320',
      mediaType: 'audio',
      label: 'MP3 • 320 kbps (جودة استوديو)',
      shortFormat: 'MP3 (320 kbps)',
      extension: 'mp3',
      quality: '320 kbps',
      estimatedSizeMb: Number((7.2 * factor).toFixed(1)),
    },
    {
      id: 'mp3-192',
      mediaType: 'audio',
      label: 'MP3 • 192 kbps (متوازنة)',
      shortFormat: 'MP3 (192 kbps)',
      extension: 'mp3',
      quality: '192 kbps',
      estimatedSizeMb: Number((4.6 * factor).toFixed(1)),
    },
    {
      id: 'mp3-128',
      mediaType: 'audio',
      label: 'MP3 • 128 kbps (توفير البيانات)',
      shortFormat: 'MP3 (128 kbps)',
      extension: 'mp3',
      quality: '128 kbps',
      estimatedSizeMb: Number((3.1 * factor).toFixed(1)),
    },
  ];

  if (audioOnly) {
    return audioFormats;
  }

  const videoFormats: MediaFormatOption[] = [
    {
      id: 'mp4-1080',
      mediaType: 'video',
      label: '1080p Full HD • MP4',
      shortFormat: 'MP4 (1080p)',
      extension: 'mp4',
      quality: '1080p',
      estimatedSizeMb: Number((42.5 * factor).toFixed(1)),
    },
    {
      id: 'mp4-720',
      mediaType: 'video',
      label: '720p HD • MP4',
      shortFormat: 'MP4 (720p)',
      extension: 'mp4',
      quality: '720p',
      estimatedSizeMb: Number((24.8 * factor).toFixed(1)),
    },
    {
      id: 'mp4-480',
      mediaType: 'video',
      label: '480p • MP4',
      shortFormat: 'MP4 (480p)',
      extension: 'mp4',
      quality: '480p',
      estimatedSizeMb: Number((14.2 * factor).toFixed(1)),
    },
    {
      id: 'mp4-360',
      mediaType: 'video',
      label: '360p (حجم خفيف) • MP4',
      shortFormat: 'MP4 (360p)',
      extension: 'mp4',
      quality: '360p',
      estimatedSizeMb: Number((8.4 * factor).toFixed(1)),
    },
  ];

  return [...videoFormats, ...audioFormats];
}

function detectPlatform(rawUrl: string): PlatformName {
  const u = rawUrl.toLowerCase();
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'YouTube';
  if (u.includes('tiktok.com')) return 'TikTok';
  if (u.includes('instagram.com') || u.includes('instagr.am')) return 'Instagram';
  if (u.includes('facebook.com') || u.includes('fb.watch') || u.includes('fb.com')) return 'Facebook';
  if (u.includes('smule.com')) return 'Smule';
  if (u.includes('twitter.com') || u.includes('x.com')) return 'X';
  if (u.includes('pinterest.com') || u.includes('pin.it')) return 'Pinterest';
  if (u.includes('reddit.com') || u.includes('redd.it')) return 'Reddit';
  if (u.includes('snapchat.com')) return 'Snapchat';
  return 'رابط مباشر';
}

export class DemoExtractor implements Extractor {
  async analyse(rawUrl: string): Promise<AnalysisResult> {
    const url = rawUrl.trim();
    if (!url || (!url.startsWith('http://') && !url.startsWith('https://'))) {
      throw new Error(STRINGS.analysis.invalidUrl);
    }

    // Simulate realistic extraction network & metadata parsing latency
    await new Promise((resolve) => setTimeout(resolve, 680));

    const lower = url.toLowerCase();
    const platform = detectPlatform(url);

    // 1. Playlist detection (YouTube list= or playlist keyword)
    if (lower.includes('list=') || lower.includes('playlist')) {
      const playlistItems: AnalysedMediaItem[] = [
        {
          id: `pl-${Date.now()}-1`,
          title: 'سهرة عود سوداني أصيل — مقرن النيلين',
          author: 'ألحان النيل',
          album: 'جلسات الخرطوم المسائية',
          platform,
          sourceUrl: url,
          durationSeconds: 245,
          durationLabel: '4:05',
          thumbnail: DEMO_IMAGES.oud,
          isPlaylistItem: true,
          formats: buildFormats(4),
        },
        {
          id: `pl-${Date.now()}-2`,
          title: 'جولة وثائقية عند التقاء النيل الأبيض والأزرق',
          author: 'عدسة السودان',
          album: 'وثائقيات النيل',
          platform,
          sourceUrl: url,
          durationSeconds: 312,
          durationLabel: '5:12',
          thumbnail: DEMO_IMAGES.nile,
          isPlaylistItem: true,
          formats: buildFormats(5),
        },
        {
          id: `pl-${Date.now()}-3`,
          title: 'طقوس الجبنة السودانية الأصيلة — الصباح في أمدرمان',
          author: 'تراثنا',
          album: 'حكايات المكان',
          platform,
          sourceUrl: url,
          durationSeconds: 188,
          durationLabel: '3:08',
          thumbnail: DEMO_IMAGES.coffee,
          isPlaylistItem: true,
          formats: buildFormats(3),
        },
      ];

      return {
        isPlaylist: true,
        playlistTitle: 'مختارات التراث والنيل — قائمة تشغيل',
        platform,
        items: playlistItems,
      };
    }

    // 2. Instagram Story
    if (platform === 'Instagram' && (lower.includes('stories') || lower.includes('story'))) {
      return {
        isPlaylist: false,
        platform: 'Instagram',
        items: [
          {
            id: `ig-story-${Date.now()}`,
            title: 'قصة إنستغرام — ليلة هادئة تحت نجوم الصحراء',
            author: 'رحّال السودان',
            album: 'قصص إنستغرام',
            platform: 'Instagram',
            sourceUrl: url,
            durationSeconds: 28,
            durationLabel: '0:28',
            thumbnail: DEMO_IMAGES.desert,
            formats: buildFormats(1),
          },
        ],
      };
    }

    // 3. Direct MP3 or Smule audio link
    if (lower.endsWith('.mp3') || platform === 'Smule' || lower.includes('audio')) {
      return {
        isPlaylist: false,
        platform,
        items: [
          {
            id: `aud-${Date.now()}`,
            title:
              platform === 'Smule'
                ? 'أداء صوتي مباشر — يا طير يا ماشي لأهلي'
                : 'بودكاست مساحات تقنية — مستقبل التطبيقات العربية',
            author: platform === 'Smule' ? 'أحمد ود مدني' : 'منصة مساحات',
            album: platform === 'Smule' ? 'تسجيلات Smule' : 'الموسم الثاني',
            platform,
            sourceUrl: url,
            durationSeconds: 214,
            durationLabel: '3:34',
            thumbnail: platform === 'Smule' ? DEMO_IMAGES.oud : DEMO_IMAGES.podcast,
            formats: buildFormats(3.5, true),
          },
        ],
      };
    }

    // 4. Platform-tailored single media metadata
    const templates: Record<PlatformName, Omit<AnalysedMediaItem, 'id' | 'sourceUrl' | 'formats'>> = {
      YouTube: {
        title: 'أفضل الهواتف الذكية لعام 2026 — مراجعة شاملة ومقارنة الكاميرا',
        author: 'تقنية بالعربي',
        album: 'مراجعات التقنية',
        platform: 'YouTube',
        durationSeconds: 518,
        durationLabel: '8:38',
        thumbnail: DEMO_IMAGES.tech,
      },
      TikTok: {
        title: 'لحظات الغروب الذهبي على ضفاف النيل بدون علامة مائية',
        author: 'مصوّر الخرطوم',
        album: 'مقاطع تيك توك',
        platform: 'TikTok',
        durationSeconds: 46,
        durationLabel: '0:46',
        thumbnail: DEMO_IMAGES.nile,
      },
      Instagram: {
        title: 'تحضير القهوة السودانية بالجبنة على الطريقة التقليدية',
        author: 'مذاق البيت',
        album: 'مقاطع Reels',
        platform: 'Instagram',
        durationSeconds: 64,
        durationLabel: '1:04',
        thumbnail: DEMO_IMAGES.coffee,
      },
      Facebook: {
        title: 'حوار خاص حول ريادة الأعمال في السودان والعالم العربي',
        author: 'بودكاست نبض',
        album: 'لقاءات الأسبوع',
        platform: 'Facebook',
        durationSeconds: 264,
        durationLabel: '4:24',
        thumbnail: DEMO_IMAGES.podcast,
      },
      Smule: {
        title: 'موال وأغنية تراثية بمصاحبة العود',
        author: 'صوت الشجن',
        album: 'تراثيات',
        platform: 'Smule',
        durationSeconds: 195,
        durationLabel: '3:15',
        thumbnail: DEMO_IMAGES.oud,
      },
      X: {
        title: 'ملخص سريع لأبرز التحديثات التقنية هذا الأسبوع',
        author: 'نشرة التقنية',
        album: 'منصة X',
        platform: 'X',
        durationSeconds: 92,
        durationLabel: '1:32',
        thumbnail: DEMO_IMAGES.tech,
      },
      Pinterest: {
        title: 'أفكار تصوير ليلي في الصحراء تحت درب التبانة',
        author: 'إلهام بصري',
        album: 'Pinterest',
        platform: 'Pinterest',
        durationSeconds: 34,
        durationLabel: '0:34',
        thumbnail: DEMO_IMAGES.desert,
      },
      Reddit: {
        title: 'مشهد جوي مذهل لالتقاء النهرين وقت الغروب',
        author: 'مجتمع التصوير',
        album: 'Reddit',
        platform: 'Reddit',
        durationSeconds: 78,
        durationLabel: '1:18',
        thumbnail: DEMO_IMAGES.nile,
      },
      Snapchat: {
        title: 'أجواء المخيم الصحراوي والنجوم في ليلة صافية',
        author: 'رحلات',
        album: 'Snapchat',
        platform: 'Snapchat',
        durationSeconds: 29,
        durationLabel: '0:29',
        thumbnail: DEMO_IMAGES.desert,
      },
      'رابط مباشر': {
        title: 'ملف وسائط مباشر عالي الجودة من الويب',
        author: 'مصدر ويب مباشر',
        album: 'تنزيلات مباشرة',
        platform: 'رابط مباشر',
        durationSeconds: 165,
        durationLabel: '2:45',
        thumbnail: DEMO_IMAGES.nile,
      },
      'واتس آب': {
        title: 'حالة واتس آب محفوظة',
        author: 'واتس آب',
        album: 'حالات واتس آب',
        platform: 'واتس آب',
        durationSeconds: 24,
        durationLabel: '0:24',
        thumbnail: DEMO_IMAGES.coffee,
      },
    };

    const selected = templates[platform];
    return {
      isPlaylist: false,
      platform,
      items: [
        {
          id: `media-${Date.now()}`,
          ...selected,
          sourceUrl: url,
          formats: buildFormats(selected.durationSeconds / 60),
        },
      ],
    };
  }

  async download(
    request: DownloadRequest,
    onProgress: (event: DownloadProgressEvent) => void,
    signal?: AbortSignal
  ): Promise<Omit<DownloadedMediaItem, 'folderPath' | 'coverArtEmbedded'>> {
    const totalMb = request.format.estimatedSizeMb;
    let progress = 0;

    return new Promise((resolve, reject) => {
      const intervalMs = 220;
      const timer = setInterval(() => {
        if (signal?.aborted) {
          clearInterval(timer);
          reject(new Error('ABORTED'));
          return;
        }

        // Multi-threaded simulation speed scales gently with thread count
        const speedMbps = Number(
          (1.8 + Math.random() * 2.4 + request.threads * 0.35).toFixed(1)
        );
        const stepMb = (speedMbps * intervalMs) / 1000;
        const stepPct = Math.max(2.5, (stepMb / Math.max(1, totalMb)) * 100);
        progress = Math.min(100, progress + stepPct);

        const downloadedMb = Number(((progress / 100) * totalMb).toFixed(1));
        onProgress({
          progress: Math.round(progress),
          speedMbps,
          downloadedMb,
          totalMb,
        });

        if (progress >= 100) {
          clearInterval(timer);
          const isAudio = request.format.mediaType === 'audio';
          resolve({
            id: `dl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: request.item.title,
            author: request.item.author,
            album: request.item.album || STRINGS.audio.unknownAlbum,
            platform: request.item.platform,
            sourceUrl: request.item.sourceUrl,
            mediaType: request.format.mediaType,
            extension: request.format.extension,
            qualityLabel: request.format.quality,
            formatSummary: isAudio
              ? `${STRINGS.downloads.audioPrefix} MP3 (${request.format.quality})`
              : `${STRINGS.downloads.videoPrefix} MP4 (${request.format.quality})`,
            sizeMb: totalMb,
            durationSeconds: request.item.durationSeconds,
            durationLabel: request.item.durationLabel,
            thumbnail: request.item.thumbnail,
            createdAt: Date.now(),
            isFavourite: false,
            accentSeed: Math.floor(Math.random() * 10) + 1,
          });
        }
      }, intervalMs);

      signal?.addEventListener('abort', () => {
        clearInterval(timer);
        reject(new Error('ABORTED'));
      });
    });
  }
}
