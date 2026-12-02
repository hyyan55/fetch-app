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
  /** Total bitrate in kbps (yt-dlp `tbr`) — size fallback when filesize
   * is absent: size ≈ tbr × duration. */
  tbr: number;
  /** Audio bitrate in kbps (yt-dlp `abr`) — same fallback for audio. */
  abr: number;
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
  /** Real byte counts parsed from yt-dlp's own progress line (exact,
   * cumulative across merged video+audio parts). Absent on lines that
   * carry no size (e.g. "of Unknown"). */
  downloadedBytes?: number;
  totalBytes?: number;
  /** Real speed in bytes/sec from the progress line. */
  speedBytesPerSec?: number;
}

/** A TikTok photo post, read straight from the post page (yt-dlp cannot
 * handle photo posts at all). images are direct CDN jpg URLs, musicUrl is
 * a direct MP3 file. */
export interface NativePhotoPost {
  isPhotoPost: boolean;
  id: string;
  title: string;
  author: string;
  images: string[];
  musicUrl: string;
  musicTitle: string;
}

export interface DownloaderPlugin {
  engineVersion(): Promise<{ ready: boolean; version: string; initError?: string | null }>;
  updateEngine(options: { nightly?: boolean }): Promise<{ status: string }>;
  extractInfo(options: { url: string }): Promise<NativeVideoInfo>;
  extractPhotoPost(options: { url: string }): Promise<NativePhotoPost>;
  downloadFile(options: {
    url: string;
    taskId: string;
    fileName: string;
  }): Promise<NativeDownloadResult>;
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
  /** A link shared into FETCH from another app (share sheet). The plugin
   * clears the pending link after the read, so each share is delivered once. */
  getSharedText(): Promise<{ text: string | null }>;
  addListener(
    eventName: 'sharedText',
    listenerFunc: (payload: { text: string }) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    eventName: 'downloadProgress',
    listenerFunc: (payload: DownloadProgressPayload) => void,
  ): Promise<PluginListenerHandle>;
}

export const Downloader = registerPlugin<DownloaderPlugin>('Downloader');

export const isNativeAndroid = (): boolean => Capacitor.getPlatform() === 'android';

/** Pulls a link shared into FETCH from another app's share sheet, once.
 * Returns null on web or when nothing was shared. */
export async function getSharedText(): Promise<string | null> {
  if (!isNativeAndroid()) return null;
  try {
    const { text } = await Downloader.getSharedText();
    return text ?? null;
  } catch {
    return null;
  }
}

/** Human-readable message for a plugin rejection (Capacitor wraps errors).
 * A bare error code (e.g. "download_failed") is NEVER a reason: the user
 * sees the Arabic text for the code instead. Known yt-dlp error fragments
 * are translated too, so the toast carries the real reason in Arabic. */
const PLUGIN_CODE_MESSAGES: Record<string, string> = {
  storage_permission:
    'التنزيل يحتاج صلاحية الوصول لكل الملفات — امنحها من إعدادات التطبيق ثم أعد المحاولة',
  engine_not_ready: 'محرك التنزيل ما زال يتهيأ — انتظر لحظات وحاول مجدداً',
  engine_busy: 'انتظر انتهاء التنزيلات الحالية قبل تحديث المحرك',
  download_failed: 'فشل التنزيل — تحقق من الرابط والاتصال وحاول مجدداً',
  extract_failed: 'تعذّر تحليل الرابط — تحقق من الرابط والاتصال وحاول مجدداً',
  missing_url: 'الرابط غير صحيح',
  invalid_url: 'الرابط غير صالح — الصق رابطاً يبدأ بـ http',
  cancelled: 'تم إلغاء التنزيل',
  tiktok_photo_unsupported:
    'منشور صور من تيك توك — غير مدعوم حالياً، المحرك يدعم روابط الفيديو فقط',
  photo_fetch_failed:
    'تعذّر تحميل صفحة منشور الصور — تحقق من الاتصال وحاول مجدداً',
  photo_no_images: 'لم أجد صوراً في هذا المنشور — قد يكون خاصاً أو محمياً',
  save_failed: 'تعذّر حفظ الحالة',
  list_failed: 'تعذّر قراءة الملفات',
};

