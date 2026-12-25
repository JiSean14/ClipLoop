import type { Size } from 'react-native-vision-camera';

/** What a session records at. */
export type Quality = {
  label: string;
  size: Size;
  fps: number;
  /**
   * On Android the camera settles stabilisation before frame rate, so asking for it at 60
   * could give 30.
   */
  stabilise: boolean;
  /** Showing the picture on screen takes work away from recording it. */
  preview: boolean;
  /** Left out, the phone uses the setting its maker chose for that size. */
  bitsPerSecond?: number;
  /** Only for checking free space, so deliberately high. Replace with measured numbers. */
  bytesPerSecond: number;
};

const FULL_HD: Size = { width: 1080, height: 1920 };
const ULTRA_HD: Size = { width: 2160, height: 3840 };

const ULTRA_HD_30: Quality = {
  label: '4K, 30 frames',
  size: ULTRA_HD,
  fps: 30,
  stabilise: true,
  preview: true,
  bytesPerSecond: 9_000_000,
};

const FULL_HD_30: Quality = {
  ...ULTRA_HD_30,
  label: '1080p, 30 frames',
  size: FULL_HD,
  bytesPerSecond: 3_000_000,
};

export const QUALITIES: readonly [Quality, ...Quality[]] = [
  FULL_HD_30,
  {
    ...FULL_HD_30,
    label: '1080p, 60 frames',
    fps: 60,
    stabilise: false,
    bytesPerSecond: 4_500_000,
  },
  ULTRA_HD_30,
  { ...ULTRA_HD_30, label: '4K, 60 frames', fps: 60, stabilise: false, bytesPerSecond: 14_000_000 },
];

export const DEFAULT_QUALITY = ULTRA_HD_30;

/** 4K dropped frames on the first phone. Each setup changes something that could cause it. */
const SETUPS: readonly Quality[] = [
  { ...ULTRA_HD_30, label: 'A: 4K as before' },
  { ...ULTRA_HD_30, label: 'B: 4K, no stabilisation', stabilise: false },
  { ...ULTRA_HD_30, label: 'C: 4K, no preview', preview: false },
  { ...ULTRA_HD_30, label: 'D: 4K, neither', stabilise: false, preview: false },
  { ...ULTRA_HD_30, label: 'E: 4K, less data', bitsPerSecond: 35_000_000 },
  { ...FULL_HD_30, label: 'F: 1080p' },
];

/**
 * Three rounds, the middle one backwards. Clips vary a lot with the same settings, and a phone
 * that warms up would otherwise always count against the last setup.
 */
export const SMOOTHNESS_TEST: readonly Quality[] = [
  ...SETUPS,
  ...[...SETUPS].reverse(),
  ...SETUPS,
];
