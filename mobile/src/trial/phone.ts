import { Paths } from 'expo-file-system';
import type { CameraVideoOutput } from 'react-native-vision-camera';

import VideoTools from '@/modules/video-tools';
import { addToLog, clipFile, pathOf, type Trial } from './files';
import type { Phone, Recording } from './runner';

/** Connects the runner to the real camera, sensors and storage. */
export function realPhone(output: CameraVideoOutput, trial: Trial): Phone {
  return {
    // A steady clock: it does not jump when the phone corrects its time.
    now: () => performance.now(),
    read: () => VideoTools.readPhone(),
    freeBytes: () => Paths.availableDiskSpace,
    record: (clip, maxSeconds) => record(output, pathOf(clipFile(trial, clip)), maxSeconds),
    readClip: async (clip) => {
      const file = clipFile(trial, clip);
      return { ...(await VideoTools.readClip(pathOf(file))), bytes: file.size };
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
  let started: Promise<void> | undefined;
  const finished = new Promise<{ reason: string }>((resolve, reject) => {
    started = recorder.startRecording((_path, reason) => resolve({ reason }), reject);
  });
  // If the camera fails before anyone waits for `finished`, `started` reports it.
  finished.catch(() => {});
  await started;
  return { finished, stop: () => recorder.stopRecording() };
}
