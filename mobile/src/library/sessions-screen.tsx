import { useRouter } from 'expo-router';
import { Camera, ChevronDown, Plus, Sparkles, User, Video } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { GestureDetector } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useDerivedValue, useSharedValue, withSpring, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { Button } from '@/components/button';
import { Card, CardRow } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { allSessions, recentClips, type Clip } from '@/data/library';
import { useLibrary } from '@/data/use-library';
import { count, fileSize } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import { ClipLine, OtherSize } from './clip-line';
import { FilmMarks, isFilmed } from './film-marks';
import { Pile } from './pile';
import { SPRING } from './pile-places';
import { DatePill } from './date-pill';
import { useClipSizes } from './use-clip-sizes';
import { BAR_SPACE, SelectionBar } from './selection-bar';
import { SessionGrid } from './session-grid';
import { useSelection } from './use-selection';

const DAY = 86_400_000;
const MOST_COVERS = 10;
const FILTERS = {
  Week: { days: 7, none: 'No clips this week.' },
  Month: { days: 30, none: 'No clips this month.' },
  All: { days: Infinity, none: 'No clips yet.' },
} as const;
type Filter = keyof typeof FILTERS;

const NONE: Clip[] = [];

const since = (filter: Filter) => Math.max(0, Date.now() - FILTERS[filter].days * DAY);

export function SessionsScreen() {
  const router = useRouter();
  const theme = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const [{ filter, from }, setFilter] = useState<{ filter: Filter; from: number }>({ filter: 'All', from: 0 });
  const [selecting, setSelecting] = useState(false);
  const [cover, setCover] = useState(0);
  const [showsAll, setShowsAll] = useState(false);
  const spread = useSharedValue(0);
  const pileTop = useSharedValue(0);
  const scrolled = useSharedValue(0);
  // Filtered here, so the list never empties and leaps to its top while another filter loads.
  const every = useLibrary('recent', recentClips);
  const clips = from === 0 ? every : every?.filter(({ startedAt }) => startedAt >= from);
  const clipsWidth = width - 2 * Spacing.three;
  const {
    changing, list, lines, size, headHeight, setHeadHeight, height, setHeight, stay, gestures, headStyle,
    zooming, settling, others, onShown, motion, date, dateShown, onScroll,
  } = useClipSizes({
    clips: clips ?? NONE,
    width: clipsWidth,
    fontScale,
    enabled: !showsAll,
    scrolled,
    room: { bottom: BAR_SPACE, side: Spacing.three },
  });
  const gridTop = useDerivedValue(() => Spacing.three - pileTop.get() + scrolled.get());
  const sessions = useLibrary('sessions', allSessions);
  const selection = useSelection(clips ?? []);

  const spreadTo = useCallback(
    (to: 0 | 1, velocity: number) => {
      if (to === 1) setShowsAll(true);
      spread.set(
        withSpring(to, { ...SPRING, velocity, overshootClamping: true }, (finished) => {
          if (finished && to === 0) scheduleOnRN(setShowsAll, false);
        }),
      );
    },
    [spread],
  );

  if (!sessions) return <Loading />;
  const bytes = sessions.reduce((sum, session) => sum + session.bytes, 0);
  const total = sessions.reduce((sum, session) => sum + session.clips, 0);
  const front = (sessions[cover] ?? sessions[0])?.id;
  const newSession = () => router.push('/sessions/new');

  return (
    <Screen
      title={showsAll ? 'All sessions' : 'Sessions'}
      left={
        showsAll ? (
          <IconButton label="Back to Sessions" icon={ChevronDown} onPress={() => spreadTo(0, 0)} />
        ) : (
          <IconButton label="Camera" icon={Camera} onPress={() => router.dismissTo('/')} />
        )
      }
      right={
        showsAll ? (
          <IconButton label="New session" icon={Plus} onPress={newSession} />
        ) : (
          <IconButton label="Account" icon={User} onPress={() => router.push('/account')} />
        )
      }>
      {sessions.length === 0 ? (
        <View style={styles.none}>
          <ThemedText type="subtitle" style={styles.centered}>
            No sessions yet.
          </ThemedText>
          <ThemedText themeColor="textSecondary" style={styles.centered}>
            Your clips will show up here.
          </ThemedText>
          <Button icon={Video} label="Record your first session" onPress={() => router.dismissTo('/')} />
          <Button look="second" icon={Plus} label="New session" onPress={newSession} />
        </View>
      ) : (
        <>
          <GestureDetector gesture={gestures}>
            <FlatList
              ref={list}
              data={lines}
              // Android would take rows out by where they were before a pinch moved the list, and leave it empty.
              removeClippedSubviews={false}
              keyExtractor={({ key }) => key}
              getItemLayout={(_, index) => ({ index, length: lines[index]?.height ?? 0, offset: headHeight + (lines[index]?.top ?? 0) })}
              // Many small clips fit on a screen, so fewer screens of them are kept. While the size changes only what
              // shows is, as the list would first draw as many rows of the new size as it had of the old one.
              windowSize={settling ? 1 : size.words ? 7 : 3}
              // These rows are always kept, so each change of size draws them too. More would not show above the fold.
              initialNumToRender={3}
              onContentSizeChange={stay}
              onLayout={({ nativeEvent }) => setHeight(nativeEvent.layout.height)}
              // Long enough that few and small clips can still lie at the top.
              contentContainerStyle={[styles.list, lines.length > 0 && { minHeight: headHeight + height }]}
              // The cards spread out over the clips below them.
              ListHeaderComponentStyle={styles.above}
              scrollEnabled={!showsAll && !zooming}
              importantForAccessibility={showsAll ? 'no-hide-descendants' : 'auto'}
              accessibilityElementsHidden={showsAll}
              scrollEventThrottle={16}
              onScroll={({ nativeEvent }) => onScroll(nativeEvent.contentOffset.y)}
              ListHeaderComponent={
                // The clips grow below it, not over it.
                <Animated.View style={[styles.header, { backgroundColor: theme.background }, headStyle]} onLayout={({ nativeEvent }) => setHeadHeight(nativeEvent.layout.height)}>
                  <View style={styles.heading}>
                    <Heading title="Sessions" detail={`${count(sessions.length, 'session')} · ${fileSize(bytes)}`} />
                    <Button small icon={Plus} label="New" onPress={newSession} />
                    <Button small look="second" label="All" onPress={() => spreadTo(1, 0)} />
                  </View>
                  <Pile
                    sessions={sessions.slice(0, MOST_COVERS)}
                    front={cover}
                    onFront={setCover}
                    onLetGo={spreadTo}
                    onLayout={({ nativeEvent }) => pileTop.set(nativeEvent.layout.y)}
                    {...{ spread, gridTop }}
                  />
                  <Card highlighted>
                    <CardRow
                      highlighted
                      icon={Sparkles}
                      label="Suggested edit"
                      detail="Best moments from the sessions you choose"
                      onPress={() => router.push({ pathname: '/reel', params: { session: front } })}
                    />
                  </Card>
                  <View style={styles.heading}>
                    <Heading title="Recent clips" detail={count(clips?.length ?? 0, 'clip')} />
                    {total > 0 && (
                      <Button
                        small
                        look="second"
                        label={selecting ? 'Done' : 'Select'}
                        onPress={() => {
                          selection.clear();
                          setSelecting(!selecting);
                        }}
                      />
                    )}
                  </View>
                </Animated.View>
              }
              ListEmptyComponent={
                clips && (
                  <ThemedText themeColor="textSecondary" style={styles.centered}>
                    {FILTERS[filter].none}
                  </ThemedText>
                )
              }
              renderItem={({ item }) => (
                <ClipLine
                  line={item}
                  size={size}
                  selected={selecting ? selection.ids : null}
                  onToggle={(id) => !changing() && selection.toggle(id)}
                  onOpen={(clip) => !changing() && router.push(`/clips/${clip.id}`)}
                  pinched={motion.pinched}
                  plan={motion.plan}
                  point={motion.point}
                  taken={motion.taken}
                  width={clipsWidth}
                  onShown={onShown}
                />
              )}
            />
          </GestureDetector>
          {others.map(({ clipTop, ...layer }) => (
            <View
              key={layer.which}
              pointerEvents="none"
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
              style={[styles.next, { top: clipTop }]}>
              <View style={styles.nextInside}>
                <OtherSize
                  {...layer}
                  {...motion}
                  selected={selecting ? selection.ids : null}
                  side={Spacing.three}
                  window={{ width: clipsWidth, height, clipTop }}
                />
              </View>
            </View>
          ))}
          <DatePill date={date} shown={dateShown} />
          {isFilmed && <FilmMarks {...motion} />}
          {selection.chosen.length > 0 ? (
            !showsAll && <SelectionBar chosen={selection.chosen} onChoose={selection.choose} />
          ) : (
            total > 0 && (
              <FilterBar
                filter={filter}
                onChange={(to) => setFilter({ filter: to, from: since(to) })}
                spread={spread}
                hidden={showsAll}
              />
            )
          )}
          {showsAll && <SessionGrid sessions={sessions} spread={spread} onLetGo={spreadTo} />}
        </>
      )}
    </Screen>
  );
}

