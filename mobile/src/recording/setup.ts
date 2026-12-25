/** The choices on Record setup, from the approved design. */

export const CLIP_SECONDS = [5, 10, 15, 30, 60] as const;
export const GAP_SECONDS = [30, 60, 120, 300, 600, 900] as const;
/** Null is "Until I stop". */
export const SESSION_MINUTES = [15, 30, 60, 90, 120, 180, null] as const;

export type Setup = {
  clipSeconds: (typeof CLIP_SECONDS)[number];
  gapSeconds: (typeof GAP_SECONDS)[number];
  sessionMinutes: (typeof SESSION_MINUTES)[number];
};

export const DEFAULT_SETUP: Setup = { clipSeconds: 15, gapSeconds: 300, sessionMinutes: 60 };

/** The gap runs from the start of one clip to the start of the next, so the clip must fit in it. */
const SPARE_SECONDS = 15;
export const gapFits = ({ clipSeconds, gapSeconds }: Pick<Setup, 'clipSeconds' | 'gapSeconds'>) =>
  gapSeconds >= clipSeconds + SPARE_SECONDS;
