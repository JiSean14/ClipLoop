import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { AppState, type FlatList } from 'react-native';
import { GestureStateManager, State, useNativeGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';
import {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { savedClipSize, saveClipSize } from '@/data/clip-size';
import type { Clip } from '@/data/library';
import { CLIP_SIZES, lineAt, linesBySize, type Line } from './clip-lines';
import { afterFrames, everyFrame } from './every-frame';
import { noteStep } from './film-marks';
import { PicturesShown } from './pictures-shown';
import { headSeen, hold, momentOf, planZoom, pointOf, reach, restAt, sizesTo, type Plan, type Point } from './zoom';

/** How far down the date reaches that shows while scrolling. */
const PILL = 44;
const GLIDE = { duration: 220, easing: Easing.out(Easing.cubic) };
/** The longest to wait for the pictures of another size, as one can be missing. */
const PICTURES = 700;
/** How long a size stays over the list that took its place, as the phone does not draw both changes in one frame. */
const OVERLAP = 150;
/** And for how many frames at least, as those of a busy phone take long. */
const FRAMES = 6;
const DRAWN = 3;
/** The list lets go of rows that do not show 50 ms after it is told to. */
const LETS_GO = 60;

type Options = {
  clips: readonly Clip[];
  width: number;
  fontScale: number;
  enabled: boolean;
  scrolled: SharedValue<number>;
  /** The room below the last clip, and beside them. */
  room: { bottom: number; side: number };
};
type Zoom = {
  plan: Plan;
  /** How far down the clips begin in the window. */
  clipTop: number;
  /** The sizes next to this one are drawn first, and the others right after. */
  all: boolean;
  /** The size it came to rest at, once the fingers left. It lies over all others, so only that one stays drawn. */
  only?: number;
};

const sameDay = (one: number, two: number) => new Date(one).toDateString() === new Date(two).toDateString();

/**
 * Pinching changes how many clips fit. The clips follow the fingers through all sizes in one go. The sizes blend
 * into each other with the same clip in the same place, and letting go glides to the nearest one.
 */
export function useClipSizes({ clips, width, fontScale, enabled, scrolled, room }: Options) {
  const list = useRef<FlatList<Line>>(null);
  const [at, setAt] = useState(savedClipSize);
  const [headHeight, setHeadHeight] = useState(0);
  const [height, setHeight] = useState(0);
  const [date, setDate] = useState('');
  const [now, setNow] = useState(() => Date.now());
  // "Today" is another day when the app comes back after midnight.
  useEffect(() => {
    const back = AppState.addEventListener('change', (state) => {
      if (state === 'active') setNow((before) => (sameDay(before, Date.now()) ? before : Date.now()));
    });
    return () => back.remove();
  }, []);
  const linesAt = linesBySize(clips, { width, fontScale, now });
  const size = CLIP_SIZES[at];
  const lines = linesAt(at);

  /** What is drawn over the list during a pinch. */
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [shown] = useState(() => ({ list: new PicturesShown(), sizes: CLIP_SIZES.map(() => new PicturesShown()) }));
  /** The plan of the pinch going on, also before the other sizes are drawn: a quick pinch is over by then. */
  const going = useRef<Plan | null>(null);
  /** Counts the pinches, so what an earlier one still had going does not touch the next. */
  const pinches = useRef(0);
  const phase = useRef<'still' | 'pinching' | 'gliding' | 'settling'>('still');
  /** Which sizes have their pictures, and what to do when the one it glided to has them, and all sizes on the way. */
  const arrived = useRef<{ sizes: Set<number>; then: { sizes: number[]; run: () => void } | null }>({ sizes: new Set(), then: null });
  /** Where the list has to be scrolled to while it takes over. */
  const settleAt = useRef<number | null>(null);
  /** Stops what the end of a change still waits for. */
  const stopSettling = useRef(() => {});
  /** Fingers that came down again before the last change was done. */
  const waiting = useRef<Point | null>(null);
  const plan = useSharedValue<Plan | null>(null);
  /** The pinch as a logarithm, so growing and shrinking feel the same. */
  const pinched = useSharedValue(0);
  const taken = useSharedValue(0);
  const live = useSharedValue(false);
  const first = useSharedValue(0);
  const speed = useSharedValue(0);
  const dateShown = useSharedValue(0);
  const ready = [useSharedValue(0), useSharedValue(0), useSharedValue(0), useSharedValue(0)];
  /** What shows of the pinch: not much of a size whose pictures are not there. */
  const zoomed = useDerivedValue(() => {
    const made = plan.get();
    return made ? reach(made, pinched.get(), ready) : 0;
  });
  const point = useDerivedValue(() => {
    const made = plan.get();
    return made ? pointOf(made, zoomed.get(), ready) : { x: 0, y: 0 };
  });

  /** The lines of a size that will be in the window, or near it. */
  const linesNear = (made: Plan, which: number, margin: number) => {
    const firstLine = headHeight - (made.stops[which]?.scroll ?? 0);
    return linesAt(which).filter(
      ({ top, height: tall }) => firstLine + top + tall > -height * margin && firstLine + top < height * (1 + margin),
    );
  };
  const clipsNear = (made: Plan, which: number) =>
    linesNear(made, which, 0).flatMap(({ row }) => row?.map(({ item }) => item.id) ?? []);

  const start = (focus: Point) => {
    if (phase.current !== 'still') waiting.current = focus;
    if (phase.current !== 'still' || height === 0) return;
    const scroll = Math.max(0, scrolled.get());
    const made = planZoom(
      CLIP_SIZES.map((one, which) => ({ size: one, lines: linesAt(which) })),
      at,
      { x: focus.x - room.side, y: focus.y },
      { width, height, head: headHeight, scroll, bottom: room.bottom },
    );
    if (!made) return;
    phase.current = 'pinching';
    going.current = made;
    pinches.current++;
    arrived.current = { sizes: new Set(), then: null };
    ready.forEach((one) => one.set(0));
    noteStep('start');
    pinched.set(0);
    taken.set(0);
    first.set(0);
    speed.set(0);
    plan.set(made);
    live.set(true);
    dateShown.set(0);
    setZoom({ plan: made, clipTop: Math.max(0, headHeight - scroll), all: false });
    shown.sizes.forEach((pictures, which) => {
      if (which !== at && made.stops[which]) {
        // The phone draws them a little later than it says.
        const soon = () => afterFrames(DRAWN, () => {
          if (going.current === made) appear(which);
        });
        pictures.when(clipsNear(made, which), soon, PICTURES);
      }
    });
  };
  const appear = (which: number) => {
    noteStep(`appear ${which}`);
    const mine = pinches.current;
    // A spring takes at least six frames, where a timing would be over in one on a busy phone.
    ready[which].set(withSpring(1, { duration: 200, dampingRatio: 1, overshootClamping: true, reduceMotion: ReduceMotion.Never }, (finished) => {
      // Not when the next pinch cut it short.
      if (finished) scheduleOnRN(there, which, mine);
    }));
  };
  const there = (which: number, pinchOf: number) => {
    if (pinchOf !== pinches.current) return;
    const { sizes, then } = arrived.current;
    noteStep(`there ${which}`);
    sizes.add(which);
    if (then?.sizes.every((one) => sizes.has(one))) {
      arrived.current.then = null;
      then.run();
    }
  };
  const end = () => {
    noteStep('end');
    phase.current = 'still';
    going.current = null;
    settleAt.current = null;
    stopSettling.current();
    [shown.list, ...shown.sizes].forEach((pictures) => pictures.stop());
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
  const choose = (which: number) => {
    const made = going.current;
    const stop = made?.stops[which];
    noteStep(`choose ${which}`);
    if (!made || !stop || which === made.at) return end();
    const run = () => {
      phase.current = 'settling';
      setZoom((before) => before && { ...before, only: which });
    };
    // A size on the way without its pictures would show the list's new lines through it, not yet in place.
    const sizes = sizesTo(made, which);
    if (sizes.every((one) => arrived.current.sizes.has(one))) run();
    else arrived.current.then = { sizes, run };
  };
  /** Again once the list has its new length, as it could not scroll that far before. */
  const stay = () => {
    if (settleAt.current !== null) list.current?.scrollToOffset({ offset: settleAt.current, animated: false });
  };
  const endSoon = () => {
    stopSettling.current = afterFrames(FRAMES, end);
  };
  /** The list shows the same as what is drawn over it. Only after that shows can the other go, or nothing would for a moment. */
  const handOver = () => {
    noteStep('hand over');
    // It is above zero, and so the list lies where it should, before this can end.
    taken.set(withTiming(1, { duration: OVERLAP, reduceMotion: ReduceMotion.Never }, (finished) => {
      if (finished) scheduleOnRN(endSoon);
    }));
  };
  const isInPlace = () => {
    if (settleAt.current === null || Math.abs(scrolled.get() - settleAt.current) < 1) return true;
    stay();
    return false;
  };
  /** The list has the new size now, below what is drawn over it. It takes over once it is in place, with its pictures. */
  const takeOver = useEffectEvent(() => {
    const made = going.current;
    if (!made || phase.current !== 'settling') return;
    noteStep('list changed');
    stay();
    const waitForPictures = () => {
      noteStep('list in place');
      shown.list.when(clipsNear(made, at), handOver, PICTURES);
    };
    stopSettling.current = everyFrame(isInPlace, waitForPictures, PICTURES);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(takeOver);
    return () => cancelAnimationFrame(frame);
  }, [at]);

  const settling = zoom?.only !== undefined;
  const changeList = useEffectEvent(() => {
    const which = zoom?.only;
    const stop = which === undefined ? null : going.current?.stops[which];
    if (which === undefined || !stop) return;
    noteStep('change');
    settleAt.current = stop.scroll;
    setAt(which);
    saveClipSize(which);
  });
  useEffect(() => {
    if (!settling) return;
    let stop = () => {};
    const timer = setTimeout(() => {
      stop = afterFrames(FRAMES, changeList);
    }, LETS_GO);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [settling]);

  const zooming = zoom !== null;
  const startWaiting = useEffectEvent(() => {
    const focus = waiting.current;
    waiting.current = null;
    if (focus) start(focus);
  });
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (zooming) setZoom((before) => before && { ...before, all: true });
      else startWaiting();
    });
    return () => cancelAnimationFrame(frame);
  }, [zooming]);
  useEffect(() => () => {
    stopSettling.current();
    [shown.list, ...shown.sizes].forEach((pictures) => pictures.stop());
  }, [shown]);

  const scrolling = useNativeGesture({});
  const scrollTag = scrolling.handlerTag;
  const pinch = usePinchGesture({
    enabled,
    onTouchesDown: ({ allTouches }) => {
      if (allTouches.length !== 2) return;
      // Android's list would leap from one finger to the other, so it lets go as soon as there are two.
      GestureStateManager.fail(scrollTag);
      if (live.get()) return;
      const [one, two] = allTouches;
      // Before the pinch counts as one, so the other sizes are ready when it does.
      scheduleOnRN(start, { x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 });
    },
    onTouchesMove: ({ allTouches, handlerTag, state }) => {
      // From the first move on, or the list would take these touches after all.
      if (allTouches.length === 2 && state === State.BEGAN) GestureStateManager.activate(handlerTag);
    },
    // iPhone sends nothing more for two fingers that never became a pinch.
    onTouchesUp: ({ state }) => {
      if (state === State.UNDETERMINED || state === State.BEGAN) scheduleOnRN(cancel);
    },
    onTouchesCancel: ({ state }) => {
      if (state === State.UNDETERMINED || state === State.BEGAN) scheduleOnRN(cancel);
    },
    onUpdate: ({ scale, velocity }) => {
      const made = plan.get();
      if (!made || !live.get()) return;
      // From where the fingers were when the other sizes were ready, so nothing jumps.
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
      const rest = restAt(made, pinched.get(), speed.get());
      pinched.set(withTiming(made.stops[rest]?.log ?? 0, GLIDE, () => scheduleOnRN(choose, rest)));
    },
  });
  // Without this the list's own scrolling would end the pinch.
  const gestures = useSimultaneousGestures(pinch, scrolling);
  /** What lies above the clips makes room, where it has to. */
  const headStyle = useAnimatedStyle(() => {
    const made = plan.get();
    return { opacity: made ? headSeen(made, momentOf(made, zoomed.get())) : 1 };
  });

  /** The other sizes, the nearest first, as each further one lies over it. */
  const others = !zoom
    ? []
    : CLIP_SIZES.map((_, which) => which)
        .filter((which) => {
          const steps = Math.abs(which - zoom.plan.at);
          if (zoom.only !== undefined && which !== zoom.only) return false;
          return steps > 0 && (zoom.all || steps === 1) && zoom.plan.stops[which];
        })
        .sort((one, two) => Math.abs(one - zoom.plan.at) - Math.abs(two - zoom.plan.at))
        .map((which) => ({
          which,
          size: CLIP_SIZES[which],
          lines: linesNear(zoom.plan, which, 0.2),
          firstLine: headHeight - (zoom.plan.stops[which]?.scroll ?? 0),
          clipTop: zoom.plan.stops[which]?.headLeaves ? 0 : zoom.clipTop,
          onShown: shown.sizes[which].tell,
        }));

  const onScroll = (y: number) => {
    const moved = y !== scrolled.get();
    scrolled.set(y);
    if (zoom || !moved) return;
    const top = lineAt(lines, y - headHeight);
    // Not over a heading, which says it already.
    if (!top?.row || !lineAt(lines, y - headHeight + PILL)?.row) {
      dateShown.set(0);
      return;
    }
    if (top.date !== date) setDate(top.date);
    // At once: every bit of scrolling comes here, so a slow start would begin again and again.
    dateShown.set(withSequence(ReduceMotion.Never, withTiming(1, { duration: 0 }), withDelay(900, withTiming(0, { duration: 300 }), ReduceMotion.Never)));
  };

  /** What is under a finger may not be what shows until the change is done. */
  const changing = () => phase.current !== 'still';

  return {
    changing, list, lines, size, headHeight, setHeadHeight, height, setHeight, stay, gestures, headStyle,
    zooming, settling, others, onShown: shown.list.tell, motion: { pinched: zoomed, plan, point, ready, taken }, date, dateShown, onScroll,
  };
}
