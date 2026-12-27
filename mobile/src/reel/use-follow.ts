import { useEffect, useRef, useSyncExternalStore } from 'react';
import {
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import type { ScrollView } from 'react-native';
import type { VideoPlayer } from 'expo-video';
import { scheduleOnRN } from 'react-native-worklets';

import type { ReelPlayer } from './reel-player';
import { PX_PER_MS } from './scale';

export const MOVE_MS = 200;
/** How often the picture follows a sliding finger. Faster and it would never finish finding one. */
const LOOK_MS = 80;
/** Without a movement for this long, the timeline has come to rest. */
const REST_MS = 180;
/** A player that is silent for longer is waiting, so the timeline waits as well. */
const LONGEST_SILENCE_MS = 200;

/** Keeps the timeline and the picture at the same point, whichever of the two is moved. */
export function useFollow(player: ReelPlayer<VideoPlayer>) {
  const playing = useSyncExternalStore(player.subscribe, () => player.get().playing);
  const list = useAnimatedRef<ScrollView>();
  /** The point under the line, in the reel's own time. */
  const at = useSharedValue(player.get().atMs);
  const sliding = useSharedValue(false);
  const looked = useSharedValue(0);
  /** Where the player last said it was, and when. */
  const told = useSharedValue({ atMs: 0, time: 0, endMs: 0 });
  const hand = useRef({ down: false, moving: false });
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    let before = player.get();
    const follow = () => {
      const now = player.get();
      const moved = now.atMs !== before.atMs || now.playing !== before.playing;
      before = now;
      if (!moved || hand.current.moving) return;
      if (now.playing) told.set({ atMs: now.atMs, time: Date.now(), endMs: now.endMs });
      else at.set(withTiming(now.atMs, { duration: MOVE_MS }));
    };
    const stop = player.subscribe(follow);
    return () => {
      stop();
      clearTimeout(rest.current);
    };
  }, [player, at, told]);

  // The player speaks 20 times a second. In between the timeline moves on by itself, and is gently corrected.
  const { setActive } = useFrameCallback(({ timeSincePreviousFrame }) => {
    if (sliding.get()) return;
    const { atMs, time, endMs } = told.get();
    const expected = atMs + Math.min(LONGEST_SILENCE_MS, Date.now() - time);
    const next = at.get() + (timeSincePreviousFrame ?? 0);
    const off = expected - next;
    at.set(Math.min(endMs, Math.abs(off) > 400 ? expected : next + off * 0.1));
  }, false);
  useEffect(() => setActive(playing), [playing, setActive]);

  useAnimatedReaction(
    () => at.get(),
    (now) => {
      if (!sliding.get()) scrollTo(list, now * PX_PER_MS, 0, false);
    },
  );

  const waitForRest = () => {
    clearTimeout(rest.current);
    rest.current = setTimeout(() => {
      if (hand.current.down) return;
      hand.current.moving = false;
      sliding.set(false);
      const { startMs, endMs } = player.get();
      const now = at.get();
      player.seek(now);
      // Slid past the clip that plays alone, or the end of the reel.
      if (now < startMs || now > endMs) at.set(withTiming(player.get().atMs, { duration: MOVE_MS }));
    }, REST_MS);
  };
  const begin = () => {
    clearTimeout(rest.current);
    hand.current = { down: true, moving: true };
    player.pause();
  };
  const slide = (atMs: number) => {
    // Late news from before it came to rest.
    if (!hand.current.moving) return;
    player.seek(atMs, true);
    waitForRest();
  };
  const letGo = () => {
    hand.current.down = false;
    waitForRest();
  };

  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      sliding.set(true);
      scheduleOnRN(begin);
    },
    onScroll: ({ contentOffset }) => {
      if (!sliding.get()) return;
      const now = Math.max(0, contentOffset.x / PX_PER_MS);
      at.set(now);
      if (Date.now() - looked.get() < LOOK_MS) return;
      looked.set(Date.now());
      scheduleOnRN(slide, now);
    },
    onEndDrag: () => {
      scheduleOnRN(letGo);
    },
  });
  return { list, at, onScroll };
}
