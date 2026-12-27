import '../../test-support/animations';

import { act, renderHook } from '@testing-library/react-native';
import type { VideoPlayer } from 'expo-video';

import type { PlayerState, ReelPlayer } from './reel-player';
import { PX_PER_MS } from './scale';
import { useFollow } from './use-follow';

type Scroll = { contentOffset: { x: number } };
let mockHand: { onBeginDrag: () => void; onScroll: (event: Scroll) => void; onEndDrag: () => void };
let mockFrame: (info: { timeSincePreviousFrame: number }) => void;

Object.assign(jest.requireMock<object>('react-native-reanimated'), {
  useAnimatedScrollHandler: (handlers: typeof mockHand) => { mockHand = handlers; },
  useFrameCallback: (frame: typeof mockFrame) => {
    mockFrame = frame;
    return { setActive: () => {} };
  },
});

/** Only says where it is. The real one is tested by itself. */
function fakePlayer() {
  let state = { atMs: 0, playing: false, startMs: 0, endMs: 10_000 } as PlayerState;
  const listeners = new Set<() => void>();
  const set = (change: Partial<PlayerState>) => {
    state = { ...state, ...change };
    listeners.forEach((listener) => listener());
  };
  return {
    set,
    get: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    pause: () => set({ playing: false }),
    seek: jest.fn((atMs: number) => set({ atMs: Math.min(state.endMs, Math.max(state.startMs, atMs)) })),
  };
}

const start = async () => {
  const player = fakePlayer();
  const { result } = await renderHook(() => useFollow(player as unknown as ReelPlayer<VideoPlayer>));
  const slideTo = (atMs: number) => mockHand.onScroll({ contentOffset: { x: atMs * PX_PER_MS } });
  return { player, at: result.current.at, comeToRest: result.current.comeToRest, slideTo };
};
const later = (ms: number) => act(async () => { await jest.advanceTimersByTimeAsync(ms); });
/** Plays on for a few pictures. */
const frames = (count: number) => { for (let n = 0; n < count; n += 1) mockFrame({ timeSincePreviousFrame: 16 }); };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('the picture follows a slide, and is exact once the timeline rests', async () => {
  const { player, slideTo } = await start();
  await act(async () => { mockHand.onBeginDrag(); slideTo(3000); });
  await later(20);
  expect(player.seek).toHaveBeenLastCalledWith(3000, true);
  await act(async () => { mockHand.onEndDrag(); slideTo(4000); });
  await later(500);
  expect(player.seek).toHaveBeenLastCalledWith(4000);
});

test('a slide past the end comes back', async () => {
  const { at, slideTo } = await start();
  await act(async () => { mockHand.onBeginDrag(); slideTo(14_000); mockHand.onEndDrag(); });
  await later(500);
  expect(at.get()).toBe(10_000);
});

test('the timeline follows the video again when Android never said that the finger left', async () => {
  const { player, at, slideTo } = await start();
  await act(async () => { mockHand.onBeginDrag(); slideTo(2000); });
  await later(1000);
  await act(async () => player.set({ playing: true }));
  await act(async () => player.set({ atMs: 2100 }));
  frames(5);
  expect(at.get()).toBeGreaterThan(2000);
});

test('a slide ends where it is when the finger grabs something else', async () => {
  const { player, at, comeToRest, slideTo } = await start();
  await act(async () => { mockHand.onBeginDrag(); slideTo(2000); });
  await later(20);
  await act(async () => comeToRest());
  expect(player.seek).toHaveBeenLastCalledWith(2000);
  await act(async () => player.set({ atMs: 5000 }));
  expect(at.get()).toBe(5000);
});

test('a picture drawn late does not take the timeline back to where it played', async () => {
  const { player, at } = await start();
  await act(async () => { player.set({ playing: true }); player.set({ atMs: 8000 }); });
  frames(30);
  await act(async () => { player.pause(); player.set({ atMs: 1000 }); });
  frames(1);
  expect(at.get()).toBe(1000);
});
