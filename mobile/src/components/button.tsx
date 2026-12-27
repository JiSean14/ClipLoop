import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { OnVideo, Radius, Spacing, TouchTarget, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

const LOOKS = {
  main: ['highlight', 'onHighlight'],
  second: ['backgroundSelected', 'text'],
  /** Stop, and nothing else: the text color as a fill. */
  strong: ['text', 'background'],
  danger: ['record', 'onRecord'],
  plain: [undefined, 'text'],
} as const satisfies Record<string, readonly [ThemeColor | undefined, ThemeColor]>;

/** Straight on the camera's picture, the same in both modes. */
const ON_PICTURE = {
  glass: [OnVideo.button, OnVideo.text],
  bright: [OnVideo.buttonOn, OnVideo.onButtonOn],
} as const;

type Props = {
  label: string;
  /** For a screen reader, when the label alone does not say which one. */
  accessibilityLabel?: string;
  onPress: () => void;
  look?: keyof typeof LOOKS | keyof typeof ON_PICTURE;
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
  const [fill, ink] =
    look === 'glass' || look === 'bright'
      ? ON_PICTURE[look]
      : [LOOKS[look][0] && theme[LOOKS[look][0]], theme[LOOKS[look][1]]];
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
        fill && { backgroundColor: fill },
        (pressed || disabled) && styles.faded,
        style,
      ]}>
      {Icon && <Icon size={20} color={ink} />}
      <ThemedText type="strong" style={[styles.label, { color: ink }]}>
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
