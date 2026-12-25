import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button } from '@/components/button';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { fileSize } from '@/format';
import { useTheme } from '@/hooks/use-theme';
import { makeReel, NeedsSpace } from './export';
import type { Items } from './reel';

type Props = { items: Items; onDone: (uri: string) => void; onCancel: () => void };

export function Making({ items, onDone, onCancel }: Props) {
  useKeepAwake();
  const [attempt, setAttempt] = useState(0);
  const [part, setPart] = useState(0);
  const [problem, setProblem] = useState<string | null>(null);
  const start = useEffectEvent(() => makeReel(items, setPart));
  const done = useEffectEvent(onDone);

  // Leaving this screen in any way ends the work.
  useEffect(() => {
    let current = true;
    const making = start();
    making.done.then(
      ({ uri }) => current && done(uri),
      (error: unknown) => {
        if (!current) return;
        if (!(error instanceof NeedsSpace)) console.warn('The reel could not be made', error);
        setProblem(
          error instanceof NeedsSpace
            ? `Free up ${fileSize(error.bytes)} to make this reel.`
            : "Your reel couldn't be made. Your clips are safe.",
        );
      },
    );
    return () => {
      current = false;
      making.cancel();
    };
  }, [attempt]);

  if (problem !== null) {
    return (
      <Screen title="Reel">
        <View style={styles.middle}>
          <ThemedText type="strong" accessibilityLiveRegion="polite" style={styles.centered}>
            {problem}
          </ThemedText>
          <Button
            label="Try again"
            onPress={() => {
              setProblem(null);
              setPart(0);
              setAttempt(attempt + 1);
            }}
          />
          <Button look="second" label="Back to the edit" onPress={onCancel} />
        </View>
      </Screen>
    );
  }
  return (
    <Screen title="Reel">
      <Progress words={`Making your reel, ${Math.round(part * 100)}%`} part={part} onCancel={onCancel}>
        Keep the app open
      </Progress>
    </Screen>
  );
}

type ProgressProps = { words: string; part: number; children?: string; onCancel: () => void };

export function Progress({ words, part, children, onCancel }: ProgressProps) {
  const theme = useTheme();
  return (
    <View style={styles.middle}>
      <ThemedText type="strong" style={styles.centered}>
        {words}
      </ThemedText>
      <View style={[styles.track, { backgroundColor: theme.backgroundSelected }]}>
        <View style={[styles.done, { backgroundColor: theme.accent, width: `${part * 100}%` }]} />
      </View>
      {children !== undefined && (
        <ThemedText themeColor="textSecondary" style={styles.centered}>
          {children}
        </ThemedText>
      )}
      <Button look="second" label="Cancel" onPress={onCancel} />
    </View>
  );
}

const styles = StyleSheet.create({
  middle: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  centered: { textAlign: 'center' },
  track: { height: 8, borderRadius: Radius.full, overflow: 'hidden' },
  done: { height: '100%', borderRadius: Radius.full },
});
