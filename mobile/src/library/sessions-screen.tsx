import { useRouter } from 'expo-router';
import { Camera, Plus, Sparkles, User, Video } from 'lucide-react-native';
import { useState } from 'react';
import { FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { Card, CardRow } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { Shade } from '@/components/shade';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { OnVideo, Radius, Spacing, TouchTarget } from '@/constants/theme';
import { allSessions, recentClips, type SessionSummary } from '@/data/library';
import { useLibrary } from '@/data/use-library';
import { count, fileSize, longDate, timeOfDay, videoLength } from '@/format';
import { useHour24 } from '@/hooks/use-hour24';
import { useTheme } from '@/hooks/use-theme';
import { ClipRow } from './clip-row';
import { rowsOf } from './rows';
import { BAR_SPACE, SelectionBar } from './selection-bar';
import { sessionTitle } from './session-screen';
import { useSelection } from './use-selection';

const DAY = 86_400_000;
const MOST_COVERS = 10;
const FILTERS = {
  Week: { days: 7, none: 'No clips this week.' },
  Month: { days: 30, none: 'No clips this month.' },
  All: { days: Infinity, none: 'No clips yet.' },
} as const;
type Filter = keyof typeof FILTERS;

const since = (filter: Filter) => Math.max(0, Date.now() - FILTERS[filter].days * DAY);

export function SessionsScreen() {
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const [filter, setFilter] = useState<Filter>('All');
  const [selecting, setSelecting] = useState(false);
  const [cover, setCover] = useState(0);
  const sessions = useLibrary('sessions', allSessions);
  const clips = useLibrary(`recent ${filter}`, (db) => recentClips(db, since(filter)));
  const selection = useSelection(clips ?? []);

  if (!sessions) return <Loading />;
  const bytes = sessions.reduce((sum, session) => sum + session.bytes, 0);
  const total = sessions.reduce((sum, session) => sum + session.clips, 0);
  const front = (sessions[cover] ?? sessions[0])?.id;
  const newSession = () => router.push('/sessions/new');

  return (
    <Screen
      title="Sessions"
      left={<IconButton label="Camera" icon={Camera} onPress={() => router.dismissTo('/')} />}
      right={<IconButton label="Account" icon={User} onPress={() => router.push('/account')} />}>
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
          <FlatList
            data={rowsOf(clips ?? [], fontScale > 1.5)}
            keyExtractor={(row) => row[0].item.id}
            contentContainerStyle={styles.list}
            ListHeaderComponent={
              <View style={styles.header}>
                <View style={styles.heading}>
                  <Heading title="Sessions" detail={`${count(sessions.length, 'session')} · ${fileSize(bytes)}`} />
                  <Button small look="second" icon={Plus} label="New" onPress={newSession} />
                  <Button small look="second" label="All" onPress={() => router.push('/sessions/all')} />
                </View>
                <Covers sessions={sessions.slice(0, MOST_COVERS)} at={cover} onMove={setCover} />
                <Card>
                  <CardRow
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
              </View>
            }
            ListEmptyComponent={
              clips && (
                <ThemedText themeColor="textSecondary" style={styles.centered}>
                  {FILTERS[filter].none}
                </ThemedText>
              )
            }
            renderItem={({ item }) => (
              <ClipRow
                row={item}
                selected={selecting ? selection.ids : null}
                onToggle={selection.toggle}
                onOpen={(clip) => router.push(`/clips/${clip.id}`)}
              />
            )}
          />
          {selection.chosen.length > 0 ? (
            <SelectionBar chosen={selection.chosen} onChoose={selection.choose} />
          ) : (
            total > 0 && <FilterBar filter={filter} onChange={setFilter} />
          )}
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

type CoversProps = { sessions: SessionSummary[]; at: number; onMove: (at: number) => void };

/** The newest session in front, the next ones behind it. Swipe to move between them. */
function Covers({ sessions, at, onMove }: CoversProps) {
  const router = useRouter();
  const theme = useTheme();
  const hour24 = useHour24();
  const width = useWindowDimensions().width - 2 * Spacing.three;
  const behind = sessions.slice(at + 1, at + 3);
  return (
    <View>
      <View style={styles.stack}>
        {behind
          .map((session, index) => (
            <View
              key={session.id}
              style={[
                styles.behind,
                { left: 24 * (index + 1), right: 24 * (index + 1), bottom: 12 * (1 - index), opacity: 1 - 0.3 * index },
                { backgroundColor: theme.backgroundSelected },
              ]}>
              {session.cover && <Still clip={session.cover} />}
            </View>
          ))
          .reverse()}
        <FlatList
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          data={sessions}
          keyExtractor={(session) => session.id}
          style={styles.front}
          onMomentumScrollEnd={({ nativeEvent }) => onMove(Math.round(nativeEvent.contentOffset.x / width))}
          renderItem={({ item, index }) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${sessionTitle(item)}, ${count(item.clips, 'clip')}. ${index + 1} of ${sessions.length}`}
              onPress={() => router.push(`/sessions/${item.id}`)}
              style={[styles.cover, { width, backgroundColor: theme.backgroundSelected }]}>
              {item.cover && <Still clip={item.cover} />}
              <View style={styles.coverWords}>
                <Shade />
                <ThemedText type="subtitle" numberOfLines={2} maxFontSizeMultiplier={1.4} style={styles.onVideo}>
                  {sessionTitle(item)}
                </ThemedText>
                <ThemedText type="small" style={styles.onVideo}>
                  {[
                    ...(item.name ? [longDate(item.date)] : []),
                    timeOfDay(item.date, hour24),
                    ...(item.clips > 0 ? [videoLength(item.lengthMs), fileSize(item.bytes)] : []),
                    count(item.clips, 'clip'),
                  ].join(' · ')}
                </ThemedText>
              </View>
            </Pressable>
          )}
        />
      </View>
      {sessions.length > 1 && (
        <View style={styles.dots} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          {sessions.map(({ id }, index) => (
            <View
              key={id}
              style={[styles.dot, index === at && styles.dotOn, { backgroundColor: index === at ? theme.text : theme.border }]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

function FilterBar({ filter, onChange }: { filter: Filter; onChange: (filter: Filter) => void }) {
  const theme = useTheme();
  return (
    <ThemedView type="backgroundElement" style={styles.filters} accessibilityRole="tablist">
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
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.three, paddingBottom: BAR_SPACE },
  header: { gap: Spacing.three, paddingBottom: Spacing.three },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  grow: { flexGrow: 1, flexShrink: 1 },
  none: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  centered: { textAlign: 'center' },
  stack: { height: 264 },
  front: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 24, borderRadius: Radius.camera },
  behind: { position: 'absolute', top: 40, borderRadius: Radius.camera, overflow: 'hidden' },
  cover: { height: 240, borderRadius: Radius.camera, overflow: 'hidden', justifyContent: 'flex-end' },
  coverWords: { padding: Spacing.three, paddingTop: Spacing.five },
  onVideo: { color: OnVideo.text },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6, paddingTop: Spacing.two },
  dot: { width: 7, height: 7, borderRadius: Radius.full },
  dotOn: { width: 24 },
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
