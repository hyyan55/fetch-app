import {
  AppSettings,
  DownloadedMediaItem,
  DownloadHistoryEntry,
} from '@/src/types/media';

export const DEFAULT_SETTINGS: AppSettings = {
  concurrentDownloads: 3,
  wifiOnly: false,
  autoResumeOnReconnect: true,
  downloadNotifications: true,
  embedCoverArt: true,
  organizeAudioByArtist: true,
  deleteTempFiles: true,
  theme: 'light',
  downloadFolder: '/storage/emulated/0/Download/FETCH',
  whatsappFolder: 'standard',
};

// FETCH ships with an EMPTY library: no seed downloads, no seed history,
// no seed WhatsApp statuses. Everything the user sees comes from real files
// on their device (scanDownloads) or from real downloads they start.
export const INITIAL_DOWNLOADS: DownloadedMediaItem[] = [];
export const INITIAL_HISTORY: DownloadHistoryEntry[] = [];
