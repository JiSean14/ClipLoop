import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { Radius, Spacing } from '@/constants/theme';
import type { Turn } from '@/modules/video-tools';

const FAR = 12;

/** Away from the ground, along the phone's own sides. */
const UP: Record<Turn, { activeOffsetX?: number; activeOffsetY?: number }> = {
  0: { activeOffsetY: -FAR },
  90: { activeOffsetX: FAR },
  180: { activeOffsetY: FAR },
  270: { activeOffsetX: -FAR },
};

type Props = { turn: Turn; look: ViewStyle; onOpen: () => void; children?: ReactNode };

/** Pull it up or tap it to open the settings. The pull also works on what lies below it. */
export function PullBar({ turn, look, onOpen, children }: Props) {
  const { activeOffsetX, activeOffsetY } = UP[turn];
  const pull = usePanGesture({ runOnJS: true, activeOffsetX, activeOffsetY, onActivate: onOpen });
  return (
    <GestureDetector gesture={pull}>
      <View style={children !== undefined && styles.fill}>
        <Pressable accessibilityRole="button" accessibilityLabel="All settings" onPress={onOpen} style={[styles.handle, turn !== 0 && styles.atEdge]}>
          <View style={[styles.bar, look]} />
        </Pressable>
        {children}
      </View>
    </GestureDetector>
  );
}

export const BAR_HEIGHT = 20;

const styles = StyleSheet.create({
  fill: { flex: 1 },
  handle: { height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  // Sideways it lies at the phone's edge, so the finger gets more room, most of it above the bar.
  atEdge: { height: 48, justifyContent: 'flex-end', paddingBottom: Spacing.three },
  bar: { width: 32, height: 3, borderRadius: Radius.full },
});
