/** How the timeline is drawn. */

export const PX_PER_MS = 0.046;
export const CLIP_HEIGHT = 64;
/** Between two clips. */
export const GAP = 3;
/** One picture in a film strip. */
export const PICTURE_WIDTH = 58;
export const PICTURE_MS = PICTURE_WIDTH / PX_PER_MS;
export const RULER_HEIGHT = 36;
/** Room below the clips for the frame, and for the line in the middle. */
export const TIMELINE_HEIGHT = RULER_HEIGHT + CLIP_HEIGHT + 14;

/** As in "4.4s". */
export const seconds = (ms: number) => String(Math.round(ms / 100) / 10);
