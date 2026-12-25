import { useState } from 'react';
import { FlatList, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Button } from '@/components/button';
import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { allSessions, clipsOf, type Clip } from '@/data/library';
import { useLibrary } from '@/data/use-library';
import { count } from '@/format';
import { ClipRow } from '@/library/clip-row';
import { rowsOf, type Tile } from '@/library/rows';
import { sessionTitle } from '@/library/session-screen';

type Line = { key: string; title: string } | { key: string; row: Tile<Clip>[] };

/** Clips from every session, grouped by session, to add to the reel. */
export function AddClips({ onAdd }: { onAdd: (clips: readonly Clip[]) => void }) {
  const { fontScale } = useWindowDimensions();
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  const groups = useLibrary('add clips', async (db) => {
    const found = [];
    for (const session of await allSessions(db)) {
      if (session.clips > 0) found.push({ session, clips: await clipsOf(db, session.id) });
    }
    return found;
  });
  if (!groups) return <Loading />;

  const lines = groups.flatMap(({ session, clips }): Line[] => [
    { key: session.id, title: sessionTitle(session) },
    ...rowsOf(clips, fontScale > 1.5).map((row) => ({ key: row[0].item.id, row })),
  ]);
  const chosen = groups.flatMap(({ clips }) => clips).filter(({ id }) => ids.has(id));
  const toggle = (id: string) => {
    const next = new Set(ids);
    if (!next.delete(id)) next.add(id);
    setIds(next);
  };
  return (
    <Screen title="Add clips">
      <FlatList
        data={lines}
        keyExtractor={({ key }) => key}
        contentContainerStyle={styles.list}
        renderItem={({ item }) =>
          'title' in item ? (
            <ThemedText type="strong" accessibilityRole="header" style={styles.title}>
              {item.title}
            </ThemedText>
          ) : (
            <ClipRow row={item.row} selected={ids} onToggle={toggle} onOpen={({ id }) => toggle(id)} />
          )
        }
      />
      <View style={styles.bottom}>
        <Button
          label={chosen.length > 0 ? `Add ${count(chosen.length, 'clip')}` : 'Choose clips to add'}
          disabled={chosen.length === 0}
          onPress={() => onAdd([...chosen].sort((a, b) => a.startedAt - b.startedAt))}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.three },
  title: { paddingVertical: Spacing.two },
  bottom: { paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
});
