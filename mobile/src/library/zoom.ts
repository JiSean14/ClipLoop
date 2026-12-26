import type { ClipSize, Line } from './clip-lines';

/** The sums for pinching from one size of clips to the next, apart from the drawing. */

export type Point = { x: number; y: number };
/** One of the sizes, as it will lie around the fingers. */
export type Stop = {
  /** The logarithm of how much larger its clips are than those of the size now. Below zero they are smaller. */
  log: number;
  /** Where the clip under the fingers comes to lie, in the list's window. */
  to: Point;
  /** How far the list is scrolled then. */
  scroll: number;
  /** Whether what lies above the clips has to leave for it. */
  headLeaves: boolean;
};
export type Plan = {
  /** The size now, as a place in `stops`. */
  at: number;
  /** From large to small. */
  stops: (Stop | null)[];
  /** How far below the first line the clip under the fingers lies now. */
  fromLine: number;
};

export type View = { width: number; height: number; head: number; scroll: number; bottom: number };

/** The left edge and width of each clip in a row. */
export function placesInRow(row: NonNullable<Line['row']>, size: ClipSize, width: number): { left: number; width: number }[] {
  const cells = size.columns ?? row.reduce<number>((sum, { wide }) => sum + (wide ? 2 : 1), 0);
  const gaps = (size.columns ?? row.length) - 1;
  const cell = (width - gaps * size.gap) / cells;
  let left = 0;
  return row.map(({ wide }) => {
    const place = { left, width: wide ? cell * 2 : cell };
    left += place.width + size.gap;
    return place;
  });
}

type Found = { id: string; at: Point; within: Point };

/** The clip at a point from the first line, or the nearest one. */
function clipNear(lines: readonly Line[], size: ClipSize, width: number, { x, y }: Point): Found | null {
  let found: Found | null = null;
  let nearest = Infinity;
  for (const line of lines) {
    if (!line.row) continue;
    const away = Math.max(line.top - y, y - line.top - line.height, 0);
    if (away >= nearest) continue;
    nearest = away;
    const places = placesInRow(line.row, size, width);
    const last = places.findLastIndex(({ left }) => left <= x);
    const index = Math.max(0, last);
    const place = places[index];
    const part = (value: number) => Math.min(1, Math.max(0, value));
    const within = { x: part((x - place.left) / place.width), y: part((y - line.top) / line.tileHeight) };
    found = {
      id: line.row[index].item.id,
      within,
      at: { x: place.left + within.x * place.width, y: line.top + within.y * line.tileHeight },
    };
  }
  return found;
}

function placeOf(lines: readonly Line[], size: ClipSize, width: number, { id, within }: Found): Point | null {
  for (const line of lines) {
    const index = line.row?.findIndex(({ item }) => item.id === id) ?? -1;
    if (!line.row || index < 0) continue;
    const place = placesInRow(line.row, size, width)[index];
    return { x: place.left + within.x * place.width, y: line.top + within.y * line.tileHeight };
  }
  return null;
}

type Sized = { lines: readonly Line[]; size: ClipSize };
const tileHeight = ({ lines }: Sized) => {
  for (const line of lines) if (line.row) return line.tileHeight;
  return undefined;
};
const lengthOf = (lines: readonly Line[]) => (lines.at(-1)?.top ?? 0) + (lines.at(-1)?.height ?? 0);

/** At least so far apart, or a wide screen could put two sizes in the wrong order. */
const APART = 0.25;

/** Where every size will lie, with the clip under the fingers in the same place as far as that goes. */
export function planZoom(sizes: readonly Sized[], at: number, focus: Point, view: View): Plan | null {
  const { width, height, head, scroll, bottom } = view;
  const now = sizes[at];
  const clip = clipNear(now.lines, now.size, width, { x: focus.x, y: focus.y + scroll - head });
  const tile = tileHeight(now);
  if (!clip || !tile) return null;
  const from = { x: clip.at.x, y: clip.at.y + head - scroll };

  const stopOf = (next: Sized): Stop | null => {
    const nextTile = tileHeight(next);
    const place = placeOf(next.lines, next.size, width, clip);
    if (!nextTile || !place) return null;
    const furthest = Math.max(head, head + lengthOf(next.lines) + bottom - height);
    const kept = Math.min(furthest, Math.max(head, head + place.y - from.y));
    // What lies above the clips stays where it is, unless the clip would then leave the screen.
    const stays = scroll < head && place.y + head - scroll < height * 0.7;
    const to = stays ? scroll : kept;
    return {
      log: Math.log(nextTile / tile),
      to: { x: place.x, y: place.y + head - to },
      scroll: to,
      headLeaves: scroll < head && !stays,
    };
  };
  const stops = sizes.map((size, index) => (index === at ? { log: 0, to: from, scroll, headLeaves: false } : stopOf(size)));
  for (let index = at + 1; index < stops.length; index++) {
    const [before, stop] = [stops[index - 1], stops[index]];
    if (before && stop) stop.log = Math.min(stop.log, before.log - APART);
  }
  for (let index = at - 1; index >= 0; index--) {
    const [before, stop] = [stops[index + 1], stops[index]];
    if (before && stop) stop.log = Math.max(stop.log, before.log + APART);
  }
  return { at, stops, fromLine: clip.at.y };
}

export type Moment = {
  /** The last size that the pinch reached, and the one it is on the way to. */
  near: number;
  far: number | null;
  /** How far it is on that way. */
  part: number;
};

