import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Card({ style, ...rest }: ViewProps) {
  return <ThemedView type="backgroundElement" style={[styles.card, style]} {...rest} />;
}

type RowProps = { icon: LucideIcon; label: string; detail?: string; onPress: () => void };

/** A line in a card that leads somewhere. */
export function CardRow({ icon: Icon, label, detail, onPress }: RowProps) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.faded]}>
      <Icon size={20} color={theme.text} />
      <View style={styles.words}>
        <ThemedText>{label}</ThemedText>
        {detail !== undefined && (
          <ThemedText type="small" themeColor="textSecondary">
            {detail}
          </ThemedText>
        )}
      </View>
      <ChevronRight size={20} color={theme.textSecondary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  words: { flex: 1 },
  faded: { opacity: 0.5 },
});
