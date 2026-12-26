import type { Clip } from '@/data/library';
import { CLIP_SIZES, linesOf } from './clip-lines';
import { headSeen, hold, momentOf, placesInRow, planZoom, pointOf, reach, restAt, seen, shiftFor, sizesTo, type Plan, type View } from './zoom';

const now = new Date(2026, 11, 26, 10).getTime();
const clips = Array.from({ length: 60 }, (_, n) => ({ id: `c${n}`, startedAt: now - Math.floor(n / 13) * 86_400_000 }) as Clip);
const width = 337;
const sizesAt = (wide: number) => CLIP_SIZES.map((size) => ({ size, lines: linesOf(clips, { size, width: wide, fontScale: 1, now }) }));
const sizes = sizesAt(width);
const view = (scroll: number): View => ({ width, height: 670, head: 560, scroll, bottom: 104 });
const planOf = (at: number, scroll = 700): Plan => {
  const plan = planZoom(sizes, at, { x: 170, y: 300 }, view(scroll));
  if (!plan) throw new Error('no plan');
  return plan;
};
const logOf = (plan: Plan, size: number) => plan.stops[size]?.log ?? NaN;

/** The clip at a point of the window, once the list is scrolled there. */
const clipAt = (which: number, scroll: number, x: number, y: number) => {
  const { size, lines } = sizes[which];
  const line = lines.find(({ row, top, height }) => row && y + scroll - 560 >= top && y + scroll - 560 <= top + height);
  if (!line?.row) return undefined;
  const index = placesInRow(line.row, size, width).findIndex(({ left, width: wide }) => x >= left - 0.01 && x <= left + wide + 0.01);
  return line.row[index]?.item.id;
};

test('the clips of a row fill it, wide ones twice as much', () => {
  const { size, lines } = sizes[1];
  const row = lines.find((line) => line.row)?.row ?? [];
  const places = placesInRow(row, size, width);
  expect(places[0].width).toBeCloseTo(places[1].width * 2);
  expect(places[2].left + places[2].width).toBeCloseTo(width);
});

test('the clip under the fingers is the same one in every size, and on the screen', () => {
  let checked = 0;
  for (const at of [0, 1, 2, 3]) {
    for (const scroll of [0, 200, 559, 700, 1100]) {
      for (const [x, y] of [[20, 640], [170, 600], [320, 580]]) {
        const before = clipAt(at, scroll, x, y);
        const plan = planZoom(sizes, at, { x, y }, view(scroll));
        if (!before || !plan) continue;
        plan.stops.forEach((stop, which) => {
          if (!stop) throw new Error('no place for a size');
          expect(clipAt(which, stop.scroll, stop.to.x, stop.to.y)).toBe(before);
          expect(stop.to.y).toBeLessThanOrEqual(670);
          expect(stop.scroll).toBeGreaterThanOrEqual(0);
          checked++;
        });
      }
    }
  }
  expect(checked).toBeGreaterThan(50);
});

test('the sizes keep their order, also where four across is larger than the mosaic', () => {
  for (const wide of [337, 800]) {
    const plan = planZoom(sizesAt(wide), 1, { x: 170, y: 300 }, { ...view(700), width: wide });
    const logs = plan?.stops.map((stop) => stop?.log ?? NaN) ?? [];
    expect(logs).toHaveLength(4);
    expect([...logs].sort((one, two) => two - one)).toEqual(logs);
    expect(logs[1]).toBe(0);
  }
});

test('there is nothing to pinch without clips', () => {
  expect(planZoom(sizes.map((one) => ({ ...one, lines: [] })), 1, { x: 9, y: 600 }, view(0))).toBeNull();
});

test('one pinch goes through all sizes, and gives only a little beyond the last', () => {
  const plan = planOf(0);
  expect(momentOf(plan, 0)).toMatchObject({ near: 0, far: null });
  expect(momentOf(plan, logOf(plan, 1) / 2)).toMatchObject({ near: 0, far: 1, part: 0.5 });
  const between = momentOf(plan, (logOf(plan, 2) + logOf(plan, 3)) / 2);
  expect(between).toMatchObject({ near: 2, far: 3 });
  expect(between.part).toBeCloseTo(0.5);
  const end = logOf(plan, 3);
  expect(hold(plan, end / 2)).toBe(end / 2);
  expect(hold(plan, end - 1)).toBeCloseTo(end - 0.15);
  expect(hold(plan, 1)).toBeCloseTo(0.15);
  expect(momentOf(plan, end - 0.1)).toMatchObject({ near: 3, far: null });
});

test('the fingers leave: a slow pinch goes to the nearer size, a quick one on the way it went', () => {
  const plan = planOf(1);
  const half = (part: number) => logOf(plan, 2) * part;
  expect(restAt(plan, half(0.3), 0)).toBe(1);
  expect(restAt(plan, half(0.6), 0)).toBe(2);
  expect(restAt(plan, half(0.3), -2)).toBe(2);
  expect(restAt(plan, half(0.6), 2)).toBe(1);
  expect(restAt(plan, logOf(plan, 0) * 0.3, 2)).toBe(0);
  expect(restAt(plan, 0, 0)).toBe(1);
});

/** As the app holds them, to be read while the fingers move. */
const held = (values: number[]) => values.map((value) => ({ get: () => value }));

test('one size always shows fully, whichever pictures are there', () => {
  for (const at of [0, 1, 2, 3]) {
    const plan = planOf(at);
    for (const ready of [[1, 1, 1, 1], [0, 0, 0, 0], [1, 0, 0, 1], [0, 1, 1, 0]]) {
      for (let pinched = -2; pinched <= 2; pinched += 0.01) {
        const moment = momentOf(plan, pinched);
        const most = Math.max(...[0, 1, 2, 3].map((size) => seen(plan, moment, size, held(ready))));
        expect(most).toBeGreaterThan(0.99);
      }
    }
  }
});

