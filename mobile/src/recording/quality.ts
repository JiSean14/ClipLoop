import type { Size } from 'react-native-vision-camera';

/** What a session records at. */
export type Quality = {
  label: string;
  size: Size;
  fps: number;
  /**
   * Off for 4K: the first phone dropped pictures when it stabilised 4K and showed the preview
   * together. Off at 60 frames: on Android the camera settles stabilisation before frame rate,
   * so asking for both could give 30.
   */
  stabilise: boolean;
  /** Showing the picture on screen takes work away from recording it. */
  preview: boolean;
  /** Only for checking free space, so deliberately high. Replace with measured numbers. */
  bytesPerSecond: number;
};

const FULL_HD: Size = { width: 1080, height: 1920 };
const ULTRA_HD: Size = { width: 2160, height: 3840 };

const ULTRA_HD_30: Quality = {
  label: '4K, 30 frames',
  size: ULTRA_HD,
  fps: 30,
  stabilise: false,
  preview: true,
  bytesPerSecond: 9_000_000,
};

const FULL_HD_30: Quality = {
  ...ULTRA_HD_30,
  label: '1080p, 30 frames',
  size: FULL_HD,
  stabilise: true,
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
  { ...ULTRA_HD_30, label: '4K, 60 frames', fps: 60, bytesPerSecond: 14_000_000 },
];

export const DEFAULT_QUALITY = ULTRA_HD_30;

/** Shows how shaky 4K is without stabilisation, next to the two ways of keeping it. */
export const SHAKE_TEST: readonly Quality[] = [
  { ...ULTRA_HD_30, label: '1: 4K, no stabilisation' },
  { ...ULTRA_HD_30, label: '2: 4K, stabilised, no preview', stabilise: true, preview: false },
  { ...FULL_HD_30, label: '3: 1080p, stabilised' },
];
