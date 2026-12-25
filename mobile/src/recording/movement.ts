/** Decides, from where a person's joints are over time, when they move from one pose to the next. */

/** In parts of the picture's longer side. `sure` is 0 to 1. */
export type Joint = { x: number; y: number; sure: number };
type Joints = readonly Joint[];
/** Null when nobody is in the picture. */
export type Look = { at: number; joints: Joints | null };

export type Movement = {
  from: number;
  to: number;
  /** `settled` in a new pose, `long` without settling, `lost` from view, or `cut` off by Pause or Stop. */
  end: 'settled' | 'long' | 'lost' | 'cut';
  /** Furthest the body got from the pose it left. 1 is the length of the body. */
  change: number;
};

export type Watching =
  | { kind: 'looking' }
  /** `quietAt` is when the body was last close to this pose. */
  | { kind: 'still'; pose: Joints; quietAt: number }
  | { kind: 'moving'; from: number; pose: Joints; change: number };

/** First guesses, to be set from real yoga and pilates. Changes are in body lengths. */
export const RULES = {
  /** Closer than this to the held pose is still in it. */
  quietChange: 0.06,
  /** Further than this is on the way out. Judged by distance, because a move can be very slow. */
  startChange: 0.12,
  /** A smaller change is breathing or a wobble, not a new pose. */
  smallestChange: 0.2,
  /** Settled is hardly any change over this long. Shorter would mistake a slow move for a hold. */
  settleMs: 2500,
  longestMs: 20_000,
  lostAfterMs: 3000,
  /** Looks this close together are averaged, because every single one is a little off. */
  averageMs: 600,
  /** Hidden joints for this long mean the body has turned, which is a new pose too. */
  turnedAfterMs: 1000,
};

export const worthKeeping = (movement: Movement) => movement.change >= RULES.smallestChange;

/** Nose, shoulders, elbows, wrists, hips, knees and ankles, as the body tracker numbers them. */
export const BODY = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const SURE = 0.5;
const FEWEST_JOINTS = 6;
/** Moving one arm or leg is a change of pose too, so the joints that moved most decide. */
const DECIDING_JOINTS = 4;
const REMEMBER_MS = RULES.settleMs + 2 * RULES.averageMs;

const isSure = (joint: Joint | undefined): joint is Joint => joint !== undefined && joint.sure >= SURE;

export const hasBody = (joints: Joints | null): joints is Joints =>
  joints !== null && BODY.filter((index) => isSure(joints[index])).length >= FEWEST_JOINTS;

/** Null when too few joints are seen in both. */
export function changeBetween(a: Joints, b: Joints): number | null {
  const pairs = BODY.flatMap((index) => {
    const [before, after] = [a[index], b[index]];
    return isSure(before) && isSure(after) ? [{ before, after }] : [];
  });
  if (pairs.length < FEWEST_JOINTS) return null;
  const size = Math.max(
    lengthOf(pairs.map(({ before }) => before)),
    lengthOf(pairs.map(({ after }) => after)),
  );
  if (size === 0) return null;
  const moved = pairs
    .map(({ before, after }) => Math.hypot(after.x - before.x, after.y - before.y))
    .sort((x, y) => y - x)
    .slice(0, DECIDING_JOINTS);
  return moved.reduce((sum, distance) => sum + distance, 0) / moved.length / size;
}

function lengthOf(joints: Joints) {
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  return Math.hypot(span(joints.map(({ x }) => x)), span(joints.map(({ y }) => y)));
}

/** A joint counts as seen when it was seen in at least half of the looks. */
function average(looks: readonly Joints[]): Joints {
  return (looks[0] ?? []).map((_, index) => {
    const seen = looks.map((joints) => joints[index]).filter(isSure);
    if (seen.length === 0 || seen.length * 2 < looks.length) return { x: 0, y: 0, sure: 0 };
    const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    return { x: mean(seen.map(({ x }) => x)), y: mean(seen.map(({ y }) => y)), sure: 1 };
  });
}

