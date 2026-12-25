import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { Items } from './reel';
import { ReelPlayer } from './reel-player';

/** One for the life of the component: give that a new `key` for other clips. */
export function useReelPlayer(items: Items, index = 0) {
  const [player] = useState(() => new ReelPlayer<VideoPlayer>(items, () => createVideoPlayer(null), index));
  useEffect(() => {
    // The players stop by themselves when the app is left. This keeps the button right.
    const away = AppState.addEventListener('change', (state) => state === 'background' && player.pause());
    return () => {
      away.remove();
      player.close();
    };
  }, [player]);
  return player;
}
