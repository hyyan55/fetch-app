import React from 'react';
import {
  Folder,
  DownloadCloud,
  Trash2,
  Sliders,
  Music,
  Palette,
  Check,
  MessageCircle,
  RefreshCw,
} from 'lucide-react';
import { AppSettings, ThemePreference } from '@/src/types/media';
import { Logo } from '@/src/components/Logo';
import { STRINGS } from '@/src/i18n/strings';

interface ToggleRowProps {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({
  label,
  description,
  checked,
  onToggle,
}) => (
  <div className="py-3 flex items-center justify-between gap-4">
    <div className="min-w-0 flex-1">
      <p className="text-sm font-bold text-[#0B2239] dark:text-white">{label}</p>
      <p className="text-xs text-[#0B2239]/60 dark:text-[#F2F7F9]/60 mt-0.5 leading-relaxed">
        {description}
      </p>
    </div>

    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onToggle}
      className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 cursor-pointer ${
        checked
          ? 'bg-[#19A7CE]'
          : 'bg-[#146C94]/25 dark:bg-[#7FD1E8]/25'
      }`}
    >
      <span
        className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
          checked ? '-translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

/* ---------------- 10. SETTINGS SCREEN (3 SECTIONS EXACTLY) ---------------- */
interface SettingsScreenProps {
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onExportBackup: () => void;
  onClearCache: () => void;
  engineVersion: string;
  engineUpdating: boolean;
  onUpdateEngine: () => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  settings,
  onUpdateSettings,
  onExportBackup,
  onClearCache,
  engineVersion,
  engineUpdating,
  onUpdateEngine,
}) => {
  const themeOptions: Array<{ id: ThemePreference; label: string }> = [
    { id: 'system', label: STRINGS.settings.themeSystem },
    { id: 'light', label: STRINGS.settings.themeLight },
    { id: 'dark', label: STRINGS.settings.themeDark },
  ];

  return (
    <div className="space-y-5">
      {/* Section 1: إعدادات التنزيل */}
      <section className="bg-white dark:bg-[#0B2239] rounded-3xl p-5 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs">
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#146C94]/10 dark:border-[#7FD1E8]/10">
          <Sliders className="w-5 h-5 text-[#146C94] dark:text-[#7FD1E8]" />
          <h2 className="text-base font-extrabold text-[#0B2239] dark:text-white">
            {STRINGS.settings.sectionDownload}
          </h2>
        </div>

        {/* Concurrent downloads slider */}
        <div className="py-4 border-b border-[#146C94]/10 dark:border-[#7FD1E8]/10">
          <div className="flex items-center justify-between text-sm font-bold text-[#0B2239] dark:text-white mb-2.5">
            <span>
              {STRINGS.settings.concurrentDownloadsLabel}:{' '}
              <span className="text-[#146C94] dark:text-[#7FD1E8] tabular-nums">
                {settings.concurrentDownloads}
              </span>
            </span>
            <span className="text-xs text-[#0B2239]/55 dark:text-[#F2F7F9]/55 tabular-nums">
              1 – 5
            </span>
          </div>
          <input
            type="range"
            min={1}
            max={5}
            step={1}
            value={settings.concurrentDownloads}
            onChange={(e) =>
              onUpdateSettings({ concurrentDownloads: Number(e.target.value) })
            }
            className="w-full accent-[#19A7CE] cursor-pointer h-2 rounded-lg bg-[#F2F7F9] dark:bg-[#071524]"
          />
        </div>

        <div className="divide-y divide-[#146C94]/10 dark:divide-[#7FD1E8]/10">
          <ToggleRow
            label={STRINGS.settings.wifiOnlyLabel}
            description={STRINGS.settings.wifiOnlyDesc}
            checked={settings.wifiOnly}
            onToggle={() => onUpdateSettings({ wifiOnly: !settings.wifiOnly })}
          />
          <ToggleRow
            label={STRINGS.settings.autoResumeLabel}
            description={STRINGS.settings.autoResumeDesc}
            checked={settings.autoResumeOnReconnect}
            onToggle={() =>
              onUpdateSettings({
                autoResumeOnReconnect: !settings.autoResumeOnReconnect,
              })
            }
          />
          <ToggleRow
            label={STRINGS.settings.notificationsLabel}
            description={STRINGS.settings.notificationsDesc}
            checked={settings.downloadNotifications}
            onToggle={() =>
              onUpdateSettings({
                downloadNotifications: !settings.downloadNotifications,
              })
            }
          />
        </div>

        {/* Real engine update: downloads the newest yt-dlp without an app update */}
        <div className="pt-4 flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#0B2239] dark:text-white">
              {STRINGS.settings.engineUpdateLabel}
            </p>
            <p className="text-xs text-[#0B2239]/60 dark:text-[#F2F7F9]/60 mt-0.5 leading-relaxed">
              {STRINGS.settings.engineUpdateDesc}
            </p>
            <p className="text-[11px] font-bold text-[#146C94] dark:text-[#7FD1E8] mt-1 tabular-nums">
              {STRINGS.settings.engineVersionLabel}: {engineVersion || STRINGS.settings.engineNotReady}
            </p>
          </div>
          <button
            type="button"
            onClick={onUpdateEngine}
            disabled={engineUpdating}
            className="min-h-[44px] px-4 py-2 rounded-xl fetch-btn-gradient text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs shrink-0 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${engineUpdating ? 'animate-spin' : ''}`} />
            <span>
              {engineUpdating
                ? STRINGS.settings.engineUpdating
                : STRINGS.settings.engineUpdateLabel}
            </span>
          </button>
        </div>
      </section>

      {/* Section 2: إعدادات الصوت والوسوم */}
      <section className="bg-white dark:bg-[#0B2239] rounded-3xl p-5 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs">
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#146C94]/10 dark:border-[#7FD1E8]/10">
          <Music className="w-5 h-5 text-[#146C94] dark:text-[#7FD1E8]" />
          <h2 className="text-base font-extrabold text-[#0B2239] dark:text-white">
            {STRINGS.settings.sectionAudioTags}
          </h2>
        </div>

        <div className="divide-y divide-[#146C94]/10 dark:divide-[#7FD1E8]/10 pt-1">
          <ToggleRow
            label={STRINGS.settings.embedCoverArtLabel}
            description={STRINGS.settings.embedCoverArtDesc}
            checked={settings.embedCoverArt}
            onToggle={() =>
              onUpdateSettings({ embedCoverArt: !settings.embedCoverArt })
            }
          />
          <ToggleRow
            label={STRINGS.settings.organizeByArtistLabel}
            description={STRINGS.settings.organizeByArtistDesc}
            checked={settings.organizeAudioByArtist}
            onToggle={() =>
              onUpdateSettings({
                organizeAudioByArtist: !settings.organizeAudioByArtist,
              })
            }
          />
          <ToggleRow
            label={STRINGS.settings.deleteTempFilesLabel}
            description={STRINGS.settings.deleteTempFilesDesc}
            checked={settings.deleteTempFiles}
            onToggle={() =>
              onUpdateSettings({ deleteTempFiles: !settings.deleteTempFiles })
            }
          />
        </div>
      </section>

      {/* Section 3: المظهر واللغة */}
      <section className="bg-white dark:bg-[#0B2239] rounded-3xl p-5 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5 pb-3 border-b border-[#146C94]/10 dark:border-[#7FD1E8]/10">
          <Palette className="w-5 h-5 text-[#146C94] dark:text-[#7FD1E8]" />
          <h2 className="text-base font-extrabold text-[#0B2239] dark:text-white">
            {STRINGS.settings.sectionAppearance}
          </h2>
        </div>

        {/* Theme Radio Selector */}
        <div>
          <p className="text-sm font-bold text-[#0B2239] dark:text-white mb-2.5">
            {STRINGS.settings.themeLabel}
          </p>
          <div className="grid grid-cols-3 gap-2">
            {themeOptions.map((opt) => {
              const selected = settings.theme === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: opt.id })}
                  className={`min-h-[46px] px-3 py-2.5 rounded-2xl border text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    selected
                      ? 'border-[#19A7CE] bg-[#19A7CE]/12 text-[#146C94] dark:text-[#7FD1E8]'
                      : 'border-[#146C94]/15 dark:border-[#7FD1E8]/15 bg-[#F2F7F9] dark:bg-[#071524] text-[#0B2239]/75 dark:text-[#F2F7F9]/75'
                  }`}
                >
                  {selected && <Check className="w-4 h-4 text-[#19A7CE] shrink-0" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Download folder: fixed real path (Android scoped storage) */}
        <div className="w-full min-h-[50px] px-4 py-3 rounded-2xl bg-[#F2F7F9] dark:bg-[#071524] border border-[#146C94]/15 dark:border-[#7FD1E8]/20 flex items-center justify-between gap-3 text-right">
          <span className="flex items-center gap-2.5 min-w-0">
            <Folder className="w-5 h-5 text-[#146C94] dark:text-[#7FD1E8] shrink-0" />
            <span className="min-w-0">
              <span className="block text-sm font-bold text-[#0B2239] dark:text-white">
                {STRINGS.settings.selectDownloadFolder}
              </span>
              <span dir="ltr" className="block text-[11px] text-[#146C94] dark:text-[#7FD1E8] truncate">
                {settings.downloadFolder}
              </span>
              <span className="block text-[11px] text-[#0B2239]/55 dark:text-[#F2F7F9]/55 mt-0.5">
                {STRINGS.settings.downloadFolderNote}
              </span>
            </span>
          </span>
        </div>

        {/* Export Backup (gradient) & Clear Cache (light) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          <button
            type="button"
            onClick={onExportBackup}
            className="min-h-[48px] px-4 py-3 rounded-2xl fetch-btn-gradient text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow-xs cursor-pointer active:scale-[0.99] transition-transform"
          >
            <DownloadCloud className="w-4 h-4" />
            <span>{STRINGS.settings.exportBackup}</span>
          </button>

          <button
            type="button"
            onClick={onClearCache}
            className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#F2F7F9] dark:bg-[#146C94]/25 border border-[#146C94]/15 dark:border-[#7FD1E8]/20 text-[#0B2239] dark:text-[#7FD1E8] text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer active:scale-[0.99] transition-transform"
          >
            <Trash2 className="w-4 h-4" />
            <span>{STRINGS.settings.clearCache}</span>
          </button>
        </div>
      </section>
    </div>
  );
};

/* ---------------- 11. ABOUT SCREEN ---------------- */
export const AboutScreen: React.FC = () => {
  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="bg-white dark:bg-[#0B2239] rounded-3xl p-6 sm:p-8 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 shadow-xs text-center flex flex-col items-center">
        <Logo size="xl" />

        <h2 className="text-3xl font-extrabold text-[#0B2239] dark:text-white mt-4">
          {STRINGS.app.name}
        </h2>
        <p dir="ltr" className="text-xs font-bold text-[#146C94] dark:text-[#7FD1E8] mt-1">
          {STRINGS.app.versionLine}
        </p>

        <p className="text-sm text-[#0B2239]/80 dark:text-[#F2F7F9]/80 mt-5 leading-relaxed max-w-lg">
          {STRINGS.app.aboutDescription}
        </p>

        {/* Supported platforms clean list */}
        <div className="mt-5 pt-5 border-t border-[#146C94]/10 dark:border-[#7FD1E8]/10 w-full">
          <p className="text-xs font-bold text-[#0B2239]/60 dark:text-[#F2F7F9]/60 mb-2">
            {STRINGS.home.supportedPlatformsTitle}
          </p>
          <p className="text-xs font-semibold text-[#146C94] dark:text-[#7FD1E8] leading-relaxed">
            {STRINGS.aboutPlatforms.join(' • ')}
          </p>
        </div>

        {/* Light-blue attribution box */}
        <div className="mt-6 w-full rounded-2xl bg-[#7FD1E8]/20 dark:bg-[#146C94]/25 border border-[#19A7CE]/25 p-4 text-center space-y-1">
          <p className="text-sm font-extrabold text-[#0B2239] dark:text-white">
            {STRINGS.app.creditLine}
          </p>
          <p className="text-xs font-semibold text-[#146C94] dark:text-[#7FD1E8]">
            {STRINGS.app.copyright}
          </p>
        </div>

        {/* Contact the developer on WhatsApp */}
        <a
          href="https://wa.me/249927309195"
          target="_blank"
          rel="noreferrer"
          className="mt-4 w-full min-h-[52px] px-4 py-3 rounded-2xl bg-[#25D366] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-xs active:scale-[0.99] transition-transform"
        >
          <MessageCircle className="w-5 h-5 shrink-0" />
          <span>{STRINGS.app.contactDeveloper}</span>
          <span dir="ltr" className="tabular-nums">
            {STRINGS.app.developerWhatsapp}
          </span>
        </a>
      </div>
    </div>
  );
};
