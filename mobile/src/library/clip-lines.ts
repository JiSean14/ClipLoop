import type { Clip } from '@/data/library';
import { dayWords, monthWords } from '@/format';
import { rowsOf, type Tile } from './rows';

/** From large to small. Pinching moves one step at a time. */
export const CLIP_SIZES = [
  { id: 'large', columns: 1, height: 220, gap: 8, words: true, by: 'day' },
  { id: 'mosaic', columns: null, height: 112, gap: 8, words: true, by: 'day' },
  { id: 'small', columns: 4, height: null, gap: 6, words: false, by: 'day' },
  { id: 'smallest', columns: 6, height: null, gap: 4, words: false, by: 'month' },
] as const;
export type ClipSize = (typeof CLIP_SIZES)[number];
export const USUAL_SIZE = 1;

export type Line = { key: string; top: number; height: number; date: string } & (
  | { row: null }
  | { row: Tile<Clip>[]; tileHeight: number }
);

type Space = { size: ClipSize; width: number; fontScale: number; now: number };

const DATE_HEIGHT = 44;

/** Rows of clips under their dates. Every height is known, so the list can stay in place when the size changes. */
export function linesOf(clips: readonly Clip[], { size, width, fontScale, now }: Space): Line[] {
  const words = size.by === 'day' ? dayWords : monthWords;
  const groups: { date: string; clips: Clip[] }[] = [];
  for (const clip of clips) {
    const date = words(clip.startedAt, now);
    if (groups.at(-1)?.date === date) groups.at(-1)?.clips.push(clip);
    else groups.push({ date, clips: [clip] });
  }

  const tileHeight = size.height ?? (width - (size.columns - 1) * size.gap) / size.columns;
  const lines: Line[] = [];
  let top = 0;
  const add = (line: { key: string; date: string } & ({ row: null } | { row: Tile<Clip>[]; tileHeight: number }), height: number) => {
    lines.push({ ...line, top, height });
    top += height;
  };
  for (const { date, clips: ofDate } of groups) {
    add({ key: `date ${date}`, date, row: null }, DATE_HEIGHT * Math.min(1.5, Math.max(1, fontScale)));
    const rows = size.columns === null ? rowsOf(ofDate, fontScale > 1.5) : evenRows(ofDate, size.columns);
    for (const row of rows) add({ key: row[0].item.id, date, row, tileHeight }, tileHeight + size.gap);
  }
  return lines;
}

function evenRows(clips: readonly Clip[], columns: number): Tile<Clip>[][] {
  const rows: Tile<Clip>[][] = [];
  for (let next = 0; next < clips.length; next += columns) {
    rows.push(clips.slice(next, next + columns).map((item) => ({ item, wide: false })));
  }
  return rows;
}

/** The line at this height, or the last one above it. */
export function lineAt(lines: readonly Line[], y: number): Line | undefined {
  let [low, high] = [0, lines.length - 1];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (lines[middle].top <= y) low = middle;
    else high = middle - 1;
  }
  return y < 0 ? undefined : lines[low];
}

/** Where the clip under the fingers lies after the size changed. `y` counts from the first line. */
export function sameClipAt(before: readonly Line[], after: readonly Line[], y: number): number | null {
  const line = lineAt(before, y);
  if (!line) return null;
  const id = line.row?.[0].item.id;
  const now = id
    ? after.find(({ row }) => row?.some(({ item }) => item.id === id))
    : after.find(({ date }) => date === line.date);
  if (!now) return null;
  return now.top + Math.min(1, (y - line.top) / line.height) * now.height;
}
