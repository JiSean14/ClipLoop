import type { Clip } from '@/data/library';
import type { Measurements } from '@/modules/video-tools';
import { choose, lengthsFor, type Measured } from './choose';

const clip = (id: string, more: Partial<Clip> = {}): Clip => ({
  id, sessionId: 's', fileName: `${id}.mp4`, startedAt: Number(id.slice(1)), lengthMs: 15_000,
  width: 2160, height: 3840, turns: 0, bytes: 1, cutShort: false, savedAt: null, ...more,
});
/** `at` gives what differs from a plain good moment, by time in seconds. */
const measured = (one: Clip, at: (seconds: number) => Partial<Record<keyof Measurements, number>> = () => ({})): Measured => {
  const looks = Array.from({ length: Math.floor(one.lengthMs / 100) }, (_, index) => ({
    light: 0.5, sharp: 0.6, shiftX: 0, shiftY: 0, movement: 0.02, sound: 0.05, ...at(index / 10), atMs: index * 100,
  }));
  const list = (name: keyof Measurements) => looks.map((look) => look[name]);
  return {
    clip: one,
    measured: {
      atMs: list('atMs'), light: list('light'), sharp: list('sharp'), shiftX: list('shiftX'),
      shiftY: list('shiftY'), movement: list('movement'), sound: list('sound'),
    },
  };
};
const twelve = Array.from({ length: 12 }, (_, index) => clip(`c${index}`));
const seconds = ({ moments }: ReturnType<typeof choose>) =>
  moments.reduce((sum, { fromMs, toMs }) => sum + toMs - fromMs, 0) / 1000;
const used = ({ moments }: ReturnType<typeof choose>) => moments.map((moment) => moment.clip.id);

test('12 clips give a 30-second edit from every clip, in order', () => {
  const choice = choose(twelve.map((one) => measured(one)), 30);
  expect(seconds(choice)).toBeCloseTo(30);
  expect(used(choice)).toEqual(twelve.map(({ id }) => id));
  expect(choice).toMatchObject({ weak: 0, allWeak: false });
});

test.each([15, 60] as const)('%s seconds from 12 clips, in pieces of 2 to 5 seconds', (length) => {
  const choice = choose(twelve.map((one) => measured(one)), length);
  expect(Math.abs(seconds(choice) - length)).toBeLessThan(length / 10);
  for (const { fromMs, toMs, clip: { lengthMs } } of choice.moments) {
    expect(toMs - fromMs).toBeGreaterThanOrEqual(2000);
    expect(toMs - fromMs).toBeLessThanOrEqual(5000);
    expect(fromMs).toBeGreaterThanOrEqual(0);
    expect(toMs).toBeLessThanOrEqual(lengthMs);
  }
});

test('the moment with the most movement is used', () => {
  const [moment] = choose(
    [measured(clip('c0'), (at) => ({ movement: at >= 8 && at < 13 ? 0.2 : 0.01 })), ...twelve.slice(1).map((one) => measured(one))],
    30,
  ).moments;
  expect(moment.fromMs).toBeGreaterThanOrEqual(8000);
  expect(moment.toMs).toBeLessThanOrEqual(13_000);
});

test('dark, blurry and shaky clips are left out and counted', () => {
  const bad = [
    measured(twelve[2], () => ({ light: 0.03 })),
    measured(twelve[5], () => ({ sharp: 0.2 })),
    measured(twelve[7], (at) => ({ shiftX: Math.round(at * 10) % 2 === 0 ? 0.06 : -0.06 })),
    { clip: twelve[9], measured: null },
  ];
  const choice = choose(twelve.map((one) => bad.find((b) => b.clip === one) ?? measured(one)), 30);
  expect(choice).toMatchObject({ weak: 3, unread: 1, allWeak: false });
  expect(used(choice)).toEqual(['c0', 'c1', 'c3', 'c4', 'c6', 'c8', 'c10', 'c11']);
  expect(seconds(choice)).toBeCloseTo(30);
});

test('when no clip can be looked through, the middle of each is used', () => {
  const choice = choose(twelve.slice(0, 3).map((one) => ({ clip: one, measured: null })), 15);
  expect(choice).toMatchObject({ weak: 0, unread: 3, moments: [{ fromMs: 5000 }, {}, {}] });
});

