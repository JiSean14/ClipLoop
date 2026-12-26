import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, {
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Shade } from '@/components/shade';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { OnVideo, Radius, Spacing } from '@/constants/theme';
import type { SessionSummary } from '@/data/library';
import { count, fileSize, longDate, videoLength } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import {
  cardsOf,
  columnsFor,
  COVER_HEIGHT,
  depthOf,
  FIRST,
  isTile,
  nextStop,
  placeInPile,
  PULL,
  SPRING,
  TILE_GAP,
  TILE_HEIGHT,
  tileWidth,
  wrap,
} from './pile-places';
import { sessionTitle } from './session-screen';
import { TileWords } from './session-grid';

const [ACROSS, UP] = [1, 2];

type Props = {
  sessions: SessionSummary[];
  /** The session in front. */
  front: number;
  onFront: (session: number) => void;
  /** 0 is the pile, 1 is the grid. */
  spread: SharedValue<number>;
  /** From the top of the pile to the first tile of the grid. */
  gridTop: SharedValue<number>;
  onLetGo: (to: 0 | 1, speed: number) => void;
  onLayout: (event: LayoutChangeEvent) => void;
};

/** The newest session in front. Swipe to go round, or up to spread the pile out into all sessions. */
export function Pile({ sessions, front, onFront, spread, gridTop, onLetGo, onLayout }: Props) {
  const theme = useTheme();
  const { width: screen, fontScale } = useWindowDimensions();
  const width = screen - 2 * Spacing.three;
  const cards = cardsOf(sessions.length);
  const all = sessions.length;
  const at = useSharedValue(0);
  const from = useSharedValue(0);
  const way = useSharedValue(0);
  const touchX = useSharedValue(0);
  const touchY = useSharedValue(0);

  useAnimatedReaction(
    () => wrap(Math.round(at.get()), Math.max(1, all)),
    (now, before) => {
      if (now !== before) scheduleOnRN(onFront, now);
    },
    [all],
  );

  /** With few sessions there are more cards than sessions, and only the one in front is there for a screen reader. */
  const [frontCard, setFrontCard] = useState(0);
  useAnimatedReaction(
    () => wrap(Math.round(at.get()), Math.max(1, cards.length)),
    (now, before) => {
      if (now !== before) scheduleOnRN(setFrontCard, now);
    },
    [cards.length],
  );

  const pan = usePanGesture({
    activeOffsetX: [-FIRST, FIRST],
    activeOffsetY: -FIRST,
    failOffsetY: FIRST * 2,
    onBegin: ({ absoluteX, absoluteY }) => {
      touchX.set(absoluteX);
      touchY.set(absoluteY);
    },
    // The translation starts at zero here, so it does not say which way the finger went.
    onActivate: ({ absoluteX, absoluteY }) => {
      way.set(Math.abs(absoluteX - touchX.get()) > Math.abs(absoluteY - touchY.get()) ? ACROSS : UP);
      from.set(at.get());
    },
    onUpdate: ({ translationX, translationY }) => {
      if (way.get() === UP) spread.set(Math.min(1, Math.max(0, -translationY / PULL)));
      else if (all > 1) at.set(from.get() - translationX / (width * 0.9));
    },
    onDeactivate: ({ velocityX, velocityY }) => {
      if (way.get() === UP) {
        const speed = -velocityY / PULL;
        const opens = Math.abs(speed) > 0.8 ? speed > 0 : spread.get() > 0.5;
        scheduleOnRN(onLetGo, opens ? 1 : 0, speed);
      } else if (all > 1) {
        const velocity = -velocityX / width;
        at.set(withSpring(nextStop(from.get(), at.get(), velocity), { ...SPRING, velocity }));
      }
    },
  });
  const flip = (by: 1 | -1) => {
    if (all > 1) at.set(withSpring(Math.round(at.get()) + by, SPRING));
  };

  /** Hides the rest of the screen while the cards spread out over it. */
  const cover = useAnimatedStyle(() => ({ opacity: Math.min(1, spread.get() * 2.2) }));

  return (
    <View style={styles.above} onLayout={onLayout}>
      {all > 1 && (
        <View style={styles.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {sessions.map(({ id }, index) => (
            <View
              key={id}
              style={[styles.dot, index === front && styles.dotOn, { backgroundColor: index === front ? theme.text : theme.border }]}
            />
          ))}
        </View>
      )}
      <Animated.View pointerEvents="none" style={[styles.cover, { backgroundColor: theme.background }, cover]} />
      <GestureDetector gesture={pan}>
        <View style={styles.pile}>
          {cards.map((session, card) => (
            <CoverCard
              key={`${sessions[session].id} ${card}`}
              session={sessions[session]}
              label={`${sessionTitle(sessions[session])}, ${count(sessions[session].clips, 'clip')}. ${session + 1} of ${all}`}
              card={card}
              cards={cards.length}
              all={all}
              isFront={card === frontCard}
              {...{ at, spread, gridTop, width }}
              columns={columnsFor(fontScale)}
              onFlip={flip}
            />
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

type CoverCardProps = {
  session: SessionSummary;
  label: string;
  card: number;
  cards: number;
  /** How many sessions there are. */
  all: number;
  isFront: boolean;
  at: SharedValue<number>;
  spread: SharedValue<number>;
  gridTop: SharedValue<number>;
  width: number;
  columns: number;
  onFlip: (by: 1 | -1) => void;
};

function CoverCard({ session, label, card, cards, all, isFront, at, spread, gridTop, width, columns, onFlip }: CoverCardProps) {
  const router = useRouter();
  const theme = useTheme();
  const narrow = tileWidth(width, columns);

  const place = useAnimatedStyle(() => {
    const open = spread.get();
    const depth = depthOf(card, at.get(), cards);
    const tile = card % all;
    const pile = placeInPile(depth, width);
    const to = (inPile: number, inGrid: number) => interpolate(open, [0, 1], [inPile, inGrid]);
    return {
      width: to(width, narrow),
      height: to(COVER_HEIGHT, TILE_HEIGHT),
      // Of a repeated session, the card nearest the front goes to the grid and the others fade away.
      opacity: isTile(depth, all, cards) ? to(pile.seen, 1) : pile.seen * (1 - open),
      zIndex: pile.over,
      pointerEvents: pile.over >= 100 && pile.seen > 0 ? 'auto' : 'none',
      transform: [
        { translateX: to(pile.x, (tile % columns) * (narrow + TILE_GAP)) },
        { translateY: to(pile.y, gridTop.get() + Math.floor(tile / columns) * (TILE_HEIGHT + TILE_GAP)) },
        { rotate: `${to(pile.turn, 0)}deg` },
        { scale: to(pile.scale, 1) },
      ],
    };
  });
  const large = useAnimatedStyle(() => ({
    opacity: placeInPile(depthOf(card, at.get(), cards), width).words * Math.max(0, 1 - spread.get() * 2),
  }));
  const small = useAnimatedStyle(() => ({ opacity: Math.max(0, spread.get() * 2 - 1) }));

  return (
    <Animated.View
      style={[styles.card, { backgroundColor: theme.backgroundSelected }, place]}
      importantForAccessibility={isFront ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!isFront}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityActions={[
          { name: 'next', label: 'Next session' },
          { name: 'previous', label: 'Previous session' },
          { name: 'activate' },
        ]}
        onAccessibilityAction={({ nativeEvent: { actionName } }) => {
          if (actionName === 'activate') router.push(`/sessions/${session.id}`);
          else onFlip(actionName === 'next' ? 1 : -1);
        }}
        onPress={() => router.push(`/sessions/${session.id}`)}
        style={StyleSheet.absoluteFill}>
        {session.cover && <Still clip={session.cover} resizes />}
        <Animated.View style={[styles.words, large]}>
          <Shade />
          <ThemedText type="subtitle" numberOfLines={2} maxFontSizeMultiplier={1.4} style={styles.onVideo}>
            {sessionTitle(session)}
          </ThemedText>
          <ThemedText type="small" style={styles.onVideo}>
            {[
              ...(session.name ? [longDate(session.date)] : []),
              ...(session.clips > 0 ? [videoLength(session.lengthMs), fileSize(session.bytes)] : []),
              count(session.clips, 'clip'),
            ].join(' · ')}
          </ThemedText>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, small]}>
          <TileWords session={session} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  above: { zIndex: 1 },
  // Larger than any screen, from any place in the list.
  cover: { position: 'absolute', left: -Spacing.three, right: -Spacing.three, top: -1500, height: 4000 },
  pile: { height: COVER_HEIGHT + 32, marginBottom: 15 },
  card: {
    position: 'absolute',
    left: 0,
    top: 0,
    borderRadius: Radius.camera,
    overflow: 'hidden',
    transformOrigin: 'bottom',
  },
  words: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: Spacing.three, paddingTop: Spacing.five },
  onVideo: { color: OnVideo.text },
  dots: { position: 'absolute', bottom: 0, alignSelf: 'center', flexDirection: 'row', gap: 6 },
  dot: { width: 7, height: 7, borderRadius: Radius.full },
  dotOn: { width: 24 },
});
