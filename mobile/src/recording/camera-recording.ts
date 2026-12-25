import type { CameraVideoOutput } from 'react-native-vision-camera';

import type { Recording } from './runner';

/** Starts one recording. The runner makes sure only one is ever open. */
export async function record(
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
