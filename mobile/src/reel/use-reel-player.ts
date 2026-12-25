import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect, useState } from 'react';

import type { Items } from './reel';
import { ReelPlayer } from './reel-player';

/** One for the life of the component: give that a new `key` for other clips. */
export function useReelPlayer(items: Items, index = 0) {
  const [player] = useState(() => new ReelPlayer<VideoPlayer>(items, () => createVideoPlayer(null), index));
  useEffect(() => player.close, [player]);
  return player;
}
