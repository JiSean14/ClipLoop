import { randomUUID } from 'expo-crypto';
import type { CameraVideoOutput } from 'react-native-vision-camera';

import type { Database } from '@/data/database';
import { endRun, startRun, type Payer } from '@/data/library';
import type { Quality } from '@/recording/quality';
import { SessionRunner } from '@/recording/runner';
import { expected, planOf, type Setup } from '@/recording/setup';
import { appPhone } from './app-phone';

/**
 * Starting again while a recording is still open would crash the app. Kept outside the screen, so
 * leaving and coming back does not forget it.
 */
export const camera = { stuck: false };

export type Run = {
  runner: SessionRunner;
  runId: string;
  sessionId: string;
  /** Must not change while recording: the camera would switch away from what the runner uses. */
  quality: Quality;
  sound: boolean;
};

/** `into` is the session to add to. Without it a new one is made. */
export async function beginRun(
  db: Database,
  output: CameraVideoOutput,
  setup: Setup,
  quality: Quality,
  sound: boolean,
  into: string | null,
  payer: Payer,
): Promise<Run> {
  const runId = randomUUID();
  const sessionId = into ?? randomUUID();
  const clipsExpected = setup.sessionMinutes === null ? null : expected(setup, 0).clips;
  await startRun(db, { runId, sessionId, clipsExpected, now: Date.now(), payer });
  return { runId, sessionId, quality, sound, runner: new SessionRunner(appPhone(output, db, runId), planOf(setup), quality) };
}

/** If this fails, the next opening ends the run, as after a crash. */
export const finishRun = (db: Database, { runId }: Run, reason: string) =>
  endRun(db, runId, reason, Date.now()).catch(() => {});
