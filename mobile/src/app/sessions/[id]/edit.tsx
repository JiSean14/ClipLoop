import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { ArrowRightLeft, RotateCw, Trash2 } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { Loading } from '@/components/loading';
import { NameField } from '@/components/name-field';
import { Screen } from '@/components/screen';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { removeSession } from '@/data/clip-actions';
import {
  chooseCover,
  clipsOf,
  renameSession,
  sessionById,
  turnClips,
  type Clip,
  type SessionSummary,
} from '@/data/library';
import { useLibrary } from '@/data/use-library';
import { count, exactTime } from '@/format';
import { useHour24 } from '@/hooks/use-hour24';
import { useTheme } from '@/hooks/use-theme';

export default function EditRoute() {
  const { id } = useLocalSearchParams<'/sessions/[id]/edit'>();
  const found = useLibrary(`edit ${id}`, async (db) => ({
    session: await sessionById(db, id),
    clips: await clipsOf(db, id),
  }));
  if (!found) return <Loading />;
  if (!found.session) {
    return (
      <Screen title="Edit session">
        <ThemedText style={styles.centered}>This session is no longer here.</ThemedText>
      </Screen>
    );
  }
  return <EditSession session={found.session} clips={found.clips} />;
}

function EditSession({ session, clips }: { session: SessionSummary; clips: Clip[] }) {
  const db = useSQLiteContext();
  const router = useRouter();
  const theme = useTheme();
  const hour24 = useHour24();
  const [name, setName] = useState(session.name ?? '');
  const { id } = session;
  const ids = clips.map((clip) => clip.id);

  // Going back keeps a typed name too.
  const typed = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (typed.current !== null) renameSession(db, id, typed.current).catch(() => {});
    },
    [db, id],
  );

  const changeName = (text: string) => {
    setName(text);
    typed.current = text;
  };

  const attempt = async (task: () => Promise<void>) => {
    try {
      await task();
    } catch {
      Alert.alert('That did not work.', 'Nothing was changed. Try again.');
    }
  };
  const done = () =>
    attempt(async () => {
      await renameSession(db, id, name);
      typed.current = null;
      router.back();
    });
  const askToDelete = () =>
    Alert.alert(
      'Delete this session?',
      clips.length > 0
        ? `Its ${count(clips.length, 'clip')} will be deleted too. This can't be undone.`
        : "This can't be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () =>
            void attempt(async () => {
              await removeSession(db, id, clips);
              router.dismissTo('/sessions');
            }),
        },
      ],
    );

  return (
    <Screen title="Edit session">
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ThemedText type="strong">Name</ThemedText>
        <NameField value={name} onChangeText={changeName} />
        {clips.length > 0 && (
          <>
            <ThemedText type="strong">Cover picture</ThemedText>
            <FlatList
              horizontal
              data={clips}
              keyExtractor={(clip) => clip.id}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.covers}
              renderItem={({ item }) => {
                const chosen = item.id === session.cover?.id;
                return (
                  <Pressable
                    accessibilityRole="radio"
                    accessibilityLabel={`Clip from ${exactTime(item.startedAt, hour24)}`}
                    accessibilityState={{ checked: chosen }}
                    onPress={() => void attempt(() => chooseCover(db, id, item.id))}
                    style={[
                      styles.cover,
                      { backgroundColor: theme.backgroundSelected, borderColor: chosen ? theme.accent : theme.background },
                    ]}>
                    <Still clip={item} />
                  </Pressable>
                );
              }}
            />
            <Button
              look="second"
              icon={RotateCw}
              label="Rotate all clips"
              onPress={() => void attempt(() => turnClips(db, ids))}
            />
            <Button
              look="second"
              icon={ArrowRightLeft}
              label="Move all clips to another session"
              onPress={() =>
                void attempt(async () => {
                  // Before moving: an emptied session only stays when it has a name.
                  await renameSession(db, id, name);
                  typed.current = null;
                  router.push({ pathname: '/move', params: { ids: ids.join(',') } });
                })
              }
            />
          </>
        )}
        <Button look="second" icon={Trash2} label="Delete session" onPress={askToDelete} />
        <Button label="Done" onPress={() => void done()} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.three, gap: Spacing.three },
  centered: { textAlign: 'center', padding: Spacing.four },
  covers: { gap: Spacing.two },
  cover: { width: 88, height: 112, borderWidth: 4, borderRadius: Radius.card, overflow: 'hidden' },
});