/** Where a pinch is among the sizes. It is given as a logarithm. */
export function momentOf({ at, stops }: Plan, pinched: number): Moment {
  'worklet';
  const step = pinched < 0 ? 1 : -1;
  let near = at;
  let next = stops[near + step];
  while (next && Math.abs(pinched) >= Math.abs(next.log)) {
    near += step;
    next = stops[near + step];
  }
  if (!next || pinched === 0) return { near, far: null, part: 0 };
  const log = stops[near]?.log ?? 0;
  return { near, far: near + step, part: (pinched - log) / (next.log - log) };
}

type Levels = readonly { get(): number }[];

/** While a size gets ready it first comes to show, up to half, and only then do the clips below it make way. */
const shows = (ready: number) => {
  'worklet';
  return Math.min(1, ready * 2);
};
const makesWay = (ready: number) => {
  'worklet';
  return Math.max(0, ready * 2 - 1);
};

/**
 * Where the clip under the fingers is now. It goes to its place in another size only once that one shows, as the
 * clips below would leave a side of the screen empty.
 */
export function pointOf({ at, stops }: Plan, pinched: number, ready: Levels): Point {
  'worklet';
  const step = pinched < 0 ? 1 : -1;
  let before = stops[at] ?? { log: 0, to: { x: 0, y: 0 } };
  let { x, y } = before.to;
  let open = 1;
  for (let next = at + step; stops[next]; next += step) {
    const stop = stops[next] ?? before;
    const part = Math.min(1, (Math.abs(pinched) - Math.abs(before.log)) / Math.abs(stop.log - before.log));
    if (part <= 0) break;
    open *= makesWay(ready[next].get());
    x += part * open * (stop.to.x - before.to.x);
    y += part * open * (stop.to.y - before.to.y);
    before = stop;
  }
  return { x, y };
}

/** Beyond the last size it gives only a little. */
export function hold({ at, stops }: Plan, pinched: number): number {
  'worklet';
  const step = pinched < 0 ? 1 : -1;
  let last = at;
  while (stops[last + step]) last += step;
  const end = stops[last]?.log ?? 0;
  return Math.abs(pinched) <= Math.abs(end) ? pinched : end + (pinched - end) * 0.15;
}

/** How far it goes, from 0 to 1, towards a size whose pictures are not there yet. */
const AHEAD = 0.2;

/**
 * How far the clips may follow the fingers. Growing clips always fill the screen. A size that is not ready cannot fill
 * the room around shrinking ones, so they wait for it, and catch up while its `ready` goes to one.
 */
export function reach({ at, stops }: Plan, pinched: number, ready: Levels): number {
  'worklet';
  if (pinched >= 0) return pinched;
  const wanted = -pinched;
  let most = 0;
  let end = 0;
  let open = 1;
  for (let next = at + 1; stops[next]; next++) {
    const log = Math.abs(stops[next]?.log ?? 0);
    const there = makesWay(ready[next].get());
    most += (log - end) * open * (AHEAD + (1 - AHEAD) * there);
    open *= there;
    end = log;
  }
  // What `hold` gave beyond the last size.
  most += Math.max(0, wanted - end) * open;
  return -Math.min(wanted, most);
}

/** The sizes a pinch passes on its way to another one, and that one. */
export function sizesTo({ at, stops }: Plan, which: number): number[] {
  return stops.flatMap((stop, size) => (stop && size !== at && size >= Math.min(at, which) && size <= Math.max(at, which) ? [size] : []));
}

/** The size to go to when the fingers leave. `speed` is above zero while they move apart. */
export function restAt(plan: Plan, pinched: number, speed: number): number {
  'worklet';
  const { near, far, part } = momentOf(plan, pinched);
  if (far === null) return near;
  // A quick pinch goes on the way it went, a slow one to the nearer size.
  if (Math.abs(speed) > 0.6) return speed * pinched > 0 && part > 0.1 ? far : near;
  return part > 0.4 ? far : near;
}

/** Moves a box so that `point` in it lands on `to` when the box is scaled around its middle. */
export function shiftFor(middle: number, point: number, to: number, scale: number): number {
  'worklet';
  return to - (middle + scale * (point - middle));
}

const smooth = (part: number) => {
  'worklet';
  const at = Math.min(1, Math.max(0, part));
  return at * at * (3 - 2 * at);
};

/**
 * How much of a size shows. The further one comes in over the nearer one, on a background of its own. The nearer one
 * stays under it all the way, as the phone may draw the further one later than this says, and would show nothing then.
 * `ready` is zero until the pictures of a size are there. A smaller size covers all by the time the clips shrink away.
 */
export function seen({ at, stops }: Plan, { near, far, part }: Moment, size: number, ready: Levels): number {
  'worklet';
  const own = size === at ? 1 : shows(ready[size].get());
  if (size === far) return own * (far > at ? smooth(part / AHEAD) : smooth((part - 0.1) / 0.4));
  const reached = near > at ? size >= at && size <= near : size <= at && size >= near;
  if (!reached) return 0;
  // It covers what lies above the clips. Where the next size has that again, it leaves once the next one shows.
  const over = size === near ? far : near;
  if (size === at || over === null || over === size || !stops[size]?.headLeaves || stops[over]?.headLeaves) return own;
  return own * (1 - (size === near ? smooth(part * 2 - 1) : 1) * shows(ready[over].get()));
}

/** How much shows of what lies above the clips. */
export function headSeen({ stops }: Plan, { near, far, part }: Moment): number {
  'worklet';
  const from = stops[near]?.headLeaves ? 0 : 1;
  const to = far === null ? from : stops[far]?.headLeaves ? 0 : 1;
  return from + part * (to - from);
}
