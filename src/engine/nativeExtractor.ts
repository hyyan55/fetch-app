import { Extractor } from './extractor';
import {
  AnalysisResult,
  DownloadedMediaItem,
  DownloadProgressEvent,
  DownloadRequest,
} from '@/src/types/media';

/**
 * NativeExtractor (Capacitor Android Bridge Stub)
 * -------------------------------------------------
 * Drop-in replacement for DemoExtractor when wrapping FETCH inside Capacitor for Android.
 *
 * TODO (Android Native Integration):
 * 1. Register a Capacitor plugin named `FetchNativeExtractor` in Android Kotlin/Java
 *    wrapping `youtubedl-android` (yt-dlp + ffmpeg + aria2c multi-threaded downloader).
 * 2. Implement `analyseUrl({ url })` in Kotlin using `YoutubeDL.getInstance().getInfo(url)`
 *    and map video/audio streams + playlist entries into `AnalysisResult`.
 * 3. Implement `startDownload({ url, formatId, outputDir, threads, embedCoverArt })`
 *    forwarding native progress callbacks via Capacitor `PluginCall` / event listeners.
 * 4. Expose `WhatsAppStatusesPlugin` to read scoped SAF / `.Statuses` directory on Android 11+.
 */
export class NativeExtractor implements Extractor {
  async analyse(_url: string): Promise<AnalysisResult> {
    // TODO: Replace with Capacitor plugin call:
    // return await FetchNativeExtractor.analyseUrl({ url });
    throw new Error(
      'المحرك الأصلي (NativeExtractor) غير مرتبط بعد — يتطلب تشغيل التطبيق داخل حاوية Capacitor على أندرويد.'
    );
  }

  async download(
    _request: DownloadRequest,
    _onProgress: (event: DownloadProgressEvent) => void,
    _signal?: AbortSignal
  ): Promise<Omit<DownloadedMediaItem, 'folderPath' | 'coverArtEmbedded'>> {
    // TODO: Replace with Capacitor native multi-threaded download + FFmpegKit cover-art & Arabic ID3 tagger:
    // return await FetchNativeExtractor.download({ ...request });
    throw new Error(
      'التنزيل الأصلي (NativeExtractor) يتطلب بيئة Capacitor على نظام أندرويد.'
    );
  }
}
