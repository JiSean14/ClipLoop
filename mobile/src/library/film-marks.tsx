import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withRepeat, withTiming, type SharedValue } from 'react-native-reanimated';

import type { Zooming } from './clip-line';
import { momentOf, seen } from './zoom';

/** Only in the app that `.github/scripts/pinch-film.py` films. Never set in a build or an update. */
export const isFilmed = process.env.EXPO_PUBLIC_FILM === '1';

/** Writes in the phone's log what a list that drew nothing thinks of itself. */
export function noteList(list: unknown, text: string) {
  if (!isFilmed) return;
  const inside = (list as { _listRef?: { state?: { cellsAroundViewport?: object }; _scrollMetrics?: object } } | null)?._listRef;
  console.warn('NUDGE', text, JSON.stringify([inside?.state?.cellsAroundViewport, inside?._scrollMetrics]));
}

const COLORS = ['blue', 'blue', 'blue', 'blue', 'red', 'red', 'red', 'red', 'green', 'black'];

/**
 * Bars at the edge that say what the app itself thinks shows: how ready each size is, how much of each it shows, and
 * whether the list took over. The last one never rests, so the film has a frame for every one the phone draws.
 */
export function FilmMarks({ pinched, plan, ready, solid, taken }: Zooming) {
  const beat = useSharedValue(0);
  useEffect(() => {
    beat.set(withRepeat(withTiming(1, { duration: 400 }), -1, true));
  }, [beat]);
  // As values of their own: a style does not notice what changes inside a function that it calls.
  const bars = useDerivedValue(() => {
    const now = plan.get();
    const all: number[] = [];
    for (const one of ready) all.push(one.get());
    for (let size = 0; size < ready.length; size++) all.push(now ? seen(now, momentOf(now, pinched.get()), size, ready, solid) : 0);
    all.push(taken.get(), beat.get());
    return all;
  });
  return (
    <View pointerEvents="none" style={styles.marks}>
      {COLORS.map((color, place) => (
        <Bar key={place} {...{ bars, color, place }} />
      ))}
    </View>
  );
}

function Bar({ bars, color, place }: { bars: Readonly<SharedValue<number[]>>; color: string; place: number }) {
  const grown = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.01, bars.get()[place]) }] }));
  return (
    <View style={styles.slot}>
      <Animated.View style={[styles.bar, { backgroundColor: color }, grown]} />
    </View>
  );
}

const styles = StyleSheet.create({
  marks: { position: 'absolute', right: 0, top: 60, width: 12 },
  slot: { height: 24, backgroundColor: 'white' },
  bar: { height: 22, width: 12, transformOrigin: 'left' },
});
