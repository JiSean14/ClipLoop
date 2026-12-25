import { QUALITIES } from '@/recording/quality';
import {
  CLIP_SECONDS,
  DEFAULT_SETUP,
  GAP_SECONDS,
  gapFits,
  SESSION_MINUTES,
  type Setup,
} from '@/recording/setup';
import type { Database } from './database';

type SetupRow = {
  clip_seconds: number;
  gap_seconds: number;
  session_minutes: number | null;
  quality: string;
  sound: number;
  grid: number;
};

/** The last choices. The defaults on a first opening, or if a later version dropped a choice. */
export async function loadSetup(db: Database): Promise<Setup> {
  const row = await db.getFirstAsync<SetupRow>(
    'SELECT clip_seconds, gap_seconds, session_minutes, quality, sound, grid FROM setup WHERE id = 1',
  );
  const clipSeconds = CLIP_SECONDS.find((choice) => choice === row?.clip_seconds);
  const gapSeconds = GAP_SECONDS.find((choice) => choice === row?.gap_seconds);
  const sessionMinutes = SESSION_MINUTES.find((choice) => choice === row?.session_minutes);
  const quality = QUALITIES.find(({ id }) => id === row?.quality)?.id;
  // Null is a real choice here, so only `undefined` means it was not found.
  if (!row || !clipSeconds || !gapSeconds || sessionMinutes === undefined || !quality) {
    return DEFAULT_SETUP;
  }
  const setup = {
    clipSeconds,
    gapSeconds,
    sessionMinutes,
    quality,
    sound: row.sound === 1,
    grid: row.grid === 1,
  };
  return gapFits(setup) ? setup : DEFAULT_SETUP;
}

export async function saveSetup(db: Database, setup: Setup): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO setup (id, clip_seconds, gap_seconds, session_minutes, quality, sound, grid)
     VALUES (1, ?, ?, ?, ?, ?, ?)`,
    [
      setup.clipSeconds,
      setup.gapSeconds,
      setup.sessionMinutes,
      setup.quality,
      Number(setup.sound),
      Number(setup.grid),
    ],
  );
}
