import { Paths } from 'expo-file-system';
import type { CameraVideoOutput } from 'react-native-vision-camera';

import { describeFile, newRunFile, stillOf, videoFile } from '@/data/clip-files';
import type { Database } from '@/data/database';
import { addClip, countMissed } from '@/data/library';
import VideoTools from '@/modules/video-tools';
import { record } from '@/recording/camera-recording';
import { pathOf } from '@/recording/file-path';
import type { Phone } from '@/recording/runner';

/** Connects the runner to the camera, the clips folder and the database. */
export function appPhone(output: CameraVideoOutput, db: Database, runId: string): Phone {
  const startTimes = new Map<number, number>();
  return {
    // A steady clock: it does not jump when the phone corrects its time.
    now: () => performance.now(),
    read: () => VideoTools.readPhone(),
    freeBytes: () => Paths.availableDiskSpace,
    record: (clip, maxSeconds) => {
      const startedAt = Date.now();
      startTimes.set(clip, startedAt);
      return record(output, pathOf(videoFile(newRunFile(runId, startedAt))), maxSeconds);
    },
    saveClip: async (clip, cutShort) => {
      const startedAt = startTimes.get(clip);
      if (startedAt === undefined) throw new Error('This clip was never started');
      const fileName = newRunFile(runId, startedAt);
      const info = await VideoTools.readClip(pathOf(videoFile(fileName)));
      const saved = { ...describeFile(fileName, startedAt, info), cutShort };
      await addClip(db, runId, saved);
      // Made now, while nothing records, so the session opens quickly. It is made later if this fails.
      stillOf({ ...saved, turns: 0 }).catch(() => {});
      return { ...info, bytes: saved.bytes };
    },
    countMissed: (clips) => void countMissed(db, runId, clips).catch(() => {}),
    log: () => {},
  };
}
