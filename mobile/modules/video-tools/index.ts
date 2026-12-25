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

/** Degrees clockwise. */
export type Turn = 0 | 90 | 180 | 270;

/** Lengths are in parts of the picture's longer side. */
export type Body = {
  joints: { x: number; y: number; sure: number }[];
  width: number;
  height: number;
};

type VideoToolsModule = {
  readPhone(): PhoneReading;
  /** Rejects when the video cannot be read. Takes a path, not a `file://` address. */
  readClip(path: string): Promise<ClipInfo>;
  /**
   * Finds a person in the camera picture on the screen. `turn` is how many degrees clockwise that
   * picture must be turned to stand upright. Null when nobody is seen or the camera is off.
   */
  findBody(turn: Turn): Promise<Body | null>;
  /**
   * Copies part of a video without losing quality, and turns it by `extraTurn` more. It may begin up to about a second early.
   * Returns where it really begins, in milliseconds.
   */
  cutClip(source: string, target: string, fromMs: number, toMs: number, extraTurn: Turn): Promise<number>;
  /** Saves a small still from the middle of the video, turned by `extraTurn` more. */
  makePicture(source: string, target: string, extraTurn: Turn): Promise<void>;
};

export default requireNativeModule<VideoToolsModule>('VideoTools');