function Heading({ title, detail }: { title: string; detail: string }) {
  return (
    <View style={styles.grow}>
      <ThemedText type="strong" accessibilityRole="header">
        {title}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {detail}
      </ThemedText>
    </View>
  );
}

type FilterBarProps = { filter: Filter; onChange: (filter: Filter) => void; spread: SharedValue<number>; hidden: boolean };

function FilterBar({ filter, onChange, spread, hidden }: FilterBarProps) {
  const theme = useTheme();
  const away = useAnimatedStyle(() => ({ opacity: Math.max(0, 1 - spread.get() * 3) }));
  return (
    <Animated.View
      style={[styles.filters, { backgroundColor: theme.backgroundElement }, away]}
      pointerEvents={hidden ? 'none' : 'auto'}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      accessibilityElementsHidden={hidden}
      accessibilityRole="tablist">
      {(Object.keys(FILTERS) as Filter[]).map((name) => (
        <Pressable
          key={name}
          accessibilityRole="tab"
          accessibilityState={{ selected: name === filter }}
          onPress={() => onChange(name)}
          style={[styles.filter, name === filter && { backgroundColor: theme.accent }]}>
          <ThemedText type="strong" maxFontSizeMultiplier={1.6} themeColor={name === filter ? 'onAccent' : 'text'}>
            {name}
          </ThemedText>
        </Pressable>
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.three, paddingBottom: BAR_SPACE },
  header: {
    gap: Spacing.three,
    paddingBottom: Spacing.one,
    paddingHorizontal: Spacing.three,
    marginHorizontal: -Spacing.three,
  },
  next: { position: 'absolute', left: 0, right: 0, bottom: 0, overflow: 'hidden' },
  nextInside: { marginHorizontal: Spacing.three },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  grow: { flexGrow: 1, flexShrink: 1 },
  none: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  centered: { textAlign: 'center' },
  above: { zIndex: 1 },
  filters: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: Spacing.three,
    flexDirection: 'row',
    padding: Spacing.one,
    borderRadius: Radius.full,
    elevation: 6,
  },
  filter: {
    minHeight: TouchTarget.normal,
    justifyContent: 'center',
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.full,
  },
});
