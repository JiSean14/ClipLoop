import { randomUUID } from 'expo-crypto';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { Plus } from 'lucide-react-native';
import { useRef } from 'react';
import { Alert, FlatList, StyleSheet } from 'react-native';

import { Button } from '@/components/button';
import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { allSessions, clipsWithIds, createSession, moveClips } from '@/data/library';
import { useLibrary } from '@/data/use-library';
import { count } from '@/format';
import { SessionLine } from '@/library/session-list';

export default function MoveClips() {
  const db = useSQLiteContext();
  const router = useRouter();
  const { ids: joined = '' } = useLocalSearchParams<{ ids?: string }>();
  const ids = joined.split(',').filter(Boolean);
  const moving = useRef(false);
  const found = useLibrary(`move ${joined}`, async (database) => ({
    sessions: await allSessions(database),
    clips: await clipsWithIds(database, ids),
  }));
  if (!found) return <Loading />;

  const { sessions, clips } = found;
  const from = new Set(clips.map(({ sessionId }) => sessionId));
  const only = from.size === 1 ? sessions.find(({ id }) => from.has(id)) : undefined;
  // Moving everything out of one session into a new one would change nothing.
  const wholeSession = only !== undefined && only.clips === clips.length;

  const move = async (target: string | null) => {
    if (moving.current) return;
    moving.current = true;
    try {
      const id = target ?? randomUUID();
      if (target === null) await createSession(db, id, '', Date.now());
      await moveClips(db, ids, id);
      router.dismissTo('/sessions');
      router.push(target === null ? `/sessions/${id}/edit` : `/sessions/${id}`);
    } catch {
      moving.current = false;
      Alert.alert('The clips could not be moved.', 'They are still where they were. Try again.');
    }
  };

  return (
    <Screen title={`Move ${count(clips.length, 'clip')} to`}>
      <FlatList
        data={sessions.filter(({ id }) => id !== only?.id)}
        keyExtractor={({ id }) => id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          wholeSession ? undefined : (
            <Button icon={Plus} label="New session" onPress={() => void move(null)} style={styles.new} />
          )
        }
        ListEmptyComponent={
          wholeSession ? (
            <ThemedText themeColor="textSecondary" style={styles.centered}>
              There is no other session yet.
            </ThemedText>
          ) : undefined
        }
        renderItem={({ item }) => <SessionLine session={item} onPress={() => void move(item.id)} />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.three },
  new: { marginBottom: Spacing.three },
  centered: { textAlign: 'center' },
});
