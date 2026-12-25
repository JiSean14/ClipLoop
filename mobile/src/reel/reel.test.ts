import type { Clip } from '@/data/library';
import { bytesFor, frameOf, itemOf, move, remove, shapeOf, startOf, totalMs, trim, turnAll, turnOne, turnsForCopy } from './reel';

const clip = (id: string, wide = false, more: Partial<Clip> = {}): Clip => ({
  id, sessionId: 's', fileName: `${id}.mp4`, startedAt: 0, lengthMs: 15_000,
  width: wide ? 3840 : 2160, height: wide ? 2160 : 3840, turns: 0, bytes: 15e6, cutShort: false, savedAt: null, ...more,
});
const reel = (...clips: Clip[]) => clips.map((one) => itemOf(one, one.id));
const keys = (items: readonly { key: string }[]) => items.map(({ key }) => key).join('');

test('the shape is what most clips are, and the first decides a tie', () => {
  expect(shapeOf(reel(clip('a'), clip('b', true), clip('c', true)))).toBe('wide');
  expect(shapeOf(reel(clip('a'), clip('b', true)))).toBe('tall');
  expect(shapeOf(reel(clip('a', true), clip('b')))).toBe('wide');
  expect(shapeOf(reel(clip('a', true, { turns: 1 })))).toBe('tall');
});

test('turning the reel swaps its shape, and again brings it back', () => {
  const wide = reel(clip('a', true), clip('b', true));
  expect(frameOf(wide)).toEqual({ width: 3840, height: 2160 });
  expect(frameOf(turnAll(wide))).toEqual({ width: 2160, height: 3840 });
  expect(frameOf(turnAll(turnAll(wide)))).toEqual({ width: 3840, height: 2160 });
});

test('a reel is as large as its largest clip', () => {
  const small = clip('b', false, { width: 1080, height: 1920 });
  expect(frameOf(reel(small, clip('a')))).toEqual({ width: 2160, height: 3840 });
  expect(frameOf(reel(small))).toEqual({ width: 1080, height: 1920 });
});

test('trimming stays inside the clip and leaves a second', () => {
  const items = reel(clip('a'));
  const [cut] = trim(trim(items, 'a', 'fromMs', 4000), 'a', 'toMs', 7000);
  expect([cut.fromMs, cut.toMs]).toEqual([4000, 7000]);
  expect(trim([cut], 'a', 'fromMs', 9000)[0].fromMs).toBe(6000);
  expect(trim([cut], 'a', 'toMs', 0)[0].toMs).toBe(5000);
  expect(trim([cut], 'a', 'toMs', 99_000)[0].toMs).toBe(15_000);
  expect(trim([cut], 'a', 'fromMs', -5)[0].fromMs).toBe(0);
  expect(items[0].fromMs).toBe(0);
});

test('moving and removing', () => {
  const items = reel(clip('a'), clip('b'), clip('c'));
  expect(keys(move(items, 'c', 0))).toBe('cab');
  expect(keys(move(items, 'a', 1))).toBe('bac');
  expect(keys(move(items, 'a', 9))).toBe('bca');
  expect(keys(move(items, 'a', -1))).toBe('abc');
  expect(keys(remove(items, 'b'))).toBe('ac');
  expect([totalMs(items), startOf(items, 2)]).toEqual([45_000, 30_000]);
});

test('only whole clips of one shape and turn are copied without encoding', () => {
  const items = reel(clip('a'), clip('b'));
  expect(turnsForCopy(items)).toBe(0);
  expect(turnsForCopy(turnAll(items))).toBe(1);
  expect(turnsForCopy(turnOne(items, 'a'))).toBeNull();
  expect(turnsForCopy(trim(items, 'a', 'toMs', 9000))).toBeNull();
  expect(turnsForCopy(reel(clip('a'), clip('b', true)))).toBeNull();
  // A 4:3 clip needs black beside it.
  expect(turnsForCopy(reel(clip('a', true, { width: 4000, height: 3000 })))).toBeNull();
  expect(turnsForCopy([])).toBeNull();
});

test('the room needed follows the clip with the most data', () => {
  expect(bytesFor(reel(clip('a'), clip('b', false, { bytes: 30e6 })))).toBeCloseTo(84e6, -5);
});
