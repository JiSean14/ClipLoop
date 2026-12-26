import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, View, type ViewProps } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** `highlighted` cards stand out in green. Their rows say so too. */
export function Card({ style, highlighted = false, ...rest }: ViewProps & { highlighted?: boolean }) {
  return <ThemedView type={highlighted ? 'highlight' : 'backgroundElement'} style={[styles.card, style]} {...rest} />;
}

type RowProps = { icon: LucideIcon; label: string; detail?: string; onPress: () => void; highlighted?: boolean };

/** A line in a card that leads somewhere. */
export function CardRow({ icon: Icon, label, detail, onPress, highlighted = false }: RowProps) {
  const theme = useTheme();
  const ink = highlighted ? 'onHighlight' : 'text';
  const second = highlighted ? 'onHighlightSecond' : 'textSecondary';
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.faded]}>
      <Icon size={20} color={theme[ink]} />
      <View style={styles.words}>
        <ThemedText themeColor={ink}>{label}</ThemedText>
        {detail !== undefined && (
          <ThemedText type="small" themeColor={second}>
            {detail}
          </ThemedText>
        )}
      </View>
      <ChevronRight size={20} color={theme[second]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.two },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  words: { flex: 1 },
  faded: { opacity: 0.5 },
});
