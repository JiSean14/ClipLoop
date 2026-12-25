/**
 * What a recording session does next, worked out from the clock alone.
 * No camera, timers or React here, so every rule can be tested.
 * All times are milliseconds on one steady clock.
 */

export type Plan = {
  clipMs: number;
  /** From the start of one clip to the start of the next. */
  gapMs: number;
  sessionMs: number;
};

export type PauseReason = 'user' | 'call' | 'left' | 'heat';
/** `cutShort` is a pause during the last clip: nothing is left to resume. */
export type EndReason = 'complete' | 'cutShort' | 'stopped' | 'full';

export type Phase =
  | { kind: 'waiting'; clip: number; since: number; startsAt: number }
  | { kind: 'recording'; clip: number; startedAt: number; nextStartsAt: number }
  | { kind: 'paused'; clip: number; reason: PauseReason; untilNextMs: number }
  | { kind: 'finished'; reason: EndReason };

export type Session = { plan: Plan; totalClips: number; phase: Phase };

export type SessionEvent =
  | { type: 'tick' }
  | { type: 'clipEnded'; clip: number }
  | { type: 'pause'; reason: PauseReason }
  | { type: 'resume' }
  | { type: 'end'; reason: EndReason };

export const GET_READY_MS = 10_000;
/** The camera needs this long to start again before a clip. */
export const CAMERA_WARM_UP_MS = 3_000;
const DIM_AFTER_MS = 10_000;
/** Turning the camera off for less than this is not worth it. */
const SHORTEST_CAMERA_REST_MS = 5_000;

export function startSession(plan: Plan, now: number): Session {
  return {
    plan,
    totalClips: Math.floor(plan.sessionMs / plan.gapMs),
    phase: { kind: 'waiting', clip: 1, since: now, startsAt: now + GET_READY_MS },
  };
}

export function step(session: Session, event: SessionEvent, now: number): Session {
  const phase = nextPhase(session, event, now);
  return phase === session.phase ? session : { ...session, phase };
}

function nextPhase({ plan, totalClips, phase }: Session, event: SessionEvent, now: number): Phase {
  if (phase.kind === 'finished') return phase;

  switch (event.type) {
    case 'tick':
      if (phase.kind !== 'waiting' || now < phase.startsAt) return phase;
      return {
        kind: 'recording',
        clip: phase.clip,
        startedAt: now,
        // Counted from the planned start, so small delays do not add up.
        nextStartsAt: Math.max(phase.startsAt + plan.gapMs, now + plan.clipMs + CAMERA_WARM_UP_MS),
      };

    case 'clipEnded':
      if (phase.kind !== 'recording' || phase.clip !== event.clip) return phase;
      if (phase.clip >= totalClips) return { kind: 'finished', reason: 'complete' };
      return { kind: 'waiting', clip: phase.clip + 1, since: now, startsAt: phase.nextStartsAt };

    case 'pause':
      if (phase.kind === 'waiting') {
        return {
          kind: 'paused',
          clip: phase.clip,
          reason: event.reason,
          untilNextMs: phase.startsAt - now,
        };
      }
      if (phase.kind === 'recording') {
        if (phase.clip >= totalClips) return { kind: 'finished', reason: 'cutShort' };
        return {
          kind: 'paused',
          clip: phase.clip + 1,
          reason: event.reason,
          untilNextMs: phase.nextStartsAt - now,
        };
      }
      return phase;

    case 'resume':
      if (phase.kind !== 'paused') return phase;
      return {
        kind: 'waiting',
        clip: phase.clip,
        since: now,
        startsAt: now + Math.max(phase.untilNextMs, CAMERA_WARM_UP_MS),
      };

    case 'end':
      return { kind: 'finished', reason: event.reason };
  }
}

/** Whether the screen is black and whether the camera runs. A tap to brighten sets `touchedAt`. */
export function screenState(phase: Phase, touchedAt: number, now: number) {
  if (phase.kind === 'recording') return { dimmed: false, cameraOn: true };
  if (phase.kind !== 'waiting') return { dimmed: false, cameraOn: false };

  const dimsAt = Math.max(phase.since, touchedAt) + DIM_AFTER_MS;
  const warmUpAt = phase.startsAt - CAMERA_WARM_UP_MS;
  const dimmed = now >= dimsAt && now < phase.startsAt;
  const cameraRests = dimmed && warmUpAt - dimsAt >= SHORTEST_CAMERA_REST_MS && now < warmUpAt;
  return { dimmed, cameraOn: !cameraRests };
}
