import { placesIn, roomIn } from './layout';

test.each([
  ['the Honor X9d', { width: 369, height: 727 }],
  ['a tall phone', { width: 360, height: 780 }],
  ['a very tall phone', { width: 360, height: 840 }],
  ['a short phone', { width: 360, height: 592 }],
  ['a tablet', { width: 800, height: 1200 }],
])('on %s the whole picture fits and no control crosses its edge', (_, screen) => {
  const { picture, top, tray } = placesIn(screen);
  const end = picture.top + picture.height;
  expect(picture.width / picture.height).toBeCloseTo(9 / 16);
  expect(picture.left).toBeGreaterThanOrEqual(0);
  expect(picture.left + picture.width).toBeLessThanOrEqual(screen.width + 0.001);
  expect(end).toBeLessThanOrEqual(screen.height + 0.001);
  // Above the picture, or with the picture starting at the top of the screen.
  expect(top.height <= picture.top + 0.001 || picture.top < 56).toBe(true);
  const trayEnd = screen.height - tray.marginBottom;
  const trayStart = trayEnd - tray.height;
  expect(trayStart >= end - 0.001 || trayEnd <= end - 15.999).toBe(true);
});

test("the phone's own bars are no room for the camera screen", () => {
  expect(roomIn({ width: 411, height: 914 }, { top: 49, right: 0, bottom: 24, left: 0 })).toEqual({ width: 411, height: 841 });
});
