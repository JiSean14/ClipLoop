/** Words for lengths, sizes and times. */

export function shortTime(seconds: number) {
  const [hours, minutes, rest] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
  if (hours > 0) return minutes > 0 ? `${hours} h ${minutes} min` : count(hours, 'hour');
  if (minutes > 0) return rest > 0 ? `${minutes} min ${rest} sec` : `${minutes} min`;
  return `${rest} sec`;
}

export function videoLength(ms: number) {
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.round(seconds / 6) / 10;
  return `${minutes >= 10 ? Math.round(minutes) : minutes} min`;
}

export function fileSize(bytes: number) {
  if (bytes <= 0) return '0 MB';
  if (bytes >= 1e10) return `${Math.round(bytes / 1e9)} GB`;
  if (bytes >= 1e9) return `${(bytes / 1e9).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(bytes / 1e6))} MB`;
}

/** As in 4:32, or 1:05:00. */
export function clock(ms: number) {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const two = (value: number) => String(value).padStart(2, '0');
  const [hours, minutes] = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60];
  return hours > 0
    ? `${hours}:${two(minutes)}:${two(seconds % 60)}`
    : `${minutes}:${two(seconds % 60)}`;
}

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const longDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });

export const shortDate = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

const midnight = (time: number) => new Date(time).setHours(0, 0, 0, 0);

/** A heading above clips: Today, Yesterday, or the date, with the year when it is not this one. */
export function dayWords(time: number, now: number) {
  // Rounded, as a day with a clock change is an hour longer or shorter.
  const days = Math.round((midnight(now) - midnight(time)) / 86_400_000);
  if (days === 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (new Date(time).getFullYear() === new Date(now).getFullYear()) return longDate(time);
  return new Date(time).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export const monthWords = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

export const timeOfDay = (time: number, hour24: boolean) =>
  new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: !hour24 });

/** To the second, to tell clips apart by ear. */
export const exactTime = (time: number, hour24: boolean) =>
  new Date(time).toLocaleTimeString(undefined, {
    hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: !hour24,
  });
