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
 * The only implementation is `NativeExtractor`: the native yt-dlp engine
 * running on the Android device. There is no demo/fake extractor.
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
