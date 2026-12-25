import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function ProblemScreen({ onRetry }: { onRetry: () => void }) {
  const theme = useTheme();
  return (
    <ThemedView style={styles.screen}>
      <ThemedText type="subtitle" accessibilityRole="header" style={styles.centered}>
        Something went wrong
      </ThemedText>
      <ThemedText style={styles.centered}>
        Clipterval could not open. Nothing was deleted: your clips are still on this phone.
      </ThemedText>
      <Pressable
        accessibilityRole="button"
        onPress={onRetry}
        style={[styles.button, { backgroundColor: theme.accent }]}>
        <ThemedText type="strong" themeColor="onAccent">
          Try again
        </ThemedText>
      </Pressable>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
  centered: { textAlign: 'center' },
  button: {
    minHeight: TouchTarget.normal,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
});
