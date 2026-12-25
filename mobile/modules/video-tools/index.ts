import { requireNativeModule } from 'expo';

export type Heat = 'unknown' | 'normal' | 'warm' | 'serious' | 'critical';

export type PhoneReading = {
  heat: Heat;
  batteryPercent: number | null;
  batteryCelsius: number | null;
  charging: boolean;
  call: 'none' | 'ringing' | 'active';
};

export type ClipInfo = {
  seconds: number;
  width: number;
  height: number;
  /** Degrees a player must turn the picture to show it upright. */
  rotation: number;
  videoType: string;
  hasSound: boolean;
  framesPerSecond: number;
  /** The longest a single picture stays on screen. About 33 at 30 frames a second. */
  longestGapMs: number;
  /** Pictures shown for much longer or shorter than usual. Many of them look choppy. */
  unevenPictures: number;
  /** Without the first second, so a slow start is not mistaken for steady dropping. Null if too short. */
  steadyFramesPerSecond: number | null;
  /** Pictures that would have filled the long gaps. */
  lostPictures: number;
};

type VideoToolsModule = {
  readPhone(): PhoneReading;
  /** Rejects when the video cannot be read. Takes a path, not a `file://` address. */
  readClip(path: string): Promise<ClipInfo>;
};

export default requireNativeModule<VideoToolsModule>('VideoTools');