test('at a size it shows over the ones on the way, and what lies above the clips leaves where it has to', () => {
  const plan = planOf(1);
  const moment = momentOf(plan, logOf(plan, 3));
  expect([0, 1, 2, 3].map((size) => seen(plan, moment, size, held([1, 1, 1, 1])))).toEqual([0, 1, 1, 1]);
  const stops = plan.stops.map((stop, size) => stop && { ...stop, headLeaves: size === 2 });
  expect(headSeen({ ...plan, stops }, momentOf(plan, logOf(plan, 2) / 2))).toBeCloseTo(0.5);
  expect(headSeen({ ...plan, stops }, momentOf(plan, 0))).toBe(1);
});

test('the clips stay around the fingers until the next size shows, and then go to their place in it', () => {
  for (const [at, to] of [[3, 0], [0, 3], [1, 2]]) {
    const plan = planOf(at);
    const pinched = logOf(plan, to);
    expect(pointOf(plan, pinched, held([0, 0, 0, 0]))).toEqual(plan.stops[at]?.to);
    expect(pointOf(plan, pinched, held([0.5, 0.5, 0.5, 0.5]))).toEqual(plan.stops[at]?.to);
    const there = pointOf(plan, pinched, held([1, 1, 1, 1]));
    expect(there.x).toBeCloseTo(plan.stops[to]?.to.x ?? NaN);
    expect(there.y).toBeCloseTo(plan.stops[to]?.to.y ?? NaN);
  }
});

test('a smaller size covers all before the clips below it shrink away', () => {
  const plan = planOf(1);
  for (let ready = 0; ready <= 1; ready += 0.05) {
    const levels = held([0, 1, ready, 0]);
    const pinched = reach(plan, logOf(plan, 2), levels);
    if (Math.abs(pinched) > Math.abs(logOf(plan, 2)) * 0.21) expect(seen(plan, momentOf(plan, pinched), 2, levels)).toBeGreaterThan(0.99);
  }
});

test('a size on the way that covers what lies above the clips leaves for one that does not', () => {
  const plan = planOf(1);
  const leaving = { ...plan, stops: plan.stops.map((stop, size) => stop && { ...stop, headLeaves: size === 2 }) };
  const at = (part: number) => momentOf(leaving, logOf(plan, 2) + part * (logOf(plan, 3) - logOf(plan, 2)));
  const all = held([1, 1, 1, 1]);
  expect(seen(leaving, at(0.01), 2, all)).toBe(1);
  expect(seen(leaving, at(0.5), 2, all)).toBe(1);
  expect(seen(leaving, at(0.75), 2, all)).toBeCloseTo(0.5);
  expect(seen(leaving, at(1), 2, all)).toBeCloseTo(0);
  expect(seen(leaving, at(1), 2, held([1, 1, 1, 0]))).toBe(1);
  expect(seen(plan, at(1), 2, all)).toBe(1);
});

test('a point stays where it should while its box grows around the middle', () => {
  const [middle, point, to, scale] = [168, 40, 55, 1.4];
  expect(middle + scale * (point - middle) + shiftFor(middle, point, to, scale)).toBeCloseTo(to);
});

test('it goes only a little ahead of a size that is not ready, and catches up without a leap', () => {
  const plan = planOf(1);
  const [next, last] = [logOf(plan, 2), logOf(plan, 3)];
  const fingers = last * 0.9;
  const at = (ready: number[]) => reach(plan, fingers, held(ready));
  expect(at([1, 1, 1, 1])).toBeCloseTo(fingers);
  // A size not ready must not leave the screen half empty.
  expect(Math.abs(at([0, 1, 0, 1]))).toBeLessThan(Math.abs(next) * 0.25);
  expect(momentOf(plan, at([0, 1, 1, 0])).part).toBeLessThan(0.25);
  let before = at([0, 1, 0, 0]);
  for (let part = 0.01; part <= 2; part += 0.01) {
    const now = at([0, 1, Math.min(1, part), Math.max(0, part - 1)]);
    expect(Math.abs(now)).toBeGreaterThanOrEqual(Math.abs(before) - 1e-9);
    expect(Math.abs(now - before)).toBeLessThan(Math.abs(last) * 0.05);
    before = now;
  }
  // Beyond the last one, as far as `hold` gave.
  expect(reach(plan, last * 1.1, held([1, 1, 1, 1]))).toBeCloseTo(last * 1.1);
  expect(reach(plan, 0, held([0, 0, 0, 0]))).toBe(0);
  // Growing clips leave no room, so nothing holds them.
  expect(reach(plan, logOf(plan, 0), held([0, 1, 0, 0]))).toBe(logOf(plan, 0));
});

test('a pinch waits for every size on its way, and for no other', () => {
  expect(sizesTo(planOf(3), 1)).toEqual([1, 2]);
  expect(sizesTo(planOf(0), 3)).toEqual([1, 2, 3]);
  expect(sizesTo(planOf(1), 2)).toEqual([2]);
  const plan = planOf(0);
  // A size it cannot go to is never drawn, so waiting for it would never end.
  expect(sizesTo({ ...plan, stops: plan.stops.map((stop, size) => (size === 1 ? null : stop)) }, 2)).toEqual([2]);
});

test('the size below stays whole under the one that comes over it', () => {
  const plan = planOf(1);
  const all = held([1, 1, 1, 1]);
  for (const target of [0, 2, 3]) {
    const moment = momentOf(plan, logOf(plan, target) * 0.999);
    expect(moment.far).toBe(target);
    expect(seen(plan, moment, 1, all)).toBe(1);
    expect(seen(plan, moment, target, all)).toBeCloseTo(1);
  }
});
