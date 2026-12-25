import { StyleSheet } from 'react-native';

import { Radius } from '@/constants/theme';

/** Setup and recording lie in the same places, so nothing jumps when a session starts. */
export const layout = StyleSheet.create({
  top: { height: 56 },
  frame: { flex: 1, marginHorizontal: 12, borderRadius: Radius.camera, overflow: 'hidden' },
  tray: { height: 136 },
});
