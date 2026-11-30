import React, { useState } from 'react';
import { X } from 'lucide-react';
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
