import { useRef, useState } from 'react';
import type { FlatList } from 'react-native';
import { useNativeGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { savedClipSize, saveClipSize } from '@/data/clip-size';
import type { Clip } from '@/data/library';
import { CLIP_SIZES, lineAt, linesOf, sameClipAt, type Line } from './clip-lines';

/** How far to pinch for the next size. */
const STEP = 1.25;
/** How far down the date reaches that shows while scrolling. */
const PILL = 44;

type Options = { clips: readonly Clip[]; width: number; fontScale: number; enabled: boolean; scrolled: SharedValue<number> };

/** Pinching changes how many clips fit, and keeps the clip under the fingers where it is. */
export function useClipSizes({ clips, width, fontScale, enabled, scrolled }: Options) {
  const list = useRef<FlatList<Line>>(null);
  const [at, setAt] = useState(savedClipSize);
  const [headHeight, setHeadHeight] = useState(0);
  const [date, setDate] = useState('');
  const goal = useRef<{ offset: number; until: number } | null>(null);
  const [now] = useState(() => Date.now());
  const size = CLIP_SIZES[at];
  const linesFor = (which: number) => linesOf(clips, { size: CLIP_SIZES[which], width, fontScale, now });
  const lines = linesFor(at);

  const step = (by: 1 | -1, focusY: number) => {
    const next = at + by;
    if (!CLIP_SIZES[next]) return;
    const y = scrolled.get() + focusY - headHeight;
    const moved = sameClipAt(lines, linesFor(next), y);
    goal.current = moved === null ? null : { offset: Math.max(0, moved + headHeight - focusY), until: Date.now() + 500 };
    setAt(next);
    saveClipSize(next);
  };
  /** Once the list has its new length, or it could not scroll that far. */
  const stay = () => {
    const to = goal.current;
    goal.current = null;
    // The length also changes for other reasons, such as a deleted clip.
    if (to && Date.now() < to.until) list.current?.scrollToOffset({ offset: to.offset, animated: false });
  };

  const from = useSharedValue(1);
  const grown = useSharedValue(1);
  const pinch = usePinchGesture({
    enabled,
    onActivate: () => from.set(1),
    onUpdate: ({ scale, focalY }) => {
      const change = scale / from.get();
      // The rows give a little with the fingers before they change.
      grown.set(Math.min(1.06, Math.max(0.94, 1 + (change - 1) * 0.2)));
      if (change < STEP && change > 1 / STEP) return;
      from.set(scale);
      scheduleOnRN(step, change > 1 ? -1 : 1, focalY);
    },
    onFinalize: () => grown.set(withTiming(1, { duration: 160 })),
  });
  // Without this the list's own scrolling would end the pinch.
  const gestures = useSimultaneousGestures(pinch, useNativeGesture({}));
  const growing = useAnimatedStyle(() => ({ transform: [{ scale: grown.get() }] }));

  const dateShown = useSharedValue(0);
  const onScroll = (y: number) => {
    scrolled.set(y);
    const top = lineAt(lines, y - headHeight);
    // Not over a heading, which says it already.
    if (!top?.row || !lineAt(lines, y - headHeight + PILL)?.row) {
      dateShown.set(0);
      return;
    }
    if (top.date !== date) setDate(top.date);
    // At once: every bit of scrolling comes here, so a slow start would begin again and again.
    dateShown.set(withSequence(withTiming(1, { duration: 0 }), withDelay(900, withTiming(0, { duration: 300 }))));
  };

  return { list, lines, size, headHeight, setHeadHeight, stay, gestures, growing, date, dateShown, onScroll };
}
