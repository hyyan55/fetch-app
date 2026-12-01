export type PlatformName =
  | 'YouTube'
  | 'TikTok'
  | 'Instagram'
  | 'Facebook'
  | 'Smule'
  | 'X'
  | 'Pinterest'
  | 'Reddit'
  | 'Snapchat'
  | 'رابط مباشر'
  | 'واتس آب';

export type MediaType = 'video' | 'audio' | 'image';

export interface MediaFormatOption {
  id: string;
  mediaType: 'video' | 'audio' | 'image';
  label: string; // e.g., "1080p Full HD", "MP3 320 kbps"
  shortFormat: string; // e.g., "MP4 (1080p)", "MP3 (320 kbps)"
  extension: 'mp4' | 'mp3' | 'jpg';
  quality: string; // e.g., "1080p", "320 kbps"
  estimatedSizeMb: number;
  /** Real pixel size, e.g. "1080×1920" — shown next to the size, or alone
   * when the size is unknown. */
  resolution?: string;
  /** Direct file URL (no yt-dlp): TikTok photo-post images and their music
   * are plain CDN files, downloaded with a straight HTTP GET. */
  directUrl?: string;
  /** File name to save a direct download as, e.g. "7713…_2.jpg". */
  directFileName?: string;
}

export interface AnalysedMediaItem {
  id: string;
  /** yt-dlp video id (used to locate the downloaded file on disk). */
  videoId?: string;
  title: string;
  author: string;
  album?: string;
  platform: PlatformName;
  sourceUrl: string;
  durationSeconds: number;
  durationLabel: string;
  thumbnail: string;
  isPlaylistItem?: boolean;
  formats: MediaFormatOption[];
}

export interface AnalysisResult {
  isPlaylist: boolean;
  playlistTitle?: string;
  /** A TikTok photo post is presented as a multi-item result (one item per
   * photo + one for the music), so the sheet's select-all UI applies — but
   * its labels differ from a video playlist's. */
  isPhotoPost?: boolean;
  platform: PlatformName;
  items: AnalysedMediaItem[];
}

export type ActiveDownloadStatus =
  | 'downloading'
  | 'paused'
  | 'queued'
  | 'waiting_wifi';

export interface ActiveDownloadItem {
  id: string;
  title: string;
  author: string;
  album?: string;
  platform: PlatformName;
  sourceUrl: string;
  thumbnail: string;
  durationSeconds: number;
  durationLabel: string;
  format: MediaFormatOption;
  progress: number; // 0..100
  speedMbps: number;
  downloadedMb: number;
  totalMb: number;
  status: ActiveDownloadStatus;
  threads: number;
  playlistId?: string;
  playlistTitle?: string;
  createdAt: number;
}

export interface DownloadedMediaItem {
  id: string;
  title: string;
  author: string;
  album: string;
  platform: PlatformName;
  sourceUrl: string;
  mediaType: MediaType;
  extension: 'mp4' | 'mp3' | 'jpg';
  qualityLabel: string; // e.g., "1080p" or "128 kbps"
  formatSummary: string; // e.g., "صوت MP3 (128 kbps)" or "فيديو MP4 (1080p)"
  sizeMb: number;
  durationSeconds: number;
  durationLabel: string;
  thumbnail: string;
  createdAt: number;
  isFavourite: boolean;
  folderPath: string;
  coverArtEmbedded: boolean;
  accentSeed?: number;
  /** Absolute on-device path of the downloaded file (real playback/deletion). */
  filePath?: string;
  /** Absolute on-device path of the saved cover thumbnail, if any. */
  thumbPath?: string;
}

export type HistoryStatus = 'completed' | 'failed' | 'cancelled';

export interface DownloadHistoryEntry {
  id: string;
  title: string;
  platform: PlatformName;
  sourceUrl: string;
  formatSummary: string;
  sizeMb: number;
  status: HistoryStatus;
  dateLabel: string;
  timestamp: number;
  thumbnail: string;
  format?: MediaFormatOption;
  author?: string;
  durationSeconds?: number;
  durationLabel?: string;
  /** Raw technical error (code + message) captured when a download fails —
   * the human toast never shows this; the details view does. */
  errorDetail?: string;
}

export interface WhatsAppStatusItem {
  id: string;
  title: string;
  senderName: string;
  type: 'image' | 'video';
  thumbnail: string;
  sizeMb: number;
  durationLabel?: string;
  durationSeconds?: number;
  timeAgo: string;
  folder: 'standard' | 'business';
  saved: boolean;
  /** SAF content:// URI of the real status file on the device. */
  uri?: string;
}

export type ThemePreference = 'system' | 'light' | 'dark';

export interface AppSettings {
  concurrentDownloads: number; // 1..5
  wifiOnly: boolean;
  autoResumeOnReconnect: boolean;
  downloadNotifications: boolean;
  embedCoverArt: boolean;
  organizeAudioByArtist: boolean;
  deleteTempFiles: boolean;
  theme: ThemePreference;
  downloadFolder: string;
  whatsappFolder: 'standard' | 'business';
}

export interface DownloadProgressEvent {
  progress: number;
  speedMbps: number;
  downloadedMb: number;
  totalMb: number;
}

export interface DownloadRequest {
  id: string;
  item: AnalysedMediaItem;
  format: MediaFormatOption;
  threads: number;
}
