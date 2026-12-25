import { bestMatch, qualitiesFor } from './quality';
import { change, DEFAULT_SETUP, expected, planOf } from './setup';
import { startSession } from './session';

test('the default is 12 clips and 3 minutes, and a 10-minute gap makes 6', () => {
  expect(expected(DEFAULT_SETUP, 1)).toMatchObject({ clips: 12, videoSeconds: 180, fullBytes: 3600 });
  expect(expected(change(DEFAULT_SETUP, { gapSeconds: 600 }), 1).clips).toBe(6);
});

test('a longer clip moves the gap up, and a shorter gap moves the clip down', () => {
  const short = change(DEFAULT_SETUP, { gapSeconds: 30 });
  expect(short).toMatchObject({ clipSeconds: 15, gapSeconds: 30 });
  expect(change(short, { clipSeconds: 60 })).toMatchObject({ clipSeconds: 60, gapSeconds: 120 });
  expect(change({ ...DEFAULT_SETUP, clipSeconds: 60 }, { gapSeconds: 30 })).toMatchObject({ clipSeconds: 15, gapSeconds: 30 });
});

test('until I stop never runs out of clips', () => {
  const plan = planOf({ ...DEFAULT_SETUP, sessionMinutes: null });
  expect(startSession(plan, 0).totalClips).toBe(Infinity);
});

test('only what the camera can do is offered', () => {
  const camera = (longest: number, fps: number) => ({
    getSupportedResolutions: () => [{ width: longest, height: (longest * 9) / 16 }],
    supportsFPS: (asked: number) => asked <= fps,
  });
  expect(qualitiesFor(camera(3840, 30)).map(({ id }) => id)).toEqual(['4k30', '1080p30']);
  expect(qualitiesFor(camera(3840, 60))).toHaveLength(4);
  const selfie = qualitiesFor(camera(1920, 30));
  expect(bestMatch('4k30', selfie).id).toBe('1080p30');
  expect(bestMatch('4k30', []).id).toBe('1080p30');
});
