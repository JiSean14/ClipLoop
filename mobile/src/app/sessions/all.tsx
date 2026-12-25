import { useRouter } from 'expo-router';
import { Pencil, Plus } from 'lucide-react-native';
import { FlatList, StyleSheet } from 'react-native';

import { IconButton } from '@/components/icon-button';
import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { allSessions } from '@/data/library';
import { useLibrary } from '@/data/use-library';
import { fileSize } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import { SessionLine } from '@/library/session-list';
import { sessionTitle } from '@/library/session-screen';

export default function AllSessions() {
  const router = useRouter();
  const theme = useTheme();
  const sessions = useLibrary('sessions', allSessions);
  if (!sessions) return <Loading />;
  const bytes = sessions.reduce((sum, session) => sum + session.bytes, 0);
  return (
    <Screen
      title="All sessions"
      right={<IconButton label="New session" icon={Plus} onPress={() => router.push('/sessions/new')} />}>
      <FlatList
        data={sessions}
        keyExtractor={({ id }) => id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <ThemedText themeColor="textSecondary" style={styles.centered}>
            {bytes > 0 ? `Clipterval is using ${fileSize(bytes)}` : 'No clips on this phone.'}
          </ThemedText>
        }
        renderItem={({ item }) => (
          <SessionLine
            session={item}
            onPress={() => router.push(`/sessions/${item.id}`)}
            right={
              <IconButton
                label={`Edit ${sessionTitle(item)}`}
                icon={Pencil}
                fill={theme.backgroundSelected}
                onPress={() => router.push(`/sessions/${item.id}/edit`)}
              />
            }
          />
        )}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.three },
  centered: { textAlign: 'center', paddingBottom: Spacing.three },
});
