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
};

type VideoToolsModule = {
  readPhone(): PhoneReading;
  /** Rejects when the video cannot be read. Takes a path, not a `file://` address. */
  readClip(path: string): Promise<ClipInfo>;
};

export default requireNativeModule<VideoToolsModule>('VideoTools');
