import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';

import { OUTLINE, TouchTarget } from '@/constants/theme';
import type { Turn } from '@/modules/video-tools';

/** Room at both ends, for a thumb. */
export const RULER_EDGE = 12;
const TICKS_BETWEEN = 5;
const ALONG: [number, number] = [-6, 6];
const ACROSS: [number, number] = [-12, 12];

type Props<T> = {
  label: string;
  choices: readonly T[];
  value: T;
  words: (choice: T) => string;
  onChange: (choice: T) => void;
  line: string;
  marker: string;
  /** Drags are measured along the phone's own sides, whichever way the ruler lies. */
  turn: Turn;
  /** Straight on the camera's picture. */
  onPicture?: boolean;
};

/** A thin ruler with a dot at each choice. Drag or tap to move the marker. */
export function Ruler<T>({ label, choices, value, words, onChange, line, marker, turn, onPicture }: Props<T>) {
  const [width, setWidth] = useState(0);
  const last = choices.length - 1;
  const at = Math.max(0, choices.indexOf(value));

  const choose = (index: number) => {
    const next = Math.min(last, Math.max(0, index));
    if (next !== at) onChange(choices[next]);
  };
  const follow = ({ x }: { x: number }) => {
    if (width > 0) choose(Math.round(((x - RULER_EDGE) / (width - 2 * RULER_EDGE)) * last));
  };
  const upright = turn % 180 === 0;
  // Only a drag along the ruler moves it, so scrolling past does not change a setting.
  const drag = usePanGesture({
    runOnJS: true,
    activeOffsetX: upright ? ALONG : undefined,
    failOffsetY: upright ? ACROSS : undefined,
    activeOffsetY: upright ? undefined : ALONG,
    failOffsetX: upright ? undefined : ACROSS,
    onUpdate: follow,
  });
  const tap = useTapGesture({ runOnJS: true, onActivate: follow });
  const gesture = useCompetingGestures(drag, tap);

  const outline = onPicture && OUTLINE.shape;
  const place = (part: number) => ({ left: RULER_EDGE + (width - 2 * RULER_EDGE) * part });
  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: words(value) }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) =>
          choose(at + (actionName === 'increment' ? 1 : -1))
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={styles.ruler}>
        <View style={[styles.line, { backgroundColor: line, right: RULER_EDGE }, outline]} />
        <View style={[styles.line, { backgroundColor: marker, width: place(at / last).left - RULER_EDGE }]} />
        {Array.from({ length: last * TICKS_BETWEEN + 1 }, (_, tick) => (
          <View
            key={tick}
            style={[styles.tick, place(tick / (last * TICKS_BETWEEN)), { backgroundColor: line }, outline]}
          />
        ))}
        {choices.map((_, index) => (
          <View
            key={index}
            style={[styles.dot, place(index / last), { backgroundColor: index <= at ? marker : line }]}
          />
        ))}
        <View style={[styles.marker, place(at / last), { backgroundColor: marker }, outline]} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  ruler: { height: TouchTarget.normal },
  line: { position: 'absolute', left: RULER_EDGE, bottom: 12, height: 2 },
  tick: { position: 'absolute', bottom: 13, width: 1, height: 8 },
  dot: { position: 'absolute', bottom: 10, width: 6, height: 6, marginLeft: -3, borderRadius: 3 },
  marker: { position: 'absolute', bottom: 13, width: 4, height: 27, marginLeft: -2, borderRadius: 2 },
});
