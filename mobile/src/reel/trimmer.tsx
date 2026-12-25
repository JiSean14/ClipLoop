import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { Radius, SCRIM, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { lengthOf, trim, type ReelItem } from './reel';

const HANDLE = 20;
const HEIGHT = 56;
/** One step of a screen reader. */
const STEP_MS = 500;

type End = 'fromMs' | 'toMs';

const seconds = (ms: number) => String(Math.round(ms / 100) / 10);
export const using = (item: ReelItem) => `Using ${seconds(lengthOf(item))} of ${seconds(item.clip.lengthMs)} sec`;

type Props = {
  item: ReelItem;
  /** While dragging: the piece as it would be, and the point to show. */
  onTry: (item: ReelItem, showMs: number) => void;
  onTrim: (end: End, to: number) => void;
};

/** The whole clip as a strip, with a handle at each end of the part that is used. */
export function Trimmer({ item, onTry, onTrim }: Props) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const [tried, setTried] = useState<ReelItem | null>(null);
  const shown = tried ?? item;
  const { lengthMs } = item.clip;
  const place = (ms: number) => HANDLE + (ms / lengthMs) * Math.max(0, width - 2 * HANDLE);

  const follow = (end: End, moved: number) => {
    const to = item[end] + (moved / Math.max(1, width - 2 * HANDLE)) * lengthMs;
    const [next] = trim([item], item.key, end, to);
    setTried(next);
    onTry(next, next[end]);
  };
  const finish = (end: End) => {
    if (tried) onTrim(end, tried[end]);
    setTried(null);
  };
  const handle = (end: End) => ({
    end,
    value: `${seconds(shown[end])} sec`,
    onMove: (moved: number) => follow(end, moved),
    onEnd: () => finish(end),
    onStep: (direction: number) => onTrim(end, item[end] + direction * STEP_MS),
  });

  return (
    <View style={styles.block}>
      <ThemedText type="strong" style={styles.centered}>
        {using(shown)}
      </ThemedText>
      <View style={styles.bar} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
        <View style={[styles.clip, { backgroundColor: theme.backgroundSelected }]}>
          <Still clip={{ ...item.clip, turns: item.turns }} />
        </View>
        <View style={[styles.unused, { left: HANDLE, width: place(shown.fromMs) - HANDLE }]} />
        <View style={[styles.unused, { left: place(shown.toMs), right: HANDLE }]} />
        <View
          style={[
            styles.used,
            { borderColor: theme.accent, left: place(shown.fromMs), width: place(shown.toMs) - place(shown.fromMs) },
          ]}
        />
        <Handle {...handle('fromMs')} left={place(shown.fromMs) - HANDLE} />
        <Handle {...handle('toMs')} left={place(shown.toMs)} />
      </View>
    </View>
  );
}

type HandleProps = {
  end: End;
  value: string;
  left: number;
  onMove: (moved: number) => void;
  onEnd: () => void;
  onStep: (direction: number) => void;
};

function Handle({ end, value, left, onMove, onEnd, onStep }: HandleProps) {
  const theme = useTheme();
  const first = end === 'fromMs';
  const drag = usePanGesture({
    runOnJS: true,
    // Up and down still scrolls the screen.
    activeOffsetX: [-3, 3],
    failOffsetY: [-16, 16],
    onUpdate: ({ translationX }) => onMove(translationX),
    onFinalize: onEnd,
  });
  // The touch areas reach outwards, so they never cover each other.
  const room = TouchTarget.normal - HANDLE;
  return (
    <GestureDetector gesture={drag}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={first ? 'Start of the clip' : 'End of the clip'}
        accessibilityValue={{ text: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => onStep(actionName === 'increment' ? 1 : -1)}
        style={[styles.touch, first ? { left: left - room, paddingLeft: room } : { left, paddingRight: room }]}>
        <View
          style={[
            styles.handle,
            { backgroundColor: theme.accent },
            first ? styles.leftEnd : styles.rightEnd,
          ]}>
          <View style={[styles.grip, { backgroundColor: theme.onAccent }]} />
        </View>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  block: { gap: Spacing.two },
  centered: { textAlign: 'center' },
  // The touch areas need this room at the sides of the screen.
  bar: { height: HEIGHT, marginHorizontal: TouchTarget.normal - HANDLE },
  clip: { position: 'absolute', left: HANDLE, right: HANDLE, top: 0, bottom: 0, overflow: 'hidden' },
  unused: { position: 'absolute', top: 0, bottom: 0, backgroundColor: SCRIM },
  used: { position: 'absolute', top: 0, bottom: 0, borderTopWidth: 3, borderBottomWidth: 3 },
  touch: { position: 'absolute', top: 0, bottom: 0, width: TouchTarget.normal },
  handle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  leftEnd: { borderTopLeftRadius: Radius.small, borderBottomLeftRadius: Radius.small },
  rightEnd: { borderTopRightRadius: Radius.small, borderBottomRightRadius: Radius.small },
  grip: { width: 3, height: 20, borderRadius: 2 },
});
