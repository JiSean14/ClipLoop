import type { Size } from 'react-native-vision-camera';

/**
 * What a session records at. The amount of data is left to the phone, which uses the
 * settings its maker chose for that size.
 */
export type Quality = {
  label: string;
  size: Size;
  fps: number;
  /** Only for checking free space, so deliberately high. Replace with measured numbers. */
  bytesPerSecond: number;
};

const FULL_HD: Size = { width: 1080, height: 1920 };
const ULTRA_HD: Size = { width: 2160, height: 3840 };

export const QUALITIES: readonly [Quality, ...Quality[]] = [
  { label: '1080p, 30 frames', size: FULL_HD, fps: 30, bytesPerSecond: 3_000_000 },
  { label: '1080p, 60 frames', size: FULL_HD, fps: 60, bytesPerSecond: 4_500_000 },
  { label: '4K, 30 frames', size: ULTRA_HD, fps: 30, bytesPerSecond: 9_000_000 },
  { label: '4K, 60 frames', size: ULTRA_HD, fps: 60, bytesPerSecond: 14_000_000 },
];
