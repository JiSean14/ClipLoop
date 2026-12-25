import type { ClipInfo, PhoneReading } from '@/modules/video-tools';
import type { Quality } from '@/recording/quality';
import {
  screenState,
  startSession,
  step,
  type EndReason,
  type PauseReason,
  type Plan,
  type Session,
  type SessionEvent,
} from '@/recording/session';

export const SPARE_BYTES = 500_000_000;
const TICK_MS = 250;
/** The camera needs up to this long to start. Later than this, a clip without a picture is missed. */
const USUAL_START_MS = 2_000;
export const SAMPLE_EVERY_MS = 60_000;
/** How long a clip may take to start, or to end after its time, before we give up on it. */
export const PATIENCE_MS = 10_000;

export type Recording = {
  /** Rejects if the camera never delivered a picture. */
  started: Promise<void>;
  /** Settles when the file is closed. Rejects if the camera failed. */
  finished: Promise<{ reason: string }>;
  stop(): Promise<void>;
};

/** Everything the runner needs from the phone, so a test can stand in for it. */
export type Phone = {
  now(): number;
  read(): PhoneReading;
  freeBytes(): number;
  /** Only one recording may be open at a time: the camera crashes the app on a second. */
  record(clip: number, maxSeconds: number): Promise<Recording>;
  /** Called once the file is closed. Rejects if the clip does not play. */
  saveClip(clip: number, cutShort: boolean): Promise<ClipInfo & { bytes: number }>;
  /** How many clips are missing so far, kept in case the app closes. */
  countMissed?(clips: number): void;
  log(line: string): void;
};

export type Snapshot = {
  session: Session;
  now: number;
  dimmed: boolean;
  cameraOn: boolean;
  savedClips: number;
  /** True once every clip is closed and the summary is written. */
  done: boolean;
  /** The numbers of clips that should be there and are not. */
  missed: readonly number[];
  /** False if a clip never closed. Recording again could then crash the app. */
  cameraFree: boolean;
};

export function bytesNeeded(plan: Plan, setups: readonly Quality[]): number {
  // A session without an end must fit for an hour.
  const sessionMs = Number.isFinite(plan.sessionMs) ? plan.sessionMs : 3_600_000;
  const clipSeconds = (Math.floor(sessionMs / plan.gapMs) * plan.clipMs) / 1000;
  return setups.reduce((sum, { bytesPerSecond }) => sum + clipSeconds * bytesPerSecond, SPARE_BYTES);
}

export const describeClip = (info: ClipInfo & { bytes: number }) =>
  `${info.width}x${info.height} turned ${info.rotation}, ${info.videoType}, ` +
  `${info.hasSound ? 'sound' : 'NO SOUND'}, ${(info.bytes / 1e6).toFixed(0)} MB, ` +
  `${((info.bytes * 8) / info.seconds / 1e6).toFixed(0)} megabits/s, ` +
  `${info.framesPerSecond.toFixed(1)} frames/s, ` +
  `${info.steadyFramesPerSecond?.toFixed(1) ?? 'too short to measure'} after the first second, ` +
  `${info.lostPictures} pictures lost, longest gap ${info.longestGapMs.toFixed(0)} ms, ${info.unevenPictures} uneven`;

export const describePhone = (reading: PhoneReading, freeBytes: number) =>
  `Phone: battery ${reading.batteryPercent ?? '?'}%${reading.charging ? ' charging' : ''}, ` +
  `${reading.batteryCelsius ?? '?'} C, heat ${reading.heat}, ${(freeBytes / 1e9).toFixed(1)} GB free`;

