import { pictureIn } from './layout';

test.each([
  ['a tall phone', { width: 369, height: 728 }],
  ['a short phone', { width: 360, height: 592 }],
  ['a tablet', { width: 800, height: 1200 }],
])('the whole 9:16 picture fits on %s', (_, screen) => {
  const { width, height, left, top } = pictureIn(screen);
  expect(width / height).toBeCloseTo(9 / 16);
  expect(left).toBeGreaterThanOrEqual(0);
  expect(top).toBeGreaterThanOrEqual(0);
  expect(left + width).toBeLessThanOrEqual(screen.width);
  expect(top + height).toBeLessThanOrEqual(screen.height + 0.001);
});
