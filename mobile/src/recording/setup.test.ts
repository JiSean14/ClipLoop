import { bestMatch, qualitiesFor } from './quality';
import { shortTime } from '@/format';
import { change, CLIP_SECONDS, DEFAULT_SETUP, expected, GAP_SECONDS, gapFits, planOf, SESSION_MINUTES, USUAL } from './setup';
import { startSession } from './session';

test('the default is 12 clips and 3 minutes, and a 10-minute gap makes 6', () => {
  expect(expected(DEFAULT_SETUP, 1)).toMatchObject({ clips: 12, videoSeconds: 180, fullBytes: 3600 });
  expect(expected(change(DEFAULT_SETUP, { gapSeconds: 600 }), 1).clips).toBe(6);
});

test('a longer clip moves the gap up, and a shorter gap moves the clip down', () => {
  const short = change(DEFAULT_SETUP, { gapSeconds: 30 });
  expect(short).toMatchObject({ clipSeconds: 15, gapSeconds: 30 });
  expect(change(short, { clipSeconds: 60 })).toMatchObject({ clipSeconds: 60, gapSeconds: 75 });
  expect(change({ ...DEFAULT_SETUP, clipSeconds: 60 }, { gapSeconds: 30 })).toMatchObject({ clipSeconds: 15, gapSeconds: 30 });
});

test('every tick is a choice, and the usual ones are among them', () => {
  expect(CLIP_SECONDS).toHaveLength(56);
  expect(GAP_SECONDS).toHaveLength(57);
  expect(GAP_SECONDS.slice(18, 20)).toEqual([120, 130]);
  expect(SESSION_MINUTES.slice(-2)).toEqual([180, null]);
  expect(CLIP_SECONDS).toEqual(expect.arrayContaining([...USUAL.clipSeconds.keys()]));
  expect(GAP_SECONDS).toEqual(expect.arrayContaining([...USUAL.gapSeconds.keys()]));
  expect(SESSION_MINUTES).toEqual(expect.arrayContaining([...USUAL.sessionMinutes.keys()]));
});

test('every length has its words', () => {
  expect([45, 60, 140, 3600, 5100, 7200].map(shortTime)).toEqual(['45 sec', '1 min', '2 min 20 sec', '1 hour', '1 h 25 min', '2 hours']);
});

test('any clip and any gap end up as two that fit', () => {
  for (const clipSeconds of CLIP_SECONDS) {
    for (const gapSeconds of GAP_SECONDS) {
      expect(gapFits(change({ ...DEFAULT_SETUP, clipSeconds }, { gapSeconds }))).toBe(true);
      expect(gapFits(change({ ...DEFAULT_SETUP, gapSeconds: 30, clipSeconds: 5 }, { clipSeconds }))).toBe(true);
    }
  }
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
