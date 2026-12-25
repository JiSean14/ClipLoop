import type { Body, ClipInfo, PhoneReading, Turn } from '@/modules/video-tools';
import { hasBody, MovementWatcher, RULES, type Movement } from '@/recording/movement';
import type { Quality } from '@/recording/quality';
import type { PauseReason } from '@/recording/session';
import {
  clock,
  describeClip,
  describePhone,
  PATIENCE_MS,
  SAMPLE_EVERY_MS,
  SPARE_BYTES,
  type Recording,
} from './runner';

/** What each clip keeps around the movement. */
const BEFORE_MS = 1000;
const AFTER_MS = 1500;
const LOOK_EVERY_MS = 200;
/** A recording without movement is thrown away at this age, while the person holds still. */
const RENEW_MS = 30_000;
/** Longer than a recording can get: renewed while still, or ended by the longest movement. */
const LONGEST_RECORDING_MS = RENEW_MS + 2 * RULES.longestMs + 20_000;

export type TrackerPhone = {
  now(): number;
  read(): PhoneReading;
  freeBytes(): number;
  /** `turn` is how far the picture on the screen must turn to stand upright. */
  look(turn: Turn): Promise<Body | null>;
  record(part: number, maxSeconds: number): Promise<Recording>;
  /** Copies a piece of a recording to its own clip. */
  keep(part: number, clip: number, fromMs: number, toMs: number): Promise<ClipInfo & { bytes: number }>;
  discard(part: number): void;
  log(line: string): void;
};

export type TrackerSnapshot = {
  state: 'starting' | 'looking' | 'still' | 'moving' | 'paused' | 'finished';
  pausedFor: PauseReason | null;
  body: Body | null;
  savedClips: number;
  /** Off while paused, once the recording is closed. */
  cameraWanted: boolean;
  done: boolean;
  /** False if a recording never closed. Recording again could then crash the app. */
  cameraFree: boolean;
};

export const trackerBytesNeeded = (quality: Quality) =>
  SPARE_BYTES + (2 * LONGEST_RECORDING_MS * quality.bytesPerSecond) / 1000;

/**
 * Keeps the camera recording and watches the person. When a movement ends, only the piece around it
 * is kept. The rest is thrown away, so nothing long is left on the phone.
 */
export class TrackerRunner {
  private snapshot: TrackerSnapshot = {
    state: 'starting', pausedFor: null, body: null, savedClips: 0,
    cameraWanted: true, done: false, cameraFree: true,
  };
  private listeners = new Set<() => void>();
  private watcher = new MovementWatcher();
  private ending = false;
  private paused: PauseReason | null = null;
  private cameraOn = false;
  private turn: Turn = 0;
  private saving: Promise<void> = Promise.resolve();
  private readonly startedAt: number;
  private lastSampleAt = -Infinity;
  private lastHeat = '';
  private lastCall = '';
  private lastLookError = '';
  private movements = 0;
  private failures = 0;
  private looks = { all: 0, found: 0, failed: 0, ms: 0 };
  /** Speeds while holding still, to set the rules from. */
  private stillSpeeds: number[] = [];
  private recordedMs = 0;

