import { FlatList, StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Screen } from '@/components/screen';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { clock, exactTime, longDate } from '@/format';
import { useHour24 } from '@/hooks/use-hour24';
import { useTheme } from '@/hooks/use-theme';
import type { LeftOut, Why } from './choose';
import type { Items } from './reel';

const WHY: Record<Why, string> = {
  dark: 'Too dark',
  blurry: 'Too blurry',
  shaky: 'Too shaky',
  unread: 'Could not be read',
  full: 'Did not fit the length',
};

type Props = { note?: string; clips: readonly LeftOut[]; items: Items; onAdd: (clip: LeftOut) => void };

/** What Suggested edit did not use, and why. The person has the last word. */
export function LeftOutClips({ note, clips, items, onAdd }: Props) {
  const theme = useTheme();
  const hour24 = useHour24();
  const used = new Set(items.map(({ clip }) => clip.id));
  const severalDays = new Set(clips.map(({ clip }) => longDate(clip.startedAt))).size > 1;
  return (
    <Screen title="Left out">
      <FlatList
        data={clips}
        keyExtractor={({ clip }) => clip.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <View style={styles.top}>
            {note && <ThemedText themeColor="textSecondary">{note}</ThemedText>}
            <ThemedText>Add any clip you want to keep. It makes your reel a little longer.</ThemedText>
          </View>
        }
        renderItem={({ item }) => {
          const { clip, why } = item;
          const added = used.has(clip.id);
          return (
            <Card style={styles.row}>
              <View style={[styles.picture, { backgroundColor: theme.backgroundSelected }]}>
                <Still clip={clip} />
              </View>
              <View style={styles.words}>
                <ThemedText type="strong">{clock(Math.round(clip.lengthMs / 1000) * 1000)}</ThemedText>
                {severalDays && <ThemedText type="small">{longDate(clip.startedAt)}</ThemedText>}
                <ThemedText type="small" themeColor="textSecondary">
                  {WHY[why]}
                </ThemedText>
              </View>
              <Button
                small
                look="second"
                label={added ? 'Added' : 'Add'}
                accessibilityLabel={`${added ? 'Added' : 'Add'} the clip from ${exactTime(clip.startedAt, hour24)}`}
                disabled={added}
                onPress={() => onAdd(item)}
              />
            </Card>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { padding: Spacing.three, gap: Spacing.two },
  top: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  picture: { width: 72, height: 72, borderRadius: Radius.small, overflow: 'hidden' },
  words: { flex: 1 },
});
