import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { Radius, TouchTarget } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  label: string;
  icon: LucideIcon;
  onPress: () => void;
  /** Set for a switch, such as the grid. */
  on?: boolean;
  disabled?: boolean;
  /** Fill and icon color, when it is not on a normal screen. */
  fill?: string;
  ink?: string;
  /** Degrees the icon is turned, so it stays upright on a phone held sideways. */
  turn?: number;
  style?: StyleProp<ViewStyle>;
};

export function IconButton(props: Props) {
  const { label, icon: Icon, onPress, on, disabled = false, fill, ink, turn = 0, style } = props;
  const theme = useTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole={on === undefined ? 'button' : 'switch'}
      accessibilityState={{ disabled, checked: on }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: fill ?? theme.backgroundElement },
        (pressed || disabled) && styles.faded,
        style,
      ]}>
      <Icon size={22} color={ink ?? theme.text} style={{ transform: [{ rotate: `${turn}deg` }] }} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: TouchTarget.normal,
    height: TouchTarget.normal,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.full,
  },
  faded: { opacity: 0.5 },
});
