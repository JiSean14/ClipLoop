import type { Body, PhoneReading } from '@/modules/video-tools';
import { DEFAULT_QUALITY } from '@/recording/quality';
import type { Recording } from '@/recording/runner';
import { TrackerRunner, type TrackerPhone } from './tracker-runner';

const cool: PhoneReading = {
  heat: 'normal', batteryPercent: 80, batteryCelsius: 30, charging: false, call: 'none',
};

const JOINTS = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

/** A figure of 1 body length. `arms` moves elbows and wrists up by that much. */
function bodyWith(arms: number): Body {
  return {
    width: 0.56,
    height: 1,
    joints: Array.from({ length: 33 }, (_, index) => {
      const place = JOINTS.indexOf(index);
      if (place < 0) return { x: 0, y: 0, sure: 0 };
      const isArm = index >= 13 && index <= 16;
      return { x: 0.3 + 0.02 * (place % 2), y: 0.05 + place * 0.07 - (isArm ? arms : 0), sure: 0.9 };
    }),
  };
}

function pretendPhone() {
  const lines: string[] = [];
  const kept: { part: number; clip: number; from: number; to: number }[] = [];
  const files = new Set<number>();
  const whole: number[] = [];
  const state = { reading: cool, freeBytes: 200e9, arms: 0, seen: true, closes: true, starts: true };
  let open = 0;
  const phone: TrackerPhone = {
    now: () => Date.now(),
    read: () => state.reading,
    freeBytes: () => state.freeBytes,
    look: async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
      return state.seen ? bodyWith(state.arms) : null;
    },
    record: async (part): Promise<Recording> => {
      if (open > 0) throw new Error('CRASH: a recording is already in progress');
      open += 1;
      files.add(part);
      let close: (result: { reason: string }) => void = () => {};
      const finished = new Promise<{ reason: string }>((resolve) => { close = resolve; });
      return {
        started: new Promise((resolve) => { if (state.starts) setTimeout(resolve, 200); }),
        finished,
        stop: async () => {
          if (!state.closes) return;
          setTimeout(() => { open -= 1; close({ reason: 'stopped' }); }, 100);
        },
      };
    },
    keep: async (part, clip, from, to) => {
      if (!files.has(part)) throw new Error('the recording is gone');
      await new Promise((resolve) => setTimeout(resolve, 500));
      kept.push({ part, clip, from, to });
      return {
        seconds: (to - from) / 1000, width: 3840, height: 2160, rotation: 90, videoType: 'video/avc',
        hasSound: true, filmedAt: null, framesPerSecond: 30, steadyFramesPerSecond: 30, lostPictures: 0,
        longestGapMs: 33, unevenPictures: 0, bytes: 40e6,
      };
    },
    keepWhole: (part) => { files.delete(part); whole.push(part); },
    discard: (part) => { files.delete(part); },
    log: (line) => { lines.push(line); },
  };
  const run = (ms: number) => jest.advanceTimersByTimeAsync(ms);
  const raiseArms = async () => {
    for (let step = 0; step < 10; step += 1) { state.arms += 0.04; await run(200); }
  };
  return { phone, state, kept, files, whole, run, raiseArms, log: () => lines.join('\n') };
}

