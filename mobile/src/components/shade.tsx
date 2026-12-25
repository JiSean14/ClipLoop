import { useId } from 'react';
import { StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { OnVideo } from '@/constants/theme';

/**
 * Darkens the bottom of a picture behind words. It is fully dark from a third of the way down, so
 * give the words that much room above them.
 */
export function Shade() {
  const id = useId();
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" pointerEvents="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={OnVideo.frame} stopOpacity="0" />
          <Stop offset="0.33" stopColor={OnVideo.frame} stopOpacity="0.7" />
          <Stop offset="1" stopColor={OnVideo.frame} stopOpacity="0.85" />
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={`url(#${id})`} />
    </Svg>
  );
}
