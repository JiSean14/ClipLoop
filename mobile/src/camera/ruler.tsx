import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Line } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemedText } from '@/components/themed-text';
import { OUTLINE, TouchTarget } from '@/constants/theme';
import type { Turn } from '@/modules/video-tools';

/** Between two choices. */
export const STEP = 13;
const ALONG: [number, number] = [-6, 6];
const ACROSS: [number, number] = [-12, 12];
/** How far a flick goes on, in seconds at the speed it was let go. */
const REACH = 0.26;
/** How far the ruler can be pulled past its ends, in choices. */
const GIVE = 0.6;
/** How far a finger can move and still tap. */
const TAP = 10;
const LABEL_WIDTH = 48;
const LABEL_TOP = 40;
const LARGEST_LABEL = 1.2;

type Props<T> = {
  label: string;
  choices: readonly T[];
  /** The most used choices have a dot, and off the picture these words below it. A screen reader goes from one to the next. */
  usual: ReadonlyMap<T, string>;
  value: T;
  words: (choice: T) => string;
  onChange: (choice: T) => void;
  line: string;
  marker: string;
  /** Drags are measured along the phone's own sides, whichever way the ruler lies. */
  turn: Turn;
  /** The color behind it, into which its ends fade. None straight on the camera's picture. */
  behind?: string;
};

/** A ruler that slides under a fixed marker. Drag it, flick it, or tap the spot that must come to the marker. */
export function Ruler<T>({ label, choices, usual, value, words, onChange, line, marker, turn, behind }: Props<T>) {
  const last = choices.length - 1;
  const at = Math.max(0, choices.indexOf(value));
  const [width, setWidth] = useState(0);
  const { fontScale } = useWindowDimensions();
  const { place, gesture } = useSliding({ at, last, width, turn, onSlide: (index) => onChange(choices[index]) });

  const slid = useAnimatedStyle(() => ({ transform: [{ translateX: -place.get() * STEP }] }));
  const onPicture = behind === undefined;
  const outline = onPicture && OUTLINE.shape;
  const length = { width: last * STEP };
  const dots = (color: string) =>
    choices.map(
      (choice, index) =>
        usual.has(choice) && <View key={index} style={[styles.dot, { left: index * STEP, backgroundColor: color }]} />,
    );
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: words(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          // From one usual choice to the next, as single ticks would take a screen reader forever.
          const usually = choices.map((choice, index) => (usual.has(choice) ? index : -1)).filter((index) => index >= 0);
          const next = actionName === 'increment' ? usually.find((index) => index > at) : usually.findLast((index) => index < at);
          if (next !== undefined) onChange(choices[next]);
        }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={[styles.ruler, !onPicture && { height: LABEL_TOP + 20 * Math.min(LARGEST_LABEL, Math.max(1, fontScale)) + 2 }]}>
        <Animated.View style={[styles.strip, length, slid]}>
          <View style={[styles.line, { backgroundColor: line }, outline]} />
          <Ticks last={last} color={line} outlined={onPicture} />
          {dots(line)}
          {!onPicture &&
            choices.map((choice, index) => (
              usual.has(choice) && (
                <ThemedText
                  key={index}
                  type="small"
                  themeColor="textSecondary"
                  numberOfLines={1}
                  maxFontSizeMultiplier={LARGEST_LABEL}
                  style={[styles.label, { left: index * STEP - LABEL_WIDTH / 2 }]}>
                  {usual.get(choice)}
                </ThemedText>
              )
            ))}
        </Animated.View>
        {/* The same line and dots once more in the marker's color, seen only up to the marker. */}
        <View style={styles.passed}>
          <Animated.View style={[styles.strip, styles.fromMarker, length, slid]}>
            <View style={[styles.line, { backgroundColor: marker }]} />
            {dots(marker)}
          </Animated.View>
        </View>
        {!onPicture && (
          <>
            <View style={[styles.end, { left: 0, backgroundImage: `linear-gradient(to right, ${behind}, ${behind}00)` }]} />
            <View style={[styles.end, { right: 0, backgroundImage: `linear-gradient(to left, ${behind}, ${behind}00)` }]} />
          </>
        )}
        <View style={[styles.marker, { backgroundColor: marker }, outline]} />
      </View>
    </GestureDetector>
  );
}

