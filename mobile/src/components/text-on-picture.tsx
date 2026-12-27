import { StyleSheet, View } from 'react-native';

import { OnVideo, OUTLINE } from '@/constants/theme';
import { ThemedText, type ThemedTextProps } from './themed-text';

/**
 * White words straight on the camera picture, with a tight dark edge. A text can have only one shadow, and one is too
 * faint on a bright picture, so two copies with only their shadow in sight lie behind it.
 */
export function TextOnPicture({ style, ...rest }: ThemedTextProps) {
  return (
    <View>
      <View style={StyleSheet.absoluteFill} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {[0, 1].map((copy) => (
          <ThemedText
            key={copy}
            {...rest}
            accessibilityLiveRegion="none"
            style={[style, styles.words, OUTLINE.edge, StyleSheet.absoluteFill]}
          />
        ))}
      </View>
      <ThemedText {...rest} style={[style, styles.words, OUTLINE.words]} />
    </View>
  );
}

const styles = StyleSheet.create({ words: { color: OnVideo.text } });
