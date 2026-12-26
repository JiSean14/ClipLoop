import { StyleSheet, View } from 'react-native';

import { OUTLINE } from '@/constants/theme';
import { ThemedText } from '@/components/themed-text';

type Props = { value: string; size: number; color: string };

/**
 * A large clock. The font's digits differ in width, so each gets a box of its own and the number
 * does not shift while it counts. It is already large, so it does not grow with the text size.
 */
export function Digits({ value, size, color }: Props) {
  return (
    <View style={styles.row} accessible accessibilityRole="timer" accessibilityLabel={value}>
      {[...value].map((character, index) => (
        <ThemedText
          // Counted from the end, so 10:00 becoming 9:59 keeps the other digits in place.
          key={value.length - index}
          type="countdown"
          allowFontScaling={false}
          style={{
            ...OUTLINE.words,
            color,
            fontSize: size,
            lineHeight: size * 1.1,
            width: size * (character === ':' ? 0.3 : 0.62),
            textAlign: 'center',
          }}>
          {character}
        </ThemedText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', justifyContent: 'center' } });
