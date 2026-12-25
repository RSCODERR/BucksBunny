/** Local calendar date as YYYY-MM-DD. toISOString() would give yesterday before 5:30 AM in India. */
export function toLocalDateInput(date: Date = new Date()): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/** Converts a stored date to a date-input value without shifting date-only (UTC midnight) entries. */
export function storedDateToInput(iso: string): string {
  if (/^\d{4}-\d{2}-\d{2}(T00:00:00(\.000)?Z)?$/.test(iso)) return iso.slice(0, 10);
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? toLocalDateInput() : toLocalDateInput(parsed);
}

/** Current local time as HH:MM. */
export function toLocalTimeInput(date: Date = new Date()): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

/** Shows "14:05" as "2:05 PM". Times already stored in 12-hour form are returned unchanged. */
export function formatTime(time?: string | null): string {
  const match = time?.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return time?.trim() || '';
  const hours = Number(match[1]);
  return `${hours % 12 || 12}:${match[2]} ${hours < 12 ? 'AM' : 'PM'}`;
}

/** A greeting for the time on the user's device. */
export function getGreeting(name: string, now: Date): string {
  const hour = now.getHours();
  if (hour >= 23 || hour < 5) return `Up late, ${name}?`;
  if (hour < 12) return `Good morning, ${name}`;
  if (hour < 17) return `Good afternoon, ${name}`;
  return `Good evening, ${name}`;
}
