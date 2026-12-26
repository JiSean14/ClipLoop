import { useFocusEffect, useRouter } from 'expo-router';
import { Pencil } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { BackHandler, FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { IconButton } from '@/components/icon-button';
import { Shade } from '@/components/shade';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { OnVideo, Radius, Spacing } from '@/constants/theme';
import type { SessionSummary } from '@/data/library';
import { count, fileSize, shortDate } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import { columnsFor, FIRST, PULL, TILE_GAP, TILE_HEIGHT, tileWidth } from './pile-places';
import { sessionTitle } from './session-screen';

type Props = {
  sessions: SessionSummary[];
  spread: SharedValue<number>;
  onLetGo: (to: 0 | 1, speed: number) => void;
};

/** Every session. The cards of the pile land exactly on its first tiles, and then it takes their place. */
export function SessionGrid({ sessions, spread, onLetGo }: Props) {
  const theme = useTheme();
  const { width: screen, fontScale } = useWindowDimensions();
  const columns = columnsFor(fontScale);
  const [atTop, setAtTop] = useState(true);
  const bytes = sessions.reduce((sum, session) => sum + session.bytes, 0);

  // Only while this screen is in front, or it would take Back from a session opened from here.
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onLetGo(0, 0);
      return true;
    });
    return () => subscription.remove();
  }, [onLetGo]));

  const pull = usePanGesture({
    enabled: atTop,
    activeOffsetY: FIRST,
    failOffsetY: -FIRST,
    onUpdate: ({ translationY }) => spread.set(Math.min(1, Math.max(0, 1 - translationY / PULL))),
    onDeactivate: ({ velocityY }) => {
      const speed = -velocityY / PULL;
      const stays = Math.abs(speed) > 0.8 ? speed > 0 : spread.get() > 0.5;
      scheduleOnRN(onLetGo, stays ? 1 : 0, speed);
    },
  });
  const landed = useAnimatedStyle(() => ({ opacity: spread.get() > 0.995 ? 1 : 0 }));

  return (
    <GestureDetector gesture={pull}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme.background }, landed]}>
        <FlatList
          key={columns}
          data={sessions}
          numColumns={columns}
          keyExtractor={({ id }) => id}
          contentContainerStyle={styles.list}
          scrollEventThrottle={16}
          onScroll={({ nativeEvent }) => setAtTop(nativeEvent.contentOffset.y <= 0)}
          renderItem={({ item, index }) => (
            <Tile
              session={item}
              width={tileWidth(screen - 2 * Spacing.three, columns)}
              left={index % columns === 0 ? 0 : TILE_GAP}
            />
          )}
          ListFooterComponent={
            <ThemedText themeColor="textSecondary" style={styles.centered}>
              {bytes > 0 ? `Clipterval is using ${fileSize(bytes)}` : 'No clips on this phone.'}
            </ThemedText>
          }
        />
      </Animated.View>
    </GestureDetector>
  );
}

function Tile({ session, width, left }: { session: SessionSummary; width: number; left: number }) {
  const router = useRouter();
  const theme = useTheme();
  return (
    <View style={[styles.tile, { width, marginLeft: left, backgroundColor: theme.backgroundSelected }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${sessionTitle(session)}, ${count(session.clips, 'clip')}`}
        onPress={() => router.push(`/sessions/${session.id}`)}
        style={StyleSheet.absoluteFill}>
        {session.cover && <Still clip={session.cover} />}
        <TileWords session={session} />
      </Pressable>
      <IconButton
        label={`Edit ${sessionTitle(session)}`}
        icon={Pencil}
        fill={OnVideo.button}
        ink={OnVideo.text}
        onPress={() => router.push(`/sessions/${session.id}/edit`)}
        style={styles.edit}
      />
    </View>
  );
}

export function TileWords({ session }: { session: SessionSummary }) {
  return (
    <View style={styles.words}>
      <Shade />
      <ThemedText type="strong" numberOfLines={2} maxFontSizeMultiplier={1.4} style={styles.onVideo}>
        {sessionTitle(session)}
      </ThemedText>
      <ThemedText type="small" numberOfLines={2} maxFontSizeMultiplier={1.4} style={styles.onVideo}>
        {`${session.name ? `${shortDate(session.date)}\n` : ''}${count(session.clips, 'clip')}${session.clips > 0 ? ` · ${fileSize(session.bytes)}` : ''}`}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.three },
  centered: { textAlign: 'center', paddingVertical: Spacing.three },
  tile: { height: TILE_HEIGHT, marginBottom: TILE_GAP, borderRadius: Radius.camera, overflow: 'hidden' },
  edit: { position: 'absolute', top: Spacing.two, right: Spacing.two },
  words: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: Spacing.three, paddingTop: Spacing.five },
  onVideo: { color: OnVideo.text },
});
