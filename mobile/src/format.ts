/** Words for lengths, sizes and times. */

export function shortTime(seconds: number) {
  if (seconds < 60) return `${seconds} sec`;
  if (seconds === 3600) return '1 hour';
  if (seconds > 3600) return `${seconds / 3600} hours`;
  return `${seconds / 60} min`;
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

export const timeOfDay = (time: number, hour24: boolean) =>
  new Date(time).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', hour12: !hour24 });

/** To the second, to tell clips apart by ear. */
export const exactTime = (time: number, hour24: boolean) =>
  new Date(time).toLocaleTimeString(undefined, {
    hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: !hour24,
  });

/** Without AM or PM, for small tiles. */
export function shortClock(time: number, hour24: boolean) {
  const date = new Date(time);
  const hour = hour24 ? date.getHours() : date.getHours() % 12 || 12;
  return `${hour}:${String(date.getMinutes()).padStart(2, '0')}`;
}
