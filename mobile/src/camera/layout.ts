import { StyleSheet } from 'react-native';

/** The shape of every clip, held upright. */
const SHAPE = 9 / 16;
const TOP = 56;

/** Setup and recording lie in the same places, so nothing jumps when a session starts. */
export const layout = StyleSheet.create({
  top: { height: TOP },
  frame: { flex: 1 },
  tray: { height: 116 },
});

/**
 * Where the whole picture goes: as large as it fits, under the top buttons when there is room. The
 * controls lie on top of it and never make it smaller.
 */
export function pictureIn(screen: { width: number; height: number }) {
  const width = Math.min(screen.width, screen.height * SHAPE);
  const height = width / SHAPE;
  return { width, height, left: (screen.width - width) / 2, top: Math.min(TOP, screen.height - height) };
}
