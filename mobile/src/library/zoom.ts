import type { ClipSize, Line } from './clip-lines';

/** The sums for pinching from one size of clips to the next, apart from the drawing. */

export type Point = { x: number; y: number };
export type Side = {
  /** The logarithm of how much larger the next size is. Below zero it is smaller. */
  log: number;
  /** Where the clip under the fingers comes to lie, in the list's window. */
  to: Point;
  /** How far the list is scrolled then. */
  scroll: number;
  /** Whether what lies above the clips has to leave for it. */
  headLeaves: boolean;
};
export type Plan = {
  /** The clip under the fingers now: in the list's window, and from the first line. */
  from: Point;
  fromLine: number;
  smaller: Side | null;
  larger: Side | null;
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
const tileHeight = ({ lines }: Sized) => lines.find(({ row }) => row)?.row && lines.find((line) => line.row !== null)?.tileHeight;
const lengthOf = (lines: readonly Line[]) => (lines.at(-1)?.top ?? 0) + (lines.at(-1)?.height ?? 0);

export function planZoom(now: Sized, smaller: Sized | null, larger: Sized | null, focus: Point, view: View): Plan | null {
  const { width, height, head, scroll, bottom } = view;
  const clip = clipNear(now.lines, now.size, width, { x: focus.x, y: focus.y + scroll - head });
  const tile = tileHeight(now);
  if (!clip || !tile) return null;
  const from = { x: clip.at.x, y: clip.at.y + head - scroll };

  const side = (next: Sized | null): Side | null => {
    const nextTile = next && tileHeight(next);
    const place = next && placeOf(next.lines, next.size, width, clip);
    if (!next || !nextTile || !place) return null;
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
  return { from, fromLine: clip.at.y, smaller: side(smaller), larger: side(larger) };
}

export type Moment = { side: Side | null; part: number; scale: number };

/** How far the change is, for a pinch given as a logarithm. */
export function momentOf(plan: Plan, pinched: number): Moment {
  'worklet';
  const side = pinched < 0 ? plan.smaller : pinched > 0 ? plan.larger : null;
  return {
    side,
    part: side ? Math.min(1, Math.max(0, pinched / side.log)) : 0,
    scale: Math.exp(pinched),
  };
}

/** Beyond the next size, or where there is none, it gives only a little. */
export function hold(plan: Plan, pinched: number): number {
  'worklet';
  const end = (pinched < 0 ? plan.smaller : plan.larger)?.log ?? 0;
  return Math.abs(pinched) <= Math.abs(end) ? pinched : end + (pinched - end) * 0.15;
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
/** The next size comes in early, and this one leaves once it is there, so it never looks empty. */
export const nextSeen = (part: number) => {
  'worklet';
  return smooth((part - 0.15) / 0.3);
};
export const thisSeen = (part: number) => {
  'worklet';
  return 1 - smooth((part - 0.4) / 0.25);
};