/** Minutes and seconds, as in 04:32. */
export function clock(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

type Active = {
  clip: number;
  askedAt: number;
  startedAt?: number;
  recording?: Recording;
  stopping: boolean;
  /** Stopped before the camera had a fair chance to show a picture. */
  calledOff: boolean;
  stuck: boolean;
};

export class SessionRunner {
  private snapshot: Snapshot;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval>;
  private touchedAt = 0;
  private active: Active | null = null;
  private openClips = new Set<Promise<void>>();
  private lastSampleAt = -Infinity;
  private lastHeat = '';
  private lastCall = '';
  private lengths: number[] = [];
  private delays: number[] = [];
  private bytes = 0;
  private failures = 0;
  private stuck = 0;
  private hottest: number | null = null;
  private readonly startedAt: number;
  private readonly startBattery: number | null;

  constructor(
    private readonly phone: Phone,
    private readonly plan: Plan,
    private readonly quality: Quality,
  ) {
    const now = phone.now();
    const session = startSession(plan, now);
    this.startedAt = now;
    this.startBattery = phone.read().batteryPercent;
    this.snapshot = { session, now, ...screenState(session.phase, 0, now), savedClips: 0, missed: [], done: false, cameraFree: true };
    this.log(
      `Start: ${session.totalClips} clips of ${plan.clipMs / 1000} s, one every ${plan.gapMs / 1000} s, ${quality.label}`,
    );
    this.timer = setInterval(this.tick, TICK_MS);
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  getSnapshot = () => this.snapshot;

  pause = (reason: PauseReason) => this.send({ type: 'pause', reason });
  resume = () => this.send({ type: 'resume' });
  stop = () => this.end('stopped');
  brighten = () => {
    this.touchedAt = this.phone.now();
    this.publish();
  };
  note = (text: string) => this.log(text);

  private end(reason: EndReason) {
    this.send({ type: 'end', reason });
  }

  private tick = () => {
    this.watchPhone();
    this.watchClip();
    this.send({ type: 'tick' });
  };

  private send(event: SessionEvent) {
    const before = this.snapshot.session;
    const session = step(before, event, this.phone.now());
    if (session === before) return this.publish();

    this.snapshot = { ...this.snapshot, session };
    const { phase } = session;
    if (phase.kind === 'paused') this.log(`Paused: ${phase.reason}`);
    if (event.type === 'resume') this.log('Resumed');
    if (phase.kind === 'finished') {
      const why = event.type === 'pause' ? `, ${event.reason}` : '';
      this.log(`Session ended: ${phase.reason}${why}`);
    }

    // Pause and Stop end the current clip early and keep it.
    if (before.phase.kind === 'recording' && phase.kind !== 'recording') this.stopClip();
    if (phase.kind === 'recording' && before.phase.kind !== 'recording') {
      const planned = before.phase.kind === 'waiting' ? before.phase.startsAt : phase.startedAt;
      this.beginClip(phase.clip, planned);
    }
    if (phase.kind === 'finished') void this.finish();
    this.publish();
  }

  private beginClip(clip: number, plannedAt: number) {
    const clipSeconds = this.plan.clipMs / 1000;
    if (this.phone.freeBytes() < SPARE_BYTES + clipSeconds * this.quality.bytesPerSecond) {
      this.end('full');
      return;
    }
    const active: Active = { clip, askedAt: this.phone.now(), stopping: false, calledOff: false, stuck: false };
    const previousIsOpen = this.openClips.size > 0;
    this.active = active;
    this.snapshot = { ...this.snapshot, cameraFree: !previousIsOpen };
    const work = this.recordClip(active, plannedAt, previousIsOpen).finally(() => {
      this.openClips.delete(work);
      if (this.openClips.size === 0) this.snapshot = { ...this.snapshot, cameraFree: true };
      if (this.active === active) this.active = null;
      this.send({ type: 'clipEnded', clip });
    });
    this.openClips.add(work);
  }

  private async recordClip(active: Active, plannedAt: number, previousIsOpen: boolean) {
    const name = `Clip ${active.clip}`;
    try {
      if (previousIsOpen) throw new Error('the camera has not let go of the clip before it');
      const recording = await this.phone.record(active.clip, this.plan.clipMs / 1000);
      active.recording = recording;
      // Pause or Stop was tapped while the camera was still getting ready.
      if (active.stopping) this.askToStop(recording);
      const endedFirst = recording.finished.then(() => {
        throw new Error('it ended before it started');
      });
      await Promise.race([recording.started, endedFirst]);
      active.startedAt = this.phone.now();
      const delay = active.startedAt - plannedAt;
      this.delays.push(delay);

      const { reason } = await recording.finished;
      const info = await this.phone.saveClip(active.clip, active.stopping);
      if (active.stuck) this.stuck -= 1; // Late, but it was saved after all.
      this.lengths.push(info.seconds);
      this.bytes += info.bytes;
      this.snapshot = { ...this.snapshot, savedClips: this.snapshot.savedClips + 1 };
      const { missed } = this.snapshot;
      if (missed.includes(active.clip)) this.setMissed(missed.filter((clip) => clip !== active.clip));
      this.log(
        `${name}: ${info.seconds.toFixed(1)} s, ${reason}, started ${(delay / 1000).toFixed(1)} s late, ` +
          describeClip(info),
      );
    } catch (error) {
      if (!active.stuck) this.failures += 1;
      this.miss(active);
      this.log(`${name} FAILED: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  private miss({ clip, calledOff }: Active) {
    const { missed } = this.snapshot;
    if (!calledOff && !missed.includes(clip)) this.setMissed([...missed, clip]);
  }

  private setMissed(missed: readonly number[]) {
    this.snapshot = { ...this.snapshot, missed };
    this.phone.countMissed?.(missed.length);
  }

  private stopClip() {
    if (!this.active || this.active.stopping) return;
    this.active.stopping = true;
    this.active.calledOff =
      this.active.startedAt === undefined && this.phone.now() - this.active.askedAt < USUAL_START_MS;
    if (this.active.recording) this.askToStop(this.active.recording);
  }

  private askToStop(recording: Recording) {
    // It rejects if the clip ended by itself a moment earlier, which is fine.
    recording.stop().catch((error) => this.log(`Stop: ${String(error)}`));
  }

  /** A camera that never answers must not end the whole session. */
  private watchClip() {
    const { active } = this;
    if (!active) return;
    const deadline =
      active.startedAt === undefined
        ? active.askedAt + PATIENCE_MS
        : active.startedAt + this.plan.clipMs + PATIENCE_MS;
    if (this.phone.now() < deadline) return;
    this.log(`Clip ${active.clip} is stuck, moving on`);
    active.stuck = true;
    this.stuck += 1;
    this.miss(active);
    this.stopClip();
    this.active = null;
    this.send({ type: 'clipEnded', clip: active.clip });
  }

  private watchPhone() {
    const now = this.phone.now();
    const reading = this.phone.read();
    if (reading.batteryCelsius !== null) {
      this.hottest = Math.max(this.hottest ?? reading.batteryCelsius, reading.batteryCelsius);
    }
    if (now - this.lastSampleAt >= SAMPLE_EVERY_MS) {
      this.lastSampleAt = now;
      this.log(describePhone(reading, this.phone.freeBytes()));
    }
    if (reading.heat !== this.lastHeat) this.log(`Heat: ${(this.lastHeat = reading.heat)}`);
    if (reading.call !== this.lastCall) this.log(`Call: ${(this.lastCall = reading.call)}`);

    const { kind } = this.snapshot.session.phase;
    if (kind !== 'waiting' && kind !== 'recording') return;
    if (reading.call === 'active') this.pause('call');
    else if (reading.heat === 'serious' || reading.heat === 'critical') this.pause('heat');
  }

  private async finish() {
    clearInterval(this.timer);
    const giveUp = new Promise<void>((resolve) => setTimeout(resolve, PATIENCE_MS));
    await Promise.race([Promise.allSettled(this.openClips), giveUp]);
    if (this.active) this.miss(this.active); // It never closed.
    try {
      this.writeSummary();
    } finally {
      this.snapshot = { ...this.snapshot, done: true, cameraFree: this.openClips.size === 0 };
      this.publish();
    }
  }

  private writeSummary() {
    const battery = this.phone.read().batteryPercent;
    const range = (values: number[], digits: number) =>
      values.length === 0
        ? 'none'
        : `${Math.min(...values).toFixed(digits)} to ${Math.max(...values).toFixed(digits)} s`;
    this.log('--- Summary ---');
    this.log(`Saved ${this.lengths.length} of ${this.snapshot.session.totalClips} clips, ${this.failures} failed, ${this.stuck} stuck`);
    this.log(`Lengths: ${range(this.lengths, 1)}`);
    this.log(`Late starts: ${range(this.delays.map((ms) => ms / 1000), 1)}`);
    this.log(`Size: ${(this.bytes / 1e6).toFixed(0)} MB`);
    this.log(`Battery: ${this.startBattery ?? '?'}% to ${battery ?? '?'}%, hottest ${this.hottest ?? '?'} C`);
  }

  private log(text: string) {
    try {
      this.phone.log(`${clock(this.phone.now() - this.startedAt)}  ${text}`);
    } catch {
      // A report line that cannot be written must not stop the recording.
    }
  }

  private publish() {
    const now = this.phone.now();
    const { phase } = this.snapshot.session;
    this.snapshot = { ...this.snapshot, now, ...screenState(phase, this.touchedAt, now) };
    this.listeners.forEach((listener) => listener());
  }
}
