/** Decides, from where a person's joints are over time, when they move from one pose to the next. */

/** In parts of the picture's longer side. `sure` is 0 to 1. */
export type Joint = { x: number; y: number; sure: number };
/** Null when nobody is in the picture. */
export type Look = { at: number; joints: readonly Joint[] | null };

export type Movement = {
  from: number;
  to: number;
  /** `settled` in a new pose, `long` without settling, `lost` from view, or `cut` off by Pause or Stop. */
  end: 'settled' | 'long' | 'lost' | 'cut';
  /** Furthest the body got from the pose it left. 1 is the length of the body. */
  change: number;
  /** In body lengths a second. */
  topSpeed: number;
};

export type Watching =
  | { kind: 'looking' }
  /** `quietAt` is when the body was last still in this pose. */
  | { kind: 'still'; pose: readonly Joint[]; quietAt: number }
  | { kind: 'moving'; from: number; pose: readonly Joint[]; change: number; topSpeed: number };

/** First guesses, to be set from real yoga and pilates. */
export const RULES = {
  /** Closer than this to the held pose is still. */
  quietChange: 0.05,
  /** Judged by distance, not speed, because a move in yoga can be very slow. */
  startChange: 0.12,
  stillSpeed: 0.05,
  /** A smaller change is breathing or a wobble, not a new pose. */
  smallestChange: 0.2,
  /** Stillness this long counts as having settled. */
  settleMs: 1000,
  longestMs: 20_000,
  lostAfterMs: 3000,
  /** Speed is measured over at least this long, so a slow move stands out from jitter. */
  compareMs: 1000,
};

/** Nose, shoulders, elbows, wrists, hips, knees and ankles, as the body tracker numbers them. */
export const BODY = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
const SURE = 0.5;
const FEWEST_JOINTS = 6;
/** Moving one arm or leg is a change of pose too, so the joints that moved most decide. */
const DECIDING_JOINTS = 4;
/** Older pictures say little about the speed now. */
const OLDEST_COMPARE_MS = 2000;

const isSure = (joint: Joint | undefined): joint is Joint => joint !== undefined && joint.sure >= SURE;

export const hasBody = (joints: readonly Joint[] | null): joints is readonly Joint[] =>
  joints !== null && BODY.filter((index) => isSure(joints[index])).length >= FEWEST_JOINTS;

/** Null when too few joints are seen in both. */
export function changeBetween(a: readonly Joint[], b: readonly Joint[]): number | null {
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

function lengthOf(joints: readonly Joint[]) {
  const span = (values: number[]) => Math.max(...values) - Math.min(...values);
  return Math.hypot(span(joints.map(({ x }) => x)), span(joints.map(({ y }) => y)));
}

export class MovementWatcher {
  watching: Watching = { kind: 'looking' };
  /** Body lengths a second, or null when it cannot be measured. */
  speed: number | null = null;
  private seen: { at: number; joints: readonly Joint[] }[] = [];
  private stillSince: number | null = null;

  /** Give it every look in order. Returns a movement when one has just ended. */
  add({ at, joints }: Look): Movement | null {
    this.speed = null;
    if (!hasBody(joints)) return this.nobody(at);

    this.seen = this.seen.filter((look) => at - look.at <= OLDEST_COMPARE_MS);
    const before = this.seen.filter((look) => at - look.at >= RULES.compareMs).at(-1);
    this.seen.push({ at, joints });
    const change = before ? changeBetween(before.joints, joints) : null;
    if (!before || change === null) return this.tooLong(at);
    const speed = (change / (at - before.at)) * 1000;
    this.speed = speed;

    this.stillSince = speed < RULES.stillSpeed ? (this.stillSince ?? at) : null;
    const settled = this.stillSince !== null && at - this.stillSince >= RULES.settleMs;

    const now = this.watching;
    switch (now.kind) {
      case 'looking':
        // Walking into view is not a change of pose, so wait for the first one.
        if (settled) this.watching = { kind: 'still', pose: joints, quietAt: at };
        return null;
      case 'still': {
        const away = changeBetween(now.pose, joints);
        if (away === null) return null;
        if (away < RULES.quietChange) this.watching = { ...now, quietAt: at };
        if (away >= RULES.startChange) {
          this.watching = { kind: 'moving', from: now.quietAt, pose: now.pose, change: away, topSpeed: speed };
        }
        return null;
      }
      case 'moving': {
        const moving = {
          ...now,
          change: Math.max(now.change, changeBetween(now.pose, joints) ?? 0),
          topSpeed: Math.max(now.topSpeed, speed),
        };
        this.watching = moving;
        if (!settled) return this.tooLong(at);
        const movement = this.finish('settled', this.stillSince ?? at);
        this.watching = { kind: 'still', pose: joints, quietAt: at };
        return movement;
      }
    }
  }

  /** Ends a movement early, for Pause and Stop. */
  cut(at: number): Movement | null {
    const movement = this.finish('cut', at);
    this.watching = { kind: 'looking' };
    this.seen = [];
    this.stillSince = null;
    return movement;
  }

  private nobody(at: number): Movement | null {
    const lastSeen = this.seen.at(-1)?.at;
    if (lastSeen !== undefined && at - lastSeen < RULES.lostAfterMs) return this.tooLong(at);
    const movement = this.finish('lost', lastSeen ?? at);
    this.watching = { kind: 'looking' };
    this.stillSince = null;
    return movement;
  }

  private tooLong(at: number): Movement | null {
    if (this.watching.kind !== 'moving' || at - this.watching.from < RULES.longestMs) return null;
    const { pose, topSpeed } = this.watching;
    const movement = this.finish('long', at);
    const latest = this.seen.at(-1)?.joints ?? pose;
    this.watching = { kind: 'moving', from: at, pose: latest, change: 0, topSpeed };
    return movement;
  }

  /** Null when there was no movement, or too small a one. The caller sets what comes next. */
  private finish(end: Movement['end'], to: number): Movement | null {
    if (this.watching.kind !== 'moving') return null;
    const { from, change, topSpeed } = this.watching;
    return change >= RULES.smallestChange ? { from, to, end, change, topSpeed } : null;
  }
}
