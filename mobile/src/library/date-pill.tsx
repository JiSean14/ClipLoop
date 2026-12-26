import { StyleSheet } from 'react-native';
import Animated, { useAnimatedStyle, type SharedValue } from 'react-native-reanimated';

import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = { date: string; shown: SharedValue<number> };

/** The date of the clips at the top, while scrolling. The headings say the same to a screen reader. */
export function DatePill({ date, shown }: Props) {
  const theme = useTheme();
  const fade = useAnimatedStyle(() => ({ opacity: shown.get() }));
  return (
    <Animated.View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={[styles.pill, { backgroundColor: theme.text }, fade]}>
      <ThemedText type="strong" themeColor="background" numberOfLines={1} maxFontSizeMultiplier={1.5}>
        {date}
      </ThemedText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    top: Spacing.two,
    alignSelf: 'center',
    maxWidth: '90%',
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
    borderRadius: Radius.full,
    elevation: 4,
  },
});
