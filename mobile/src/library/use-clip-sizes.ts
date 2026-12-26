import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { FlatList } from 'react-native';
import { useNativeGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { savedClipSize, saveClipSize } from '@/data/clip-size';
import type { Clip } from '@/data/library';
import { CLIP_SIZES, lineAt, linesOf, type Line } from './clip-lines';
import { hold, momentOf, planZoom, type Plan, type Point } from './zoom';

/** How far down the date reaches that shows while scrolling. */
const PILL = 44;
/** The next size stays over the list for so long, while the list draws the same below it. */
const SETTLE = 220;
const GLIDE = { duration: 220, easing: Easing.out(Easing.cubic) };

type Options = {
  clips: readonly Clip[];
  width: number;
  fontScale: number;
  enabled: boolean;
  scrolled: SharedValue<number>;
  /** The room below the last clip, and beside them. */
  room: { bottom: number; side: number };
};

/**
 * Pinching changes how many clips fit. The clips follow the fingers, the next size comes in over them with the
 * same clip in the same place, and letting go glides to the nearer of the two.
 */
export function useClipSizes({ clips, width, fontScale, enabled, scrolled, room }: Options) {
  const list = useRef<FlatList<Line>>(null);
  const [at, setAt] = useState(savedClipSize);
  const [headHeight, setHeadHeight] = useState(0);
  const [height, setHeight] = useState(0);
  const [date, setDate] = useState('');
  const [now] = useState(() => Date.now());
  const sized = (which: number) => {
    const size = CLIP_SIZES[which];
    return size ? { size, lines: linesOf(clips, { size, width, fontScale, now }) } : null;
  };
  const size = CLIP_SIZES[at];
  const lines = linesOf(clips, { size, width, fontScale, now });

  /** What is drawn over the list during a pinch. */
  const [zoom, setZoom] = useState<{ plan: Plan; at: number; clipTop: number } | null>(null);
  const phase = useRef<'still' | 'pinching' | 'gliding' | 'settling'>('still');
  const settling = useRef<{ scroll: number; timer: ReturnType<typeof setTimeout> } | null>(null);
  /** Fingers that came down again before the last change was done. */
  const waiting = useRef<Point | null>(null);
  const plan = useSharedValue<Plan | null>(null);
  /** The pinch as a logarithm, so growing and shrinking feel the same. */
  const pinched = useSharedValue(0);
  const live = useSharedValue(false);
  const first = useSharedValue(0);
  const speed = useSharedValue(0);
  const dateShown = useSharedValue(0);
  useEffect(() => () => clearTimeout(settling.current?.timer), []);

  const start = (focus: Point) => {
    if (phase.current !== 'still') waiting.current = focus;
    if (phase.current !== 'still' || height === 0) return;
    const scroll = scrolled.get();
    const made = planZoom(
      { size, lines },
      sized(at + 1),
      sized(at - 1),
      { x: focus.x - room.side, y: focus.y },
      { width, height, head: headHeight, scroll, bottom: room.bottom },
    );
    if (!made) return;
    phase.current = 'pinching';
    pinched.set(0);
    first.set(0);
    speed.set(0);
    plan.set(made);
    live.set(true);
    dateShown.set(0);
    setZoom({ plan: made, at, clipTop: Math.max(0, headHeight - scroll) });
  };
  const end = () => {
    phase.current = 'still';
    live.set(false);
    pinched.set(0);
    plan.set(null);
    setZoom(null);
  };
  const glide = () => {
    phase.current = 'gliding';
  };
  /** The fingers left before anything could change. */
  const cancel = () => {
    waiting.current = null;
    if (phase.current === 'pinching') end();
  };
  const startWaiting = useEffectEvent(() => {
    const focus = waiting.current;
    waiting.current = null;
    if (focus) start(focus);
  });
  const zooming = zoom !== null;
  useEffect(() => {
    if (zooming) return;
    const frame = requestAnimationFrame(startWaiting);
    return () => cancelAnimationFrame(frame);
  }, [zooming]);
  const choose = (which: 'smaller' | 'larger') => {
    const side = zoom?.plan[which];
    if (!zoom || !side) return end();
    const next = zoom.at + (which === 'smaller' ? 1 : -1);
    phase.current = 'settling';
    settling.current = {
      scroll: side.scroll,
      timer: setTimeout(() => {
        // The list and what lies over it show the same now, and change places in one go.
        settling.current = null;
        end();
      }, SETTLE),
    };
    setAt(next);
    saveClipSize(next);
    requestAnimationFrame(stay);
  };
  /** Again once the list has its new length, as it could not scroll that far before. */
  const stay = () => {
    if (settling.current) list.current?.scrollToOffset({ offset: settling.current.scroll, animated: false });
  };

  const pinch = usePinchGesture({
    enabled,
    // Before the pinch counts as one, so the next size is ready when it does.
    onTouchesDown: ({ allTouches }) => {
      if (allTouches.length !== 2 || live.get()) return;
      const [one, two] = allTouches;
      scheduleOnRN(start, { x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 });
    },
    onUpdate: ({ scale, velocity }) => {
      const made = plan.get();
      if (!made || !live.get()) return;
      // From where the fingers were when the next size was ready, so nothing jumps.
      if (first.get() === 0) first.set(scale);
      speed.set(velocity);
      pinched.set(hold(made, Math.log(scale / first.get())));
    },
    onFinalize: () => {
      const made = plan.get();
      if (!made || !live.get()) {
        scheduleOnRN(cancel);
        return;
      }
      live.set(false);
      scheduleOnRN(glide);
      const { side, part } = momentOf(made, pinched.get());
      const quick = Math.abs(speed.get()) > 0.6;
      const onward = side !== null && speed.get() * side.log > 0;
      // A quick pinch goes on the way it went, a slow one to the nearer size.
      if (side && (quick ? onward && part > 0.1 : part > 0.4)) {
        const which = side.log < 0 ? 'smaller' : 'larger';
        pinched.set(withTiming(side.log, GLIDE, () => scheduleOnRN(choose, which)));
      } else {
        pinched.set(withTiming(0, GLIDE, () => scheduleOnRN(end)));
      }
    },
  });
  // Without this the list's own scrolling would end the pinch.
  const gestures = useSimultaneousGestures(pinch, useNativeGesture({}));
  /** What lies above the clips makes room, where it has to. */
  const headStyle = useAnimatedStyle(() => {
    const made = plan.get();
    const moment = made && momentOf(made, pinched.get());
    return { opacity: moment?.side?.headLeaves ? 1 - moment.part : 1 };
  });

  /** The lines of a neighboring size that will be in the window. */
  const nextSize = (which: 'smaller' | 'larger') => {
    const side = zoom?.plan[which];
    const next = zoom && sized(zoom.at + (which === 'smaller' ? 1 : -1));
    if (!side || !next) return null;
    const firstLine = headHeight - side.scroll;
    const seen = next.lines.filter(
      (line) => firstLine + line.top + line.height > -height * 0.2 && firstLine + line.top < height * 1.2,
    );
    return { which, size: next.size, lines: seen, firstLine, clipTop: side.headLeaves ? 0 : zoom.clipTop };
  };
  const next = [nextSize('smaller'), nextSize('larger')].filter((layer) => layer !== null);

  const onScroll = (y: number) => {
    scrolled.set(y);
    if (zoom) return;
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

  return {
    list, lines, size, headHeight, setHeadHeight, height, setHeight, stay, gestures, headStyle,
    zooming, next, pinched, plan, date, dateShown, onScroll,
  };
}
