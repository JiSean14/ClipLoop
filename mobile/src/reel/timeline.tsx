import type { VideoPlayer } from 'expo-video';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedReaction, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemedText } from '@/components/themed-text';
import { clock } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import { MoverRow, useMover } from './mover';
import { Frame, lengthWords, Piece, type End, type Held } from './piece';
import { lengthOf, startOf, totalMs, trim, type Items, type ReelItem } from './reel';
import type { ReelPlayer } from './reel-player';
import { PX_PER_MS, RULER_HEIGHT, TIMELINE_HEIGHT } from './scale';
import { MOVE_MS, useFollow } from './use-follow';

/** Between two marks of the ruler. Every second one is a number. */
const MARK_MS = 2500;

type Props = {
  items: Items;
  player: ReelPlayer<VideoPlayer>;
  onChoose: (key: string | null) => void;
  onMove: (key: string, to: number) => void;
  onTrim: (key: string, end: End, ms: number) => void;
};

/** The reel's clips as film strips that slide under a line. Tap one to choose it, or hold it to move it. */
export function Timeline({ items, player, onChoose, onMove, onTrim }: Props) {
  const theme = useTheme();
  const screen = useWindowDimensions().width;
  const [width, setWidth] = useState(screen);
  const chosenKey = useSyncExternalStore(player.subscribe, () => player.get().solo);
  const chosenAt = items.findIndex(({ key }) => key === chosenKey);
  const chosen = items.at(chosenAt < 0 ? items.length : chosenAt);
  const { list, at, seen, comeToRest, onScroll } = useFollow(player);
  const [first] = useState(() => ({ x: player.get().atMs * PX_PER_MS, y: 0 }));

  /** Which screenful is under the line, so that only what is close by is drawn. */
  const [screenful, setScreenful] = useState(() => Math.round(first.x / width));
  useAnimatedReaction(
    () => Math.round(seen.get() / width),
    (now, before) => {
      if (now !== before) scheduleOnRN(setScreenful, now);
    },
  );
  const around = (screens: number) => ({ from: (screenful - screens) * width, to: (screenful + screens) * width });
  const [drawn, near] = [around(2.5), around(1.25)];

  const held = useSharedValue<Held | null>(null);
  const settling = useSharedValue(1);
  const [tried, setTried] = useState<{ end: End; ms: number } | null>(null);
  useEffect(() => {
    const now = held.get();
    if (!now) return;
    // The cut is made: bring it to the line. After anything else, such as Undo, there is nothing to bring.
    if (chosen?.[now.end] !== now.ms) return held.set(null);
    settling.set(
      withTiming(0, { duration: MOVE_MS }, (finished) => {
        if (finished) held.set(null);
      }),
    );
  }, [chosen, held, settling]);

  const { hold, row } = useMover({
    items,
    width,
    itemAt: (x) => {
      const ms = at.get() + (x - width / 2) / PX_PER_MS;
      return items.findIndex((item, index) => ms >= startOf(items, index) && ms < startOf(items, index) + lengthOf(item));
    },
    onLift: () => {
      comeToRest();
      player.pause();
    },
    onMove,
  });

  const total = totalMs(items);
  const starts = items.map((_, index) => startOf(items, index) * PX_PER_MS);
  const placeOf = (item: ReelItem, index: number) => ({
    item,
    left: starts[index],
    side: chosenAt < 0 || index < chosenAt ? ('before' as const) : index === chosenAt ? ('chosen' as const) : ('after' as const),
    chosen,
    trim: { held, settling },
  });
  const lengthNow = (item: ReelItem, index: number) =>
    lengthWords(tried && index === chosenAt ? trim([item], item.key, tried.end, tried.ms)[0] : item);
  const marks = Array.from({ length: Math.floor(total / MARK_MS) + 1 }, (_, index) => index).filter((index) => {
    const x = index * MARK_MS * PX_PER_MS;
    return x >= near.from && x <= near.to;
  });

  return (
    <GestureDetector gesture={hold}>
      <View style={styles.timeline} onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
        <Animated.ScrollView
          ref={list}
          horizontal
          contentOffset={first}
          onScroll={onScroll}
          scrollEventThrottle={16}
          showsHorizontalScrollIndicator={false}
          overScrollMode="never"
          style={row && styles.hidden}
          contentContainerStyle={{ width: total * PX_PER_MS + width }}>
          {/* Beside the clips: back to the whole reel. */}
          <Pressable accessible={false} focusable={false} testID="beside" onPress={() => onChoose(null)} style={StyleSheet.absoluteFill} />
          <View pointerEvents="box-none" style={[styles.track, { left: width / 2 }]}>
            {marks.map((index) => (
              <View key={index} pointerEvents="none" style={[styles.mark, { left: index * MARK_MS * PX_PER_MS - MARK_WIDTH / 2 }]}>
                <ThemedText type="small" themeColor="textSecondary" maxFontSizeMultiplier={1.3} style={styles.markText}>
                  {index % 2 ? '•' : markWords(index * MARK_MS)}
                </ThemedText>
              </View>
            ))}
            {items.map((item, index) => {
              const place = placeOf(item, index);
              const end = place.left + lengthOf(item) * PX_PER_MS;
              if (index !== chosenAt && (end < drawn.from || place.left > drawn.to)) return null;
              return (
                <Piece
                  key={item.key}
                  {...place}
                  near={near}
                  words={`Clip ${index + 1} of ${items.length}, ${lengthWords(item)} sec`}
                  length={lengthNow(item, index)}
                  onPress={() => onChoose(index === chosenAt ? null : item.key)}
                  onMove={(by) => onMove(item.key, index + by)}
                />
              );
            })}
            {chosen && (
              <Frame
                key={chosen.key}
                {...placeOf(chosen, chosenAt)}
                hold={hold}
                onGrab={comeToRest}
                onTry={(end, ms) => {
                  setTried({ end, ms });
                  player.peek(ms);
                }}
                onTrim={(end, ms) => {
                  setTried(null);
                  if (ms !== chosen[end]) onTrim(chosen.key, end, ms);
                  else {
                    held.set(null);
                    player.seek(player.get().atMs); // The picture went along with the handle.
                  }
                }}
              />
            )}
          </View>
        </Animated.ScrollView>
        {row && <MoverRow items={items} width={width} row={row} />}
        {!row && items.length > 0 && (
          <View
            pointerEvents="none"
            style={[styles.line, { left: width / 2 - 1.5, backgroundColor: theme.text, borderColor: theme.background }]}
          />
        )}
      </View>
    </GestureDetector>
  );
}

const markWords = (ms: number) => (ms < 60_000 ? `${ms / 1000}s` : clock(ms));

const MARK_WIDTH = 56;

const styles = StyleSheet.create({
  timeline: { height: TIMELINE_HEIGHT },
  hidden: { opacity: 0 },
  track: { position: 'absolute', top: 0, bottom: 0, width: 0 },
  mark: { position: 'absolute', top: 6, width: MARK_WIDTH, alignItems: 'center' },
  markText: { fontSize: 12, lineHeight: 18 },
  line: { position: 'absolute', top: RULER_HEIGHT - 8, bottom: 4, width: 3, borderRadius: 2 },
});