export class MovementWatcher {
  watching: Watching = { kind: 'looking' };
  /** Change over the last `settleMs`, or null when it cannot be measured. */
  drift: number | null = null;
  private seen: { at: number; joints: Joints }[] = [];

  /** Give it every look in order. Returns each movement as it ends, also those too small to keep. */
  add({ at, joints }: Look): Movement | null {
    this.drift = null;
    if (!hasBody(joints)) return this.nobody(at);

    this.seen = [...this.seen.filter((look) => at - look.at <= REMEMBER_MS), { at, joints }];
    const pose = this.averageOf(at - RULES.averageMs, at) ?? joints;
    const settled = this.hasSettled(at, pose);

    const now = this.watching;
    switch (now.kind) {
      case 'looking':
        // Walking into view is not a change of pose, so wait for the first one.
        if (settled) this.watching = { kind: 'still', pose, quietAt: at };
        return null;
      case 'still': {
        const away = changeBetween(now.pose, pose);
        if (away === null) {
          if (at - now.quietAt >= RULES.turnedAfterMs) {
            this.watching = { kind: 'moving', from: now.quietAt, pose: now.pose, change: RULES.smallestChange };
          }
        } else if (away >= RULES.startChange) {
          this.watching = { kind: 'moving', from: now.quietAt, pose: now.pose, change: away };
        } else if (away < RULES.quietChange) {
          this.watching = { ...now, quietAt: at };
        } else if (settled) {
          // The hold has shifted a little. Follow it, or the next movement would seem to start here.
          this.watching = { kind: 'still', pose, quietAt: at };
        }
        return null;
      }
      case 'moving': {
        this.watching = { ...now, change: Math.max(now.change, changeBetween(now.pose, pose) ?? 0) };
        if (!settled) return this.tooLong(at);
        const movement = this.finish('settled', at - RULES.settleMs);
        this.watching = { kind: 'still', pose, quietAt: at };
        return movement;
      }
    }
  }

  /** Forgets everything, for Pause and Stop. Returns the movement that was under way. */
  cut(at: number): Movement | null {
    const movement = this.finish('cut', at);
    this.watching = { kind: 'looking' };
    this.seen = [];
    return movement;
  }

  private averageOf(from: number, to: number): Joints | null {
    const looks = this.seen.filter((look) => look.at >= from && look.at <= to);
    return looks.length === 0 ? null : average(looks.map(({ joints }) => joints));
  }

  private hasSettled(at: number, pose: Joints): boolean {
    const start = at - RULES.settleMs;
    const before = this.averageOf(start - RULES.averageMs, start);
    this.drift = before && changeBetween(before, pose);
    if (this.drift === null || this.drift >= RULES.quietChange) return false;
    // Out and back again also ends where it began, so nothing in between may be far away.
    return this.seen.every((look) => {
      if (look.at < start) return true;
      const away = changeBetween(look.joints, pose);
      return away !== null && away < RULES.startChange;
    });
  }

  private nobody(at: number): Movement | null {
    const lastSeen = this.seen.at(-1)?.at;
    if (lastSeen !== undefined && at - lastSeen < RULES.lostAfterMs) return this.tooLong(at);
    const movement = this.finish('lost', lastSeen ?? at);
    this.watching = { kind: 'looking' };
    this.seen = [];
    return movement;
  }

  private tooLong(at: number): Movement | null {
    if (this.watching.kind !== 'moving' || at - this.watching.from < RULES.longestMs) return null;
    const { pose } = this.watching;
    const movement = this.finish('long', at);
    this.watching = { kind: 'moving', from: at, pose: this.seen.at(-1)?.joints ?? pose, change: 0 };
    return movement;
  }

  /** The caller sets what comes next. */
  private finish(end: Movement['end'], to: number): Movement | null {
    if (this.watching.kind !== 'moving') return null;
    const { from, change } = this.watching;
    return { from, to: Math.max(from, to), end, change };
  }
}
