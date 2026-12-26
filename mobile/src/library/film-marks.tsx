import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import type { Zooming } from './clip-line';
import { momentOf, seen } from './zoom';

/** Only in the app that `.github/scripts/pinch-film.py` films. Never set in a build or an update. */
export const isFilmed = process.env.EXPO_PUBLIC_FILM === '1';

const SIZES = [0, 1, 2, 3];

/**
 * Bars at the edge that say what the app itself thinks shows: how ready each size is, how much of each it shows, and
 * whether the list took over. The last one never rests, so the film has a frame for every one the phone draws.
 */
export function FilmMarks({ pinched, plan, ready, taken }: Zooming) {
  const beat = useSharedValue(0);
  useEffect(() => {
    beat.set(withRepeat(withTiming(1, { duration: 400 }), -1, true));
  }, [beat]);
  return (
    <View pointerEvents="none" style={styles.marks}>
      {SIZES.map((size) => <Bar key={size} color="blue" of={() => {
        'worklet';
        return ready[size].get();
      }} />)}
      {SIZES.map((size) => <Bar key={size} color="red" of={() => {
        'worklet';
        const now = plan.get();
        return now ? seen(now, momentOf(now, pinched.get()), size, ready) : 0;
      }} />)}
      <Bar color="green" of={() => {
        'worklet';
        return taken.get();
      }} />
      <Bar color="black" of={() => {
        'worklet';
        return beat.get();
      }} />
    </View>
  );
}

function Bar({ of, color }: { of: () => number; color: string }) {
  const grown = useAnimatedStyle(() => ({ transform: [{ scaleX: Math.max(0.01, of()) }] }));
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
