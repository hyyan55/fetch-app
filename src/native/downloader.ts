import { registerPlugin, Capacitor, type PluginListenerHandle } from '@capacitor/core';

/**
 * TypeScript bridge to the native `Downloader` Capacitor plugin
 * (android-plugin/DownloaderPlugin.kt) — the REAL FETCH engine built on
 * youtubedl-android (yt-dlp). On the web there is no implementation, so
 * calls reject honestly instead of returning fake data.
 */

export interface NativeVideoFormat {
  formatId: string;
  ext: string;
  format: string;
  formatNote: string;
  height: number;
  width: number;
  fps: number;
  filesize: number;
  vcodec: string;
  acodec: string;
}

export interface NativePlaylistItem {
  id: string;
  title: string;
  uploader: string;
  duration: number;
  thumbnail: string;
  webpageUrl: string;
}

export interface NativeVideoInfo {
  isPlaylist: boolean;
  id: string;
  title: string;
  uploader: string;
  duration: number;
  thumbnail: string;
  extractor: string;
  webpageUrl: string;
  formats: NativeVideoFormat[];
  playlistTitle?: string;
  items?: NativePlaylistItem[];
}

export interface NativeDownloadResult {
  taskId: string;
  path: string;
  name: string;
  size: number;
  thumbPath: string;
  dir: string;
}

export interface NativeFileEntry {
  name: string;
  path: string;
  size: number;
  modified: number;
  ext: string;
  thumbPath: string;
}

export interface NativeStatusEntry {
  uri: string;
  name: string;
  size: number;
  mime: string;
  lastModified: number;
  type: 'image' | 'video';
}

export interface DownloadProgressPayload {
  taskId: string;
  progress: number;
  eta: number;
}

export interface DownloaderPlugin {
  engineVersion(): Promise<{ ready: boolean; version: string; initError?: string | null }>;
  updateEngine(options: { nightly?: boolean }): Promise<{ status: string }>;
  extractInfo(options: { url: string }): Promise<NativeVideoInfo>;
  download(options: {
    url: string;
    taskId: string;
    videoId?: string;
    formatId?: string;
    audioOnly?: boolean;
    embedThumbnail?: boolean;
  }): Promise<NativeDownloadResult>;
  cancel(options: { taskId: string }): Promise<{ cancelled: boolean }>;
  scanDownloads(): Promise<{ files: NativeFileEntry[] }>;
  deleteFile(options: { path: string }): Promise<{ deleted: boolean }>;
  renameFile(options: { path: string; newName: string }): Promise<{
    path: string;
    name: string;
    thumbPath: string;
  }>;
  convertToMp3(options: { path: string }): Promise<{
    path: string;
    name: string;
    size: number;
  }>;
  clearTempFiles(): Promise<{ deleted: number }>;
  getStatusesFolder(options: { folder: string }): Promise<{ uri: string | null }>;
  pickStatusesFolder(options: { folder: string }): Promise<{ uri: string; folder: string }>;
  listStatuses(options: { folder: string }): Promise<{ statuses: NativeStatusEntry[] }>;
  cacheStatusFile(options: { uri: string }): Promise<{ path: string }>;
  saveStatus(options: { uri: string; name: string }): Promise<{
    path: string;
    name: string;
    size: number;
  }>;
  /** All Files Access (MANAGE_EXTERNAL_STORAGE) — needed on Android 11+ to
   * write to the public Download folder and to read WhatsApp .Statuses. */
  hasAllFilesAccess(): Promise<{ granted: boolean }>;
  requestAllFilesAccess(): Promise<{ opened: boolean }>;
  getDownloadsDir(): Promise<{ path: string; public: boolean }>;
  /** Auto-detect the real .Statuses folder (no picker). path is null when
   * no WhatsApp statuses folder exists or is readable. */
  listStatusesDirect(options: { folder: string }): Promise<{
    statuses: NativeStatusEntry[];
    path: string | null;
  }>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (payload: DownloadProgressPayload) => void,
  ): Promise<PluginListenerHandle>;
}

export const Downloader = registerPlugin<DownloaderPlugin>('Downloader');

export const isNativeAndroid = (): boolean => Capacitor.getPlatform() === 'android';

/** Human-readable message for a plugin rejection (Capacitor wraps errors). */
export function pluginErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const m = (err as { message?: unknown }).message;
    if (typeof m === 'string' && m) return m;
  }
  return fallback;
}
