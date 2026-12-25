import { StyleSheet, TextInput, type TextInputProps } from 'react-native';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const LONGEST_NAME = 40;

export function NameField(props: TextInputProps) {
  const theme = useTheme();
  return (
    <TextInput
      accessibilityLabel="Session name"
      placeholder="Name, or leave empty for the date"
      placeholderTextColor={theme.textSecondary}
      maxLength={LONGEST_NAME}
      returnKeyType="done"
      style={[styles.field, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }]}
      {...props}
    />
  );
}

const styles = StyleSheet.create({
  field: {
    minHeight: 56,
    borderWidth: 1.5,
    borderRadius: Radius.small,
    paddingHorizontal: Spacing.three,
    fontFamily: Fonts.regular,
    fontSize: 17,
  },
});
