import { Plus } from 'lucide-react-native';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { OnVideo, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { lengthOf, type Items, type ReelItem } from './reel';

const SIZE = 72;
const STEP = SIZE + Spacing.two;

type Props = {
  items: Items;
  chosen: string | undefined;
  onChoose: (key: string) => void;
  onMove: (key: string, to: number) => void;
  onAdd: () => void;
};

/** The reel's clips in order. Hold one to drag it to another place. */
export function Strip({ items, chosen, onChoose, onMove, onAdd }: Props) {
  const theme = useTheme();
  const list = useRef<ComponentRef<typeof ScrollView>>(null);
  const [drag, setDrag] = useState<{ key: string; moved: number } | null>(null);
  const from = items.findIndex(({ key }) => key === drag?.key);
  const to = drag ? Math.min(items.length - 1, Math.max(0, from + Math.round(drag.moved / STEP))) : -1;
  const at = items.findIndex(({ key }) => key === chosen);

  useEffect(() => {
    if (at >= 0) list.current?.scrollTo({ x: Math.max(0, (at - 1) * STEP), animated: true });
  }, [at]);

  /** The others make room for the one being dragged. */
  const shift = (index: number) => {
    if (!drag || from < 0) return 0;
    if (index === from) return drag.moved;
    if (index > from && index <= to) return -STEP;
    if (index < from && index >= to) return STEP;
    return 0;
  };

  return (
    <ScrollView
      ref={list}
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}>
      {items.map((item, index) => (
        <Tile
          key={item.key}
          item={item}
          place={`Clip ${index + 1} of ${items.length}`}
          chosen={item.key === chosen}
          lifted={item.key === drag?.key}
          shift={shift(index)}
          onPress={() => onChoose(item.key)}
          onDrag={(moved) => setDrag({ key: item.key, moved })}
          onDrop={() => {
            if (drag && to !== from) onMove(drag.key, to);
            setDrag(null);
          }}
        />
      ))}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add clips"
        onPress={onAdd}
        style={[styles.tile, styles.plus, { borderColor: theme.border }]}>
        <Plus size={24} color={theme.text} />
      </Pressable>
    </ScrollView>
  );
}

type TileProps = {
  item: ReelItem;
  place: string;
  chosen: boolean;
  lifted: boolean;
  shift: number;
  onPress: () => void;
  onDrag: (moved: number) => void;
  onDrop: () => void;
};

function Tile({ item, place, chosen, lifted, shift, onPress, onDrag, onDrop }: TileProps) {
  const theme = useTheme();
  const hold = usePanGesture({
    runOnJS: true,
    activateAfterLongPress: 250,
    onActivate: () => onDrag(0),
    onUpdate: ({ translationX }) => onDrag(translationX),
    onFinalize: onDrop,
  });
  const length = `${Math.round(lengthOf(item) / 100) / 10}`;
  return (
    <GestureDetector gesture={hold}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${place}, ${length} sec`}
        accessibilityState={{ selected: chosen }}
        onPress={onPress}
        style={[
          styles.tile,
          { backgroundColor: theme.backgroundSelected, transform: [{ translateX: shift }] },
          lifted && styles.lifted,
        ]}>
        <Still clip={{ ...item.clip, turns: item.turns }} />
        <View style={styles.length}>
          <ThemedText type="small" maxFontSizeMultiplier={1.4} style={styles.onVideo}>
            {length}
          </ThemedText>
        </View>
        {chosen && <View style={[styles.ring, { borderColor: theme.accent }]} />}
      </Pressable>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  strip: { paddingHorizontal: Spacing.three, gap: Spacing.two },
  tile: { width: SIZE, height: SIZE, borderRadius: Radius.small, overflow: 'hidden' },
  plus: { borderWidth: 2, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  lifted: { zIndex: 1, elevation: 6, opacity: 0.9 },
  length: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    paddingHorizontal: 6,
    borderRadius: Radius.small,
    backgroundColor: OnVideo.shade,
  },
  onVideo: { color: OnVideo.text },
  ring: { ...StyleSheet.absoluteFill, borderWidth: 3, borderRadius: Radius.small },
});
