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
  /** Milliseconds since 1970, or null when the file does not say. */
  filmedAt: number | null;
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

export type Piece = { path: string; fromMs: number; toMs: number; turn: Turn };

/** One number for each look, about ten a second. */
export type Measurements = {
  atMs: number[];
  /** 0 is black. */
  light: number[];
  /** About 0.25 for a blur, nearer 1 for crisp edges. */
  sharp: number[];
  /** How far the whole picture moved since the look before, in parts of its longer side. */
  shiftX: number[];
  shiftY: number[];
  /** What still changed after that. */
  movement: number[];
  sound: number[];
};

type VideoToolsModule = {
  readPhone(): PhoneReading;
  /** For testing: cameras that the phone leaves out of its list, one line each. */
  unlistedCameras(): Promise<string[]>;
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
  measureClip(path: string, job: number): Promise<Measurements>;
  /** Puts whole clips after each other without losing quality, all turned by `extraTurn`. False when they differ too much for that, or are too large. */
  joinClips(paths: string[], target: string, extraTurn: Turn, job: number): Promise<boolean>;
  /** Encodes the pieces into one video, each whole on black. Never smaller than asked: it rejects instead. */
  makeReel(pieces: Piece[], target: string, width: number, height: number, job: number): Promise<void>;
  /** Of `joinClips` or `makeReel`, 0 to 1. */
  reelProgress(): Promise<number>;
  /** Ends this job and older ones, started or not. They then reject. See `newJob`. */
  stopWork(job: number): Promise<void>;
};

export default requireNativeModule<VideoToolsModule>('VideoTools');
