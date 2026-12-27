import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { usePanGesture } from 'react-native-gesture-handler';
import Animated from 'react-native-reanimated';

import { SharedStill } from '@/components/still';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { Items } from './reel';
import { CLIP_HEIGHT, RULER_HEIGHT } from './scale';

const TILE = 56;
const STEP = TILE + Spacing.two;
/** This close to the side of the screen, the row moves along. */
const SIDE = 56;

type Lifted = {
  key: string;
  from: number;
  /** Where the row starts on the screen, so that the lifted tile is under the finger. */
  rowLeft: number;
  x: number;
};

type Options = {
  items: Items;
  width: number;
  /** The clip at a point of the screen. */
  itemAt: (x: number) => number;
  onLift: () => void;
  onMove: (key: string, to: number) => void;
};

/** Hold a clip to pick it up. All clips are then small tiles, so any place is close by. */
export function useMover({ items, width, itemAt, onLift, onMove }: Options) {
  const [lifted, setLifted] = useState<Lifted | null>(null);
  const [slid, setSlid] = useState(0);
  const to = lifted
    ? Math.min(items.length - 1, Math.max(0, Math.floor((lifted.x + slid - lifted.rowLeft) / STEP)))
    : -1;

  const hold = usePanGesture({
    runOnJS: true,
    activateAfterLongPress: 250,
    onActivate: ({ x }) => {
      const from = itemAt(x);
      const item = items[from];
      if (!item) return;
      onLift();
      setSlid(0);
      setLifted({ key: item.key, from, x, rowLeft: x - (from + 0.5) * STEP });
    },
    onUpdate: ({ x }) => setLifted((now) => now && { ...now, x }),
    onFinalize: ({ canceled }) => {
      if (!canceled && lifted && to !== lifted.from) onMove(lifted.key, to);
      setLifted(null);
    },
  });

  const direction = !lifted ? 0 : lifted.x < SIDE ? -1 : lifted.x > width - SIDE ? 1 : 0;
  const rowLeft = lifted?.rowLeft ?? 0;
  const rowWidth = items.length * STEP;
  useEffect(() => {
    if (direction === 0) return;
    const [least, most] = [Math.min(0, rowLeft - width / 2), Math.max(0, rowLeft + rowWidth - width / 2)];
    const timer = setInterval(() => setSlid((now) => Math.min(most, Math.max(least, now + direction * 7))), 16);
    return () => clearInterval(timer);
  }, [direction, rowLeft, rowWidth, width]);

  return { hold, row: lifted && { ...lifted, slid, to } };
}

type RowProps = { items: Items; width: number; row: NonNullable<ReturnType<typeof useMover>['row']> };

export function MoverRow({ items, width, row: { from, to, rowLeft, slid, x } }: RowProps) {
  const theme = useTheme();
  const placeOf = (index: number) => {
    if (index > from && index <= to) return index - 1;
    if (index < from && index >= to) return index + 1;
    return index;
  };
  return (
    <View style={styles.row} pointerEvents="none">
      {items.map((item, index) => {
        const isLifted = index === from;
        const left = isLifted ? x - TILE / 2 : rowLeft - slid + index * STEP;
        if (left < -2 * STEP || left > width + STEP) return null;
        return (
          // The others make room. Only that is animated, not the row moving along.
          <Animated.View
            key={item.key}
            style={[
              styles.tile,
              { left, backgroundColor: theme.backgroundSelected, transform: [{ translateX: isLifted ? 0 : (placeOf(index) - index) * STEP }] },
              { transitionProperty: 'transform', transitionDuration: 150 },
              isLifted && [styles.lifted, { borderColor: theme.accent }],
            ]}>
            <SharedStill clip={{ ...item.clip, turns: item.turns }} fine={false} />
          </Animated.View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: StyleSheet.absoluteFill,
  tile: {
    position: 'absolute',
    top: RULER_HEIGHT + (CLIP_HEIGHT - TILE) / 2,
    width: TILE,
    height: TILE,
    borderRadius: Radius.small,
    overflow: 'hidden',
  },
  lifted: { zIndex: 1, elevation: 6, borderWidth: 3, top: RULER_HEIGHT - 8 },
});
