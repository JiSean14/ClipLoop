import type { ReactNode } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Card } from '@/components/card';
import { Still } from '@/components/still';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import type { SessionSummary } from '@/data/library';
import { count, fileSize, longDate, timeOfDay } from '@/format';
import { useHour24 } from '@/hooks/use-hour24';
import { useTheme } from '@/hooks/use-theme';
import { sessionTitle } from './session-screen';

type Props = { session: SessionSummary; onPress: () => void; right?: ReactNode };

/** One session as a line, in "All sessions" and when moving clips. */
export function SessionLine({ session, onPress, right }: Props) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const time = timeOfDay(session.date, useHour24());
  const details = [
    ...(session.name ? [longDate(session.date)] : []),
    time,
    count(session.clips, 'clip'),
    ...(session.clips > 0 ? [fileSize(session.bytes)] : []),
  ];
  return (
    <Card style={styles.card}>
      <Pressable accessibilityRole="button" onPress={onPress} style={styles.main}>
        {/* With large text the words need its room. */}
        {fontScale <= 1.5 && (
          <View style={[styles.picture, { backgroundColor: theme.backgroundSelected }]}>
            {session.cover && <Still clip={session.cover} />}
          </View>
        )}
        <View style={styles.words}>
          <ThemedText type="strong">{sessionTitle(session)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {details.join(' · ')}
          </ThemedText>
        </View>
      </Pressable>
      {right}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', marginBottom: Spacing.two },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  picture: { width: 72, height: 72, borderRadius: Radius.small, overflow: 'hidden' },
  words: { flex: 1 },
});
