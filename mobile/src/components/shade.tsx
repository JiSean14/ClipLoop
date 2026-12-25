import { StyleSheet, View } from 'react-native';

import { OnVideo } from '@/constants/theme';

/**
 * Darkens the bottom of a picture behind words. It is fully dark from a third of the way down, so
 * give the words that much room above them.
 */
export function Shade() {
  return <View pointerEvents="none" style={styles.shade} />;
}

const part = (opacity: number) =>
  OnVideo.frame + Math.round(opacity * 255).toString(16).padStart(2, '0');

const styles = StyleSheet.create({
  shade: {
    ...StyleSheet.absoluteFill,
    backgroundImage: `linear-gradient(to bottom, ${part(0)} 0%, ${part(0.7)} 33%, ${part(0.85)} 100%)`,
  },
});
