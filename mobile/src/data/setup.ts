import {
  CLIP_SECONDS,
  DEFAULT_SETUP,
  GAP_SECONDS,
  gapFits,
  SESSION_MINUTES,
  type Setup,
} from '@/recording/setup';
import type { Database } from './database';

type SetupRow = { clip_seconds: number; gap_seconds: number; session_minutes: number | null };

/** The last choices. The defaults on a first opening, or if a later version dropped a choice. */
export async function loadSetup(db: Database): Promise<Setup> {
  const row = await db.getFirstAsync<SetupRow>(
    'SELECT clip_seconds, gap_seconds, session_minutes FROM setup WHERE id = 1',
  );
  const clipSeconds = CLIP_SECONDS.find((choice) => choice === row?.clip_seconds);
  const gapSeconds = GAP_SECONDS.find((choice) => choice === row?.gap_seconds);
  const sessionMinutes = SESSION_MINUTES.find((choice) => choice === row?.session_minutes);
  // Null is a real choice here, so only `undefined` means it was not found.
  if (!clipSeconds || !gapSeconds || sessionMinutes === undefined) return DEFAULT_SETUP;
  const setup = { clipSeconds, gapSeconds, sessionMinutes };
  return gapFits(setup) ? setup : DEFAULT_SETUP;
}

export async function saveSetup(db: Database, setup: Setup): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO setup (id, clip_seconds, gap_seconds, session_minutes) VALUES (1, ?, ?, ?)`,
    [setup.clipSeconds, setup.gapSeconds, setup.sessionMinutes],
  );
}
