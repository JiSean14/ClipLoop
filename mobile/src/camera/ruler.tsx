import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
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
const LABEL_WIDTH = 48;

type Props<T> = {
  label: string;
  choices: readonly T[];
  /** The most used choices have a dot, and off the picture these words below it. */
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
          const next = Math.min(last, Math.max(0, at + (actionName === 'increment' ? 1 : -1)));
          if (next !== at) onChange(choices[next]);
        }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={[styles.ruler, !onPicture && styles.withLabels]}>
        <Animated.View style={[styles.strip, length, slid]}>
          <View style={[styles.line, { backgroundColor: line }, outline]} />
          {choices.map((_, index) => (
            <View key={index} style={[styles.tick, { left: index * STEP, backgroundColor: line }, outline]} />
          ))}
          {dots(line)}
          {!onPicture &&
            choices.map((choice, index) => (
              usual.has(choice) && (
                <ThemedText
                  key={index}
                  type="small"
                  themeColor="textSecondary"
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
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

type Sliding = {
  at: number;
  last: number;
  width: number;
  turn: Turn;
  onSlide: (index: number) => void;
};

/** Where the ruler is, in choices. A finger leads it, and otherwise it follows `at`. */
function useSliding({ at, last, width, turn, onSlide }: Sliding) {
  const place = useSharedValue(at);
  /** A finger moved it, so what passes the marker is chosen. Not so when another setting moves it. */
  const byHand = useSharedValue(false);
  const grabbed = useSharedValue<{ x: number; place: number } | null>(null);
  const forward = useSharedValue(1);

  // One choice for each picture on the screen at most, always the newest. A flick passes many.
  const told = useRef({ index: at, waiting: 0, onSlide });
  useEffect(() => {
    told.current.onSlide = onSlide;
  });
  const tell = useCallback((index: number) => {
    const now = told.current;
    now.index = index;
    now.waiting ||= requestAnimationFrame(() => {
      now.waiting = 0;
      now.onSlide(now.index);
    });
  }, []);
  useEffect(() => {
    const now = told.current;
    return () => {
      // The last choice counts, also when the panel closes in that moment.
      if (!now.waiting) return;
      cancelAnimationFrame(now.waiting);
      now.waiting = 0;
      now.onSlide(now.index);
    };
  }, []);

  useAnimatedReaction(
    () => Math.min(last, Math.max(0, Math.round(place.get()))),
    (now, before) => {
      if (before !== null && now !== before && byHand.get()) scheduleOnRN(tell, now);
    },
  );
  useLayoutEffect(() => {
    if (at === told.current.index) return;
    told.current.index = at;
    byHand.set(false);
    place.set(withTiming(at, { duration: 220, easing: Easing.out(Easing.cubic) }));
  }, [at, byHand, place]);

  const slideTo = useCallback(
    (to: number, duration: number) => {
      'worklet';
      byHand.set(true);
      place.set(
        withTiming(Math.min(last, Math.max(0, Math.round(to))), { duration, easing: Easing.out(Easing.cubic) }),
      );
    },
    [byHand, last, place],
  );

  const upright = turn % 180 === 0;
  // Only a drag along the ruler moves it, so scrolling past does not change a setting.
  const drag = usePanGesture({
    activeOffsetX: upright ? ALONG : undefined,
    failOffsetY: upright ? ACROSS : undefined,
    activeOffsetY: upright ? undefined : ALONG,
    failOffsetX: upright ? undefined : ACROSS,
    onBegin: () => {
      'worklet';
      if (byHand.get()) cancelAnimation(place); // Touching it stops a flick.
    },
    onActivate: ({ x }) => {
      'worklet';
      cancelAnimation(place);
      byHand.set(true);
      grabbed.set({ x, place: place.get() });
    },
    onUpdate: ({ x }) => {
      'worklet';
      const from = grabbed.get();
      if (!from) return;
      const next = Math.min(last + GIVE, Math.max(-GIVE, from.place - (x - from.x) / STEP));
      if (next !== place.get()) forward.set(next > place.get() ? 1 : -1);
      place.set(next);
    },
    onDeactivate: ({ velocityX, velocityY }) => {
      'worklet';
      grabbed.set(null);
      // The speed is along the phone's sides, so only its size is used. The ruler knows which way it went.
      const speed = Math.abs(upright ? velocityX : velocityY) / STEP;
      slideTo(place.get() + forward.get() * speed * REACH, speed < 4 ? 120 : 480);
    },
  });
  const tap = useTapGesture({
    onActivate: ({ x }) => {
      'worklet';
      slideTo(place.get() + (x - width / 2) / STEP, 260);
    },
    onFinalize: ({ canceled }) => {
      'worklet';
      // Stopped by a touch that became neither a tap nor a drag.
      if (canceled && !grabbed.get() && byHand.get()) slideTo(place.get(), 120);
    },
  });
  return { place, gesture: useCompetingGestures(drag, tap) };
}

const styles = StyleSheet.create({
  ruler: { height: TouchTarget.normal, overflow: 'hidden' },
  withLabels: { height: 60 },
  strip: { position: 'absolute', left: '50%', top: 0, bottom: 0 },
  fromMarker: { left: '100%' },
  passed: { position: 'absolute', left: 0, right: '50%', top: 0, bottom: 0, overflow: 'hidden' },
  line: { position: 'absolute', left: 0, right: 0, top: 34, height: 2 },
  tick: { position: 'absolute', top: 27, width: 1, height: 8 },
  dot: { position: 'absolute', top: 32, width: 6, height: 6, marginLeft: -3, borderRadius: 3 },
  label: { position: 'absolute', top: 40, width: LABEL_WIDTH, textAlign: 'center' },
  end: { position: 'absolute', top: 0, bottom: 0, width: 56 },
  marker: { position: 'absolute', left: '50%', top: 8, width: 4, height: 27, marginLeft: -2, borderRadius: 2 },
});
