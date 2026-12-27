import { Image } from 'expo-image';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, type PanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { SharedStill } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { OnVideo, Radius, TouchTarget } from '@/constants/theme';
import { extraTurn } from '@/data/clip-files';
import { useTheme } from '@/hooks/use-theme';
import { PER_GROUP, useFilm } from './film';
import { lengthOf, SHORTEST_MS, type ReelItem } from './reel';
import { CLIP_HEIGHT, GAP, PICTURE_MS, PICTURE_WIDTH, PX_PER_MS, RULER_HEIGHT, seconds } from './scale';

export type End = 'fromMs' | 'toMs';

/** The end of a clip that a finger holds, or just let go. `ms` counts from the start of its clip. */
export type Held = { end: End; ms: number; wasMs: number };

export type Trim = {
  held: SharedValue<Held | null>;
  /** From 1 to 0 once the clips have moved up to the new cut. */
  settling: SharedValue<number>;
};

type Place = {
  /** From the start of the reel, before anything is dragged. */
  left: number;
  item: ReelItem;
  /** Where it is compared with the chosen clip, the only one with ends to drag. */
  side: 'before' | 'chosen' | 'after';
  /** The chosen clip as it is without the finger. */
  chosen: Pick<ReelItem, End> | undefined;
  trim: Trim;
};

/**
 * Where a clip is drawn while an end is dragged. At the end, what comes after moves with the finger. At the
 * start, what comes before does. It adds up to the same place before and after the cut is made, so nothing jumps.
 */
function usePlace({ left, item: { fromMs, toMs }, side, chosen, trim: { held, settling } }: Place) {
  return useDerivedValue(() => {
    const now = held.get();
    const place = { x: left, width: (toMs - fromMs) * PX_PER_MS, fromMs };
    if (!now || !chosen) return place;
    const more = (now.end === 'toMs' ? now.ms - chosen.toMs : chosen.fromMs - now.ms) * PX_PER_MS;
    if (side === 'chosen') {
      place.width += more;
      if (now.end === 'fromMs') place.fromMs = now.ms;
    }
    if (side === 'after') place.x += more;
    if (now.end === 'fromMs') place.x += (now.ms - now.wasMs) * PX_PER_MS * settling.get();
    return place;
  });
}

type PieceProps = Place & {
  words: string;
  length: string;
  /** The part of the timeline to draw pictures for, from the start of the reel. */
  near: { from: number; to: number };
  onPress: () => void;
  /** For screen readers, which cannot drag. */
  onMove: (by: -1 | 1) => void;
};

/** One clip in the timeline, as a strip of its own pictures. */
export function Piece({ words, length, near, onPress, onMove, ...place }: PieceProps) {
  const theme = useTheme();
  const { item, left, side } = place;
  const at = usePlace(place);
  const box = useAnimatedStyle(() => {
    const { x, width } = at.get();
    return { width: Math.max(0, width - GAP), transform: [{ translateX: x }] };
  });
  const film = useAnimatedStyle(() => ({ transform: [{ translateX: -at.get().fromMs * PX_PER_MS }] }));

  // Of the clip's whole strip, only the groups that can be seen. The chosen one can be made longer.
  const used = side === 'chosen' ? { fromMs: 0, toMs: item.clip.lengthMs } : item;
  const start = left - item.fromMs * PX_PER_MS;
  const groupWidth = PER_GROUP * PICTURE_WIDTH;
  const first = Math.floor(Math.max(used.fromMs * PX_PER_MS, near.from - start) / groupWidth);
  const last = Math.ceil(Math.min(used.toMs * PX_PER_MS, near.to - start) / groupWidth);
  const groups = Array.from({ length: Math.max(0, last - first) }, (_, index) => first + index);

  return (
    <Animated.View style={[styles.piece, side === 'chosen' && styles.square, { backgroundColor: theme.backgroundSelected }, box]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={words}
        accessibilityState={{ selected: side === 'chosen' }}
        accessibilityActions={[
          { name: 'activate' },
          { name: 'earlier', label: 'Move earlier' },
          { name: 'later', label: 'Move later' },
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === 'activate') onPress();
          else onMove(actionName === 'earlier' ? -1 : 1);
        }}
        onPress={onPress}
        style={StyleSheet.absoluteFill}>
        <Animated.View style={[styles.film, film]}>
          {groups.map((group) => (
            <Pictures key={group} clip={item.clip} turns={item.turns} group={group} />
          ))}
        </Animated.View>
        <View style={styles.length}>
          <ThemedText type="small" maxFontSizeMultiplier={1.3} numberOfLines={1} style={styles.lengthText}>
            {length}s
          </ThemedText>
        </View>
      </Pressable>
    </Animated.View>
  );
}

