import { addDays, todayInTimeZone } from '@ember/shared';

const longDate = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});
const longDateWithYear = new Intl.DateTimeFormat('en-US', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Wednesday, December 2" (with the year when it is not the current year). */
export function formatDayLabel(date: string, today: string): string {
  const value = new Date(`${date}T00:00:00Z`);
  return (date.slice(0, 4) === today.slice(0, 4) ? longDate : longDateWithYear).format(value);
}

/** "Today", "Yesterday", "Tomorrow" or null, relative to today in the user's timezone. */
export function relativeDay(date: string, timezone: string, now?: Date): string | null {
  const today = todayInTimeZone(timezone, now);
  if (date === today) return 'Today';
  if (date === addDays(today, -1)) return 'Yesterday';
  if (date === addDays(today, 1)) return 'Tomorrow';
  return null;
}

const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Dec 2, 2026". */
export function formatShortDate(date: string): string {
  return shortDate.format(new Date(`${date}T00:00:00Z`));
}
