import type { QualityId } from './quality';
import type { Plan } from './session';

/** The choices on Record setup, from the approved design. */

/** From `first`, in steps of a size up to each limit. */
function steps(first: number, ...parts: { by: number; upTo: number }[]) {
  const all = [first];
  for (const { by, upTo } of parts) for (let next = all[all.length - 1] + by; next <= upTo; next += by) all.push(next);
  return all;
}

export const CLIP_SECONDS: readonly number[] = steps(5, { by: 1, upTo: 60 });
export const GAP_SECONDS: readonly number[] = steps(30, { by: 5, upTo: 120 }, { by: 10, upTo: 300 }, { by: 30, upTo: 900 });
/** Null is "Until I stop". */
export const SESSION_MINUTES: readonly (number | null)[] = [...steps(15, { by: 5, upTo: 180 }), null];

/** The ones most people want, with their short labels. */
export const USUAL = {
  clipSeconds: new Map([[5, '5s'], [10, '10s'], [15, '15s'], [30, '30s'], [45, '45s'], [60, '60s']]),
  gapSeconds: new Map([[30, '30s'], [60, '1m'], [120, '2m'], [300, '5m'], [600, '10m'], [900, '15m']]),
  sessionMinutes: new Map<number | null, string>([
    [15, '15m'], [30, '30m'], [60, '1h'], [90, '1.5h'], [120, '2h'], [150, '2.5h'],
    [180, ''], // Its label would touch the next one.
    [null, '∞'],
  ]),
};

export type Setup = {
  clipSeconds: number;
  gapSeconds: number;
  /** Null is "Until I stop". */
  sessionMinutes: number | null;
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
