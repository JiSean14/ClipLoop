import type { Clip } from '@/data/library';
import type { Measurements } from '@/modules/video-tools';

/** Picks moments for Suggested edit from what was measured. Simple rules, no AI. */

export const LENGTHS = [15, 30, 60] as const;
export type Length = (typeof LENGTHS)[number];
export const FEWEST_CLIPS = 3;

const SHORTEST_MS = 2000;
const LONGEST_MS = 5000;
/** A reel may be a tenth shorter than its name. */
const CLOSE_ENOUGH = 0.9;

// From five real clips, and copies of them made dark, blurry and shaky. See the build note. Lenient
// on purpose: skipping a good clip is worse than using a poor one.
const TOO_DARK = 0.1;
const TOO_BLURRY = 0.258;
/** Plain walls also look blurry to the phone. Only a clip well below the sharpest of its session is called so. */
const PART_OF_SHARPEST = 0.7;
const TOO_SHAKY = 0.055;
/** How much of a piece must be good. */
const GOOD_PART = 0.8;
const SOUND_WEIGHT = 0.5;

export type Measured = { clip: Clip; measured: Measurements | null };
export type Moment = { clip: Clip; fromMs: number; toMs: number };
export type Why = 'dark' | 'blurry' | 'shaky' | 'unread' | 'full';
/** With the piece to use if the person wants it after all. */
export type LeftOut = Moment & { why: Why };
export type Choice = {
  moments: Moment[];
  /** In time order. */
  leftOut: LeftOut[];
  /** Clips that were too dark, blurry or shaky. */
  weak: number;
  /** Clips the phone could not look through. They are left out too. */
  unread: number;
  allWeak: boolean;
};

/** The lengths these clips can fill. The shortest is always offered. */
export function lengthsFor(clips: readonly Clip[]): Length[] {
  const most = clips.reduce((sum, { lengthMs }) => sum + Math.min(LONGEST_MS, lengthMs), 0);
  return LENGTHS.filter((length, index) => index === 0 || most >= length * 1000 * CLOSE_ENOUGH);
}

type Weakness = 'dark' | 'blurry' | 'shaky';
type Look = { atMs: number; weak: Weakness[]; life: number };
type Rated = { clip: Clip; looks: Look[]; best: number };

/** `clips` in time order, from one or more sessions. */
export function choose(clips: readonly Measured[], length: Length): Choice {
  const readable = clips.filter(({ measured }) => measured !== null && measured.atMs.length > 0);
  // With nothing to go by, the middle of each still makes an edit.
  const rated = rate(readable.length > 0 ? readable : clips);
  const strong = rated.filter(({ clip, looks }) => bestWindow(clip, looks, SHORTEST_MS) !== null);
  const allWeak = strong.length === 0;
  const used = spread(allWeak ? rated : strong, Math.floor((length * 1000) / SHORTEST_MS));
  const lengths = shareOut(used.map(({ clip }) => clip.lengthMs), length * 1000);
  const pieceOf = ({ clip, looks }: Rated, wanted: number): Moment => {
    const lengthMs = Math.min(wanted, clip.lengthMs);
    const middle = Math.round((clip.lengthMs - lengthMs) / 2);
    // A longer piece than the good part may not exist. Then it is built around the good part.
    const fromMs = allWeak ? middle : (bestWindow(clip, looks, lengthMs) ?? around(clip, looks, lengthMs) ?? middle);
    return { clip, fromMs, toMs: fromMs + lengthMs };
  };
  const usual = Math.max(...lengths);
  const leftOut = clips
    .filter(({ clip }) => !used.some((one) => one.clip === clip))
    .map(({ clip }): LeftOut => {
      const one = rated.find((other) => other.clip === clip);
      if (!one) return { ...pieceOf({ clip, looks: [], best: 0 }, usual), why: 'unread' };
      return { ...pieceOf(one, usual), why: allWeak || strong.includes(one) ? 'full' : mostly(one.looks) };
    });
  return {
    allWeak,
    leftOut,
    weak: readable.length > 0 ? rated.length - strong.length : 0,
    unread: clips.length - readable.length,
    moments: used.map((one, index) => pieceOf(one, lengths[index])),
  };
}

/** What is wrong most of the time. */
function mostly(looks: readonly Look[]): Weakness {
  const times = (what: Weakness) => looks.filter(({ weak }) => weak.includes(what)).length;
  return (['dark', 'blurry', 'shaky'] as const).reduce((a, b) => (times(b) > times(a) ? b : a));
}

