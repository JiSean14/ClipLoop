import type { QualityId } from './quality';
import type { Plan } from './session';

/** The choices on Record setup, from the approved design. */

export const CLIP_SECONDS = [5, 10, 15, 30, 60] as const;
export const GAP_SECONDS = [30, 60, 120, 300, 600, 900] as const;
/** Null is "Until I stop". */
export const SESSION_MINUTES = [15, 30, 60, 90, 120, 180, null] as const;

export type Setup = {
  clipSeconds: (typeof CLIP_SECONDS)[number];
  gapSeconds: (typeof GAP_SECONDS)[number];
  sessionMinutes: (typeof SESSION_MINUTES)[number];
  quality: QualityId;
  sound: boolean;
  grid: boolean;
};

export const DEFAULT_SETUP: Setup = {
  clipSeconds: 15,
  gapSeconds: 300,
  sessionMinutes: 60,
  quality: '4k30',
  sound: true,
  grid: true,
};

/** The gap runs from the start of one clip to the start of the next, so the clip must fit in it. */
const SPARE_SECONDS = 15;
export const gapFits = ({ clipSeconds, gapSeconds }: Pick<Setup, 'clipSeconds' | 'gapSeconds'>) =>
  gapSeconds >= clipSeconds + SPARE_SECONDS;

/** Applies a choice. The clip and the gap push each other to the next choice that fits. */
export function change(setup: Setup, choice: Partial<Setup>): Setup {
  const next = { ...setup, ...choice };
  if (gapFits(next)) return next;
  if (choice.gapSeconds === undefined) {
    const gapSeconds = GAP_SECONDS.find((gap) => gapFits({ ...next, gapSeconds: gap }));
    return gapSeconds ? { ...next, gapSeconds } : setup;
  }
  const clipSeconds = [...CLIP_SECONDS].reverse().find((clip) => gapFits({ ...next, clipSeconds: clip }));
  return clipSeconds ? { ...next, clipSeconds } : setup;
}

export const planOf = ({ clipSeconds, gapSeconds, sessionMinutes }: Setup): Plan => ({
  clipMs: clipSeconds * 1000,
  gapMs: gapSeconds * 1000,
  sessionMs: sessionMinutes === null ? Infinity : sessionMinutes * 60_000,
});

/** "Until I stop" is counted for one hour. */
export function expected(setup: Setup, bytesPerSecond: number) {
  const seconds = (setup.sessionMinutes ?? 60) * 60;
  const clips = Math.floor(seconds / setup.gapSeconds);
  const videoSeconds = clips * setup.clipSeconds;
  return { clips, videoSeconds, bytes: videoSeconds * bytesPerSecond, fullBytes: seconds * bytesPerSecond };
}
