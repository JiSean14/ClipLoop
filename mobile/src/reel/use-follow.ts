import type { VideoPlayer } from 'expo-video';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { ScrollView } from 'react-native';
import {
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useFrameCallback,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN, scheduleOnUI } from 'react-native-worklets';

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
  /** How far the list is scrolled, whoever did it: also a screen reader. */
  const seen = useSharedValue(player.get().atMs * PX_PER_MS);
  /** Which slide moves the timeline, or 0 when it follows the player. */
  const slide = useSharedValue(0);
  const slides = useSharedValue(0);
  const looked = useSharedValue(0);
  /** Where the player last said it was, and when. Null while it does not play. */
  const told = useSharedValue<{ atMs: number; time: number; endMs: number } | null>(null);
  const hand = useRef({ slide: 0, down: false, atMs: 0 });
  const rest = useRef<ReturnType<typeof setTimeout>>(undefined);

  /** The player leads again. A slide that began since then stays, and says so itself in a moment. */
  const letFollow = () => {
    clearTimeout(rest.current);
    const ended = hand.current.slide;
    scheduleOnUI(() => {
      'worklet';
      if (slide.get() === ended) slide.set(0);
    });
    hand.current = { slide: 0, down: false, atMs: 0 };
  };

  useEffect(() => {
    let before = player.get();
    const follow = () => {
      const now = player.get();
      const starts = now.playing && !before.playing;
      const moved = now.atMs !== before.atMs || now.playing !== before.playing;
      before = now;
      // Android does not always tell when a finger that slid is gone. Play must work then too.
      if (starts && hand.current.slide) {
        clearTimeout(rest.current);
        slide.set(0);
        hand.current = { slide: 0, down: false, atMs: 0 };
      }
      if (!moved || hand.current.slide) return;
      told.set(now.playing ? { atMs: now.atMs, time: Date.now(), endMs: now.endMs } : null);
      if (!now.playing) at.set(withTiming(now.atMs, { duration: MOVE_MS }));
    };
    const stop = player.subscribe(follow);
    return () => {
      stop();
      clearTimeout(rest.current);
    };
  }, [player, at, slide, told]);

  // The player speaks 20 times a second. In between the timeline moves on by itself, and is gently corrected.
  const { setActive } = useFrameCallback(({ timeSincePreviousFrame }) => {
    const last = told.get();
    if (!last || slide.get()) return;
    const expected = last.atMs + Math.min(LONGEST_SILENCE_MS, Date.now() - last.time);
    const next = at.get() + (timeSincePreviousFrame ?? 0);
    const off = expected - next;
    // A clip further away is a short glide, not a jump.
    at.set(Math.abs(off) > 400 ? next + off * 0.25 : Math.min(last.endMs, next + off * 0.1));
  }, false);
  useEffect(() => setActive(playing), [playing, setActive]);

  useAnimatedReaction(
    () => at.get(),
    (now) => {
      if (!slide.get()) scrollTo(list, now * PX_PER_MS, 0, false);
    },
  );

  /** Ends a slide where it is now: when it stopped by itself, or when the finger does something else. */
  const comeToRest = () => {
    if (!hand.current.slide) return;
    const now = at.get();
    letFollow();
    player.seek(now);
    // Slid past the clip that plays alone, or the end of the reel.
    const { atMs } = player.get();
    if (atMs !== now) at.set(withTiming(atMs, { duration: MOVE_MS }));
  };
  const waitForRest = () => {
    clearTimeout(rest.current);
    hand.current.atMs = at.get();
    rest.current = setTimeout(() => {
      if (hand.current.down) return;
      // The app was busy, and the news of the last movement is still to come.
      if (at.get() !== hand.current.atMs) waitForRest();
      else comeToRest();
    }, REST_MS);
  };
  const begin = (which: number) => {
    clearTimeout(rest.current);
    hand.current = { slide: which, down: true, atMs: 0 };
    told.set(null);
    player.pause();
  };
  const moveTo = (which: number, atMs: number) => {
    // Late news from before it came to rest.
    if (hand.current.slide !== which) return;
    player.seek(atMs, true);
    waitForRest();
  };
  const letGo = () => {
    if (!hand.current.slide) return;
    hand.current.down = false;
    waitForRest();
  };

  const onScroll = useAnimatedScrollHandler({
    onBeginDrag: () => {
      slides.set(slides.get() + 1);
      slide.set(slides.get());
      scheduleOnRN(begin, slides.get());
    },
    onScroll: ({ contentOffset }) => {
      seen.set(contentOffset.x);
      if (!slide.get()) return;
      const now = Math.max(0, Math.round(contentOffset.x / PX_PER_MS));
      at.set(now);
      if (Date.now() - looked.get() < LOOK_MS) return;
      looked.set(Date.now());
      scheduleOnRN(moveTo, slide.get(), now);
    },
    onEndDrag: () => {
      scheduleOnRN(letGo);
    },
  });
  return { list, at, seen, comeToRest, onScroll };
}
