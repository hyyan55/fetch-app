import {
  AnalysisResult,
  DownloadedMediaItem,
  DownloadProgressEvent,
  DownloadRequest,
} from '@/src/types/media';

/**
 * Extractor Interface
 * -------------------
 * Abstraction between FETCH's UI/Download Engine and the underlying media extraction backend.
 * - Web Preview uses `DemoExtractor`
 * - Android Capacitor Native Shell swaps to `NativeExtractor` (yt-dlp + FFmpegKit)
 */
export interface Extractor {
  /**
   * Analyses a single media URL, direct file URL, story URL, or playlist URL
   * and returns metadata + available quality/format options BEFORE any download begins.
   */
  analyse(url: string): Promise<AnalysisResult>;

  /**
   * Executes a multi-threaded download for a single analysed media item in the chosen format,
   * reporting live progress until completion or cancellation.
   */
  download(
    request: DownloadRequest,
    onProgress: (event: DownloadProgressEvent) => void,
    signal?: AbortSignal
  ): Promise<Omit<DownloadedMediaItem, 'folderPath' | 'coverArtEmbedded'>>;
}
