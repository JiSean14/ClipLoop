import { count, fileSize, videoLength } from '@/format';
import { SPARE_BYTES } from '@/recording/runner';

type Facts = {
  bytesNeeded: number;
  freeBytes: number;
  soundAllowed: boolean;
  soundOn: boolean;
  /** 0 to 1. Below 0 when the phone does not say. */
  battery: number;
  charging: boolean;
  cameraStuck: boolean;
};

type Notice = { text: string; stopsStart: boolean };

/** The one message that matters most before starting, or null. */
export function setupNotice(facts: Facts): Notice | null {
  if (facts.cameraStuck) {
    return {
      text: 'The camera is stuck on a clip. Close the app fully and open it again.',
      stopsStart: true,
    };
  }
  const missing = facts.bytesNeeded + SPARE_BYTES - facts.freeBytes;
  if (missing > 0) {
    return {
      text: `Not enough space for this session. Free up ${fileSize(missing)} or choose fewer clips.`,
      stopsStart: true,
    };
  }
  if (facts.soundOn && !facts.soundAllowed) return { text: 'Clips will have no sound.', stopsStart: false };
  if (facts.battery >= 0 && facts.battery < 0.2 && !facts.charging) {
    return { text: 'Low battery. Plug in for long sessions.', stopsStart: false };
  }
  return null;
}

type Expected = { clips: number; videoSeconds: number; bytes: number; fullBytes: number };

export function summary({ clips, videoSeconds, bytes, fullBytes }: Expected, endless: boolean) {
  const hour = endless ? ' an hour' : '';
  return {
    clips: `${count(clips, 'clip')}${hour}`,
    video: `${videoLength(videoSeconds * 1000)} of video`,
    size: `About ${fileSize(bytes)}${hour} instead of ${fileSize(fullBytes)}`,
  };
}
