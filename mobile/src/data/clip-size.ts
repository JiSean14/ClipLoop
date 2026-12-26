import Storage from 'expo-sqlite/kv-store';

import { CLIP_SIZES, USUAL_SIZE } from '@/library/clip-lines';

const KEY = 'clip-size';

/** The place in the list of sizes that was chosen last. */
export function savedClipSize(): number {
  try {
    const saved = Storage.getItemSync(KEY);
    const at = CLIP_SIZES.findIndex(({ id }) => id === saved);
    return at < 0 ? USUAL_SIZE : at;
  } catch {
    return USUAL_SIZE;
  }
}

export function saveClipSize(at: number) {
  Storage.setItem(KEY, CLIP_SIZES[at].id).catch(() => {}); // Only the memory of the choice is lost.
}
