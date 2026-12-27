import { StyleSheet, View } from 'react-native';

import { TextOnPicture } from '@/components/text-on-picture';
import { ThemedText } from '@/components/themed-text';
import { OnVideo } from '@/constants/theme';

type Props = { value: string; size: number; /** Not on the dark screen while recording. */ onPicture: boolean };

/**
 * A large clock. The font's digits differ in width, so each gets a box of its own and the number
 * does not shift while it counts. It is already large, so it does not grow with the text size.
 */
export function Digits({ value, size, onPicture }: Props) {
  const Digit = onPicture ? TextOnPicture : ThemedText;
  return (
    <View style={styles.row} accessible accessibilityRole="timer" accessibilityLabel={value}>
      {[...value].map((character, index) => (
        <Digit
          // Counted from the end, so 10:00 becoming 9:59 keeps the other digits in place.
          key={value.length - index}
          type="countdown"
          allowFontScaling={false}
          style={{
            color: OnVideo.buttonOn,
            fontSize: size,
            lineHeight: size * 1.1,
            width: size * (character === ':' ? 0.3 : 0.62),
            textAlign: 'center',
          }}>
          {character}
        </Digit>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', justifyContent: 'center' } });
