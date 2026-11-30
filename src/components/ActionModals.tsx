import React, { useState } from 'react';
import { Folder, Check, X } from 'lucide-react';
import { STRINGS } from '@/src/i18n/strings';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  body: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  body,
  actionLabel,
  onAction,
}) => (
  <div className="bg-white dark:bg-[#0B2239] rounded-3xl p-8 border border-[#146C94]/10 dark:border-[#7FD1E8]/15 text-center flex flex-col items-center justify-center">
    <div className="w-16 h-16 rounded-2xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-[#146C94] dark:text-[#7FD1E8] flex items-center justify-center mb-4">
      {icon}
    </div>
    <h3 className="text-base font-bold text-[#0B2239] dark:text-white">{title}</h3>
    <p className="text-xs sm:text-sm text-[#0B2239]/65 dark:text-[#F2F7F9]/65 mt-2 max-w-sm leading-relaxed">
      {body}
    </p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-5 min-h-[44px] px-5 py-2.5 rounded-xl fetch-btn-gradient text-white text-xs font-bold cursor-pointer active:scale-95 transition-transform"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface RenameModalProps {
  isOpen: boolean;
  initialValue: string;
  onClose: () => void;
  onSave: (newName: string) => void;
}

export const RenameModal: React.FC<RenameModalProps> = ({
  isOpen,
  initialValue,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(initialValue);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0B2239]/55 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#0B2239] rounded-3xl p-5 shadow-2xl border border-[#146C94]/15 dark:border-[#7FD1E8]/20">
        <h3 className="text-base font-bold text-[#0B2239] dark:text-white">
          {STRINGS.modals.renameTitle}
        </h3>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={STRINGS.modals.renamePlaceholder}
          className="mt-3.5 w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] border border-[#146C94]/20 dark:border-[#7FD1E8]/20 text-sm text-[#0B2239] dark:text-white focus:outline-none focus:border-[#19A7CE]"
          autoFocus
        />
        <div className="mt-4 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-xs font-bold text-[#0B2239] dark:text-white cursor-pointer"
          >
            {STRINGS.modals.cancel}
          </button>
          <button
            type="button"
            onClick={() => {
              if (name.trim()) {
                onSave(name.trim());
              }
            }}
            className="min-h-[44px] px-5 py-2 rounded-xl fetch-btn-gradient text-xs font-bold text-white cursor-pointer"
          >
            {STRINGS.modals.save}
          </button>
        </div>
      </div>
    </div>
  );
};

interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: () => void;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  body,
  confirmLabel,
  onClose,
  onConfirm,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0B2239]/55 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-sm bg-white dark:bg-[#0B2239] rounded-3xl p-5 shadow-2xl border border-[#146C94]/15 dark:border-[#7FD1E8]/20">
        <h3 className="text-base font-bold text-[#0B2239] dark:text-white">{title}</h3>
        <p className="text-xs sm:text-sm text-[#0B2239]/70 dark:text-[#F2F7F9]/70 mt-2 leading-relaxed">
          {body}
        </p>
        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-xs font-bold text-[#0B2239] dark:text-white cursor-pointer"
          >
            {STRINGS.modals.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0B2239] dark:bg-[#146C94] text-xs font-bold text-white cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

interface FolderPickerModalProps {
  isOpen: boolean;
  currentPath: string;
  onClose: () => void;
  onSave: (path: string) => void;
}

const PRESET_FOLDERS = [
  '/storage/emulated/0/Download/FETCH',
  '/storage/emulated/0/Movies/FETCH',
  '/storage/emulated/0/Music/FETCH',
  '/sdcard/FETCH_Studio',
];

export const FolderPickerModal: React.FC<FolderPickerModalProps> = ({
  isOpen,
  currentPath,
  onClose,
  onSave,
}) => {
  const [selectedPath, setSelectedPath] = useState(currentPath);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="fixed inset-0 bg-[#0B2239]/55 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 w-full max-w-md bg-white dark:bg-[#0B2239] rounded-3xl p-5 shadow-2xl border border-[#146C94]/15 dark:border-[#7FD1E8]/20">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-base font-bold text-[#0B2239] dark:text-white">
            {STRINGS.settings.folderModalTitle}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full flex items-center justify-center text-[#0B2239]/60 dark:text-[#F2F7F9]/60 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          {PRESET_FOLDERS.map((folder) => {
            const active = selectedPath === folder;
            return (
              <button
                key={folder}
                type="button"
                onClick={() => setSelectedPath(folder)}
                className={`w-full min-h-[46px] px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[#19A7CE] bg-[#19A7CE]/10 text-[#146C94] dark:text-[#7FD1E8]'
                    : 'border-[#146C94]/15 dark:border-[#7FD1E8]/15 bg-[#F2F7F9] dark:bg-[#071524] text-[#0B2239] dark:text-white'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <Folder className="w-4 h-4 shrink-0 text-[#146C94] dark:text-[#7FD1E8]" />
                  <span dir="ltr" className="text-xs font-medium truncate">
                    {folder}
                  </span>
                </span>
                {active && <Check className="w-4 h-4 shrink-0 text-[#19A7CE]" />}
              </button>
            );
          })}
        </div>

        <input
          type="text"
          dir="ltr"
          value={selectedPath}
          onChange={(e) => setSelectedPath(e.target.value)}
          placeholder={STRINGS.settings.customFolderPlaceholder}
          className="mt-3 w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[#F2F7F9] dark:bg-[#071524] border border-[#146C94]/20 dark:border-[#7FD1E8]/20 text-xs text-[#0B2239] dark:text-white focus:outline-none focus:border-[#19A7CE]"
        />

        <div className="mt-4 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#F2F7F9] dark:bg-[#146C94]/20 text-xs font-bold text-[#0B2239] dark:text-white cursor-pointer"
          >
            {STRINGS.modals.cancel}
          </button>
          <button
            type="button"
            onClick={() => {
              if (selectedPath.trim()) {
                onSave(selectedPath.trim());
              }
            }}
            className="min-h-[44px] px-5 py-2 rounded-xl fetch-btn-gradient text-xs font-bold text-white cursor-pointer"
          >
            {STRINGS.settings.folderModalSave}
          </button>
        </div>
      </div>
    </div>
  );
};
