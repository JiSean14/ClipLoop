import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, useCompetingGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler';

import { OnVideo, Radius, TouchTarget } from '@/constants/theme';

const EDGE = 10;

type Props = {
  label: string;
  /** Spoken by screen readers. */
  words: string;
  /** 0 to 1. */
  value: number;
  /** How far one step of a screen reader goes. */
  step: number;
  onChange: (value: number) => void;
};

/** Moves with the finger, and reports once it is let go. */
export function Slider({ label, words, value, step, onChange }: Props) {
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState<number | null>(null);
  const partAt = (x: number) =>
    width > 2 * EDGE ? Math.min(1, Math.max(0, (x - EDGE) / (width - 2 * EDGE))) : 0;

  const drag = usePanGesture({
    runOnJS: true,
    activeOffsetX: [-4, 4],
    onUpdate: ({ x }) => setHeld(partAt(x)),
    onDeactivate: ({ x }) => onChange(partAt(x)),
    onFinalize: () => setHeld(null),
  });
  const tap = useTapGesture({ runOnJS: true, onActivate: ({ x }) => onChange(partAt(x)) });
  const gesture = useCompetingGestures(drag, tap);
  const left = EDGE + (held ?? value) * Math.max(0, width - 2 * EDGE);

  return (
    <GestureDetector gesture={gesture}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: words }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) =>
          onChange(Math.min(1, Math.max(0, value + (actionName === 'increment' ? step : -step))))
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={styles.slider}>
        <View style={[styles.line, styles.rest]} />
        <View style={[styles.line, styles.done, { width: Math.max(0, left - EDGE) }]} />
        <View style={[styles.knob, { left: left - EDGE }]} />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  slider: { height: TouchTarget.normal, justifyContent: 'center' },
  line: { position: 'absolute', left: EDGE, height: 4, borderRadius: 2 },
  rest: { right: EDGE, backgroundColor: OnVideo.line },
  done: { backgroundColor: OnVideo.text },
  knob: { position: 'absolute', width: 20, height: 20, borderRadius: Radius.full, backgroundColor: OnVideo.text },
});
