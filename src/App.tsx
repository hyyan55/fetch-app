import React, { useState, useEffect, useRef, useCallback } from 'react';
import { extractor } from '@/src/engine';
import {
  ActiveDownloadItem,
  AnalysedMediaItem,
  AnalysisResult,
  AppSettings,
  DownloadHistoryEntry,
  DownloadedMediaItem,
  MediaFormatOption,
  WhatsAppStatusItem,
} from '@/src/types/media';
import {
  DEFAULT_SETTINGS,
  INITIAL_DOWNLOADS,
  INITIAL_HISTORY,
} from '@/src/data/appData';
import { ScreenId, STRINGS } from '@/src/i18n/strings';
import { formatArabicDate, formatTimeAgo } from '@/src/utils/format';
import { toDisplaySrc } from '@/src/utils/mediaSrc';
import {
  Downloader,
  getSharedText,
  isNativeAndroid,
  pluginErrorMessage,
  describeError,
  type NativeFileEntry,
} from '@/src/native/downloader';
import type { PluginListenerHandle } from '@capacitor/core';
import { Network } from '@capacitor/network';
import { Clipboard } from '@capacitor/clipboard';
import { Share } from '@capacitor/share';

import { Header } from '@/src/components/Header';
import { SideDrawer } from '@/src/components/SideDrawer';
import { AnalysisSheet } from '@/src/components/AnalysisSheet';
import { MiniPlayerBar } from '@/src/components/MiniPlayerBar';
import { ConfirmModal, RenameModal } from '@/src/components/ActionModals';

import { HomeScreen } from '@/src/screens/HomeScreen';
import { AllDownloadsScreen } from '@/src/screens/AllDownloadsScreen';
import { ActiveDownloadsScreen } from '@/src/screens/ActiveDownloadsScreen';
import {
  AudioScreen,
  FavouritesScreen,
  VideosScreen,
} from '@/src/screens/MediaLibraryScreens';
import {
  FileManagerScreen,
  HistoryScreen,
} from '@/src/screens/HistoryAndFilesScreens';
import {
  AboutScreen,
  SettingsScreen,
} from '@/src/screens/SettingsAndAboutScreens';
import { WhatsAppStatusesScreen } from '@/src/screens/WhatsAppStatusesScreen';
import {
  MediaPlayerScreen,
  RepeatMode,
} from '@/src/screens/MediaPlayerScreen';

const STORAGE_KEYS = {
  downloads: 'fetch_downloads_v1',
  history: 'fetch_history_v1',
  settings: 'fetch_settings_v1',
};

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * Rebuilds the library from the REAL files in Download/FETCH: the files on
 * disk are the source of truth. Stored metadata (favourites, display titles)
 * is merged back by file path; entries whose file is gone are dropped.
 */
