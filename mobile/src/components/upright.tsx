import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Turn } from '@/modules/video-tools';

type Props = { turn: Turn; children: ReactNode; style?: StyleProp<ViewStyle> };

/**
 * Fills its parent and lays its content out for a phone held at `turn`. The screen itself never
 * turns, so this also works when the phone's rotation lock is on.
 */
export function Upright({ turn, children, style }: Props) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const sideways = turn === 90 || turn === 270;
  const box =
    size && sideways
      ? {
          width: size.height,
          height: size.width,
          left: (size.width - size.height) / 2,
          top: (size.height - size.width) / 2,
        }
      : { width: '100%' as const, height: '100%' as const, left: 0, top: 0 };
  return (
    <View
      pointerEvents="box-none"
      style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout } }) => setSize({ width: layout.width, height: layout.height })}>
      <View
        pointerEvents="box-none"
        style={[styles.box, box, { transform: [{ rotate: `${turn}deg` }] }, style]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ box: { position: 'absolute' } });