test('a short clip is used from its start, also when its first picture comes a little late', () => {
  const late = measured(clip('c0', { lengthMs: 1500 }));
  late.measured!.atMs = late.measured!.atMs.map((at) => at + 33);
  const choice = choose([late, ...twelve.slice(1, 3).map((one) => measured(one))], 15);
  expect(choice).toMatchObject({ weak: 0, moments: [{ fromMs: 0, toMs: 1500 }, {}, {}] });
});

test('a steady pan is not a shake', () => {
  expect(choose(twelve.map((one) => measured(one, () => ({ shiftX: 0.07 }))), 30).weak).toBe(0);
});

test('a clip that is dark only at the start is used from its good part', () => {
  const choice = choose(twelve.slice(0, 3).map((one) => measured(one, (at) => ({ light: at < 9 ? 0.02 : 0.5 }))), 15);
  expect(choice.weak).toBe(0);
  for (const { fromMs } of choice.moments) expect(fromMs).toBeGreaterThanOrEqual(8000);
});

test('when everything is weak, the middle of each is used', () => {
  const choice = choose(twelve.slice(0, 3).map((one) => measured(one, () => ({ light: 0.01 }))), 15);
  expect(choice.allWeak).toBe(true);
  expect(choice.moments[0]).toMatchObject({ fromMs: 5000, toMs: 10_000 });
});

test('too few clips give a shorter edit, never the same moment twice', () => {
  const choice = choose(twelve.slice(0, 3).map((one) => measured(one)), 60);
  expect(seconds(choice)).toBe(15);
});

test('a session with few clips still gets a place', () => {
  const many = Array.from({ length: 60 }, (_, index) => measured(clip(`c${index}`)));
  const other = measured(clip('c60', { sessionId: 'other' }));
  const choice = choose([...many, other], 15);
  expect(used(choice)).toContain('c60');
  expect(choice.moments).toHaveLength(7);
  expect(used(choice)).toEqual([...used(choice)].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1))));
});

test('short clips give what they have and the others make up for it', () => {
  const choice = choose([measured(clip('c0', { lengthMs: 1500 })), ...twelve.slice(1, 7).map((one) => measured(one))], 30);
  expect(choice.moments[0]).toMatchObject({ fromMs: 0, toMs: 1500 });
  expect(seconds(choice)).toBeCloseTo(30, 0);
});

test('only lengths the clips can fill are offered', () => {
  expect(lengthsFor(twelve)).toEqual([15, 30, 60]);
  expect(lengthsFor(twelve.slice(0, 6))).toEqual([15, 30]);
  expect(lengthsFor(twelve.slice(0, 2))).toEqual([15]);
});

test('a plain room, where every picture looks soft, is not called blurry', () => {
  const soft = twelve.map((one, index) => measured(one, () => ({ sharp: 0.2 + 0.002 * index })));
  expect(choose(soft, 30)).toMatchObject({ weak: 0, allWeak: false });
});

test('blurry clips are found even when most of them are, but not in a plain room of another session', () => {
  const most = twelve.map((one, index) => measured(one, () => ({ sharp: index < 7 ? 0.1 : 0.45 })));
  expect(choose(most, 30).weak).toBe(7);
  const mixed = twelve.map((one, index) =>
    index < 4 ? measured({ ...one, sessionId: 'plain' }, () => ({ sharp: 0.24 })) : measured(one),
  );
  expect(choose(mixed, 30).weak).toBe(0);
});

test('every clip that was left out comes with a reason and a piece to add', () => {
  const clips = Array.from({ length: 20 }, (_, index) => clip(`c${index}`)).map((one, index) => {
    if (index === 1) return measured(one, () => ({ light: 0.03 }));
    if (index === 2) return measured(one, () => ({ sharp: 0.2 }));
    if (index === 3) return measured(one, (at) => ({ shiftX: Math.round(at * 10) % 2 === 0 ? 0.06 : -0.06 }));
    return index === 4 ? { clip: one, measured: null } : measured(one);
  });
  const { leftOut, moments } = choose(clips, 30);
  expect(moments.length + leftOut.length).toBe(20);
  expect(leftOut.slice(0, 4).map(({ clip: { id }, why }) => `${id} ${why}`)).toEqual([
    'c1 dark', 'c2 blurry', 'c3 shaky', 'c4 unread',
  ]);
  expect(leftOut.slice(4).map(({ why }) => why)).toEqual(['full']);
  for (const { fromMs, toMs } of leftOut) {
    expect(fromMs).toBeGreaterThanOrEqual(0);
    expect(toMs - fromMs).toBe(2000);
  }
});
