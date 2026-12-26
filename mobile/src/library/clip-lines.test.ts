import { dateInName } from '@/data/clip-actions';
import type { Clip } from '@/data/library';
import { dayWords } from '@/format';
import { CLIP_SIZES, lineAt, linesOf, sameClipAt } from './clip-lines';

jest.mock('@/modules/video-tools', () => ({}));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-media-library', () => ({}));
jest.mock('expo-file-system', () => ({ Paths: {}, File: class {}, Directory: class {} }));

const now = new Date(2026, 11, 26, 10).getTime();
const on = (day: number, month = 11, year = 2026) => new Date(year, month, day, 12).getTime();
const clip = (id: string, startedAt: number) => ({ id, startedAt }) as Clip;
/** Newest first, over four days in two months. */
const clips = [26, 25, 11].flatMap((day) => Array.from({ length: 9 }, (_, n) => clip(`${day}-${n}`, on(day)))).concat(clip('old', on(3, 10)));
const lines = (size: number) => linesOf(clips, { size: CLIP_SIZES[size], width: 337, fontScale: 1, now });

test('days are named as in a gallery', () => {
  expect(dayWords(on(26), now)).toBe('Today');
  expect(dayWords(on(25), now)).toBe('Yesterday');
  expect(dayWords(on(11), now)).not.toContain('2026');
  expect(dayWords(on(11, 11, 2025), now)).toContain('2025');
});

test('every size shows every clip once under its date, and the smallest groups by month', () => {
  CLIP_SIZES.forEach((_, size) => {
    const shown = lines(size).flatMap(({ row }) => row?.map(({ item }) => item.id) ?? []);
    expect(shown).toEqual(clips.map(({ id }) => id));
    expect(lines(size).filter(({ row }) => !row)).toHaveLength(size === 3 ? 2 : 4);
  });
});

test('lines follow each other without gaps', () => {
  CLIP_SIZES.forEach((_, size) => {
    lines(size).reduce((bottom, { top, height }) => {
      expect(top).toBeCloseTo(bottom);
      return top + height;
    }, 0);
  });
  expect(lineAt(lines(1), -1)).toBeUndefined();
  expect(lineAt(lines(1), 1e6)).toEqual(lines(1).at(-1));
  expect(lineAt([], 5)).toBeUndefined();
});

test('the clip under the fingers keeps its place when the size changes', () => {
  for (const before of lines(1).filter(({ row }) => row)) {
    for (const size of [0, 2, 3]) {
      const y = sameClipAt(lines(1), lines(size), before.top + 5);
      const found = lineAt(lines(size), y ?? -1);
      expect(found?.row?.map(({ item }) => item.id)).toContain(before.row?.[0].item.id);
    }
  }
  expect(sameClipAt(lines(1), lines(2), -50)).toBeNull();
});

test('the day is read from the names phones and chat apps use, and nothing else', () => {
  expect(dateInName('VID_20261211_184800.mp4', now)).toBe(new Date(2026, 11, 11, 18, 48).getTime());
  expect(dateInName('20261211_184800.mp4', now)).toBe(new Date(2026, 11, 11, 18, 48).getTime());
  expect(dateInName('VID-20261211-WA0003.mp4', now)).toBe(on(11));
  for (const name of ['1000012345.mp4', 'VID_20261311_000000.mp4', 'VID_20271211_000000.mp4', '120261211999.mp4', null, undefined]) {
    expect(dateInName(name, now)).toBeNull();
  }
});
