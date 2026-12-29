/** Local-date helpers. All API timestamps are ISO strings; display is local. */

export function toDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function dateKeyFromISO(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return toDateKey(date);
}

export function addDaysToKey(key: string, days: number): string {
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, (month ?? 1) - 1, day ?? 1);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

function parseISO(iso: string): Date | null {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  hour: 'numeric',
  minute: '2-digit',
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

export function formatTime(iso: string): string {
  const date = parseISO(iso);
  return date ? timeFormatter.format(date) : '';
}

export function formatDate(iso: string): string {
  const date = parseISO(iso);
  return date ? dateFormatter.format(date) : '';
}

export function formatDateTime(iso: string): string {
  const datePart = formatDate(iso);
  const timePart = formatTime(iso);
  return timePart ? `${datePart} · ${timePart}` : datePart;
}

/** "3h ago" today, "Yesterday · 4:12 pm", otherwise the date. */
export function formatRelativeTime(iso: string, now: Date = new Date()): string {
  const date = parseISO(iso);
  if (!date) return '';
  const key = toDateKey(date);
  const todayKey = toDateKey(now);
  if (key === todayKey) {
    const diffMinutes = Math.max(Math.floor((now.getTime() - date.getTime()) / 60000), 0);
    if (diffMinutes < 1) return 'Just now';
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const hours = Math.floor(diffMinutes / 60);
    if (hours < 12) return `${hours}h ago`;
    return timeFormatter.format(date);
  }
  if (key === addDaysToKey(todayKey, -1)) {
    return `Yesterday · ${timeFormatter.format(date)}`;
  }
  return formatDate(iso);
}
