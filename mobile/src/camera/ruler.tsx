import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { TouchTarget } from '@/constants/theme';

const EDGE = 12;
const TICKS_BETWEEN = 5;

type Props<T> = {
  label: string;
  choices: readonly T[];
  value: T;
  words: (choice: T) => string;
  onChange: (choice: T) => void;
  line: string;
  marker: string;
};

/** A thin ruler with a dot at each choice. Drag or tap to move the marker. */
export function Ruler<T>({ label, choices, value, words, onChange, line, marker }: Props<T>) {
  const [width, setWidth] = useState(0);
  const last = choices.length - 1;
  const at = Math.max(0, choices.indexOf(value));

  const choose = (index: number) => {
    const next = Math.min(last, Math.max(0, index));
    if (next !== at) onChange(choices[next]);
  };
  const follow = ({ x }: { x: number }) => {
    if (width > 0) choose(Math.round(((x - EDGE) / (width - 2 * EDGE)) * last));
  };
  const drag = usePanGesture({ runOnJS: true, minDistance: 0, onBegin: follow, onUpdate: follow });

  const place = (part: number) => ({ left: EDGE + (width - 2 * EDGE) * part });
  return (
    <GestureDetector gesture={drag}>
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
        <View style={[styles.line, { backgroundColor: line, right: EDGE }]} />
        <View style={[styles.line, { backgroundColor: marker, width: place(at / last).left - EDGE }]} />
        {Array.from({ length: last * TICKS_BETWEEN + 1 }, (_, tick) => (
          <View
            key={tick}
            style={[styles.tick, place(tick / (last * TICKS_BETWEEN)), { backgroundColor: line }]}
          />
        ))}
        {choices.map((_, index) => (
          <View
            key={index}
            style={[styles.dot, place(index / last), { backgroundColor: index <= at ? marker : line }]}
          />
        ))}
        <View style={[styles.marker, place(at / last), { backgroundColor: marker }]} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  ruler: { height: TouchTarget.normal },
  line: { position: 'absolute', left: EDGE, bottom: 12, height: 2 },
  tick: { position: 'absolute', bottom: 13, width: 1, height: 8 },
  dot: { position: 'absolute', bottom: 10, width: 6, height: 6, marginLeft: -3, borderRadius: 3 },
  marker: { position: 'absolute', bottom: 13, width: 4, height: 27, marginLeft: -2, borderRadius: 2 },
});
