import { spokenFor } from './recording-view';
import type { Snapshot } from '@/recording/runner';

const at = (phase: object, more: Partial<Snapshot> = {}) =>
  ({
    session: { phase, plan: { clipMs: 15_000 }, totalClips: 12 },
    now: 0, savedClips: 3, missed: [], cameraFree: true, dimmed: false, ...more,
  }) as unknown as Snapshot;

test('a screen reader says that a session paused, and why', () => {
  expect(spokenFor(at({ kind: 'paused', reason: 'user' }))).toBe('Paused. 3 clips saved');
  expect(spokenFor(at({ kind: 'paused', reason: 'call' }))).toBe('Paused because of a call. 3 clips saved');
  expect(spokenFor(at({ kind: 'paused', reason: 'heat' }))).toBe(
    'Paused. Your phone is too hot. Let it cool, then tap Resume. 3 clips saved',
  );
});

test('it says the start and end of a clip, and one that is missing, but not each second', () => {
  const recording = { kind: 'recording', clip: 4, startedAt: 0 };
  expect(spokenFor(at(recording))).toBe('Recording clip 4 of 12');
  expect(spokenFor(at(recording, { now: 5000 }))).toBe('Recording clip 4 of 12');
  const waiting = { kind: 'waiting', clip: 5, startsAt: 60_000 };
  expect(spokenFor(at(waiting))).toBe('3 of 12 saved');
  expect(spokenFor(at(waiting, { missed: [4] }))).toBe('Clip 4 was not recorded. 3 of 12 saved, 1 missed');
});
