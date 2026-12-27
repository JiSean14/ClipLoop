import { createVideoPlayer, type VideoPlayer } from 'expo-video';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import type { Items } from './reel';
import { ReelPlayer } from './reel-player';

/** A few seconds of 4K. Without a limit each of the two players would take about 140 megabytes. */
const BUFFER = { preferredForwardBufferDuration: 5, minBufferForPlayback: 0.5, maxBufferBytes: 40_000_000 };

function makePlayer(): VideoPlayer {
  const player = createVideoPlayer(null);
  player.bufferOptions = BUFFER;
  return player;
}

/** One for the life of the component. Hand it changed pieces with `setItems`. */
export function useReelPlayer(items: Items, solo?: string) {
  const [player] = useState(() => new ReelPlayer<VideoPlayer>(items, makePlayer, solo));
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
