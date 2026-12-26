import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing, TouchTarget, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const LOOKS = {
  main: ['accent', 'onAccent'],
  second: ['backgroundSelected', 'text'],
  /** Stop, and nothing else: the text color as a fill. */
  strong: ['text', 'background'],
  danger: ['record', 'onRecord'],
  plain: [undefined, 'text'],
} as const satisfies Record<string, readonly [ThemeColor | undefined, ThemeColor]>;

type Props = {
  label: string;
  /** For a screen reader, when the label alone does not say which one. */
  accessibilityLabel?: string;
  onPress: () => void;
  look?: keyof typeof LOOKS;
  icon?: LucideIcon;
  disabled?: boolean;
  selected?: boolean;
  /** For Pause and Stop. */
  tall?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function Button(props: Props) {
  const { label, onPress, look = 'main', icon: Icon, disabled = false, selected, tall, small, style } = props;
  const { accessibilityLabel } = props;
  const theme = useTheme();
  const [fill, ink] = LOOKS[look];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { minHeight: tall ? TouchTarget.large : small ? TouchTarget.normal : 56 },
        small && styles.small,
        fill && { backgroundColor: theme[fill] },
        (pressed || disabled) && styles.faded,
        style,
      ]}>
      {Icon && <Icon size={20} color={theme[ink]} />}
      <ThemedText type="strong" themeColor={ink} style={styles.label}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
    borderRadius: Radius.full,
  },
  small: { paddingHorizontal: Spacing.three },
  label: { textAlign: 'center', flexShrink: 1 },
  faded: { opacity: 0.5 },
});
