import type { Clip } from '@/data/library';
import { CLIP_SIZES, linesOf } from './clip-lines';
import { hold, momentOf, placesInRow, planZoom, shiftFor, type View } from './zoom';

const now = new Date(2026, 11, 26, 10).getTime();
const clips = Array.from({ length: 60 }, (_, n) => ({ id: `c${n}`, startedAt: now - Math.floor(n / 13) * 86_400_000 }) as Clip);
const width = 337;
const sized = (at: number) => {
  const size = CLIP_SIZES[at];
  return size ? { size, lines: linesOf(clips, { size, width, fontScale: 1, now }) } : null;
};
const at = (which: number) => sized(which) as NonNullable<ReturnType<typeof sized>>;
const view = (scroll: number): View => ({ width, height: 670, head: 560, scroll, bottom: 104 });

/** The clip at a point of the window, once the list is scrolled there. */
const clipAt = (which: number, scroll: number, x: number, y: number) => {
  const { size, lines } = at(which);
  const line = lines.find(({ row, top, height }) => row && y + scroll - 560 >= top && y + scroll - 560 <= top + height);
  if (!line?.row) return undefined;
  const index = placesInRow(line.row, size, width).findIndex(({ left, width: wide }) => x >= left - 0.01 && x <= left + wide + 0.01);
  return line.row[index]?.item.id;
};

test('the clips of a row fill it, wide ones twice as much', () => {
  const { size, lines } = at(1);
  const row = lines.find((line) => line.row)?.row ?? [];
  const places = placesInRow(row, size, width);
  expect(places[0].width).toBeCloseTo(places[1].width * 2);
  expect(places[2].left + places[2].width).toBeCloseTo(width);
});

test('the clip under the fingers is the same one after the change, and on the screen', () => {
  for (const which of [0, 1, 2, 3]) {
    for (const scroll of [0, 200, 559, 700, 1100]) {
      for (const [x, y] of [[20, 640], [170, 600], [320, 580]]) {
        const before = clipAt(which, scroll, x, y);
        const plan = planZoom(at(which), sized(which + 1), sized(which - 1), { x, y }, view(scroll));
        if (!before || !plan) continue;
        for (const [side, next] of [[plan.smaller, which + 1], [plan.larger, which - 1]] as const) {
          if (!side) continue;
          expect(clipAt(next, side.scroll, side.to.x, side.to.y)).toBe(before);
          expect(side.to.y).toBeLessThanOrEqual(670);
          expect(Math.sign(side.log)).toBe(next > which ? -1 : 1);
          expect(side.scroll).toBeGreaterThanOrEqual(0);
        }
      }
    }
  }
});

test('there is nothing beyond the last size on either end, and nothing to pinch without clips', () => {
  expect(planZoom(at(0), at(1), null, { x: 9, y: 600 }, view(0))?.larger).toBeNull();
  expect(planZoom(at(3), null, at(2), { x: 9, y: 600 }, view(0))?.smaller).toBeNull();
  expect(planZoom({ ...at(1), lines: [] }, at(2), at(0), { x: 9, y: 600 }, view(0))).toBeNull();
});

test('it follows the fingers up to the next size, and then gives only a little', () => {
  const plan = planZoom(at(1), at(2), at(0), { x: 170, y: 300 }, view(700));
  if (!plan?.smaller) throw new Error('no plan');
  const end = plan.smaller.log;
  expect(hold(plan, end / 2)).toBe(end / 2);
  expect(hold(plan, end * 2)).toBeCloseTo(end * 1.15);
  expect(momentOf(plan, end / 2).part).toBeCloseTo(0.5);
  expect(momentOf(plan, end).scale).toBeCloseTo(Math.exp(end));
  expect(momentOf(plan, 0).side).toBeNull();
});

test('a point stays where it should while its box grows around the middle', () => {
  const [middle, point, to, scale] = [168, 40, 55, 1.4];
  expect(middle + scale * (point - middle) + shiftFor(middle, point, to, scale)).toBeCloseTo(to);
});