const YTDLP_ERROR_TRANSLATIONS: Array<[string, string]> = [
  [
    'Unable to extract webpage video data',
    'تيك توك منع تحليل الرابط بمحرك التنزيل الحالي — حدّث المحرك من الإعدادات وحاول مجدداً',
  ],
  [
    'no impersonate target is available',
    'محرك التنزيل يحتاج تحديثاً ليعمل مع تيك توك — حدّثه من الإعدادات وحاول مجدداً',
  ],
  [
    'older than 90 days',
    'محرك التنزيل قديم — حدّثه من الإعدادات وحاول مجدداً',
  ],
  [
    "Sign in to confirm you're not a bot",
    'يوتيوب طلب تأكيد أنك لست روبوتاً — جرّب رابطاً آخر أو أعد المحاولة لاحقاً',
  ],
  ['Unsupported URL', 'هذا الرابط غير مدعوم من المحرك حالياً — جرّب رابط فيديو'],
  ['Video unavailable', 'الفيديو غير متاح'],
  ['Private video', 'الفيديو خاص ولا يمكن تنزيله'],
  ['This video is no longer available', 'الفيديو لم يعد متاحاً'],
  ['Unsupported URL', 'الرابط غير مدعوم'],
  ['Unable to download', 'تعذّر تنزيل هذا الرابط'],
  ['Network is unreachable', 'لا يوجد اتصال بالشبكة — تحقق من الاتصال وحاول مجدداً'],
  ['Name or service not known', 'لا يوجد اتصال بالشبكة — تحقق من الاتصال وحاول مجدداً'],
];

export function pluginErrorMessage(err: unknown, fallback: string): string {
  const code = (err as { code?: unknown } | null)?.code;
  const raw = (err as { message?: unknown } | null)?.message;
  const message = typeof raw === 'string' ? raw.trim() : '';
  const isBareCode = message !== '' && /^[a-z][a-z0-9_]*$/.test(message);
  // Capacitor's reject(msg, code) delivers (message, code); a single-arg
  // reject carries the code as the message with no code field — recognise
  // a known code in either slot.
  const knownCode =
    (typeof code === 'string' && PLUGIN_CODE_MESSAGES[code] ? code : null) ||
    (isBareCode && PLUGIN_CODE_MESSAGES[message] ? message : null);
  if (knownCode) {
    if (message && !isBareCode && message !== knownCode) return translateYtdlpError(message);
    return PLUGIN_CODE_MESSAGES[knownCode];
  }
  if (message && !isBareCode) return translateYtdlpError(message);
  return fallback;
}

function translateYtdlpError(message: string): string {
  for (const [fragment, arabic] of YTDLP_ERROR_TRANSLATIONS) {
    if (message.includes(fragment)) return arabic;
  }
  return message;
}

/** Raw technical detail of a failure (code + message), for the error-details
 * view in History. Never shown in toasts — toasts stay human-readable.
 * Returns a plain statement when the error arrived completely empty, which
 * is itself a diagnosis (the bridge delivered no code and no message). */
export function describeError(err: unknown): string {
  const code = (err as { code?: unknown } | null)?.code;
  const raw = (err as { message?: unknown } | null)?.message;
  const name = (err as { name?: unknown } | null)?.name;
  const message = typeof raw === 'string' ? raw.trim() : '';
  const parts: string[] = [];
  if (typeof code === 'string' && code) parts.push(`code: ${code}`);
  if (typeof name === 'string' && name && name !== 'Error') parts.push(`name: ${name}`);
  if (message) parts.push(`message: ${message}`);
  if (parts.length > 0) return parts.join('\n');
  return 'خطأ فارغ بدون تفاصيل (no code, no message)';
}