/** Part of a film strip: the clip's still first, and its own pictures once they are read. */
const Pictures = memo(function Pictures({ clip, turns, group }: Pick<ReelItem, 'clip' | 'turns'> & { group: number }) {
  const pictures = useFilm(clip, group, PICTURE_MS);
  const count = Math.min(PER_GROUP, Math.ceil(clip.lengthMs / PICTURE_MS) - group * PER_GROUP);
  const sideways = turns % 2 !== 0;
  const size = sideways
    ? { width: CLIP_HEIGHT, height: PICTURE_WIDTH, left: (PICTURE_WIDTH - CLIP_HEIGHT) / 2, top: (CLIP_HEIGHT - PICTURE_WIDTH) / 2 }
    : { width: PICTURE_WIDTH + 1, height: CLIP_HEIGHT, left: 0, top: 0 };
  return (
    <View style={[styles.group, { left: group * PER_GROUP * PICTURE_WIDTH }]}>
      {Array.from({ length: Math.max(0, count) }, (_, index) => (
        <View key={index} style={styles.picture}>
          <SharedStill clip={{ ...clip, turns }} fine={false} />
          {pictures?.[index] && (
            <Image
              source={pictures[index]}
              contentFit="cover"
              accessible={false}
              transition={120}
              style={[styles.frame, size, { transform: [{ rotate: `${extraTurn(turns)}deg` }] }]}
            />
          )}
        </View>
      ))}
    </View>
  );
});

type FrameProps = Place & {
  /** Picking a clip up waits until the handles are let go. */
  hold: PanGesture;
  onGrab: () => void;
  onTry: (end: End, ms: number) => void;
  onTrim: (end: End, ms: number) => void;
};

/** Around the chosen clip, with a handle at each end. */
export function Frame({ hold, onGrab, onTry, onTrim, ...place }: FrameProps) {
  const theme = useTheme();
  const at = usePlace(place);
  const box = useAnimatedStyle(() => {
    const { x, width } = at.get();
    return { width: width - GAP + 2 * REACH, transform: [{ translateX: x - REACH }] };
  });
  const handle = { item: place.item, trim: place.trim, hold, onGrab, onTry, onTrim };
  return (
    <Animated.View pointerEvents="box-none" style={[styles.frameBox, box]}>
      <View pointerEvents="none" style={[styles.edge, { borderColor: theme.accent }]} />
      <Handle {...handle} end="fromMs" />
      <Handle {...handle} end="toMs" />
    </Animated.View>
  );
}

const HANDLE = 20;
const EDGE = 3;
/** How far a handle can be touched outside its clip, and at most inside. So a short clip beside it stays free. */
const REACH = TouchTarget.normal / 2;
/** Less than this is a tap that was not quite still. */
const LEAST_MS = 100;

/** How often the picture follows a handle. */
const LOOK_MS = 80;
/** One step of a screen reader. */
const STEP_MS = 500;

type HandleProps = Pick<FrameProps, 'item' | 'trim' | 'hold' | 'onGrab' | 'onTry' | 'onTrim'> & { end: End };