function mergeScannedFiles(
  prev: DownloadedMediaItem[],
  files: NativeFileEntry[],
  downloadFolder: string,
): DownloadedMediaItem[] {
  const prevByPath = new Map(prev.map((d) => [d.filePath, d]));
  return files.map((f) => {
    const ext = f.ext.toLowerCase();
    const mediaType: DownloadedMediaItem['mediaType'] =
      ext === 'mp3' || ext === 'm4a' ? 'audio' : ext === 'jpg' ? 'image' : 'video';
    const prevItem = prevByPath.get(f.path);
    const baseName = f.name.replace(/\.[^.]+$/, '');
    return {
      id: prevItem?.id ?? `file-${f.path}`,
      title: prevItem?.title ?? baseName,
      author: prevItem?.author ?? '',
      album: prevItem?.album ?? '',
      platform: prevItem?.platform ?? 'رابط مباشر',
      sourceUrl: prevItem?.sourceUrl ?? '',
      mediaType,
      extension: (mediaType === 'audio' ? 'mp3' : mediaType === 'image' ? 'jpg' : 'mp4') as DownloadedMediaItem['extension'],
      qualityLabel: prevItem?.qualityLabel ?? '',
      formatSummary:
        prevItem?.formatSummary ??
        (mediaType === 'audio' ? 'صوت MP3' : mediaType === 'image' ? 'صورة JPG' : 'فيديو MP4'),
      sizeMb: Number((f.size / 1048576).toFixed(1)),
      durationSeconds: prevItem?.durationSeconds ?? 0,
      durationLabel: prevItem?.durationLabel ?? '',
      thumbnail: f.thumbPath || prevItem?.thumbnail || '',
      createdAt: f.modified,
      isFavourite: prevItem?.isFavourite ?? false,
      folderPath: f.path.includes('/')
        ? f.path.slice(0, f.path.lastIndexOf('/'))
        : downloadFolder,
      coverArtEmbedded: prevItem?.coverArtEmbedded ?? false,
      accentSeed: prevItem?.accentSeed ?? 2,
      filePath: f.path,
      thumbPath: f.thumbPath || undefined,
    };
  });
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('home');
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Persisted domain states
  const [downloads, setDownloads] = useState<DownloadedMediaItem[]>(() =>
    loadStored(STORAGE_KEYS.downloads, INITIAL_DOWNLOADS)
  );
  const [history, setHistory] = useState<DownloadHistoryEntry[]>(() =>
    loadStored(STORAGE_KEYS.history, INITIAL_HISTORY)
  );
  const [settings, setSettings] = useState<AppSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...loadStored<Partial<AppSettings>>(STORAGE_KEYS.settings, {}),
  }));
  const [whatsappStatuses, setWhatsappStatuses] = useState<WhatsAppStatusItem[]>([]);
  const [statusesHasFolder, setStatusesHasFolder] = useState(false);

  // All Files Access (Android 11+): null = not checked yet.
  const [allFilesAccess, setAllFilesAccess] = useState<boolean | null>(null);
  // Permission gate dismissed for this session only ("لاحقاً").
  const [permissionGateDismissed, setPermissionGateDismissed] = useState(false);

  // Engine status (real yt-dlp version from the native plugin)
  const [engineVersion, setEngineVersion] = useState('');
  const [engineUpdating, setEngineUpdating] = useState(false);

  // Active download queue & AbortControllers
  const [activeDownloads, setActiveDownloads] = useState<ActiveDownloadItem[]>([]);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  const runningIdsRef = useRef<Set<string>>(new Set());
  const [isWifiConnected, setIsWifiConnected] = useState(true);

  // Link analysis states
  const [urlInput, setUrlInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisErrorDetail, setAnalysisErrorDetail] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  // Modals & Toasts
  const [renameTarget, setRenameTarget] = useState<DownloadedMediaItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DownloadedMediaItem | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Media Player states (persists across screen navigation)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [currentTrack, setCurrentTrack] = useState<DownloadedMediaItem | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);
  const [isMuted, setIsMuted] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3200);
  }, []);

  // All Files Access check (native only). Re-run after the user returns
  // from the Settings screen (focus listener) and on screen changes.
  const checkStorageAccess = useCallback(async () => {
    if (!isNativeAndroid()) return;
    try {
      const { granted } = await Downloader.hasAllFilesAccess();
      setAllFilesAccess(granted);
    } catch {
      // Keep the previous value; the grant card stays visible on retry.
    }
  }, []);

  // Clipboard text: native plugin first (navigator.clipboard is unreliable
  // inside a WebView); web fallback for the browser preview.
  const readClipboardText = useCallback(async (): Promise<string> => {
    if (isNativeAndroid()) {
      try {
        const { value } = await Clipboard.read();
        if (value) return value;
      } catch {
        // Fall through to the web API.
      }
    }
    return navigator.clipboard.readText();
  }, []);

  // Auto-paste a copied link into the empty URL field (on launch, when the
  // app regains focus, and when returning to Home). Never overwrites what
  // he's typing, and never re-pastes the same link after he clears the
  // field on purpose.
  const lastAutoPastedRef = useRef<string | null>(null);
  const autoPasteFromClipboard = useCallback(async () => {
    if (!isNativeAndroid() || screen !== 'home') return;
    if (urlInput.trim()) return;
    try {
      const text = (await readClipboardText()).trim();
      if (!text || !/^https?:\/\//i.test(text)) return;
      if (text === lastAutoPastedRef.current) return;
      lastAutoPastedRef.current = text;
      setUrlInput(text);
      setAnalysisError(null);
    } catch {
      // Clipboard unreadable; the paste button remains.
    }
  }, [readClipboardText, screen, urlInput]);

  // Persist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.downloads, JSON.stringify(downloads));
    } catch {
      // ignore storage quota errors
    }
  }, [downloads]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  // Real network status (Capacitor Network plugin) — drives wifiOnly.
  useEffect(() => {
    let cancelled = false;
    Network.getStatus()
      .then((s) => {
        if (!cancelled) setIsWifiConnected(s.connectionType === 'wifi');
      })
      .catch(() => {});
    let handle: { remove: () => Promise<void> } | null = null;
    Network.addListener('networkStatusChange', (s) => {
      setIsWifiConnected(s.connectionType === 'wifi');
    })
      .then((h) => {
        handle = h;
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      void handle?.remove().catch(() => {});
    };
  }, []);

  // Engine version + library scan from real files on disk (Android only).
  useEffect(() => {
    if (!isNativeAndroid()) return;
    Downloader.engineVersion()
      .then((v) => setEngineVersion(v.version || ''))
      .catch(() => {});
    let cancelled = false;
    Downloader.scanDownloads()
      .then(({ files }) => {
        if (cancelled) return;
        setDownloads((prev) => mergeScannedFiles(prev, files, DEFAULT_SETTINGS.downloadFolder));
      })
      .catch(() => {});
    // Real downloads folder path (public Download/FETCH) + permission state.
    Downloader.getDownloadsDir()
      .then(({ path }) => {
        setSettings((prev) =>
          prev.downloadFolder === path ? prev : { ...prev, downloadFolder: path }
        );
      })
      .catch(() => {});
    void checkStorageAccess();
    return () => {
      cancelled = true;
    };
  }, []);

  // WhatsApp statuses: read the REAL .Statuses folder. First try the
  // native auto-detection (no picker — needs All Files Access); fall back
  // to the SAF folder the user picked before. Thumbnails are cached per
  // file so the grid shows real previews.
  const loadStatuses = useCallback(async (folder: 'standard' | 'business') => {
    if (!isNativeAndroid()) {
      setStatusesHasFolder(false);
      setWhatsappStatuses([]);
      return;
    }
    try {
      const direct = await Downloader.listStatusesDirect({ folder });
      if (direct.path) {
        setStatusesHasFolder(true);
        setWhatsappStatuses(
          direct.statuses.map((s) => ({
            id: `wa-${s.uri}`,
            title: s.name,
            senderName: folder === 'business' ? 'واتس آب للأعمال' : 'واتس آب',
            type: s.type,
            thumbnail: toDisplaySrc(s.uri),
            sizeMb: Number((s.size / 1048576).toFixed(1)),
            durationLabel: s.type === 'video' ? '' : 'صورة',
            durationSeconds: 0,
            timeAgo: formatTimeAgo(s.lastModified),
            folder,
            saved: false,
            uri: s.uri,
          }))
        );
        return;
      }
    } catch {
      // Auto-detection failed (no WhatsApp folder / no permission);
      // fall through to the SAF folder flow below.
    }
    try {
      const { uri } = await Downloader.getStatusesFolder({ folder });
      setStatusesHasFolder(Boolean(uri));
      if (!uri) {
        setWhatsappStatuses([]);
        return;
      }
      const { statuses } = await Downloader.listStatuses({ folder });
      const mapped: WhatsAppStatusItem[] = [];
      for (const s of statuses) {
        let thumb = '';
        try {
          const cached = await Downloader.cacheStatusFile({ uri: s.uri });
          thumb = cached.path;
        } catch {
          // No preview for this file; the grid falls back to an icon.
        }
        mapped.push({
          id: `wa-${s.uri}`,
          title: s.name,
          senderName: folder === 'business' ? 'واتس آب للأعمال' : 'واتس آب',
          type: s.type,
          thumbnail: thumb,
          sizeMb: Number((s.size / 1048576).toFixed(1)),
          durationLabel: s.type === 'video' ? '' : 'صورة',
          durationSeconds: 0,
          timeAgo: formatTimeAgo(s.lastModified),
          folder,
          saved: false,
          uri: s.uri,
        });
      }
      setWhatsappStatuses(mapped);
    } catch {
      setWhatsappStatuses([]);
    }
  }, []);

  useEffect(() => {
    void loadStatuses(settings.whatsappFolder);
  }, [settings.whatsappFolder, loadStatuses]);

  // Re-check All Files Access when the app regains focus (the user returns
  // from the Settings toggle) and reload statuses if that screen is open.
  // Also auto-pastes a freshly copied link into the empty URL field.
  useEffect(() => {
    if (!isNativeAndroid()) return;
    void autoPasteFromClipboard();
    const onFocus = () => {
      void checkStorageAccess();
      void autoPasteFromClipboard();
      if (screen === 'whatsapp_statuses') void loadStatuses(settings.whatsappFolder);
    };
    // A Capacitor WebView does NOT reliably fire window 'focus' when the
    // app returns from the background — the window stays "focused" the
    // whole time, so a link copied in another app never auto-pasted.
    // visibilitychange DOES fire on return to the foreground.
    const onVisibility = () => {
      if (!document.hidden) onFocus();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [checkStorageAccess, loadStatuses, screen, settings.whatsappFolder, autoPasteFromClipboard]);

  const handleChooseStatusesFolder = useCallback(async () => {
    if (!isNativeAndroid()) return;
    try {
      await Downloader.pickStatusesFolder({ folder: settings.whatsappFolder });
      setStatusesHasFolder(true);
      await loadStatuses(settings.whatsappFolder);
      showToast(STRINGS.whatsapp.folderChosen);
    } catch {
      // User cancelled the picker; nothing to do.
    }
  }, [settings.whatsappFolder, loadStatuses, showToast]);

  const handleRequestAllFilesAccess = useCallback(async () => {
    if (!isNativeAndroid()) return;
    try {
      await Downloader.requestAllFilesAccess();
    } catch {
      // Settings screen could not be opened; the grant card stays.
    }
    // The user grants in Settings and comes back; the focus listener
    // re-checks. Check once now too in case access was already on.
    await checkStorageAccess();
  }, [checkStorageAccess]);

  const handleUpdateEngine = useCallback(async () => {
    if (engineUpdating || !isNativeAndroid()) return;
    setEngineUpdating(true);
    try {
      await Downloader.updateEngine({});
      const v = await Downloader.engineVersion();
      setEngineVersion(v.version || '');
      showToast(STRINGS.settings.engineUpdated);
    } catch {
      showToast(STRINGS.settings.engineUpdateFailed);
    } finally {
      setEngineUpdating(false);
    }
  }, [engineUpdating, showToast]);

  // Apply Light / Dark / System theme to <html>
  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const shouldBeDark =
        settings.theme === 'dark' ||
        (settings.theme === 'system' && mediaQuery.matches);
      document.documentElement.classList.toggle('dark', shouldBeDark);
    };
    applyTheme();
    mediaQuery.addEventListener('change', applyTheme);
    return () => mediaQuery.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  // Sync audio playbackRate and mute
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
      audioRef.current.muted = isMuted;
    }
  }, [playbackRate, isMuted]);

  // Wi-Fi only enforcement & Auto-resume on reconnect
  useEffect(() => {
    if (settings.wifiOnly && !isWifiConnected) {
      // Abort running jobs and mark waiting_wifi
      setActiveDownloads((prev) =>
        prev.map((item) => {
          if (item.status === 'downloading' || item.status === 'queued') {
            abortMapRef.current.get(item.id)?.abort();
            abortMapRef.current.delete(item.id);
            runningIdsRef.current.delete(item.id);
            return { ...item, status: 'waiting_wifi', speedMbps: 0 };
          }
          return item;
        })
      );
    } else if (isWifiConnected && settings.autoResumeOnReconnect) {
      setActiveDownloads((prev) =>
        prev.map((item) =>
          item.status === 'waiting_wifi' ? { ...item, status: 'queued' } : item
        )
      );
    }
  }, [settings.wifiOnly, settings.autoResumeOnReconnect, isWifiConnected]);

  // Start queued downloads respecting concurrentDownloads limit
  useEffect(() => {
    if (settings.wifiOnly && !isWifiConnected) return;

    const currentlyDownloading = activeDownloads.filter(
      (d) => d.status === 'downloading'
    ).length;
    const availableSlots = Math.max(
      0,
      settings.concurrentDownloads - currentlyDownloading
    );
    if (availableSlots === 0) return;

    const queuedItems = activeDownloads.filter(
      (d) => d.status === 'queued' && !runningIdsRef.current.has(d.id)
    );
    if (queuedItems.length === 0) return;

    const toStart = queuedItems.slice(0, availableSlots);

    toStart.forEach((task) => {
      runningIdsRef.current.add(task.id);
      const controller = new AbortController();
      abortMapRef.current.set(task.id, controller);

      setActiveDownloads((prev) =>
        prev.map((item) =>
          item.id === task.id ? { ...item, status: 'downloading' } : item
        )
      );

      const analysedItem: AnalysedMediaItem = {
        id: task.id,
        title: task.title,
        author: task.author,
        album: task.album,
        platform: task.platform,
        sourceUrl: task.sourceUrl,
        durationSeconds: task.durationSeconds,
        durationLabel: task.durationLabel,
        thumbnail: task.thumbnail,
        formats: [task.format],
      };

      extractor
        .download(
          {
            id: task.id,
            item: analysedItem,
            format: task.format,
            threads: task.threads,
          },
          (evt) => {
            setActiveDownloads((prev) =>
              prev.map((item) =>
                item.id === task.id
                  ? {
                      ...item,
                      progress: evt.progress,
                      speedMbps: evt.speedMbps,
                      downloadedMb: evt.downloadedMb,
                    }
                  : item
              )
            );
          },
          controller.signal
        )
        .then((completed) => {
          runningIdsRef.current.delete(task.id);
          abortMapRef.current.delete(task.id);

          const fullItem: DownloadedMediaItem = {
            ...completed,
            folderPath: completed.filePath?.includes('/')
              ? completed.filePath.slice(0, completed.filePath.lastIndexOf('/'))
              : settings.downloadFolder,
            coverArtEmbedded: settings.embedCoverArt,
          };

          setDownloads((prev) => [fullItem, ...prev]);
          setActiveDownloads((prev) => prev.filter((item) => item.id !== task.id));
          setHistory((prev) => [
            {
              id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              title: fullItem.title,
              platform: fullItem.platform,
              sourceUrl: fullItem.sourceUrl,
              formatSummary: fullItem.formatSummary,
              sizeMb: fullItem.sizeMb,
              status: 'completed',
              dateLabel: formatArabicDate(Date.now()),
              timestamp: Date.now(),
              thumbnail: fullItem.thumbnail,
            },
            ...prev,
          ]);

          if (settings.downloadNotifications) {
            showToast(`${STRINGS.toasts.downloadCompleted} ${fullItem.title}`);
          }
        })
        .catch((err) => {
          runningIdsRef.current.delete(task.id);
          abortMapRef.current.delete(task.id);
          if (err?.message === 'ABORTED') {
            return;
          }
          setActiveDownloads((prev) => prev.filter((item) => item.id !== task.id));
          // Never fail silently: show the REAL reason and keep a failed
          // record in history, so a failed download is visible instead of
          // an empty screen under a "started" toast.
          showToast(pluginErrorMessage(err, 'فشل التنزيل — حاول مجدداً'));
          setHistory((prev) => [
            {
              id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
              title: task.title,
              platform: task.platform,
              sourceUrl: task.sourceUrl,
              formatSummary: task.format.shortFormat,
              sizeMb: 0,
              status: 'failed',
              dateLabel: formatArabicDate(Date.now()),
              timestamp: Date.now(),
              thumbnail: task.thumbnail,
              errorDetail:
                (err as { errorDetail?: string } | null)?.errorDetail ??
                describeError(err),
            },
            ...prev,
          ]);
        });
    });
  }, [
    activeDownloads,
    settings.concurrentDownloads,
    settings.wifiOnly,
    settings.downloadFolder,
    settings.embedCoverArt,
    settings.downloadNotifications,
    isWifiConnected,
    showToast,
  ]);

  // Link Actions
  const handlePaste = async () => {
    try {
      const text = await readClipboardText();
      if (text && text.trim()) {
        setUrlInput(text.trim());
        setAnalysisError(null);
        showToast(STRINGS.toasts.pasted);
      } else {
        showToast(STRINGS.toasts.clipboardEmpty);
      }
    } catch {
      showToast(STRINGS.toasts.clipboardEmpty);
    }
  };

  const handleAnalyze = async (overrideUrl?: string) => {
    const targetUrl = (overrideUrl ?? urlInput).trim();
    setAnalysisError(null);
    setAnalysisErrorDetail(null);
    if (!targetUrl) {
      setAnalysisError(STRINGS.analysis.invalidUrl);
      return;
    }

    setIsAnalyzing(true);
    try {
      const result = await extractor.analyse(targetUrl);
      setAnalysisResult(result);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : STRINGS.analysis.analysisError;
      setAnalysisError(message);
      setAnalysisErrorDetail(
        (err as { errorDetail?: string } | null)?.errorDetail ?? null
      );
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Links shared into FETCH from other apps (share sheet, like Snaptube).
  // The plugin captures the ACTION_SEND text; a shared link is analysed
  // immediately — that is the point of sharing into FETCH. The dedupe ref
  // stops the same share being analysed twice (live event + foreground
  // re-check can both fire for one share).
  const handleAnalyzeRef = useRef(handleAnalyze);
  handleAnalyzeRef.current = handleAnalyze;
  const lastSharedUrlRef = useRef<string | null>(null);
  const handleSharedUrl = useCallback(async (text: string) => {
    const url =
      /https?:\/\/\S+/i.exec(text)?.[0]?.replace(/[.,)\]"']+$/, '') ?? '';
    if (!url || url === lastSharedUrlRef.current) return;
    lastSharedUrlRef.current = url;
    setScreen('home');
    setUrlInput(url);
    setAnalysisError(null);
    await handleAnalyzeRef.current(url);
  }, []);

  const checkSharedLink = useCallback(async () => {
    const text = await getSharedText();
    if (text) await handleSharedUrl(text);
  }, [handleSharedUrl]);

  useEffect(() => {
    if (!isNativeAndroid()) return;
    void checkSharedLink();
    let listener: PluginListenerHandle | undefined;
    void Downloader.addListener('sharedText', (payload) => {
      void handleSharedUrl(payload.text);
    }).then((h) => {
      listener = h;
    });
    const onVisibility = () => {
      if (!document.hidden) void checkSharedLink();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      void listener?.remove();
    };
  }, [checkSharedLink, handleSharedUrl]);

  const handleConfirmDownload = (
    selectedItemIds: string[],
    chosenFormat: MediaFormatOption
  ) => {
    if (!analysisResult) return;

    const chosenItems = analysisResult.items.filter((i) =>
      selectedItemIds.includes(i.id)
    );
    if (chosenItems.length === 0) return;

    const playlistId = analysisResult.isPlaylist ? `pl-${Date.now()}` : undefined;
    const blockedByWifi = settings.wifiOnly && !isWifiConnected;

    const newTasks: ActiveDownloadItem[] = chosenItems.map((item, idx) => {
      // Match same quality id on playlist items if available; a mixed
      // result (TikTok photo post: photos + music) has different formats
      // per item, so fall back to the same media type, then the item's
      // own first format — never another item's format (its directUrl
      // would download the wrong file).
      const matchedFormat =
        item.formats.find((f) => f.id === chosenFormat.id) ||
        item.formats.find((f) => f.mediaType === chosenFormat.mediaType) ||
        item.formats[0] ||
        chosenFormat;
      return {
        id: `task-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        title: item.title,
        author: item.author,
        album: item.album,
        platform: item.platform,
        sourceUrl: item.sourceUrl,
        thumbnail: item.thumbnail,
        durationSeconds: item.durationSeconds,
        durationLabel: item.durationLabel,
        format: matchedFormat,
        progress: 0,
        speedMbps: 0,
        downloadedMb: 0,
        totalMb: matchedFormat.estimatedSizeMb,
        status: blockedByWifi ? 'waiting_wifi' : 'queued',
        threads: 4,
        playlistId,
        playlistTitle: analysisResult.playlistTitle,
        createdAt: Date.now(),
      };
    });

    setActiveDownloads((prev) => [...newTasks, ...prev]);
    setAnalysisResult(null);
    setUrlInput('');
    showToast(
      chosenItems.length > 1
        ? STRINGS.toasts.playlistStarted
        : STRINGS.toasts.downloadStarted
    );
    setScreen('active_downloads');
  };

  // Active Downloads Controls
  const pauseActiveItem = (id: string) => {
    abortMapRef.current.get(id)?.abort();
    abortMapRef.current.delete(id);
    runningIdsRef.current.delete(id);
    setActiveDownloads((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, status: 'paused', speedMbps: 0 } : item
      )
    );
  };

  const resumeActiveItem = (id: string) => {
    const blockedByWifi = settings.wifiOnly && !isWifiConnected;
    setActiveDownloads((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: blockedByWifi ? 'waiting_wifi' : 'queued' }
          : item
      )
    );
  };

  const cancelActiveItem = (id: string) => {
    const target = activeDownloads.find((a) => a.id === id);
    abortMapRef.current.get(id)?.abort();
    abortMapRef.current.delete(id);
    runningIdsRef.current.delete(id);
    setActiveDownloads((prev) => prev.filter((item) => item.id !== id));

    if (target) {
      setHistory((prev) => [
        {
          id: `hist-${Date.now()}`,
          title: target.title,
          platform: target.platform,
          sourceUrl: target.sourceUrl,
          formatSummary: target.format.shortFormat,
          sizeMb: target.totalMb,
          status: 'cancelled',
          dateLabel: formatArabicDate(Date.now()),
          timestamp: Date.now(),
          thumbnail: target.thumbnail,
          format: target.format,
          author: target.author,
          durationSeconds: target.durationSeconds,
          durationLabel: target.durationLabel,
        },
        ...prev,
      ]);
    }
  };

  const pauseAllActive = () => {
    activeDownloads.forEach((item) => {
      abortMapRef.current.get(item.id)?.abort();
      abortMapRef.current.delete(item.id);
      runningIdsRef.current.delete(item.id);
    });
    setActiveDownloads((prev) =>
      prev.map((item) => ({ ...item, status: 'paused', speedMbps: 0 }))
    );
  };

  const resumeAllActive = () => {
    const blockedByWifi = settings.wifiOnly && !isWifiConnected;
    setActiveDownloads((prev) =>
      prev.map((item) => ({
        ...item,
        status: blockedByWifi ? 'waiting_wifi' : 'queued',
      }))
    );
  };

  // Media Library & Player Controls
  const getActiveMedia = useCallback(() => {
    if (currentTrack?.mediaType === 'video') return videoRef.current;
    return audioRef.current;
  }, [currentTrack?.mediaType]);

  const startPlayback = useCallback(
    (item: DownloadedMediaItem, navigateToPlayer = false) => {
      const src = toDisplaySrc(item.filePath);
      if (!src) {
        showToast(STRINGS.toasts.fileMissing);
        return;
      }

      if (currentTrack?.id === item.id) {
        const media = getActiveMedia();
        if (!media && item.mediaType === 'video') {
          setScreen('player');
          return;
        }
        if (media) {
          if (isPlaying) {
            media.pause();
            setIsPlaying(false);
          } else {
            media.play().catch(() => {});
            setIsPlaying(true);
          }
        }
        if (navigateToPlayer) setScreen('player');
        return;
      }

      // Switching tracks: stop the other element first.
      audioRef.current?.pause();
      videoRef.current?.pause();
      setCurrentTrack(item);
      setCurrentTime(0);
      setDuration(item.durationSeconds || 0);

      if (item.mediaType === 'image') {
        // Photos have no playback: show them large on the player screen.
        setIsPlaying(false);
        if (navigateToPlayer) setScreen('player');
        return;
      }
      setIsPlaying(true);

      if (item.mediaType === 'video') {
        // The player screen's real <video> element plays itself via the
        // isPlaying effect once it mounts with this track.
        setScreen('player');
        return;
      }

      const audio = audioRef.current;
      if (!audio) return;
      audio.src = src;
      audio.playbackRate = playbackRate;
      audio.muted = isMuted;
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));
      if (navigateToPlayer) setScreen('player');
    },
    [
      currentTrack?.id,
      currentTrack?.mediaType,
      isPlaying,
      playbackRate,
      isMuted,
      getActiveMedia,
      showToast,
    ],
  );

  const playableList = downloads.filter((d) => d.mediaType !== 'image');

  const playNextTrack = useCallback(() => {
    if (playableList.length === 0 || !currentTrack) return;
    if (shuffle && playableList.length > 1) {
      const candidates = playableList.filter((d) => d.id !== currentTrack.id);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) startPlayback(next, false);
      return;
    }
    const idx = playableList.findIndex((d) => d.id === currentTrack.id);
    const nextItem = playableList[(idx + 1) % playableList.length];
    if (nextItem) startPlayback(nextItem, false);
  }, [playableList, currentTrack, shuffle, startPlayback]);

  const playPrevTrack = useCallback(() => {
    if (playableList.length === 0 || !currentTrack) return;
    const idx = playableList.findIndex((d) => d.id === currentTrack.id);
    const prevIdx = (idx - 1 + playableList.length) % playableList.length;
    const prevItem = playableList[prevIdx];
    if (prevItem) startPlayback(prevItem, false);
  }, [playableList, currentTrack, startPlayback]);

  const handleTrackEnded = () => {
    const media = getActiveMedia();
    if (repeatMode === 'one' && media) {
      media.currentTime = 0;
      media.play().catch(() => {});
      return;
    }
    if (repeatMode === 'all' || shuffle) {
      playNextTrack();
      return;
    }
    setIsPlaying(false);
  };

  const toggleFavourite = (id: string) => {
    setDownloads((prev) =>
      prev.map((d) => (d.id === id ? { ...d, isFavourite: !d.isFavourite } : d))
    );
    if (currentTrack?.id === id) {
      setCurrentTrack((prev) =>
        prev ? { ...prev, isFavourite: !prev.isFavourite } : null
      );
    }
  };

  const handleShare = async (item: {
    title: string;
    sourceUrl?: string;
    /** Absolute on-device path of the real file to share (download or status). */
    filePath?: string;
    /** Several absolute paths — shared together (ACTION_SEND_MULTIPLE). */
    filePaths?: string[];
  }) => {
    // On native Android, share the REAL file, not just its name.
    // The old code only sent the filename as text through navigator.share,
    // so the share sheet showed a bare hash name like
    // "3204e2dc....jpg" and no file at all. @capacitor/share needs a
    // file:// URL; its FileProvider is declared by apply-plugin.py
    // (neither Capacitor core nor the plugin declares it).
    if (isNativeAndroid()) {
      const paths = (item.filePaths ?? (item.filePath ? [item.filePath] : [])).filter(
        (p) => p.startsWith('/'),
      );
      if (paths.length > 0) {
        try {
          const urls = paths.map((p) => `file://${p}`);
          if (urls.length === 1) {
            await Share.share({ url: urls[0], dialogTitle: 'مشاركة' });
          } else {
            await Share.share({ files: urls, dialogTitle: 'مشاركة' });
          }
          return;
        } catch (err) {
          // User dismissed the chooser: stay silent, don't fall through
          // to copying the filename as text. Any other failure falls
          // through to the text share below.
          if (err instanceof Error && /cancel/i.test(err.message)) return;
        }
      }
    }
    const shareText = `${item.title}${item.sourceUrl ? `\n${item.sourceUrl}` : ''}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: item.title, text: shareText });
        return;
      } catch {
        // user cancelled or unsupported in iframe
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
    } catch {
      // ignore
    }
    showToast(STRINGS.toasts.shared);
  };

  /** Share a WhatsApp status file. Auto-detected statuses are absolute
   * paths (shared directly); SAF-picked ones are content:// URIs, so the
   * file is first staged into the app cache, then shared. */
  const handleShareStatus = async (status: { title: string; uri?: string }) => {
    if (!status.uri) {
      await handleShare({ title: status.title });
      return;
    }
    if (status.uri.startsWith('/')) {
      await handleShare({ title: status.title, filePath: status.uri });
      return;
    }
    try {
      const staged = await Downloader.cacheStatusFile({ uri: status.uri });
      await handleShare({ title: status.title, filePath: staged.path });
    } catch {
      await handleShare({ title: status.title });
    }
  };

  const handleConvertToMp3 = async (videoItem: DownloadedMediaItem) => {
    if (!videoItem.filePath) {
      showToast(STRINGS.toasts.fileMissing);
      return;
    }
    if (!isNativeAndroid()) {
      showToast(STRINGS.toasts.fileMissing);
      return;
    }
    showToast(STRINGS.downloads.statusConverting);
    try {
      const res = await Downloader.convertToMp3({ path: videoItem.filePath });
      const converted: DownloadedMediaItem = {
        ...videoItem,
        id: `mp3-${Date.now()}`,
        title: `${videoItem.title} (MP3)`,
        mediaType: 'audio',
        extension: 'mp3',
        qualityLabel: 'MP3',
        formatSummary: 'صوت MP3',
        sizeMb: Number((res.size / 1048576).toFixed(1)),
        filePath: res.path,
        thumbPath: videoItem.thumbPath,
        createdAt: Date.now(),
        coverArtEmbedded: settings.embedCoverArt,
      };
      setDownloads((prev) => [converted, ...prev]);
      showToast(STRINGS.toasts.convertedMp3);
    } catch {
      showToast(STRINGS.toasts.convertFailed);
    }
  };

  const handleRenameSave = async (newName: string) => {
    if (!renameTarget) return;
    const target = renameTarget;
    const cleanName = newName.trim();
    if (!cleanName) {
      setRenameTarget(null);
      return;
    }
    if (!target.filePath || !isNativeAndroid()) {
      // No real file (legacy entry): rename the display title only.
      setDownloads((prev) =>
        prev.map((d) => (d.id === target.id ? { ...d, title: cleanName } : d)),
      );
      if (currentTrack?.id === target.id) {
        setCurrentTrack((prev) => (prev ? { ...prev, title: cleanName } : null));
      }
      setRenameTarget(null);
      showToast(STRINGS.toasts.renamed);
      return;
    }
    const ext = target.filePath.split('.').pop() || target.extension;
    try {
      const res = await Downloader.renameFile({
        path: target.filePath,
        newName: `${cleanName}.${ext}`,
      });
      setDownloads((prev) =>
        prev.map((d) =>
          d.id === target.id
            ? { ...d, title: cleanName, filePath: res.path, thumbPath: res.thumbPath || d.thumbPath }
            : d,
        ),
      );
      if (currentTrack?.id === target.id) {
        setCurrentTrack((prev) =>
          prev ? { ...prev, title: cleanName, filePath: res.path } : null,
        );
      }
      setRenameTarget(null);
      showToast(STRINGS.toasts.renamed);
    } catch {
      setRenameTarget(null);
      showToast(STRINGS.toasts.renameFailed);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    if (target.filePath && isNativeAndroid()) {
      try {
        await Downloader.deleteFile({ path: target.filePath });
      } catch {
        // The file may already be gone; still drop it from the library.
      }
    }
    setDownloads((prev) => prev.filter((d) => d.id !== target.id));
    if (currentTrack?.id === target.id) {
      audioRef.current?.pause();
      videoRef.current?.pause();
      setCurrentTrack(null);
      setIsPlaying(false);
    }
    setDeleteTarget(null);
    showToast(STRINGS.toasts.deleted);
  };

  const handleSaveWhatsAppStatus = async (status: WhatsAppStatusItem) => {
    if (status.saved) return;
    if (!status.uri || !isNativeAndroid()) return;
    try {
      const ext = status.type === 'video' ? 'mp4' : 'jpg';
      const res = await Downloader.saveStatus({ uri: status.uri, name: status.title || `status_${Date.now()}.${ext}` });
      setWhatsappStatuses((prev) =>
        prev.map((s) => (s.id === status.id ? { ...s, saved: true } : s)),
      );
      const savedItem: DownloadedMediaItem = {
        id: `wa-saved-${Date.now()}`,
        title: status.title,
        author: status.senderName,
        album: 'حالات واتس آب',
        platform: 'واتس آب',
        sourceUrl: 'whatsapp://statuses',
        mediaType: status.type,
        extension: ext,
        qualityLabel: 'الجودة الأصلية',
        formatSummary:
          status.type === 'video' ? 'فيديو MP4 (الأصلية)' : 'صورة JPG (الأصلية)',
        sizeMb: Number((res.size / 1048576).toFixed(1)),
        durationSeconds: status.durationSeconds || 0,
        durationLabel: status.durationLabel || 'صورة',
        thumbnail: status.thumbnail,
        createdAt: Date.now(),
        isFavourite: false,
        folderPath: settings.downloadFolder,
        coverArtEmbedded: false,
        accentSeed: 3,
        filePath: res.path,
      };
      setDownloads((prev) => [savedItem, ...prev]);
      showToast(STRINGS.toasts.statusSaved);
    } catch {
      showToast(STRINGS.toasts.fileMissing);
    }
  };

  const handleRetryHistory = (entry: DownloadHistoryEntry) => {
    // Re-analyse the original URL so the user picks a real, current format.
    setScreen('home');
    setUrlInput(entry.sourceUrl);
    showToast(STRINGS.toasts.retrying);
    void handleAnalyze(entry.sourceUrl);
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify(
      {
        app: 'FETCH',
        version: '1.0.0',
        exportedAt: new Date().toISOString(),
        settings,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fetch-settings-backup.json';
    a.click();
    URL.revokeObjectURL(url);
    showToast(STRINGS.toasts.backupExported);
  };

  const getScreenTitle = (id: ScreenId): string => {
    const map: Record<ScreenId, string> = {
      home: STRINGS.nav.home,
      all_downloads: STRINGS.nav.allDownloads,
      active_downloads: STRINGS.nav.activeDownloads,
      audio: STRINGS.nav.audio,
      videos: STRINGS.nav.videos,
      favourites: STRINGS.nav.favourites,
      history: STRINGS.nav.history,
      file_manager: STRINGS.nav.fileManager,
      settings: STRINGS.nav.settings,
      about: STRINGS.nav.about,
      whatsapp_statuses: STRINGS.nav.whatsappStatuses,
      player: STRINGS.nav.player,
    };
    return map[id];
  };

  const progressPercent =
    duration > 0 ? Math.round((currentTime / duration) * 100) : 0;

  return (
    <div className="min-h-screen bg-[#F2F7F9] dark:bg-[#071524] text-[#0B2239] dark:text-[#F2F7F9] flex flex-col">
      {/* Hidden Real HTML5 Audio Engine for continuous background playback */}
      <audio
        ref={audioRef}
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={handleTrackEnded}
      />

      {/* Persistent Screen Header */}
      <Header
        title={getScreenTitle(screen)}
        onOpenDrawer={() => setDrawerOpen(true)}
        onLogoClick={() => setScreen('home')}
        activeCount={activeDownloads.length}
      />

      {/* Side Drawer (11 items in exact order) */}
      <SideDrawer
        isOpen={drawerOpen}
        currentScreen={screen}
        activeDownloadsCount={activeDownloads.length}
        onClose={() => setDrawerOpen(false)}
        onNavigate={(nextScreen) => setScreen(nextScreen)}
      />

      {/* Main Content Container */}
      <main
        className={`flex-1 w-full max-w-5xl mx-auto px-4 py-5 ${
          currentTrack && screen !== 'player' ? 'pb-24' : 'pb-10'
        }`}
      >
        {/* Permission gate: asked on entry while All Files Access is missing,
            with the WHY up front. Dismissing ("لاحقاً") hides it for this
            session only; it asks again on the next launch until granted. */}
        {isNativeAndroid() && allFilesAccess === false && !permissionGateDismissed && (
          <div className="fixed inset-0 z-50 bg-[#0B2239]/85 backdrop-blur-sm flex items-center justify-center p-5">
            <div className="w-full max-w-sm bg-white dark:bg-[#0B2239] rounded-3xl border border-[#146C94]/20 dark:border-[#7FD1E8]/20 shadow-2xl p-6 text-center space-y-3">
              <h2 className="text-base font-extrabold text-[#0B2239] dark:text-white">
                {STRINGS.storage.gateTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[#0B2239]/70 dark:text-[#F2F7F9]/70 leading-7">
                {STRINGS.storage.gateBody}
              </p>
              <div className="text-right bg-[#F2F7F9] dark:bg-[#146C94]/20 rounded-2xl p-4 space-y-2">
                <p className="text-xs text-[#0B2239] dark:text-white leading-6">
                  • {STRINGS.storage.gateReason1}
                </p>
                <p className="text-xs text-[#0B2239] dark:text-white leading-6">
                  • {STRINGS.storage.gateReason2}
                </p>
              </div>
              <p className="text-[11px] text-[#0B2239]/50 dark:text-[#F2F7F9]/50 leading-6">
                {STRINGS.storage.gatePrivacy}
              </p>
              <button
                type="button"
                onClick={() => void handleRequestAllFilesAccess()}
                className="w-full min-h-[48px] rounded-2xl fetch-btn-gradient text-white text-sm font-extrabold shadow-sm hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
              >
                {STRINGS.storage.grantButton}
              </button>
              <button
                type="button"
                onClick={() => setPermissionGateDismissed(true)}
                className="w-full min-h-[44px] rounded-2xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-[#0B2239] dark:text-white text-xs font-bold hover:bg-[#E8F0F3] dark:hover:bg-[#146C94]/30 active:scale-[0.98] transition-all cursor-pointer"
              >
                {STRINGS.storage.grantLater}
              </button>
            </div>
          </div>
        )}

        {screen === 'home' && (
          <>
            <HomeScreen
              urlInput={urlInput}
              onUrlChange={(val) => {
                setUrlInput(val);
                if (analysisError) setAnalysisError(null);
                if (analysisErrorDetail) setAnalysisErrorDetail(null);
              }}
              onPasteClick={handlePaste}
              onAnalyzeClick={handleAnalyze}
              isAnalyzing={isAnalyzing}
              analysisError={analysisError}
              analysisErrorDetail={analysisErrorDetail}
              downloads={downloads}
              currentPlayingId={currentTrack?.id}
              isPlayingState={isPlaying}
              onPlay={(item) => startPlayback(item, true)}
              onToggleFavourite={toggleFavourite}
              onShare={handleShare}
              onRename={(item) => setRenameTarget(item)}
              onConvertToMp3={handleConvertToMp3}
              onDelete={(item) => setDeleteTarget(item)}
              onViewAll={() => setScreen('all_downloads')}
            />
          </>
        )}

        {screen === 'all_downloads' && (
          <AllDownloadsScreen
            downloads={downloads}
            currentPlayingId={currentTrack?.id}
            isPlayingState={isPlaying}
            onPlay={(item) => startPlayback(item, true)}
            onToggleFavourite={toggleFavourite}
            onShare={handleShare}
            onRename={(item) => setRenameTarget(item)}
            onConvertToMp3={handleConvertToMp3}
            onDelete={(item) => setDeleteTarget(item)}
            onGoHome={() => setScreen('home')}
          />
        )}

        {screen === 'active_downloads' && (
          <ActiveDownloadsScreen
            items={activeDownloads}
            concurrentLimit={settings.concurrentDownloads}
            wifiOnly={settings.wifiOnly}
            isWifiConnected={isWifiConnected}
            onPauseItem={pauseActiveItem}
            onResumeItem={resumeActiveItem}
            onCancelItem={cancelActiveItem}
            onPauseAll={pauseAllActive}
            onResumeAll={resumeAllActive}
            onGoHome={() => setScreen('home')}
          />
        )}

        {screen === 'audio' && (
          <AudioScreen
            downloads={downloads}
            organizeByArtist={settings.organizeAudioByArtist}
            onToggleOrganize={() =>
              setSettings((prev) => ({
                ...prev,
                organizeAudioByArtist: !prev.organizeAudioByArtist,
              }))
            }
            currentPlayingId={currentTrack?.id}
            isPlayingState={isPlaying}
            onPlay={(item) => startPlayback(item, true)}
            onToggleFavourite={toggleFavourite}
            onShare={handleShare}
            onRename={(item) => setRenameTarget(item)}
            onConvertToMp3={handleConvertToMp3}
            onDelete={(item) => setDeleteTarget(item)}
            onGoHome={() => setScreen('home')}
          />
        )}

        {screen === 'videos' && (
          <VideosScreen
            downloads={downloads}
            currentPlayingId={currentTrack?.id}
            isPlayingState={isPlaying}
            onPlay={(item) => startPlayback(item, true)}
            onToggleFavourite={toggleFavourite}
            onShare={handleShare}
            onRename={(item) => setRenameTarget(item)}
            onConvertToMp3={handleConvertToMp3}
            onDelete={(item) => setDeleteTarget(item)}
            onGoHome={() => setScreen('home')}
          />
        )}

        {screen === 'favourites' && (
          <FavouritesScreen
            downloads={downloads}
            currentPlayingId={currentTrack?.id}
            isPlayingState={isPlaying}
            onPlay={(item) => startPlayback(item, true)}
            onToggleFavourite={toggleFavourite}
            onShare={handleShare}
            onRename={(item) => setRenameTarget(item)}
            onConvertToMp3={handleConvertToMp3}
            onDelete={(item) => setDeleteTarget(item)}
            onGoHome={() => setScreen('home')}
          />
        )}

        {screen === 'history' && (
          <HistoryScreen
            history={history}
            onRetry={handleRetryHistory}
            onClearHistory={() => {
              setHistory([]);
              showToast(STRINGS.toasts.historyCleared);
            }}
          />
        )}

        {screen === 'file_manager' && (
          <FileManagerScreen
            downloads={downloads}
            folderPath={settings.downloadFolder}
            onPlay={(item) => startPlayback(item, true)}
            onDeleteMultiple={(ids) => {
              const targets = downloads.filter((d) => ids.includes(d.id));
              void Promise.all(
                targets.map((t) =>
                  t.filePath && isNativeAndroid()
                    ? Downloader.deleteFile({ path: t.filePath }).catch(() => undefined)
                    : Promise.resolve(),
                ),
              ).then(() => {
                setDownloads((prev) => prev.filter((d) => !ids.includes(d.id)));
                showToast(STRINGS.toasts.deleted);
              });
            }}
            onShareMultiple={(items) => {
              handleShare({
                title: `${items.length} ملفات من FETCH`,
                filePaths: items
                  .map((i) => i.filePath)
                  .filter((p): p is string => !!p),
              });
            }}
            onOpenFolderSettings={() => showToast(settings.downloadFolder)}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            settings={settings}
            onUpdateSettings={(patch) =>
              setSettings((prev) => ({ ...prev, ...patch }))
            }
            onExportBackup={handleExportBackup}
            onClearCache={async () => {
              if (!isNativeAndroid()) {
                showToast(STRINGS.toasts.cacheCleared);
                return;
              }
              try {
                const res = await Downloader.clearTempFiles();
                showToast(
                  `${STRINGS.toasts.cacheCleared}${res.deleted > 0 ? ` (${res.deleted})` : ''}`,
                );
              } catch {
                showToast(STRINGS.toasts.cacheCleared);
              }
            }}
            engineVersion={engineVersion}
            engineUpdating={engineUpdating}
            onUpdateEngine={() => void handleUpdateEngine()}
          />
        )}

        {screen === 'about' && <AboutScreen />}

        {screen === 'whatsapp_statuses' && (
          <WhatsAppStatusesScreen
            statuses={whatsappStatuses}
            activeFolder={settings.whatsappFolder}
            hasFolder={statusesHasFolder}
            allFilesAccess={allFilesAccess ?? false}
            onChooseFolder={() => void handleChooseStatusesFolder()}
            onRequestAllFilesAccess={() => void handleRequestAllFilesAccess()}
            onChangeFolder={(folder) =>
              setSettings((prev) => ({ ...prev, whatsappFolder: folder }))
            }
            onSaveStatus={(status) => void handleSaveWhatsAppStatus(status)}
            onShareStatus={(st) => void handleShareStatus(st)}
          />
        )}

        {screen === 'player' && (
          <MediaPlayerScreen
            item={currentTrack}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            playbackRate={playbackRate}
            repeatMode={repeatMode}
            shuffle={shuffle}
            isMuted={isMuted}
            videoSrc={
              currentTrack?.mediaType === 'video'
                ? toDisplaySrc(currentTrack.filePath)
                : ''
            }
            onVideoRef={(el) => {
              videoRef.current = el;
            }}
            onVideoTimeUpdate={(t) => setCurrentTime(t)}
            onVideoLoaded={(d) => setDuration(d)}
            onVideoEnded={handleTrackEnded}
            onTogglePlay={() => {
              const media = getActiveMedia();
              if (!media || !currentTrack) return;
              if (isPlaying) {
                media.pause();
                setIsPlaying(false);
              } else {
                media.play().catch(() => {});
                setIsPlaying(true);
              }
            }}
            onSeek={(t) => {
              const media = getActiveMedia();
              if (media) {
                media.currentTime = t;
                setCurrentTime(t);
              }
            }}
            onNext={playNextTrack}
            onPrev={playPrevTrack}
            onChangeRate={(rate) => setPlaybackRate(rate)}
            onCycleRepeat={() =>
              setRepeatMode((m) =>
                m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'
              )
            }
            onToggleShuffle={() => setShuffle((s) => !s)}
            onToggleMute={() => setIsMuted((m) => !m)}
            onToggleFavourite={toggleFavourite}
            onConvertToMp3={handleConvertToMp3}
            onShare={handleShare}
            onGoHome={() => setScreen('home')}
          />
        )}
      </main>

      {/* Background Mini-Player Bar when navigating away from Player screen */}
      {screen !== 'player' && currentTrack && (
        <MiniPlayerBar
          item={currentTrack}
          isPlaying={isPlaying}
          progressPercent={progressPercent}
          onTogglePlay={() => {
            if (
              currentTrack?.mediaType === 'video' ||
              currentTrack?.mediaType === 'image'
            ) {
              setScreen('player');
              return;
            }
            if (!audioRef.current) return;
            if (isPlaying) {
              audioRef.current.pause();
              setIsPlaying(false);
            } else {
              audioRef.current.play().catch(() => {});
              setIsPlaying(true);
            }
          }}
          onNext={playNextTrack}
          onExpand={() => setScreen('player')}
          onClose={() => {
            audioRef.current?.pause();
            videoRef.current?.pause();
            setIsPlaying(false);
            setCurrentTrack(null);
          }}
        />
      )}

      {/* Link Analysis Result Bottom Sheet / Dialog */}
      <AnalysisSheet
        result={analysisResult}
        onClose={() => setAnalysisResult(null)}
        onConfirmDownload={handleConfirmDownload}
      />

      {/* Rename Modal */}
      <RenameModal
        key={renameTarget?.id || 'rename-closed'}
        isOpen={Boolean(renameTarget)}
        initialValue={renameTarget?.title || ''}
        onClose={() => setRenameTarget(null)}
        onSave={handleRenameSave}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={STRINGS.modals.deleteTitle}
        body={STRINGS.modals.deleteSingleBody}
        confirmLabel={STRINGS.modals.deleteConfirm}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDeleteConfirm()}
      />

      {/* Non-blocking Toast Banner */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] px-4 py-2.5 rounded-2xl bg-[#0B2239] text-white border border-[#19A7CE]/40 shadow-xl text-xs font-bold text-center"
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
}
