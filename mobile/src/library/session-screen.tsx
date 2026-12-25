import { useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowRightLeft, Pencil, Plus, Sparkles, Video, X } from 'lucide-react-native';
import { useState } from 'react';
import { Alert, FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { IconButton } from '@/components/icon-button';
import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { Shade } from '@/components/shade';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { OnVideo, Radius, Spacing } from '@/constants/theme';
import { addFromPhone } from '@/data/clip-actions';
import { clipsOf, markEndSeen, sessionById, unseenEnd, type SessionSummary } from '@/data/library';
import { useLibrary } from '@/data/use-library';
import { count, fileSize, longDate, timeOfDay } from '@/format';
import { useHour24 } from '@/hooks/use-hour24';
import { useTheme } from '@/hooks/use-theme';
import { ClipRow } from './clip-row';
import { rowsOf } from './rows';
import { BAR_SPACE, SelectionBar } from './selection-bar';
import { useSelection } from './use-selection';

export const sessionTitle = ({ name, date }: SessionSummary) => name ?? longDate(date);

type Props = {
  id: string;
  /** A clip to tick, chosen in the player. */
  pick?: string;
  /** Differs each time, so the same clip can be chosen twice. */
  pickedAt?: string;
};

export function SessionScreen({ id, pick, pickedAt }: Props) {
  const db = useSQLiteContext();
  const router = useRouter();
  const { fontScale } = useWindowDimensions();
  const found = useLibrary(`session ${id}`, async (database) => ({
    session: await sessionById(database, id),
    clips: await clipsOf(database, id),
    end: await unseenEnd(database, id),
  }));
  const selection = useSelection(found?.clips ?? [], pick, pickedAt);
  const [adding, setAdding] = useState(false);

  if (!found) return <Loading />;
  const { session, clips, end } = found;
  if (!session) {
    return (
      <Screen title="Session">
        <ThemedText style={styles.centered}>This session is no longer here.</ThemedText>
      </Screen>
    );
  }

  const edit = () => router.push(`/sessions/${id}/edit`);
  const record = () => router.dismissTo({ pathname: '/', params: { into: id } });
  const addVideos = async () => {
    setAdding(true);
    try {
      const failed = await addFromPhone(db, id);
      if (failed > 0) Alert.alert(`${count(failed, 'video')} could not be added.`);
    } catch {
      Alert.alert('Your videos could not be opened.', 'Try again.');
    } finally {
      setAdding(false);
    }
  };
  const all = selection.chosen.length === clips.length;

  return (
    <Screen
      title={sessionTitle(session)}
      onTitle={edit}
      right={<IconButton label="Edit session" icon={Pencil} onPress={edit} />}>
      <FlatList
        data={rowsOf(clips, fontScale > 1.5)}
        keyExtractor={(row) => row[0].item.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.header}>
            {session.cover && <Cover session={session} />}
            {end && (
              <EndNotice
                text={endWords(end)}
                onClose={() => void markEndSeen(db, id)}
              />
            )}
            {clips.length > 0 && (
              <>
                <Button small look="second" icon={Plus} label="Add clips" onPress={record} />
                <View style={styles.row}>
                  <ThemedText type="strong" accessibilityLiveRegion="polite">
                    {selection.chosen.length > 0 ? `${selection.chosen.length} selected` : 'Select clips'}
                  </ThemedText>
                  <Button
                    small
                    look="plain"
                    label={all ? 'Clear' : 'Select all'}
                    onPress={() => (all ? selection.clear() : selection.choose(clips))}
                  />
                </View>
              </>
            )}
          </View>
        }
        ListEmptyComponent={
          <Card style={styles.empty}>
            <ThemedText type="strong">No clips yet.</ThemedText>
            <Button icon={Video} label="Record into this session" onPress={record} />
            <Button
              look="second"
              icon={ArrowRightLeft}
              label="Move clips here"
              onPress={() =>
                Alert.alert('Choose the clips to move', 'Select them, tap Move, then choose this session.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Choose clips', onPress: () => router.dismissTo('/sessions') },
                ])
              }
            />
            <Button
              look="second"
              icon={Plus}
              label={adding ? 'Adding videos' : 'Add videos from this device'}
              disabled={adding}
              onPress={() => void addVideos()}
            />
          </Card>
        }
        renderItem={({ item }) => (
          <ClipRow
            row={item}
            selected={selection.ids}
            onToggle={selection.toggle}
            onOpen={(clip) => router.push(`/clips/${clip.id}`)}
          />
        )}
      />
      {selection.chosen.length > 0 ? (
        <SelectionBar chosen={selection.chosen} onChoose={selection.choose} />
      ) : (
        clips.length > 0 && (
          <Button
            icon={Sparkles}
            label="Suggested edit"
            onPress={() => router.push({ pathname: '/reel', params: { session: id } })}
            style={styles.floating}
          />
        )
      )}
    </Screen>
  );
}

function endWords({ end_reason, clips_saved, clips_missed }: NonNullable<Awaited<ReturnType<typeof unseenEnd>>>) {
  const saved = `${count(clips_saved, 'clip')} saved.`;
  return [
    ...(end_reason === 'full' ? [`Session ended early because your phone is full. ${saved}`] : []),
    ...(end_reason === 'crash' ? [`This session ended early. ${saved}`] : []),
    ...(clips_missed > 0
      ? [`${count(clips_missed, 'clip')} could not be recorded. Another app may have used the camera.`]
      : []),
  ].join(' ');
}

function Cover({ session }: { session: SessionSummary }) {
  const theme = useTheme();
  const hour24 = useHour24();
  const parts = [timeOfDay(session.date, hour24), count(session.clips, 'clip'), fileSize(session.bytes)];
  if (session.name) parts.unshift(longDate(session.date));
  return (
    <View style={[styles.cover, { backgroundColor: theme.backgroundSelected }]}>
      {session.cover && <Still clip={session.cover} />}
      <View style={styles.coverWords}>
        <Shade />
        <ThemedText type="small" style={styles.onVideo}>
          {parts.join(' · ')}
        </ThemedText>
      </View>
    </View>
  );
}

function EndNotice({ text, onClose }: { text: string; onClose: () => void }) {
  return (
    <Card style={styles.row}>
      <ThemedText style={styles.grow}>{text}</ThemedText>
      <IconButton label="Close this message" icon={X} onPress={onClose} />
    </Card>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: Spacing.three, paddingBottom: BAR_SPACE },
  header: { gap: Spacing.three, paddingBottom: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  grow: { flex: 1 },
  centered: { textAlign: 'center', padding: Spacing.four },
  empty: { gap: Spacing.three, padding: Spacing.four, alignItems: 'stretch' },
  cover: { height: 220, borderRadius: Radius.camera, overflow: 'hidden', justifyContent: 'flex-end' },
  coverWords: { padding: Spacing.three, paddingTop: Spacing.five },
  onVideo: { color: OnVideo.text },
  floating: { position: 'absolute', left: Spacing.three, right: Spacing.three, bottom: Spacing.three },
});
