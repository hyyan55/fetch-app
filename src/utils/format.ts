export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatMb(mb: number): string {
  if (!Number.isFinite(mb) || mb <= 0) return '—';
  return `${mb.toFixed(1)} MB`;
}

export function formatArabicDate(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('ar-SD', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return new Date(timestamp).toLocaleDateString();
  }
}

/** Relative time in Arabic, e.g. "منذ ٢٥ دقيقة" — computed from a real timestamp. */
export function formatTimeAgo(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  if (diffMs < 0) return 'الآن';
  const minutes = Math.floor(diffMs / 60000);
  if (minutes < 1) return 'الآن';
  if (minutes < 60) return `منذ ${minutes} دقيقة`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `منذ ${days} يوم`;
  return formatArabicDate(timestamp);
}