function Handle({ item, end, trim: { held, settling }, hold, onGrab, onTry, onTrim }: HandleProps) {
  const theme = useTheme();
  const looked = useSharedValue(0);
  const first = end === 'fromMs';
  const wasMs = item[end];
  const least = Math.min(SHORTEST_MS, item.clip.lengthMs);
  const [lowest, highest] = first ? [0, item.toMs - least] : [item.fromMs + least, item.clip.lengthMs];

  const drag = usePanGesture({
    activeOffsetX: [-2, 2],
    block: hold,
    onActivate: () => {
      settling.set(1);
      held.set({ end, ms: wasMs, wasMs });
      scheduleOnRN(onGrab);
    },
    onUpdate: ({ translationX }) => {
      const ms = Math.round(Math.min(highest, Math.max(lowest, wasMs + translationX / PX_PER_MS)));
      held.set({ end, ms, wasMs });
      if (Date.now() - looked.get() < LOOK_MS) return;
      looked.set(Date.now());
      scheduleOnRN(onTry, end, ms);
    },
    onFinalize: ({ canceled }) => {
      const now = held.get();
      // Only touched, or a cut that is being made already.
      if (now?.end !== end || now.wasMs !== wasMs) return;
      scheduleOnRN(onTrim, end, canceled || Math.abs(now.ms - wasMs) < LEAST_MS ? wasMs : now.ms);
    },
  });
  return (
    <GestureDetector gesture={drag}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={first ? 'Start of the clip' : 'End of the clip'}
        accessibilityValue={{ text: `${seconds(wasMs)} sec` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          const ms = wasMs + (actionName === 'increment' ? STEP_MS : -STEP_MS);
          onTrim(end, Math.round(Math.min(highest, Math.max(lowest, ms))));
        }}
        style={[styles.touch, { width: REACH + Math.min(REACH, ((item.toMs - item.fromMs) * PX_PER_MS) / 4) }, first ? styles.touchLeft : styles.touchRight]}>
        <View style={[styles.handle, { backgroundColor: theme.accent }, first ? styles.leftEnd : styles.rightEnd]}>
          <View style={[styles.grip, { backgroundColor: theme.onAccent }]} />
        </View>
      </View>
    </GestureDetector>
  );
}

export const lengthWords = (item: ReelItem) => seconds(lengthOf(item));


const styles = StyleSheet.create({
  piece: { position: 'absolute', left: 0, top: RULER_HEIGHT, height: CLIP_HEIGHT, borderRadius: 9, overflow: 'hidden' },
  // Its frame has the round corners.
  square: { borderRadius: 0 },
  film: { position: 'absolute', left: 0, top: 0, height: CLIP_HEIGHT },
  group: { position: 'absolute', top: 0, flexDirection: 'row' },
  // One wider than its place, so that rounding leaves no line between two.
  picture: { width: PICTURE_WIDTH + 1, marginRight: -1, height: CLIP_HEIGHT, overflow: 'hidden' },
  frame: { position: 'absolute' },
  length: {
    position: 'absolute',
    left: 6,
    bottom: 5,
    paddingHorizontal: 6,
    borderRadius: 8,
    backgroundColor: OnVideo.shade,
  },
  lengthText: { color: OnVideo.text, fontSize: 12, lineHeight: 17 },
  frameBox: { position: 'absolute', left: 0, top: RULER_HEIGHT - EDGE, height: CLIP_HEIGHT + 2 * EDGE },
  edge: {
    position: 'absolute',
    left: REACH - EDGE,
    right: REACH - EDGE,
    top: 0,
    bottom: 0,
    borderWidth: EDGE,
  },
  touch: { position: 'absolute', top: 0, bottom: 0 },
  touchLeft: { left: 0, paddingLeft: REACH - HANDLE },
  touchRight: { right: 0, paddingRight: REACH - HANDLE, alignItems: 'flex-end' },
  handle: { flex: 1, width: HANDLE, alignItems: 'center', justifyContent: 'center' },
  leftEnd: { borderTopLeftRadius: Radius.small, borderBottomLeftRadius: Radius.small },
  rightEnd: { borderTopRightRadius: Radius.small, borderBottomRightRadius: Radius.small },
  grip: { width: 3, height: 22, borderRadius: 2 },
});