  constructor(
    private readonly phone: TrackerPhone,
    private readonly quality: Quality,
  ) {
    this.startedAt = phone.now();
    this.log(`Start: movement tracker, ${quality.label}`);
    this.log(`Rules: ${JSON.stringify(RULES)}`);
    void this.run();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;
  note = (text: string) => this.log(text);
  heldChanged = (turn: Turn) => {
    this.turn = turn;
    this.log(`Phone held: picture turned ${turn}`);
  };
  /** The screen reports this, because a recording can only begin once the camera runs. */
  cameraChanged = (on: boolean) => {
    this.cameraOn = on;
    this.log(on ? 'Camera on' : 'Camera off');
  };

  pause = (reason: PauseReason) => {
    if (this.paused || this.ending) return;
    this.paused = reason;
    this.log(`Paused: ${reason}`);
    this.show({ state: 'paused', pausedFor: reason, body: null });
  };
  resume = () => {
    if (!this.paused || this.ending) return;
    this.paused = null;
    this.log('Resumed');
    this.show({ state: 'starting', pausedFor: null, cameraWanted: true });
  };
  stop = () => {
    if (this.ending) return;
    this.ending = true;
    this.log('Stopped');
    this.show({ state: 'finished', body: null });
  };

  private async run() {
    try {
      for (let part = 1; !this.ending; part += 1) {
        if (this.paused) this.show({ cameraWanted: false });
        while ((this.paused || !this.cameraOn) && !this.ending) await sleep(LOOK_EVERY_MS);
        if (this.ending) break;
        if (this.phone.freeBytes() < trackerBytesNeeded(this.quality)) {
          this.log('Not enough space to go on');
          break;
        }
        await this.recordPart(part);
      }
    } catch (error) {
      this.log(`Ended by an error: ${messageOf(error)}`);
    }
    this.ending = true;
    await this.saving;
    this.writeSummary();
    this.show({ state: 'finished', body: null, done: true });
  }

  /** One recording. It ends when there is a movement to keep, or when it holds nothing worth keeping. */
  private async recordPart(part: number) {
    const recording = await this.phone.record(part, LONGEST_RECORDING_MS / 1000);
    let closed = false;
    const finished = recording.finished.then(
      () => { closed = true; },
      (error) => {
        closed = true;
        this.log(`Recording ${part} failed: ${messageOf(error)}`);
      },
    );
    const started = recording.started.then(() => true, () => false);
    const began = await Promise.race([started, finished.then(() => false), sleep(PATIENCE_MS).then(() => false)]);
    const startedAt = this.phone.now();

    const movement = began ? await this.watch(startedAt, () => closed) : null;

    // It rejects if the recording ended by itself a moment earlier, which is fine.
    if (!closed) recording.stop().catch((error) => this.log(`Stop: ${messageOf(error)}`));
    await Promise.race([finished, sleep(PATIENCE_MS)]);
    if (!closed) {
      this.show({ cameraFree: false });
      throw new Error('the camera did not let go of a recording');
    }
    if (!began) {
      this.phone.discard(part);
      throw new Error('the camera did not start recording');
    }
    this.recordedMs += this.phone.now() - startedAt;
    if (movement) this.save(part, movement, startedAt);
    else this.phone.discard(part);
  }

  private async watch(startedAt: number, isClosed: () => boolean): Promise<Movement | null> {
    for (;;) {
      this.watchPhone();
      if (this.paused || this.ending || isClosed()) return this.watcher.cut(this.phone.now());

      const at = this.phone.now();
      const movement = this.watcher.add({ at, joints: await this.look(at) });
      if (movement) {
        await sleep(movement.to + AFTER_MS - this.phone.now());
        return movement;
      }
      const { watching, speed } = this.watcher;
      if (watching.kind === 'still' && speed !== null) this.stillSpeeds.push(speed);
      if (watching.kind !== 'moving' && at - startedAt >= RENEW_MS) return null;
      await sleep(at + LOOK_EVERY_MS - this.phone.now());
    }
  }

  private async look(at: number): Promise<Body['joints'] | null> {
    let body: Body | null = null;
    this.looks.all += 1;
    try {
      const late = sleep(PATIENCE_MS).then(() => {
        throw new Error('no answer');
      });
      body = await Promise.race([this.phone.look(this.turn), late]);
    } catch (error) {
      this.looks.failed += 1;
      const text = messageOf(error);
      if (text !== this.lastLookError) this.log(`Looking failed: ${(this.lastLookError = text)}`);
    }
    this.looks.ms += this.phone.now() - at;
    const found = body !== null && hasBody(body.joints);
    if (found) this.looks.found += 1;
    if (!this.paused && !this.ending) {
      this.show({ state: this.watcher.watching.kind, body: found ? body : null });
    }
    return body?.joints ?? null;
  }

  /** Goes on beside the next recording, one clip at a time. */
  private save(part: number, movement: Movement, startedAt: number) {
    const clip = (this.movements += 1);
    const from = movement.from - BEFORE_MS - startedAt;
    const to = movement.to + AFTER_MS - startedAt;
    this.log(
      `Movement ${clip}: ${movement.end}, ${((movement.to - movement.from) / 1000).toFixed(1)} s, ` +
        `change ${movement.change.toFixed(2)}, top speed ${movement.topSpeed.toFixed(2)}` +
        (from < 0 ? `, ${(-from / 1000).toFixed(1)} s of its start missing` : ''),
    );
    this.saving = this.saving.then(async () => {
      try {
        const info = await this.phone.keep(part, clip, Math.max(0, from), to);
        this.show({ savedClips: this.snapshot.savedClips + 1 });
        this.log(`Clip ${clip}: ${info.seconds.toFixed(1)} s, ${describeClip(info)}`);
        this.phone.discard(part);
      } catch (error) {
        this.failures += 1;
        this.log(`Clip ${clip} FAILED: ${messageOf(error)}`);
      }
    });
  }

  private watchPhone() {
    const now = this.phone.now();
    const reading = this.phone.read();
    if (now - this.lastSampleAt >= SAMPLE_EVERY_MS) {
      this.lastSampleAt = now;
      this.log(describePhone(reading, this.phone.freeBytes()));
      this.log(this.tracking());
    }
    if (reading.heat !== this.lastHeat) this.log(`Heat: ${(this.lastHeat = reading.heat)}`);
    if (reading.call !== this.lastCall) this.log(`Call: ${(this.lastCall = reading.call)}`);
    if (reading.call === 'active') this.pause('call');
    else if (reading.heat === 'serious' || reading.heat === 'critical') this.pause('heat');
  }

  private tracking() {
    const { all, found, failed, ms } = this.looks;
    const share = all === 0 ? 0 : (100 * found) / all;
    const each = all === 0 ? 0 : ms / all;
    return `Tracking: body seen in ${share.toFixed(0)}% of ${all} looks, ${failed} failed, ${each.toFixed(0)} ms each`;
  }

  private writeSummary() {
    const speeds = this.stillSpeeds.sort((a, b) => a - b);
    const at = (part: number) => speeds[Math.floor(part * (speeds.length - 1))]?.toFixed(3) ?? '?';
    const total = this.phone.now() - this.startedAt;
    this.log('--- Summary ---');
    this.log(`Saved ${this.snapshot.savedClips} of ${this.movements} movements, ${this.failures} failed`);
    this.log(this.tracking());
    this.log(`Speed while still: middle ${at(0.5)}, high ${at(0.95)}`);
    this.log(`Recording for ${clock(this.recordedMs)} of ${clock(total)}`);
    this.log(describePhone(this.phone.read(), this.phone.freeBytes()));
  }

  private log(text: string) {
    try {
      this.phone.log(`${clock(this.phone.now() - this.startedAt)}  ${text}`);
    } catch {
      // A report line that cannot be written must not stop the recording.
    }
  }

  private show(change: Partial<TrackerSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    this.listeners.forEach((listener) => listener());
  }
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, ms)));
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
