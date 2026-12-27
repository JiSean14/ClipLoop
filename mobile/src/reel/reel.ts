import type { Clip } from '@/data/library';

/** One piece of a reel. Changing it never changes the clip in its session. */
export type ReelItem = {
  /** Its own, because a clip can be in a reel more than once. */
  key: string;
  clip: Clip;
  /** Quarter turns clockwise, starting from how the clip is turned in its session. */
  turns: number;
  fromMs: number;
  toMs: number;
};

export type Items = readonly ReelItem[];

export const SHORTEST_MS = 1000;

export const itemOf = (clip: Clip, key: string, fromMs = 0, toMs = clip.lengthMs): ReelItem => ({
  key,
  clip,
  turns: clip.turns,
  fromMs,
  toMs,
});

/** In time order. If the person changed the order, before the first clip that was filmed later. */
export function insert(items: Items, item: ReelItem): Items {
  const at = items.findIndex(({ clip }) => clip.startedAt > item.clip.startedAt);
  return at < 0 ? [...items, item] : [...items.slice(0, at), item, ...items.slice(at)];
}

export const lengthOf = ({ fromMs, toMs }: ReelItem) => toMs - fromMs;
export const totalMs = (items: Items) => items.reduce((sum, item) => sum + lengthOf(item), 0);
/** Where an item begins in the finished reel. */
export const startOf = (items: Items, index: number) => totalMs(items.slice(0, index));

/** As it is seen, after its turns. */
const sizeOf = ({ clip: { width, height }, turns }: ReelItem) =>
  turns % 2 === 0 ? { width, height } : { width: height, height: width };
const isWide = (item: ReelItem) => sizeOf(item).width > sizeOf(item).height;

/** 16:9 or 9:16, whichever most of its clips are. On a tie the first clip decides. */
export function shapeOf(items: Items): 'wide' | 'tall' {
  const wide = items.filter(isWide).length;
  const tall = items.length - wide;
  if (wide === tall) return items.length > 0 && isWide(items[0]) ? 'wide' : 'tall';
  return wide > tall ? 'wide' : 'tall';
}

/** Phones cannot write much more than this. Only a clip that is longer itself makes a longer reel. */
const LONGEST_SIDE = 3840;

/** Large enough for every clip of the reel's shape at its full size, also when it is not 16:9. */
export function frameOf(items: Items) {
  const wide = shapeOf(items) === 'wide';
  const longest = Math.max(...items.map(({ clip }) => Math.max(clip.width, clip.height)));
  const needed = items.map((item) => {
    const { width, height } = sizeOf(item);
    const [along, across] = wide ? [width, height] : [height, width];
    return along >= across ? Math.max(along, (across * 16) / 9) : 0;
  });
  const longer = Math.max(longest, Math.min(LONGEST_SIDE, Math.max(...needed)));
  // Video sizes must be even.
  const even = (size: number) => 2 * Math.round(size / 2);
  const [long, short] = [even(longer), even((longer * 9) / 16)];
  return wide ? { width: long, height: short } : { width: short, height: long };
}

/**
 * The quarter turns all clips share, when they are whole and could be copied after each other without
 * encoding. Null when something must be cut or turned by itself, or needs black around it.
 */
export function turnsForCopy(items: Items): number | null {
  const [first] = items;
  if (!first) return null;
  const { width, height } = frameOf(items);
  const alike = items.every(
    ({ clip, turns, fromMs, toMs }) =>
      fromMs === 0 &&
      toMs === clip.lengthMs &&
      turns === first.turns &&
      clip.width === first.clip.width &&
      clip.height === first.clip.height,
  );
  const upright = first.turns % 2 === 0;
  const fills =
    first.clip.width === (upright ? width : height) && first.clip.height === (upright ? height : width);
  return alike && fills ? first.turns : null;
}

/** Room the finished reel needs. `ReelMaker` writes at most twice the data of its richest clip. */
export function bytesFor(items: Items): number {
  const rates = items.map(({ clip }) => clip.bytes / Math.max(1, clip.lengthMs));
  return Math.max(...rates) * totalMs(items) * (turnsForCopy(items) === null ? 2.1 : 1.05);
}

const change = (items: Items, key: string, to: (item: ReelItem) => ReelItem) =>
  items.map((item) => (item.key === key ? to(item) : item));

const turn = (item: ReelItem): ReelItem => ({ ...item, turns: (item.turns + 1) % 4 });
export const turnAll = (items: Items): Items => items.map(turn);
export const turnOne = (items: Items, key: string): Items => change(items, key, turn);

/** Moves one end. It stays inside the clip, and at least a second from the other end. */
export const trim = (items: Items, key: string, end: 'fromMs' | 'toMs', to: number): Items =>
  change(items, key, (item) => {
    const least = Math.min(SHORTEST_MS, item.clip.lengthMs);
    return end === 'fromMs'
      ? { ...item, fromMs: Math.round(Math.min(Math.max(0, to), item.toMs - least)) }
      : { ...item, toMs: Math.round(Math.max(Math.min(item.clip.lengthMs, to), item.fromMs + least)) };
  });

/** Whether both parts would be long enough. `clipMs` counts from the start of the clip, not of the piece. */
export const canSplit = ({ fromMs, toMs }: ReelItem, clipMs: number) =>
  clipMs - fromMs >= SHORTEST_MS && toMs - clipMs >= SHORTEST_MS;

/** Two pieces of the same clip. The second one gets `newKey`. */
export const split = (items: Items, key: string, clipMs: number, newKey: string): Items =>
  items.flatMap((item) => {
    if (item.key !== key || !canSplit(item, clipMs)) return [item];
    const at = Math.round(clipMs);
    return [{ ...item, toMs: at }, { ...item, key: newKey, fromMs: at }];
  });

export function move(items: Items, key: string, to: number): Items {
  const from = items.findIndex((item) => item.key === key);
  const index = Math.min(items.length - 1, Math.max(0, to));
  if (from < 0 || from === index) return items;
  const rest = items.filter((item) => item.key !== key);
  return [...rest.slice(0, index), items[from], ...rest.slice(index)];
}

export const remove = (items: Items, key: string): Items => items.filter((item) => item.key !== key);