const TICK = 8;
/** Room beside the first and the last tick, for the outline. */
const SPARE = 2;

/** All ticks as one dashed line. As a view with a shadow each, they slow down a phone that is just opening the app. */
function Ticks({ last, color, outlined }: { last: number; color: string; outlined: boolean }) {
  const [length, middle] = [last * STEP + 1, TICK / 2 + SPARE];
  return (
    <Svg width={length + 2 * SPARE} height={TICK + 2 * SPARE} style={styles.ticks}>
      {outlined && (
        <Line
          x1={SPARE - 0.5} x2={SPARE + length + 0.5} y1={middle} y2={middle}
          stroke="#000000" strokeOpacity={0.6} strokeWidth={TICK + 1} strokeDasharray={[2, STEP - 2]}
        />
      )}
      <Line
        x1={SPARE} x2={SPARE + length} y1={middle} y2={middle}
        stroke={color} strokeWidth={TICK} strokeDasharray={[1, STEP - 1]}
      />
    </Svg>
  );
}

type Sliding = {
  at: number;
  last: number;
  width: number;
  turn: Turn;
  onSlide: (index: number) => void;
};

/** Along the ruler, from the phone's own sides, for each way the phone can be held. */
const ALONG_RULER: Record<Turn, { x: number; y: number }> = {
  0: { x: 1, y: 0 },
  90: { x: 0, y: 1 },
  180: { x: -1, y: 0 },
  270: { x: 0, y: -1 },
};

