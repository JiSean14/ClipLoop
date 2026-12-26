import Storage from 'expo-sqlite/kv-store';
import { Appearance, Platform } from 'react-native';

/** Automatic follows the phone. */
export const LOOKS = ['auto', 'light', 'dark'] as const;
export type Look = (typeof LOOKS)[number];

/** Until someone chooses. */
const FIRST: Look = 'light';

const KEY = 'look';

/** Read at once, not in the background, so the app never opens in the wrong colors first. */
export function savedLook(): Look {
  try {
    const saved = Storage.getItemSync(KEY);
    return LOOKS.find((look) => look === saved) ?? FIRST;
  } catch {
    return FIRST;
  }
}

export function chooseLook(look: Look) {
  Appearance.setColorScheme(look);
  Storage.setItem(KEY, look).catch(() => {}); // Only the memory of the choice is lost.
}

/** Before the first screen. Building the app for a phone also starts it as a web page once, which has no such setting. */
export function applySavedLook() {
  if (Platform.OS === 'web') return;
  const look = savedLook();
  if (look !== 'auto') Appearance.setColorScheme(look);
}
