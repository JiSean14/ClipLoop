import { Paths, type File } from 'expo-file-system';

import { extraTurn, newReelFile, videoFile } from '@/data/clip-files';
import VideoTools from '@/modules/video-tools';
import { pathOf } from '@/recording/file-path';
import { newJob } from './job';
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
  const job = newJob();
  let cancelled = false;
  const timer = setInterval(() => {
    VideoTools.reelProgress().then(
      (part) => !cancelled && onProgress(part),
      () => {},
    );
  }, 500);
  const file = async () => {
    // First, because it also frees the room of the reel before this one.
    const target = newReelFile(`Clipterval ${Date.now()}.mp4`);
    const missing = bytesFor(items) + SPARE_BYTES - Paths.availableDiskSpace;
    if (missing > 0) throw new NeedsSpace(missing);

    const turns = turnsForCopy(items);
    const paths = items.map(({ clip }) => pathOf(videoFile(clip.fileName)));
    // Some videos cannot be copied for a reason only found on the way. Encoding can still work.
    const copied =
      turns !== null &&
      (await VideoTools.joinClips(paths, pathOf(target), extraTurn(turns), job).catch((error) => {
        console.warn('The clips could not be copied into a reel', error);
        return false;
      }));
    if (cancelled) throw new Error('Cancelled');
    if (!copied) {
      const { width, height } = frameOf(items);
      const pieces = items.map(({ fromMs, toMs, turns: own }, index) => ({
        path: paths[index],
        fromMs,
        toMs,
        turn: extraTurn(own),
      }));
      await VideoTools.makeReel(pieces, pathOf(target), width, height, job);
    }
    return target;
  };
  return {
    done: file().finally(() => clearInterval(timer)),
    cancel: () => {
      cancelled = true;
      void VideoTools.stopWork(job).catch(() => {});
    },
  };
}
