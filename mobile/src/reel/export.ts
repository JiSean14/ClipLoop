import { Paths, type File } from 'expo-file-system';

import { extraTurn, newReelFile, videoFile } from '@/data/clip-files';
import VideoTools from '@/modules/video-tools';
import { pathOf } from '@/recording/file-path';
import { bytesFor, frameOf, turnsForCopy, type Items } from './reel';

/** Left free, so the phone itself keeps working. */
const SPARE_BYTES = 200e6;

export class NeedsSpace extends Error {
  constructor(readonly bytes: number) {
    super('Not enough free space for the reel');
  }
}

export type Making = { done: Promise<File>; cancel: () => void };

/** Writes the reel to a file of its own. The clips are only read. */
export function makeReel(items: Items, onProgress: (part: number) => void): Making {
  let cancelled = false;
  const timer = setInterval(() => {
    VideoTools.reelProgress().then(
      (part) => !cancelled && onProgress(part),
      () => {},
    );
  }, 500);
  const file = async () => {
    const missing = bytesFor(items) + SPARE_BYTES - Paths.availableDiskSpace;
    if (missing > 0) throw new NeedsSpace(missing);

    const target = newReelFile(`Clipterval ${Date.now()}.mp4`);
    const turns = turnsForCopy(items);
    const paths = items.map(({ clip }) => pathOf(videoFile(clip.fileName)));
    const copied = turns !== null && (await VideoTools.joinClips(paths, pathOf(target), extraTurn(turns)));
    if (cancelled) throw new Error('Cancelled');
    if (!copied) {
      const { width, height } = frameOf(items);
      const pieces = items.map(({ fromMs, toMs, turns: own }, index) => ({
        path: paths[index],
        fromMs,
        toMs,
        turn: extraTurn(own),
      }));
      await VideoTools.makeReel(pieces, pathOf(target), width, height);
    }
    return target;
  };
  return {
    done: file().finally(() => clearInterval(timer)),
    cancel: () => {
      cancelled = true;
      void VideoTools.stopWork().catch(() => {});
    },
  };
}
