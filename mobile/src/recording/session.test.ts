import { screenState, startSession, step, type Plan, type Session } from './session';

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const hour: Plan = { clipMs: 15 * SECOND, gapMs: 5 * MINUTE, sessionMs: 60 * MINUTE };

/** Runs from `from` in quarter seconds, ending each clip on time, until `until` says stop. */
function run(session: Session, from: number, until: (s: Session, now: number) => boolean, lateBy = 0) {
  const starts: number[] = [];
  let now = from;
  while (!until(session, now) && session.phase.kind !== 'finished') {
    now += 250;
    const before = session.phase;
    session = step(session, { type: 'tick' }, now);
    if (session.phase.kind === 'recording') {
      if (before.kind !== 'recording') starts.push(now);
      if (now >= session.phase.startedAt + session.plan.clipMs + lateBy) {
        session = step(session, { type: 'clipEnded', clip: session.phase.clip }, now);
      }
    }
  }
  return { session, now, starts };
}
const never = () => false;

test('an hour at the defaults ends by itself with 12 clips, 5 minutes apart', () => {
  const { session, starts } = run(startSession(hour, 0), 0, never);
  expect(session.phase).toEqual({ kind: 'finished', reason: 'complete' });
  expect(starts).toEqual(Array.from({ length: 12 }, (_, i) => 10 * SECOND + i * 5 * MINUTE));
});

test('clips that finish late do not push later clips back', () => {
  const plan = { clipMs: 15 * SECOND, gapMs: 30 * SECOND, sessionMs: 15 * MINUTE };
  const { starts } = run(startSession(plan, 0), 0, never, 2 * SECOND);
  expect(starts).toHaveLength(30);
  expect(starts[29]).toBe(10 * SECOND + 29 * 30 * SECOND);
});

test('pausing during a clip keeps the countdown, and paused time does not count', () => {
  const recording = run(startSession(hour, 0), 0, (s, now) => now >= 15 * SECOND);
  let session = step(recording.session, { type: 'pause', reason: 'user' }, 15 * SECOND);
  expect(session.phase).toEqual({
    kind: 'paused', clip: 2, reason: 'user', untilNextMs: 5 * MINUTE - 5 * SECOND,
  });
  const resumedAt = 45 * MINUTE;
  session = step(session, { type: 'resume' }, resumedAt);
  const rest = run(session, resumedAt, never);
  expect(rest.starts).toHaveLength(11);
  expect(rest.starts[0]).toBe(resumedAt + 5 * MINUTE - 5 * SECOND);
});

test('resuming just before a clip leaves time for the camera to start', () => {
  const waiting = startSession(hour, 0);
  const paused = step(waiting, { type: 'pause', reason: 'call' }, 9 * SECOND);
  expect(step(paused, { type: 'resume' }, 0).phase).toMatchObject({ startsAt: 3 * SECOND });
});

test('a late message about an old clip changes nothing', () => {
  const { session, now } = run(startSession(hour, 0), 0, (s) => s.phase.kind === 'recording');
  expect(step(session, { type: 'clipEnded', clip: 7 }, now)).toBe(session);
});

test('pausing during the last clip finishes the session', () => {
  const plan = { ...hour, sessionMs: hour.gapMs };
  const { session, now } = run(startSession(plan, 0), 0, (s) => s.phase.kind === 'recording');
  expect(step(session, { type: 'pause', reason: 'call' }, now).phase).toEqual({
    kind: 'finished', reason: 'cutShort',
  });
});

test('the camera rests on a black screen and is back 3 seconds before the clip', () => {
  const phase = { kind: 'waiting', clip: 2, since: 0, startsAt: 285 * SECOND } as const;
  expect(screenState(phase, 0, 9 * SECOND)).toEqual({ dimmed: false, cameraOn: true });
  expect(screenState(phase, 0, 10 * SECOND)).toEqual({ dimmed: true, cameraOn: false });
  expect(screenState(phase, 100 * SECOND, 105 * SECOND)).toEqual({ dimmed: false, cameraOn: true });
  expect(screenState(phase, 0, 282 * SECOND)).toEqual({ dimmed: true, cameraOn: true });
});

test('the camera stays on when the wait is short', () => {
  const phase = { kind: 'waiting', clip: 2, since: 0, startsAt: 15 * SECOND } as const;
  expect(screenState(phase, 0, 11 * SECOND)).toEqual({ dimmed: true, cameraOn: true });
});
