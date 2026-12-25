import { wordsFor } from '@/camera/recording-view';
import type { PhoneReading } from '@/modules/video-tools';
import { QUALITIES } from '@/recording/quality';
import type { Plan } from '@/recording/session';
import { bytesNeeded, SessionRunner, type Phone, type Recording } from './runner';

const MINUTE = 60_000;
const hour: Plan = { clipMs: 15_000, gapMs: 5 * MINUTE, sessionMs: 60 * MINUTE };
const cool: PhoneReading = {
  heat: 'normal', batteryPercent: 80, batteryCelsius: 30, charging: false, call: 'none',
};

/** A pretend phone whose camera takes 300 ms to start and ends clips by itself. */
function pretendPhone() {
  const lines: string[] = [];
  const state = { reading: cool, freeBytes: 50e9 };
  const secondsOf = new Map<number, number>();
  let open = 0;
  const camera = { answers: true };
  const record = jest.fn(async (clip: number, maxSeconds: number): Promise<Recording> => {
    // The real camera takes the whole app down here.
    if (open > 0) throw new Error('CRASH: a recording is already in progress');
    open += 1;
    let startedAt: number | null = null;
    let close = (_reason: string) => {};
    let failStart = (_error: Error) => {};
    const answers = camera.answers;
    const started = new Promise<void>((resolve, reject) => {
      failStart = reject;
      if (!answers) return;
      setTimeout(() => {
        startedAt = Date.now();
        resolve();
        setTimeout(() => close('max-duration-reached'), maxSeconds * 1000);
      }, 300);
    });
    let closed = false;
    const finished = new Promise<{ reason: string }>((resolve) => {
      close = (reason) => {
        if (closed) return;
        closed = true;
        open -= 1;
        if (startedAt === null) return failStart(new Error('ERROR_NO_VALID_DATA'));
        secondsOf.set(clip, (Date.now() - startedAt) / 1000);
        resolve({ reason });
      };
    });
    return { started, finished, stop: async () => close('stopped') };
  });
  const phone: Phone = {
    now: () => Date.now(),
    read: () => state.reading,
    freeBytes: () => state.freeBytes,
    record,
    saveClip: async (clip) => ({
      seconds: secondsOf.get(clip) ?? 0, width: 1920, height: 1080, rotation: 90,
      videoType: 'video/avc', hasSound: true, filmedAt: null, bytes: 15e6,
      framesPerSecond: 30, longestGapMs: 33, unevenPictures: 2, steadyFramesPerSecond: 30, lostPictures: 3,
    }),
    log: (line) => lines.push(line),
  };
  return { phone, record, camera, state, log: () => lines.join('\n') };
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('a full hour saves 12 clips and writes a summary', async () => {
  const { phone, log } = pretendPhone();
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(56 * MINUTE);
  expect(runner.getSnapshot()).toMatchObject({ savedClips: 12, done: true });
  expect(log()).toContain('Saved 12 of 12 clips, 0 failed, 0 stuck');
  expect(log()).toContain('Lengths: 15.0 to 15.0 s');
  expect(log()).toContain('8 megabits/s, 30.0 frames/s, 30.0 after the first second, 3 pictures lost');
});

test('one failed clip does not end the session', async () => {
  const { phone, record, log } = pretendPhone();
  record.mockRejectedValueOnce(new Error('camera busy'));
  new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(56 * MINUTE);
  expect(log()).toContain('Clip 1 FAILED: camera busy');
  expect(log()).toContain('Saved 11 of 12 clips, 1 failed');
});

test('a camera that never answers is given up on and closed before the next clip', async () => {
  const { phone, camera, log } = pretendPhone();
  camera.answers = false;
  new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(MINUTE);
  camera.answers = true;
  await jest.advanceTimersByTimeAsync(56 * MINUTE);
  expect(log()).toContain('Clip 1 is stuck');
  expect(log()).toMatch(/05:\d\d {2}Clip 2: 15\.0 s/);
  expect(log()).not.toContain('CRASH');
  expect(log()).toContain('Saved 11 of 12 clips, 0 failed, 1 stuck');
});

test('answering a call keeps the clip so far and waits for Resume', async () => {
  const { phone, state, log } = pretendPhone();
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(15_000);
  state.reading = { ...cool, call: 'ringing' };
  await jest.advanceTimersByTimeAsync(1_000);
  expect(runner.getSnapshot().session.phase.kind).toBe('recording');
  state.reading = { ...cool, call: 'active' };
  await jest.advanceTimersByTimeAsync(20 * MINUTE);
  expect(runner.getSnapshot()).toMatchObject({
    savedClips: 1, cameraOn: false, session: { phase: { kind: 'paused', reason: 'call', clip: 2 } },
  });
  state.reading = cool;
  runner.resume();
  await jest.advanceTimersByTimeAsync(56 * MINUTE);
  expect(log()).toContain('Saved 12 of 12 clips');
});

test('stopping while the camera is still starting closes the clip', async () => {
  const { phone, record, log } = pretendPhone();
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(10_100);
  expect(record).toHaveBeenCalledTimes(1);
  runner.stop();
  await jest.advanceTimersByTimeAsync(1_000);
  expect(runner.getSnapshot().done).toBe(true);
  expect(log()).toContain('Clip 1 FAILED: ERROR_NO_VALID_DATA');
});

test('pausing while the camera is still starting leaves nothing open', async () => {
  const { phone, log } = pretendPhone();
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(10_100);
  runner.pause('user');
  await jest.advanceTimersByTimeAsync(MINUTE);
  runner.resume();
  await jest.advanceTimersByTimeAsync(56 * MINUTE);
  expect(log()).not.toContain('CRASH');
  expect(log()).toContain('Saved 11 of 12 clips, 1 failed, 0 stuck');
});

test('a clip that ends before it starts counts as failed', async () => {
  const { phone, record, log } = pretendPhone();
  record.mockResolvedValueOnce({
    started: new Promise(() => {}),
    finished: Promise.resolve({ reason: 'stopped' }),
    stop: async () => {},
  });
  new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(56 * MINUTE);
  expect(log()).toContain('Clip 1 FAILED: it ended before it started');
  expect(log()).toContain('Saved 11 of 12 clips, 1 failed, 0 stuck');
});

test('a report that cannot be written does not stop the session', async () => {
  const { phone } = pretendPhone();
  phone.log = () => {
    throw new Error('disk full');
  };
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(56 * MINUTE);
  expect(runner.getSnapshot()).toMatchObject({ savedClips: 12, done: true });
});

test('heat pauses the session', async () => {
  const { phone, state } = pretendPhone();
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  state.reading = { ...cool, heat: 'serious' };
  await jest.advanceTimersByTimeAsync(500);
  expect(runner.getSnapshot().session.phase).toMatchObject({ kind: 'paused', reason: 'heat' });
});

test('a full phone ends the session before the next clip', async () => {
  const { phone, record, state, log } = pretendPhone();
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(MINUTE);
  state.freeBytes = 400e6;
  await jest.advanceTimersByTimeAsync(6 * MINUTE);
  expect(runner.getSnapshot().session.phase).toEqual({ kind: 'finished', reason: 'full' });
  expect(record).toHaveBeenCalledTimes(1);
  expect(log()).toContain('Saved 1 of 12 clips');
});

test('better quality needs more free space, both before and during a session', async () => {
  const [fullHd, , ultraHd] = QUALITIES;
  expect(bytesNeeded(hour, [ultraHd])).toBeGreaterThan(bytesNeeded(hour, [fullHd]));

  const { phone, record, state } = pretendPhone();
  state.freeBytes = 600e6; // Room for one more clip at 1080p, not at 4K.
  const runner = new SessionRunner(phone, hour, ultraHd);
  await jest.advanceTimersByTimeAsync(MINUTE);
  expect(runner.getSnapshot().session.phase).toEqual({ kind: 'finished', reason: 'full' });
  expect(record).not.toHaveBeenCalled();
});

const oneClip: Plan = { clipMs: 10_000, gapMs: 25_000, sessionMs: 25_000 };

test('a last clip that never closes is reported, so nothing records over it', async () => {
  const { phone } = pretendPhone();
  const never = new Promise<never>(() => {});
  phone.record = async () => ({ started: never, finished: never, stop: async () => {} });
  const runner = new SessionRunner(phone, oneClip, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(MINUTE);
  expect(runner.getSnapshot()).toMatchObject({ done: true, cameraFree: false });
});

test('the report says what cut the last clip short', async () => {
  const { phone, log } = pretendPhone();
  const runner = new SessionRunner(phone, oneClip, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(15_000);
  runner.pause('user');
  await jest.advanceTimersByTimeAsync(1_000);
  expect(log()).toContain('Session ended: cutShort, user');
  expect(runner.getSnapshot()).toMatchObject({ done: true, cameraFree: true });
});

test('clips the camera could not record are counted and told apart from saved ones', async () => {
  const { phone, record } = pretendPhone();
  record.mockRejectedValueOnce(new Error('camera busy'));
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(MINUTE);
  expect(runner.getSnapshot()).toMatchObject({ missed: [1], cameraFree: true });
  expect(wordsFor(runner.getSnapshot())).toMatchObject({
    status: '0 of 12 saved, 1 missed', line: 'Clip 1 was not recorded.\nNext clip in',
  });
  await jest.advanceTimersByTimeAsync(56 * MINUTE);
  expect(runner.getSnapshot()).toMatchObject({ missed: [1], savedClips: 11, done: true });
});

test('a camera that never closes a clip is told during the session', async () => {
  const { phone, record } = pretendPhone();
  record.mockResolvedValue({ started: Promise.resolve(), finished: new Promise(() => {}), stop: async () => {} });
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(6 * MINUTE);
  expect(record).toHaveBeenCalledTimes(1);
  expect(runner.getSnapshot()).toMatchObject({ missed: [1, 2], cameraFree: false });
  expect(wordsFor(runner.getSnapshot()).line).toContain('The camera stopped answering.');
});

test('Stop before the first picture misses nothing', async () => {
  const { phone } = pretendPhone();
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(10_100);
  runner.stop();
  await jest.advanceTimersByTimeAsync(1_000);
  expect(runner.getSnapshot()).toMatchObject({ missed: [], done: true });
});

test('a clip that waited long for a picture is missed, also when a call pauses it', async () => {
  const { phone, camera, state } = pretendPhone();
  const counted: number[] = [];
  phone.countMissed = (clips) => counted.push(clips);
  camera.answers = false;
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(18_000);
  state.reading = { ...cool, call: 'active' };
  await jest.advanceTimersByTimeAsync(MINUTE);
  expect(runner.getSnapshot()).toMatchObject({ missed: [1], session: { phase: { kind: 'paused' } } });
  expect(counted).toEqual([1]);
});

test('a clip that closes late is saved, and the camera is told to be free again', async () => {
  const { phone, record } = pretendPhone();
  let close = (_: { reason: string }) => {};
  record.mockResolvedValueOnce({
    started: Promise.resolve(), finished: new Promise((resolve) => { close = resolve; }), stop: async () => {},
  });
  const runner = new SessionRunner(phone, hour, QUALITIES[0]);
  await jest.advanceTimersByTimeAsync(6 * MINUTE);
  expect(runner.getSnapshot()).toMatchObject({ missed: [1, 2], cameraFree: false });
  close({ reason: 'late' });
  await jest.advanceTimersByTimeAsync(1_000);
  expect(runner.getSnapshot()).toMatchObject({ missed: [2], savedClips: 1, cameraFree: true });
});
