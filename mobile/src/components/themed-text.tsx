import { StyleSheet, Text, type TextProps } from 'react-native';

import { Fonts, type ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'strong' | 'small' | 'subtitle' | 'title' | 'countdown' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor = 'text', ...rest }: ThemedTextProps) {
  const theme = useTheme();
  return <Text style={[{ color: theme[themeColor] }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  default: { fontFamily: Fonts.regular, fontSize: 16, lineHeight: 24 },
  strong: { fontFamily: Fonts.semiBold, fontSize: 16, lineHeight: 24 },
  small: { fontFamily: Fonts.medium, fontSize: 14, lineHeight: 20 },
  subtitle: { fontFamily: Fonts.semiBold, fontSize: 28, lineHeight: 36 },
  title: { fontFamily: Fonts.semiBold, fontSize: 48, lineHeight: 56 },
  // Digits of equal width, so the number does not jump about while counting.
  countdown: { fontFamily: Fonts.semiBold, fontSize: 72, lineHeight: 80, fontVariant: ['tabular-nums'] },
  code: { fontFamily: Fonts.mono, fontSize: 12, lineHeight: 18 },
});
