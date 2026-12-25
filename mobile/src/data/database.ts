import type { SQLiteDatabase } from 'expo-sqlite';

export const DATABASE_NAME = 'clipterval.db';

/** The parts of the database the app uses, so tests can run the same code on a real one. */
export type Database = Pick<
  SQLiteDatabase,
  'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync' | 'withTransactionAsync'
>;

/**
 * One entry for each version. Only add to the end: phones that already ran an entry never run it
 * again. Times are milliseconds since 1970. Tables for minutes and suggested edits come with those
 * pieces.
 */
const MIGRATIONS = [
  `
  CREATE TABLE sessions (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT,
    cover_clip_id TEXT REFERENCES clips (id) ON DELETE SET NULL,
    made_by_user INTEGER NOT NULL DEFAULT 0 CHECK (made_by_user IN (0, 1)),
    created_at INTEGER NOT NULL
  ) STRICT;

  -- A run outlives its session, so its minutes are still counted.
  CREATE TABLE runs (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT REFERENCES sessions (id) ON DELETE SET NULL,
    owner TEXT NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('recording', 'ended')),
    clips_expected INTEGER,
    clips_saved INTEGER NOT NULL DEFAULT 0,
    seconds_recorded INTEGER NOT NULL DEFAULT 0,
    end_reason TEXT,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    sent_at INTEGER
  ) STRICT;

  -- Only the file's name: the folder's full path changes on iPhone.
  CREATE TABLE clips (
    id TEXT PRIMARY KEY NOT NULL,
    session_id TEXT NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
    run_id TEXT REFERENCES runs (id) ON DELETE SET NULL,
    file_name TEXT NOT NULL UNIQUE,
    started_at INTEGER NOT NULL,
    length_ms INTEGER NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    quarter_turns INTEGER NOT NULL DEFAULT 0 CHECK (quarter_turns BETWEEN 0 AND 3),
    size_bytes INTEGER NOT NULL,
    cut_short INTEGER NOT NULL DEFAULT 0 CHECK (cut_short IN (0, 1)),
    saved_at INTEGER
  ) STRICT;

  CREATE INDEX clips_by_session ON clips (session_id, started_at);
  CREATE INDEX clips_by_run ON clips (run_id);
  CREATE INDEX runs_by_session ON runs (session_id);

  -- The last choices on Record setup, in one row.
  CREATE TABLE setup (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    clip_seconds INTEGER NOT NULL,
    gap_seconds INTEGER NOT NULL,
    session_minutes INTEGER
  ) STRICT;
  `,
];

/** Runs before any screen shows. A failure changes nothing and never deletes data. */
export async function openForUse(db: Database): Promise<void> {
  // Links between tables are only enforced when this is on, and it cannot change in a transaction.
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (!row) throw new Error('Could not read the version of the database');
  if (row.user_version > MIGRATIONS.length) {
    throw new Error('The database was made by a newer version of the app');
  }
  if (row.user_version === MIGRATIONS.length) return;

  await db.withTransactionAsync(async () => {
    for (const migration of MIGRATIONS.slice(row.user_version)) await db.execAsync(migration);
    await db.execAsync(`PRAGMA user_version = ${MIGRATIONS.length}`);
  });
}
