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
  INITIAL_WHATSAPP_STATUSES,
} from '@/src/data/demoData';
import { ScreenId, STRINGS } from '@/src/i18n/strings';
import { formatArabicDate, getPlayableAudioUrl } from '@/src/utils/audioSynth';

import { Header } from '@/src/components/Header';
import { SideDrawer } from '@/src/components/SideDrawer';
import { AnalysisSheet } from '@/src/components/AnalysisSheet';
import { MiniPlayerBar } from '@/src/components/MiniPlayerBar';
import {
  ConfirmModal,
  FolderPickerModal,
  RenameModal,
} from '@/src/components/ActionModals';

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
  whatsapp: 'fetch_whatsapp_v1',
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
  const [whatsappStatuses, setWhatsappStatuses] = useState<WhatsAppStatusItem[]>(() =>
    loadStored(STORAGE_KEYS.whatsapp, INITIAL_WHATSAPP_STATUSES)
  );

  // Active download queue & AbortControllers
  const [activeDownloads, setActiveDownloads] = useState<ActiveDownloadItem[]>([]);
  const abortMapRef = useRef<Map<string, AbortController>>(new Map());
  const runningIdsRef = useRef<Set<string>>(new Set());
  const [isWifiConnected, setIsWifiConnected] = useState(true);

  // Link analysis states
  const [urlInput, setUrlInput] = useState('');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);

  // Modals & Toasts
  const [renameTarget, setRenameTarget] = useState<DownloadedMediaItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DownloadedMediaItem | null>(null);
  const [folderPickerOpen, setFolderPickerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Media Player states (persists across screen navigation)
  const audioRef = useRef<HTMLAudioElement | null>(null);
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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.whatsapp, JSON.stringify(whatsappStatuses));
    } catch {
      // ignore
    }
  }, [whatsappStatuses]);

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
            folderPath: settings.downloadFolder,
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
      const text = await navigator.clipboard.readText();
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
    } finally {
      setIsAnalyzing(false);
    }
  };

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
      // Match same quality id on playlist items if available
      const matchedFormat =
        item.formats.find((f) => f.id === chosenFormat.id) || chosenFormat;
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
  const startPlayback = useCallback(
    (item: DownloadedMediaItem, navigateToPlayer = false) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (currentTrack?.id === item.id) {
        if (isPlaying) {
          audio.pause();
          setIsPlaying(false);
        } else {
          audio.play().catch(() => {});
          setIsPlaying(true);
        }
        if (navigateToPlayer) setScreen('player');
        return;
      }

      const playableSrc = getPlayableAudioUrl(
        item.id,
        item.durationSeconds,
        item.accentSeed || 2
      );
      audio.src = playableSrc;
      audio.playbackRate = playbackRate;
      audio.muted = isMuted;
      setCurrentTrack(item);
      setCurrentTime(0);
      setDuration(item.durationSeconds || 25);
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => setIsPlaying(false));

      if (navigateToPlayer) {
        setScreen('player');
      }
    },
    [currentTrack?.id, isPlaying, playbackRate, isMuted]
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
    if (repeatMode === 'one' && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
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

  const handleShare = async (item: { title: string; sourceUrl?: string }) => {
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

  const handleConvertToMp3 = (videoItem: DownloadedMediaItem) => {
    const mp3Size = Number(Math.max(2.4, videoItem.sizeMb * 0.18).toFixed(1));
    const converted: DownloadedMediaItem = {
      ...videoItem,
      id: `mp3-${Date.now()}`,
      title: `${videoItem.title} (صوت MP3)`,
      mediaType: 'audio',
      extension: 'mp3',
      qualityLabel: '192 kbps',
      formatSummary: 'صوت MP3 (192 kbps)',
      sizeMb: mp3Size,
      createdAt: Date.now(),
      coverArtEmbedded: settings.embedCoverArt,
    };
    setDownloads((prev) => [converted, ...prev]);
    showToast(STRINGS.toasts.convertedMp3);
  };

  const handleRenameSave = (newName: string) => {
    if (!renameTarget) return;
    setDownloads((prev) =>
      prev.map((d) => (d.id === renameTarget.id ? { ...d, title: newName } : d))
    );
    if (currentTrack?.id === renameTarget.id) {
      setCurrentTrack((prev) => (prev ? { ...prev, title: newName } : null));
    }
    setRenameTarget(null);
    showToast(STRINGS.toasts.renamed);
  };

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    setDownloads((prev) => prev.filter((d) => d.id !== deleteTarget.id));
    if (currentTrack?.id === deleteTarget.id) {
      audioRef.current?.pause();
      setCurrentTrack(null);
      setIsPlaying(false);
    }
    setDeleteTarget(null);
    showToast(STRINGS.toasts.deleted);
  };

  const handleSaveWhatsAppStatus = (status: WhatsAppStatusItem) => {
    if (status.saved) return;
    setWhatsappStatuses((prev) =>
      prev.map((s) => (s.id === status.id ? { ...s, saved: true } : s))
    );

    const savedItem: DownloadedMediaItem = {
      id: `wa-saved-${Date.now()}`,
      title: status.title,
      author: status.senderName,
      album: 'حالات واتس آب',
      platform: 'واتس آب',
      sourceUrl: 'whatsapp://statuses',
      mediaType: status.type,
      extension: status.type === 'video' ? 'mp4' : 'jpg',
      qualityLabel: 'الجودة الأصلية',
      formatSummary:
        status.type === 'video' ? 'فيديو MP4 (الأصلية)' : 'صورة JPG (الأصلية)',
      sizeMb: status.sizeMb,
      durationSeconds: status.durationSeconds || 20,
      durationLabel: status.durationLabel || 'صورة',
      thumbnail: status.thumbnail,
      createdAt: Date.now(),
      isFavourite: false,
      folderPath: settings.downloadFolder,
      coverArtEmbedded: false,
      accentSeed: 3,
    };
    setDownloads((prev) => [savedItem, ...prev]);
    showToast(STRINGS.toasts.statusSaved);
  };

  const handleRetryHistory = (entry: DownloadHistoryEntry) => {
    const format: MediaFormatOption = entry.format || {
      id: 'mp4-720',
      mediaType: entry.formatSummary.includes('MP3') ? 'audio' : 'video',
      label: entry.formatSummary,
      shortFormat: entry.formatSummary,
      extension: entry.formatSummary.includes('MP3') ? 'mp3' : 'mp4',
      quality: '720p',
      estimatedSizeMb: entry.sizeMb || 12,
    };

    const blockedByWifi = settings.wifiOnly && !isWifiConnected;
    const task: ActiveDownloadItem = {
      id: `retry-${Date.now()}`,
      title: entry.title,
      author: entry.author || entry.platform,
      platform: entry.platform,
      sourceUrl: entry.sourceUrl,
      thumbnail: entry.thumbnail,
      durationSeconds: entry.durationSeconds || 120,
      durationLabel: entry.durationLabel || '2:00',
      format,
      progress: 0,
      speedMbps: 0,
      downloadedMb: 0,
      totalMb: format.estimatedSizeMb,
      status: blockedByWifi ? 'waiting_wifi' : 'queued',
      threads: 4,
      createdAt: Date.now(),
    };
    setActiveDownloads((prev) => [task, ...prev]);
    showToast(STRINGS.toasts.retrying);
    setScreen('active_downloads');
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
        {screen === 'home' && (
          <HomeScreen
            urlInput={urlInput}
            onUrlChange={(val) => {
              setUrlInput(val);
              if (analysisError) setAnalysisError(null);
            }}
            onPasteClick={handlePaste}
            onAnalyzeClick={handleAnalyze}
            isAnalyzing={isAnalyzing}
            analysisError={analysisError}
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
            onToggleWifiSimulation={() => setIsWifiConnected((v) => !v)}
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
              setDownloads((prev) => prev.filter((d) => !ids.includes(d.id)));
              showToast(STRINGS.toasts.deleted);
            }}
            onShareMultiple={(items) => {
              handleShare({
                title: `${items.length} ملفات من FETCH`,
              });
            }}
            onOpenFolderSettings={() => setFolderPickerOpen(true)}
          />
        )}

        {screen === 'settings' && (
          <SettingsScreen
            settings={settings}
            onUpdateSettings={(patch) =>
              setSettings((prev) => ({ ...prev, ...patch }))
            }
            onOpenFolderPicker={() => setFolderPickerOpen(true)}
            onExportBackup={handleExportBackup}
            onClearCache={() => showToast(STRINGS.toasts.cacheCleared)}
          />
        )}

        {screen === 'about' && <AboutScreen />}

        {screen === 'whatsapp_statuses' && (
          <WhatsAppStatusesScreen
            statuses={whatsappStatuses}
            activeFolder={settings.whatsappFolder}
            onChangeFolder={(folder) =>
              setSettings((prev) => ({ ...prev, whatsappFolder: folder }))
            }
            onSaveStatus={handleSaveWhatsAppStatus}
            onShareStatus={(st) => handleShare({ title: st.title })}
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
            onTogglePlay={() => {
              if (!audioRef.current || !currentTrack) return;
              if (isPlaying) {
                audioRef.current.pause();
                setIsPlaying(false);
              } else {
                audioRef.current.play().catch(() => {});
                setIsPlaying(true);
              }
            }}
            onSeek={(t) => {
              if (audioRef.current) {
                audioRef.current.currentTime = t;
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
        onConfirm={handleDeleteConfirm}
      />

      {/* Download Folder Picker Modal */}
      <FolderPickerModal
        key={folderPickerOpen ? settings.downloadFolder : 'folder-closed'}
        isOpen={folderPickerOpen}
        currentPath={settings.downloadFolder}
        onClose={() => setFolderPickerOpen(false)}
        onSave={(newPath) => {
          setSettings((prev) => ({ ...prev, downloadFolder: newPath }));
          setFolderPickerOpen(false);
          showToast(`${STRINGS.toasts.folderUpdated} ${newPath}`);
        }}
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
