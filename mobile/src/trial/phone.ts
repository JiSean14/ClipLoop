import { Paths } from 'expo-file-system';
import type { CameraVideoOutput } from 'react-native-vision-camera';

import VideoTools from '@/modules/video-tools';
import { addToLog, clipFile, moveFile, partFile, pathOf, wholeFile, type Trial } from './files';
import type { Phone, Recording } from './runner';
import type { TrackerPhone } from './tracker-runner';

/** Connects the runner to the real camera, sensors and storage. */
export function realPhone(output: CameraVideoOutput, trial: Trial, part: number): Phone {
  return {
    // A steady clock: it does not jump when the phone corrects its time.
    now: () => performance.now(),
    read: () => VideoTools.readPhone(),
    freeBytes: () => Paths.availableDiskSpace,
    record: (clip, maxSeconds) => record(output, pathOf(clipFile(trial, clip, part)), maxSeconds),
    readClip: async (clip) => {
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
      await VideoTools.cutClip(pathOf(partFile(trial, part)), pathOf(file), fromMs, toMs);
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

async function record(
  output: CameraVideoOutput,
  filePath: string,
  maxDuration: number,
): Promise<Recording> {
  const recorder = await output.createRecorder({ filePath, maxDuration });
  let finish: (result: { reason: string }) => void = () => {};
  let fail: (error: Error) => void = () => {};
  const finished = new Promise<{ reason: string }>((resolve, reject) => {
    finish = resolve;
    fail = reject;
  });
  const started = recorder.startRecording((_path, reason) => finish({ reason }), fail);
  // Handed over before the camera has started, so a recording that never starts can be stopped.
  return { started, finished, stop: () => recorder.stopRecording() };
}
