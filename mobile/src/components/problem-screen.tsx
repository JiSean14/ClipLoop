import { Pressable, ScrollView, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = { error: Error; onRetry: () => void };

export function ProblemScreen({ error, onRetry }: Props) {
  const theme = useTheme();
  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <ThemedText type="subtitle" accessibilityRole="header" style={styles.centered}>
          Something stopped working
        </ThemedText>
        <ThemedText style={styles.centered}>Try again. If it keeps happening, send us this message:</ThemedText>
        <ThemedText type="code" selectable style={styles.centered}>
          {error.message}
        </ThemedText>
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={[styles.button, { backgroundColor: theme.highlight }]}>
          <ThemedText type="strong" themeColor="onHighlight">
            Try again
          </ThemedText>
        </Pressable>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: Spacing.four, gap: Spacing.three },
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
