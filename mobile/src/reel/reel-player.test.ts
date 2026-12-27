import type { Clip } from '@/data/library';
import { itemOf, split, startOf, trim, turnOne } from './reel';
import { ReelPlayer, type Player } from './reel-player';

jest.mock('@/data/clip-files', () => ({ videoFile: (name: string) => ({ uri: name }) }));

class Fake implements Player {
  currentTime = 0;
  seekTolerance = {};
  timeUpdateEventInterval = 0;
  source: unknown = null;
  playing = false;
  released = false;
  refuse = false;
  listeners: Record<string, (event: never) => void> = {};
  play = () => { this.playing = true; };
  pause = () => { this.playing = false; };
  release = () => { this.released = true; };
  replaceAsync = async (source: unknown) => {
    if (this.refuse) throw new Error('No room for another video');
    this.source = source;
    this.currentTime = 0;
  };
  addListener(name: string, listener: (event: never) => void) { this.listeners[name] = listener; }
  tell(seconds: number) { this.listeners.timeUpdate({ currentTime: seconds } as never); }
  /** Plays on from where it was sent. */
  at(seconds: number) {
    this.tell(this.currentTime);
    this.currentTime = seconds;
    this.tell(seconds);
  }
}
const clip = (id: string): Clip => ({
  id, sessionId: 's', fileName: id, startedAt: 0, lengthMs: 15_000,
  width: 9, height: 16, turns: 0, bytes: 1, cutShort: false, savedAt: null,
});
const items = [itemOf(clip('a'), 'a', 2000, 5000), itemOf(clip('b'), 'b', 1000, 3000), itemOf(clip('c'), 'c', 0, 4000)];
const settle = async () => { for (let turn = 0; turn < 10; turn += 1) await Promise.resolve(); };
const start = async (index = 0) => {
  const fakes: Fake[] = [];
  const player = new ReelPlayer(items, () => fakes[fakes.push(new Fake()) - 1]);
  await settle();
  if (index > 0) {
    player.seek(startOf(items, index));
    await settle();
  }
  return { player, fakes };
};

test('one player waits at the next piece, and takes over without loading', async () => {
  const { player, fakes: [one, two] } = await start();
  expect([one.source, one.currentTime, two.source, two.currentTime]).toEqual(['a', 2, 'b', 1]);
  player.play();
  one.at(3.5);
  expect(player.get()).toMatchObject({ index: 0, atMs: 1500, front: 0 });
  one.at(4.99);
  expect(player.get()).toMatchObject({ index: 1, atMs: 3000, front: 1, playing: true });
  expect([one.playing, two.playing]).toEqual([false, true]);
  await settle();
  expect([one.source, one.currentTime]).toEqual(['c', 0]);
});

test('it stops at the end, and play starts again from the beginning', async () => {
  const { player, fakes: [one] } = await start(2);
  player.play();
  one.at(3.99);
  expect(player.get()).toMatchObject({ index: 2, atMs: 9000, playing: false });
  player.play();
  await settle();
  expect(player.get()).toMatchObject({ index: 0, atMs: 0, playing: true });
});

test('jumping to any point', async () => {
  const { player, fakes } = await start();
  player.seek(6500);
  await settle();
  const { index, front, atMs } = player.get();
  expect([index, atMs, fakes[front].source, fakes[front].currentTime]).toEqual([2, 6500, 'c', 1.5]);
  player.seek(0);
  await settle();
  expect(player.get()).toMatchObject({ index: 0, atMs: 0, playing: false });
});

test('an old time that arrives after a jump changes nothing', async () => {
  const { player, fakes: [one, two] } = await start(2);
  player.play();
  one.at(3.5);
  player.seek(0);
  const front = player.get().front === 0 ? one : two;
  front.tell(8);
  front.listeners.playToEnd({} as never);
  await settle();
  front.tell(8);
  front.listeners.playToEnd({} as never);
  expect(player.get()).toMatchObject({ index: 0, atMs: 0, playing: true });
  front.at(2.5);
  expect(player.get()).toMatchObject({ index: 0, atMs: 500 });
});

test('a jump into a clip that is still loading ends up at the right point', async () => {
  const { player, fakes } = await start();
  player.seek(5500);
  player.seek(8500);
  await settle();
  const { index, front } = player.get();
  expect([index, fakes[front].source, fakes[front].currentTime]).toEqual([2, 'c', 3.5]);
});

test('a phone that cannot hold two videos open still plays them all', async () => {
  const { player, fakes: [one, two] } = await start();
  two.listeners.statusChange({ status: 'error' } as never);
  player.play();
  one.at(5);
  await settle();
  expect(player.get()).toMatchObject({ index: 1, front: 0, playing: true, broken: false });
  expect([one.source, one.playing]).toEqual(['b', true]);
});

