import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type ChoiceProps<T extends string> = {
  label: string;
  hint?: string;
  chosen: T;
  choices: readonly { value: T; label: string }[];
  onChange: (choice: T) => void;
};

/** A few choices beside each other, of which one is on. */
export function Choice<T extends string>({ label, hint, chosen, choices, onChange }: ChoiceProps<T>) {
  const theme = useTheme();
  return (
    <View style={styles.choice} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <ThemedText themeColor="textSecondary">{label}</ThemedText>
      <View style={styles.pills}>
        {choices.map(({ value, label: words }) => {
          const selected = value === chosen;
          return (
            <Pressable
              key={value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(value)}
              style={[styles.pill, { backgroundColor: selected ? theme.chosen : theme.backgroundSelected }]}>
              <ThemedText type="strong" themeColor={selected ? 'onChosen' : 'text'}>
                {words}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {hint !== undefined && (
        <ThemedText type="small" themeColor="textSecondary">
          {hint}
        </ThemedText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  choice: { gap: Spacing.two },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  pill: {
    minHeight: TouchTarget.normal,
    justifyContent: 'center',
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
});
