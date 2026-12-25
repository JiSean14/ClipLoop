import { MovementWatcher, RULES, type Joint, type Movement } from './movement';

type Pose = Record<number, [number, number]>;

const standing: Pose = {
  0: [0.5, 0.1], 11: [0.45, 0.25], 12: [0.55, 0.25], 13: [0.43, 0.38], 14: [0.57, 0.38],
  15: [0.42, 0.5], 16: [0.58, 0.5], 23: [0.47, 0.52], 24: [0.53, 0.52], 25: [0.47, 0.7],
  26: [0.53, 0.7], 27: [0.47, 0.9], 28: [0.53, 0.9],
};
const armsUp: Pose = { ...standing, 13: [0.43, 0.12], 14: [0.57, 0.12], 15: [0.45, 0], 16: [0.55, 0] };

/** Every picture shakes a little, as real tracking does. */
const jitter = (step: number, index: number) => 0.004 * Math.sin(step * 7.3 + index * 2.1);

function between(a: Pose, b: Pose, part: number, step: number): Joint[] {
  return Array.from({ length: 33 }, (_, index) => {
    const [from, to] = [a[index], b[index]];
    if (!from || !to) return { x: 0, y: 0, sure: 0 };
    return {
      x: from[0] + (to[0] - from[0]) * part + jitter(step, index),
      y: from[1] + (to[1] - from[1]) * part + jitter(step, index + 50),
      sure: 0.9,
    };
  });
}

/** Plays poses to a watcher five times a second. */
function person() {
  const watcher = new MovementWatcher();
  const movements: Movement[] = [];
  let at = 0;
  const show = (joints: Joint[] | null) => {
    const movement = watcher.add({ at, joints });
    if (movement) movements.push(movement);
    at += 200;
  };
  const move = (a: Pose, b: Pose, ms: number) => {
    const steps = ms / 200;
    for (let step = 1; step <= steps; step += 1) show(between(a, b, step / steps, at));
  };
  return {
    watcher, movements, move,
    hold: (pose: Pose, ms: number) => move(pose, pose, ms),
    leave: (ms: number) => { for (let gone = 0; gone < ms; gone += 200) show(null); },
    now: () => at,
  };
}

test.each([1000, 3000, 6000, 8000])('a move into a new pose over %i ms is caught from start to finish', (ms) => {
  const { movements, hold, move, now } = person();
  hold(standing, 5000);
  const began = now();
  move(standing, armsUp, ms);
  const settled = now();
  hold(armsUp, 5000);
  expect(movements).toHaveLength(1);
  expect(movements[0].end).toBe('settled');
  expect(Math.abs(movements[0].from - began)).toBeLessThanOrEqual(1000);
  expect(movements[0].to).toBeGreaterThanOrEqual(settled - 400);
  expect(movements[0].to).toBeLessThanOrEqual(settled + 1000);
});

test('holding a pose with small shakes is not a movement', () => {
  const { movements, watcher, hold } = person();
  hold(standing, 60_000);
  expect(movements).toEqual([]);
  expect(watcher.watching.kind).toBe('still');
});

test('a wobble that is too small does not count', () => {
  const { movements, hold, move } = person();
  const wobble: Pose = { ...standing, 15: [0.36, 0.44], 16: [0.64, 0.44] };
  hold(standing, 3000);
  move(standing, wobble, 400);
  move(wobble, standing, 400);
  hold(standing, 4000);
  expect(movements).toEqual([]);
});

test('going out and straight back is kept, because the body did move', () => {
  const { movements, hold, move } = person();
  hold(standing, 3000);
  move(standing, armsUp, 2000);
  move(armsUp, standing, 2000);
  hold(standing, 4000);
  expect(movements).toHaveLength(1);
});

test('walking into view and getting ready is not a movement', () => {
  const { movements, watcher, hold, leave, move } = person();
  leave(4000);
  move(standing, armsUp, 1000);
  hold(armsUp, 3000);
  expect(movements).toEqual([]);
  expect(watcher.watching.kind).toBe('still');
});

test('a short loss of the body does not end the movement', () => {
  const { movements, hold, move, leave } = person();
  hold(standing, 3000);
  move(standing, armsUp, 2000);
  leave(1000);
  hold(armsUp, 4000);
  expect(movements.map(({ end }) => end)).toEqual(['settled']);
});

test('losing the body for good keeps the movement up to then', () => {
  const { movements, watcher, hold, move, leave } = person();
  hold(standing, 3000);
  move(standing, armsUp, 2000);
  leave(5000);
  expect(movements.map(({ end }) => end)).toEqual(['lost']);
  expect(watcher.watching.kind).toBe('looking');
});

test('flowing without a pause is split up, not lost', () => {
  const { movements, hold, move } = person();
  hold(standing, 3000);
  for (let round = 0; round < 12; round += 1) {
    move(standing, armsUp, 2000);
    move(armsUp, standing, 2000);
  }
  expect(movements.length).toBeGreaterThanOrEqual(2);
  for (const { from, to, end } of movements) {
    expect(end).toBe('long');
    expect(to - from).toBeLessThanOrEqual(RULES.longestMs + 400);
  }
});

test('Pause and Stop keep a movement that is under way', () => {
  const { watcher, hold, move, now } = person();
  hold(standing, 3000);
  move(standing, armsUp, 2000);
  expect(watcher.cut(now())?.end).toBe('cut');
  expect(watcher.cut(now())).toBeNull();
});