function begin(phone: TrackerPhone) {
  const runner = new TrackerRunner(phone, DEFAULT_QUALITY);
  runner.cameraChanged(true);
  return runner;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('only the piece around a movement is kept', async () => {
  const { phone, kept, files, run, raiseArms, log } = pretendPhone();
  const runner = begin(phone);
  await run(8000);
  expect(runner.getSnapshot().state).toBe('still');
  await raiseArms();
  expect(runner.getSnapshot().state).toBe('moving');
  await run(6000);
  expect(kept).toHaveLength(1);
  // It moved for 2 s. Around it: 1 s before, 2 s after, and what the tracker needs to notice.
  expect(kept[0].to - kept[0].from).toBeGreaterThanOrEqual(4500);
  expect(kept[0].to - kept[0].from).toBeLessThanOrEqual(6500);
  expect(kept[0].from).toBeGreaterThan(5000);
  expect(runner.getSnapshot()).toMatchObject({ savedClips: 1, state: 'still' });

  runner.stop();
  await run(3000);
  expect(runner.getSnapshot()).toMatchObject({ done: true, cameraFree: true });
  expect(files.size).toBe(0);
  expect(log()).toContain('Saved 1 of 1 movements, 0 failed');
});

test('holding still for minutes keeps nothing and never opens two recordings', async () => {
  const { phone, kept, files, run, log } = pretendPhone();
  begin(phone);
  await run(180_000);
  expect(kept).toEqual([]);
  expect(files.size).toBe(1);
  expect(log()).not.toContain('CRASH');
});

test('the camera must be on before anything is recorded', async () => {
  const { phone, files, run } = pretendPhone();
  const runner = new TrackerRunner(phone, DEFAULT_QUALITY);
  await run(5000);
  expect(files.size).toBe(0);
  runner.cameraChanged(true);
  await run(1000);
  expect(files.size).toBe(1);
});

test('serious heat pauses it, keeps the movement so far, and Resume goes on', async () => {
  const { phone, state, kept, run, raiseArms } = pretendPhone();
  const runner = begin(phone);
  await run(8000);
  await raiseArms();
  state.reading = { ...cool, heat: 'serious' };
  await run(3000);
  expect(runner.getSnapshot()).toMatchObject({ state: 'paused', pausedFor: 'heat', cameraWanted: false });
  expect(kept).toHaveLength(1);
  state.reading = cool;
  runner.resume();
  await run(8000);
  expect(runner.getSnapshot()).toMatchObject({ state: 'still', cameraWanted: true });
});

test('a tracker that fails does not end the session', async () => {
  const { phone, run, log } = pretendPhone();
  phone.look = async () => { throw new Error('no picture'); };
  const runner = begin(phone);
  await run(60_000);
  expect(runner.getSnapshot().state).toBe('looking');
  expect(log().match(/Looking failed/g)).toHaveLength(1);
});

test('a recording that never closes ends the session and is reported', async () => {
  const { phone, state, run } = pretendPhone();
  state.closes = false;
  const runner = begin(phone);
  await run(3000);
  runner.stop();
  await run(15_000);
  expect(runner.getSnapshot()).toMatchObject({ done: true, cameraFree: false });
});

test('a full phone ends it, and a failed clip is counted', async () => {
  const { phone, state, whole, run, raiseArms, log } = pretendPhone();
  phone.keep = async () => { throw new Error('cannot copy'); };
  const runner = begin(phone);
  await run(8000);
  await raiseArms();
  state.freeBytes = 1e9;
  await run(6000);
  expect(runner.getSnapshot().done).toBe(true);
  expect(log()).toContain('Not enough space');
  expect(log()).toContain('Saved 0 of 1 movements, 1 failed');
  expect(whole).toHaveLength(1);
});

test.each([100, 1500, 3500])('a pause %i ms after settling does not mix up the poses before and after', async (ms) => {
  const { phone, state, kept, run, raiseArms, log } = pretendPhone();
  const runner = begin(phone);
  await run(8000);
  await raiseArms();
  await run(ms);
  runner.pause('user');
  await run(60_000);
  state.arms = 0;
  runner.resume();
  await run(10_000);
  expect(kept).toHaveLength(1);
  for (const { from, to } of kept) expect(to).toBeGreaterThan(from);
  expect(log()).not.toContain('FAILED');
});

test('a recording that does not start is tried again, and three in a row end the session', async () => {
  const { phone, state, files, run, log } = pretendPhone();
  state.starts = false;
  const runner = begin(phone);
  await run(11_000);
  state.starts = true;
  await run(6000);
  expect(runner.getSnapshot()).toMatchObject({ state: 'still', done: false });
  state.starts = false;
  await run(90_000);
  expect(runner.getSnapshot()).toMatchObject({ done: true, cameraFree: true });
  expect(files.size).toBe(0);
  expect(log()).not.toContain('CRASH');
});

test('an unexpected error while watching still closes the recording', async () => {
  const { phone, state, run, log } = pretendPhone();
  const runner = begin(phone);
  await run(5000);
  phone.read = () => { throw new Error('no sensors'); };
  await run(5000);
  phone.read = () => state.reading;
  await run(5000);
  expect(log()).toContain('Watching failed: no sensors');
  expect(log()).not.toContain('CRASH');
  runner.stop();
  await run(3000);
  expect(runner.getSnapshot()).toMatchObject({ done: true, cameraFree: true });
});