/** Where the ruler is, in choices. A finger leads it, and otherwise it follows `at`. */
function useSliding({ at, last, width, turn, onSlide }: Sliding) {
  const place = useSharedValue(at);
  /** Where a drag began. Null while no finger drags. */
  const grabbed = useSharedValue<{ moved: number; place: number } | null>(null);
  const touched = useSharedValue(0);
  /** It slides on after a flick or a tap, and a touch stops it. Not so when another setting moves it. */
  const free = useSharedValue(false);

  // One choice for each picture on the screen at most, always the newest. `sent` is what the app was told last, and
  // `index` can be ahead of it.
  // `mark` is a new object for each choice the app is told, so that the answer to it can be recognized.
  const [mark, setMark] = useState({ index: at });
  const told = useRef({ index: at, sent: at, waiting: 0, onSlide, answered: mark });
  useEffect(() => {
    told.current.onSlide = onSlide;
  });
  const [{ tell, tellNow }] = useState(() => ({
    tell: (index: number) => {
      const now = told.current;
      now.index = index;
      now.waiting ||= requestAnimationFrame(() => {
        now.waiting = 0;
        if (now.index === now.sent) return;
        now.sent = now.index;
        setMark({ index: now.index });
        now.onSlide(now.index);
      });
    },
    /** The last choice counts, also when the panel closes in that moment. */
    tellNow: () => {
      const now = told.current;
      if (!now.waiting) return;
      cancelAnimationFrame(now.waiting);
      now.waiting = 0;
      if (now.index !== now.sent) now.onSlide(now.index);
    },
  }));
  useEffect(() => tellNow, [tellNow]);

  useAnimatedReaction(
    () => Math.min(last, Math.max(0, Math.round(place.get()))),
    (now, before) => {
      if (before !== null && now !== before && grabbed.get()) scheduleOnRN(tell, now);
    },
  );
  useLayoutEffect(() => {
    const now = told.current;
    const answer = now.answered !== mark;
    now.answered = mark;
    // The app took the choice. The finger can be further by now.
    if (answer && at === mark.index) return;
    if (at === now.index && at === now.sent) return;
    now.index = at;
    now.sent = at;
    free.set(false);
    place.set(withTiming(at, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [at, mark, free, place]);

  /** The app hears at once where it will come to rest, so a session that starts meanwhile gets that. */
  const slideTo = useCallback(
    (to: number, duration: number) => {
      'worklet';
      const rest = Math.min(last, Math.max(0, Math.round(to)));
      free.set(true);
      place.set(withTiming(rest, { duration, easing: Easing.out(Easing.cubic) }));
      scheduleOnRN(tell, rest);
    },
    [free, last, place, tell],
  );

  const upright = turn % 180 === 0;
  const along = ALONG_RULER[turn];
  // Only a drag along the ruler moves it, so scrolling past does not change a setting.
  const drag = usePanGesture({
    maxPointers: 1, // Two fingers are a pinch, and the place of the touch would be between them.
    activeOffsetX: upright ? ALONG : undefined,
    failOffsetY: upright ? ACROSS : undefined,
    activeOffsetY: upright ? undefined : ALONG,
    failOffsetX: upright ? undefined : ACROSS,
    onBegin: ({ x }) => {
      'worklet';
      touched.set(x);
      if (free.get()) cancelAnimation(place);
    },
    onActivate: ({ x, translationX, translationY }) => {
      'worklet';
      cancelAnimation(place);
      // Android starts counting only now. On a busy phone the finger is far by then, so that part is added.
      const from = place.get() - (x - touched.get()) / STEP;
      grabbed.set({ moved: translationX * along.x + translationY * along.y, place: from });
    },
    onUpdate: ({ translationX, translationY }) => {
      'worklet';
      const from = grabbed.get();
      if (!from) return;
      const moved = translationX * along.x + translationY * along.y - from.moved;
      place.set(Math.min(last + GIVE, Math.max(-GIVE, from.place - moved / STEP)));
    },
    onDeactivate: ({ translationX, translationY, velocityX, velocityY }) => {
      'worklet';
      const from = grabbed.get();
      if (!from) return;
      grabbed.set(null);
      // Where the finger left, as a quick flick can end without an update in between.
      const left = from.place - (translationX * along.x + translationY * along.y - from.moved) / STEP;
      const speed = -(velocityX * along.x + velocityY * along.y) / STEP;
      slideTo(left + speed * REACH, Math.abs(speed) < 4 ? 120 : 480);
    },
  });
  const tap = useTapGesture({
    maxDistance: TAP,
    onActivate: ({ x }) => {
      'worklet';
      // A quick pinch counts as a tap by the finger that leaves last, as the middle of the two did not move.
      if (Math.abs(x - touched.get()) > TAP) slideTo(place.get(), 120);
      else slideTo(place.get() + (x - width / 2) / STEP, 260);
    },
    onFinalize: ({ canceled }) => {
      'worklet';
      // Stopped by a touch that became neither a tap nor a drag.
      if (canceled && !grabbed.get() && free.get()) slideTo(place.get(), 120);
    },
  });
  return { place, gesture: useCompetingGestures(drag, tap) };
}

const styles = StyleSheet.create({
  // Times run from left to right in every language.
  ruler: { height: TouchTarget.normal, overflow: 'hidden', direction: 'ltr' },
  strip: { position: 'absolute', left: '50%', top: 0, bottom: 0 },
  fromMarker: { left: '100%' },
  passed: { position: 'absolute', left: 0, right: '50%', top: 0, bottom: 0, overflow: 'hidden' },
  line: { position: 'absolute', left: 0, right: 0, top: 34, height: 2 },
  ticks: { position: 'absolute', top: 27 - SPARE, left: -SPARE },
  dot: { position: 'absolute', top: 32, width: 6, height: 6, marginLeft: -3, borderRadius: 3 },
  // Android makes a set line height larger than the letters may get, and then cuts them off.
  label: { position: 'absolute', top: LABEL_TOP, width: LABEL_WIDTH, textAlign: 'center', lineHeight: undefined },
  end: { position: 'absolute', top: 0, bottom: 0, width: 56 },
  marker: { position: 'absolute', left: '50%', top: 8, width: 4, height: 27, marginLeft: -2, borderRadius: 2 },
});