function rate(clips: readonly Measured[]): Rated[] {
  const high = (values: number[]) => {
    const sorted = values.sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length * 0.9)] || 1;
  };
  // Compared with the liveliest parts of the same clips, so a calm class still has a best moment.
  const movement = high(clips.flatMap(({ measured }) => measured?.movement ?? []));
  const sound = high(clips.flatMap(({ measured }) => measured?.sound ?? []));
  const blurLimits = new Map(
    [...new Set(clips.map(({ clip }) => clip.sessionId))].map((sessionId) => {
      const sharp = clips.flatMap(({ clip, measured }) =>
        clip.sessionId === sessionId ? (measured?.sharp ?? []) : [],
      );
      return [sessionId, Math.min(TOO_BLURRY, high(sharp) * PART_OF_SHARPEST)];
    }),
  );
  return clips.map(({ clip, measured }) => {
    const looks = (measured?.atMs ?? []).map((atMs, index) => ({
      atMs,
      weak: [
        ...(measured!.light[index] < TOO_DARK ? (['dark'] as const) : []),
        ...(measured!.sharp[index] < blurLimits.get(clip.sessionId)! ? (['blurry'] as const) : []),
        ...(shakeAt(measured!, index) >= TOO_SHAKY ? (['shaky'] as const) : []),
      ],
      life:
        Math.min(1.5, measured!.movement[index] / movement) +
        SOUND_WEIGHT * Math.min(1.5, measured!.sound[index] / sound),
    }));
    const life = looks.map((look) => look.life);
    return { clip, looks, best: life.length > 0 ? Math.max(...life) : 0 };
  });
}

/** A steady pan moves the same way each time. A shake keeps changing direction. */
function shakeAt({ shiftX, shiftY }: Measurements, index: number): number {
  let sum = 0;
  let count = 0;
  for (let at = Math.max(1, index - 2); at <= Math.min(shiftX.length - 1, index + 2); at += 1) {
    sum += Math.hypot(shiftX[at] - shiftX[at - 1], shiftY[at] - shiftY[at - 1]);
    count += 1;
  }
  return count > 0 ? sum / count : 0;
}

/** Where the liveliest good piece of this length starts, or null. */
function bestWindow(clip: Clip, looks: readonly Look[], wanted: number): number | null {
  const lengthMs = Math.min(wanted, clip.lengthMs);
  let best: { atMs: number; life: number } | null = null;
  // The first picture can come a little after 0.
  for (const atMs of [0, ...looks.map((look) => look.atMs)]) {
    if (atMs + lengthMs > clip.lengthMs + 1) break;
    const inside = looks.filter((look) => look.atMs >= atMs && look.atMs < atMs + lengthMs);
    if (inside.length === 0) continue;
    const good = inside.filter(({ weak }) => weak.length === 0).length / inside.length;
    const life = inside.reduce((sum, look) => sum + look.life, 0) / inside.length;
    if (good >= GOOD_PART && (!best || life > best.life)) best = { atMs, life };
  }
  return best && Math.round(best.atMs);
}

function around(clip: Clip, looks: readonly Look[], lengthMs: number): number | null {
  const start = bestWindow(clip, looks, SHORTEST_MS);
  if (start === null) return null;
  const from = start + SHORTEST_MS / 2 - lengthMs / 2;
  return Math.round(Math.min(Math.max(0, from), clip.lengthMs - lengthMs));
}

/** At most `most` clips: some from every session where possible, and spread over its time. */
function spread(clips: readonly Rated[], most: number): Rated[] {
  if (clips.length <= most) return [...clips];
  const sessions = new Map<string, Rated[]>();
  for (const rated of clips) {
    const { sessionId } = rated.clip;
    sessions.set(sessionId, [...(sessions.get(sessionId) ?? []), rated]);
  }
  // One for each session first, then to whichever has the most clips for each one used.
  const places = [...sessions.values()].sort((a, b) => b.length - a.length).map((of) => ({ of, count: 0 }));
  for (let left = most; left > 0; left -= 1) {
    const open = places.filter(({ of, count }) => count < of.length);
    const next =
      open.find(({ count }) => count === 0) ??
      open.reduce((a, b) => (b.of.length / b.count > a.of.length / a.count ? b : a));
    next.count += 1;
  }
  const kept = new Set<Rated>();
  for (const { of, count } of places) {
    for (let part = 0; part < count; part += 1) {
      const group = of.slice(Math.floor((part * of.length) / count), Math.floor(((part + 1) * of.length) / count));
      kept.add(group.reduce((a, b) => (b.best > a.best ? b : a)));
    }
  }
  return clips.filter((rated) => kept.has(rated));
}

/** Even pieces of 2 to 5 seconds that fill the reel. Short clips give what they have, others more. */
function shareOut(clipLengths: readonly number[], total: number): number[] {
  const pieces = clipLengths.map(() => 0);
  let open = clipLengths.map((_, index) => index);
  let left = total;
  while (open.length > 0) {
    const each = Math.min(LONGEST_MS, Math.max(SHORTEST_MS, left / open.length));
    const short = open.filter((index) => clipLengths[index] <= each);
    if (short.length === 0) {
      for (const index of open) pieces[index] = Math.floor(each);
      break;
    }
    for (const index of short) {
      pieces[index] = clipLengths[index];
      left -= clipLengths[index];
    }
    open = open.filter((index) => !short.includes(index));
  }
  return pieces;
}
