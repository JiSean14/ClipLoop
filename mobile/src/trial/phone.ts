import { Paths } from 'expo-file-system';
import type { CameraVideoOutput } from 'react-native-vision-camera';

import VideoTools from '@/modules/video-tools';
import { record } from '@/recording/camera-recording';
import { pathOf } from '@/recording/file-path';
import type { Phone } from '@/recording/runner';
import { addToLog, clipFile, moveFile, partFile, wholeFile, type Trial } from './files';
import type { TrackerPhone } from './tracker-runner';

/** Connects the runner to the real camera, sensors and storage. */
export function realPhone(output: CameraVideoOutput, trial: Trial, part: number): Phone {
  return {
    // A steady clock: it does not jump when the phone corrects its time.
    now: () => performance.now(),
    read: () => VideoTools.readPhone(),
    freeBytes: () => Paths.availableDiskSpace,
    record: (clip, maxSeconds) => record(output, pathOf(clipFile(trial, clip, part)), maxSeconds),
    saveClip: async (clip) => {
      const file = clipFile(trial, clip, part);
      return { ...(await VideoTools.readClip(pathOf(file))), bytes: file.size };
    },
    log: (line) => addToLog(trial, line),
  };
}

export function trackerPhone(output: CameraVideoOutput, trial: Trial): TrackerPhone {
  return {
    now: () => performance.now(),
    read: () => VideoTools.readPhone(),
    freeBytes: () => Paths.availableDiskSpace,
    look: (turn) => VideoTools.findBody(turn),
    record: (part, maxSeconds) => record(output, pathOf(partFile(trial, part)), maxSeconds),
    keep: async (part, clip, fromMs, toMs) => {
      const file = moveFile(trial, clip);
      await VideoTools.cutClip(pathOf(partFile(trial, part)), pathOf(file), fromMs, toMs, 0);
      return { ...(await VideoTools.readClip(pathOf(file))), bytes: file.size };
    },
    keepWhole: (part, clip) => partFile(trial, part).moveSync(wholeFile(trial, clip)),
    discard: (part) => {
      const file = partFile(trial, part);
      if (file.exists) file.delete();
    },
    log: (line) => addToLog(trial, line),
  };
}