test('a clip that cannot be played says so, and the next one can still be seen', async () => {
  const { player, fakes: [one] } = await start();
  one.listeners.statusChange({ status: 'error' } as never);
  expect(player.get()).toMatchObject({ broken: true, playing: false });
  player.seek(3000);
  await settle();
  expect(player.get()).toMatchObject({ index: 1, broken: false });
});

test('closing releases both, and late news changes nothing', async () => {
  const { player, fakes } = await start();
  player.play();
  player.close();
  const before = player.get();
  fakes[0].at(4);
  expect(player.get()).toBe(before);
  expect(fakes.every(({ released }) => released)).toBe(true);
});

test('one piece plays alone, stops at its end, and starts again there', async () => {
  const { player, fakes: [, two] } = await start();
  player.playAlone('b');
  await settle();
  expect(player.get()).toMatchObject({ solo: 'b', index: 1, atMs: 3000, startMs: 3000, endMs: 5000, playing: true });
  two.at(2.99);
  expect(player.get()).toMatchObject({ index: 1, atMs: 5000, playing: false });
  player.play();
  await settle();
  expect(player.get()).toMatchObject({ index: 1, atMs: 3000, playing: true });
  // Sliding stays inside it.
  player.seek(9000);
  expect(player.get()).toMatchObject({ index: 1, atMs: 5000 });
  player.playAll();
  player.seek(9000);
  await settle();
  expect(player.get()).toMatchObject({ solo: null, index: 2, atMs: 9000, endMs: 9000, playing: false });
});

test('changed pieces keep the picture where it is, or show the point that was asked for', async () => {
  const { player, fakes: [one] } = await start();
  player.playAlone('a');
  one.at(3.5);
  player.setItems(turnOne(items, 'a'));
  expect(player.get()).toMatchObject({ atMs: 1500, playing: false, solo: 'a' });
  expect(player.get().turns[player.get().front]).toBe(1);
  player.setItems(trim(items, 'a', 'toMs', 4000), { key: 'a', clipMs: 4000 });
  await settle();
  expect(player.get()).toMatchObject({ atMs: 2000, endMs: 2000 });
  expect(one.currentTime).toBe(4);
});

test('the second part of a split clip needs no loading', async () => {
  const { player, fakes: [one] } = await start();
  player.playAlone('a');
  await settle();
  const load = jest.spyOn(one, 'replaceAsync');
  player.setItems(split(items, 'a', 3500, 'new'), { key: 'new', clipMs: 3500 });
  await settle();
  expect(player.get()).toMatchObject({ index: 1, atMs: 1500, front: 0, solo: 'new', startMs: 1500, endMs: 3000 });
  expect(load).not.toHaveBeenCalled();
});

test('Undo of a split shows the same point of the whole clip, still chosen', async () => {
  const { player } = await start();
  player.playAlone('a');
  await settle();
  player.setItems(split(items, 'a', 3500, 'new'), { key: 'new', clipMs: 3500 });
  player.setItems(items);
  await settle();
  expect(player.get()).toMatchObject({ solo: 'a', index: 0, atMs: 1500, endMs: 3000 });
});

test('taking out one of two copies of a clip does not go to the other copy', async () => {
  const twice = [...items, itemOf(clip('a'), 'again', 2000, 5000)];
  const { player } = await start();
  player.setItems(twice);
  player.playAlone('a');
  await settle();
  player.seek(1000);
  player.setItems(twice.slice(1));
  await settle();
  expect(player.get()).toMatchObject({ solo: null, index: 0, atMs: 0 });
});

test('after a look at a point that is cut off, the picture can go back', async () => {
  const { player, fakes: [one] } = await start();
  player.peek(9000);
  expect(one.currentTime).toBe(9);
  player.seek(player.get().atMs);
  expect(one.currentTime).toBe(2);
});

test('taking out the clip in the picture shows the next one, and an empty reel shows none', async () => {
  const { player } = await start();
  player.playAlone('b');
  player.setItems(items.filter(({ key }) => key !== 'b'));
  await settle();
  expect(player.get()).toMatchObject({ solo: null, index: 1, atMs: 3000, startMs: 0, endMs: 7000 });
  player.setItems([]);
  expect(player.get()).toMatchObject({ index: 0, atMs: 0, endMs: 0, playing: false });
  player.play();
  expect(player.get().playing).toBe(false);
});

test('while a finger slides a close picture is enough, and at rest it is exact', async () => {
  const { player, fakes: [one] } = await start();
  player.seek(1000, true);
  expect(one.seekTolerance).toEqual({ toleranceBefore: 0.5, toleranceAfter: 0.5 });
  player.seek(1000);
  expect(one.seekTolerance).toEqual({ toleranceBefore: 0, toleranceAfter: 0 });
});
