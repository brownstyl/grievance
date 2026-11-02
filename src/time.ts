/**
 * Time helpers. Everything speaks ISO strings at the boundary and human
 * language at the surface: "12 March", "in 9 days", "yesterday".
 */

const DAY_MS = 86_400_000;

const startOfDay = (d: Date) =>
  new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function startOfToday() {
  return startOfDay(new Date());
}

/** Whole days between today and a date. Negative when the date has passed. */
export function daysUntil(iso: string): number {
  return Math.round((startOfDay(new Date(iso)) - startOfDay(new Date())) / DAY_MS);
}

export function isWithinDays(iso: string, days: number): boolean {
  const n = daysUntil(iso);
  return n >= 0 && n <= days;
}

/** "today", "tomorrow", "in 12 days", "3 days ago" */
export function daysLabel(iso: string): string {
  const n = daysUntil(iso);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n > 1) return `in ${n} days`;
  return `${Math.abs(n)} days ago`;
}

/** Compact timestamps for feeds: "just now", "4h", "yesterday", "12 March" */
export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const dayGap = daysUntil(iso);
  if (dayGap === -1) return 'yesterday';
  if (dayGap > -7) return `${Math.abs(dayGap)}d ago`;
  return formatDay(iso);
}

export function formatDay(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
}

export function formatDayYear(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function greeting(): string {
  const h = new Date().getHours();
  if (h < 5) return 'Still awake';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Late again';
}

/** Years, months between two dates — used on tribute pages. */
export function lifespan(bornIso: string, passedIso: string): string {
  const born = new Date(bornIso);
  const passed = new Date(passedIso);
  if (Number.isNaN(born.getTime()) || Number.isNaN(passed.getTime())) return '';
  let months =
    (passed.getFullYear() - born.getFullYear()) * 12 +
    (passed.getMonth() - born.getMonth());
  if (passed.getDate() < born.getDate()) months -= 1;
  const years = Math.floor(months / 12);
  const rest = months % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
  if (rest > 0) parts.push(`${rest} ${rest === 1 ? 'month' : 'months'}`);
  if (parts.length === 0) {
    const days = Math.max(1, Math.round((passed.getTime() - born.getTime()) / DAY_MS));
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  return parts.join(', ');
}

/** Next occurrence of a recurring month/day, starting from today. */
export function nextOccurrence(month: number, day: number, from = new Date()): string {
  const year = from.getFullYear();
  const candidate = new Date(year, month - 1, day, 9, 0, 0, 0);
  if (candidate.getTime() < startOfDay(from)) {
    candidate.setFullYear(year + 1);
  }
  return candidate.toISOString();
}
