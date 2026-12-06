/**
 * Ported from huzzy-cx/src/lib/format.ts @ 8429c77 (research/mobile/00-decisions.md §5).
 * Mobile owns this copy; diff against web during the quarterly SDK chore.
 */
export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatWait(totalSeconds: number): string {
  if (totalSeconds < 60) return `${totalSeconds}s`;
  return `${Math.floor(totalSeconds / 60)}m ${totalSeconds % 60}s`;
}

/** "in_progress" -> "In progress". Use for any raw backend enum shown to people. */
export function humanize(value: string | null | undefined): string {
  if (!value) return '—';
  const text = value.replace(/[_-]+/g, ' ').trim();
  return text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
}

/** Seconds -> "4m 51s" / "45s" / "1h 02m". */
export function formatDuration(totalSeconds: number | null | undefined): string {
  if (totalSeconds == null || Number.isNaN(totalSeconds)) return '—';
  const seconds = Math.max(0, Math.round(totalSeconds));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
}

/** "5000.00" + "NGN" -> "₦5,000". Falls back to the code for other currencies. */
export function formatMoney(amount: string | number | null | undefined, currency = 'NGN'): string {
  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (value == null || Number.isNaN(value)) return '—';
  try {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency,
      maximumFractionDigits: Number.isInteger(value) ? 0 : 2,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString()}`;
  }
}

/**
 * Dates and times show in the workspace's time zone (CMP-64), set from the organisation's
 * default_timezone at sign-in. Until it is known, the device zone is used.
 */
let workspaceTimeZone: string | undefined;

export function setWorkspaceTimeZone(timeZone: string | null | undefined) {
  try {
    workspaceTimeZone = timeZone ? Intl.DateTimeFormat(undefined, { timeZone }).resolvedOptions().timeZone : undefined;
  } catch {
    workspaceTimeZone = undefined; // unknown zone name: fall back to the device zone
  }
}

export function getWorkspaceTimeZone(): string | undefined {
  return workspaceTimeZone;
}

type DateInput = string | number | Date | null | undefined;

function toDate(value: DateInput): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "27 Nov, 14:05" in the workspace time zone. */
export function formatDateTime(value: DateInput): string {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleString(undefined, {
    timeZone: workspaceTimeZone,
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "27 Nov 2026" in the workspace time zone. */
export function formatDate(value: DateInput, options: Intl.DateTimeFormatOptions = {}): string {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleDateString(undefined, {
    timeZone: workspaceTimeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options,
  });
}

/** "14:05:09" in the workspace time zone. */
export function formatTime(value: DateInput): string {
  const date = toDate(value);
  if (!date) return '—';
  return date.toLocaleTimeString(undefined, { timeZone: workspaceTimeZone });
}

/** "5 min ago", "3 h ago", "2 d ago". */
export function timeAgo(value: string | number | Date | null | undefined): string {
  if (!value) return '—';
  const diff = Math.max(0, Date.now() - new Date(value).getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  return `${Math.floor(diff / 86400)} d ago`;
}
