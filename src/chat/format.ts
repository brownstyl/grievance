import { formatDay, formatDayYear } from '../time';

/** The day a message belongs to, as a stable key. */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/**
 * "Today", "Yesterday", "12 October". A thread is read in days, not in one
 * long ribbon of identical stamps.
 */
export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'Today';
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return d.getFullYear() === now.getFullYear()
    ? formatDay(iso)
    : formatDayYear(iso);
}

/** "2:41 PM", with a day folded in only when it is not today. */
export function stamp(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

/** "Last seen 2:41 PM" reads better than a raw date. */
export function lastSeenLabel(iso?: string | null): string | undefined {
  if (!iso) return undefined;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return undefined;
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return `Last seen ${stamp(iso)}`;
  return `Last seen ${dayLabel(iso).toLowerCase()}`;
}
