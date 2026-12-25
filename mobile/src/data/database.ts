import type { SQLiteDatabase } from 'expo-sqlite';

export const DATABASE_NAME = 'clipterval.db';

/** The parts of the database the app uses, so tests can run the same code on a real one. */
export type Database = Pick<
  SQLiteDatabase,
  'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync' | 'withTransactionAsync'
>;

/**
 * One entry for each version. Only add to the end: phones that already ran an entry never run it
 * again. Times are milliseconds since 1970. Tables for minutes come with that
 * piece.
 */
export const MIGRATIONS: readonly string[] = [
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
  `
  ALTER TABLE setup ADD COLUMN quality TEXT NOT NULL DEFAULT '4k30';
  ALTER TABLE setup ADD COLUMN sound INTEGER NOT NULL DEFAULT 1 CHECK (sound IN (0, 1));
  ALTER TABLE setup ADD COLUMN grid INTEGER NOT NULL DEFAULT 1 CHECK (grid IN (0, 1));

  -- Set once the person has seen that a crash ended the session early.
  ALTER TABLE runs ADD COLUMN end_seen INTEGER NOT NULL DEFAULT 0 CHECK (end_seen IN (0, 1));
  `,
  `
  -- What Suggested edit found in a clip, so a second try is quick.
  CREATE TABLE clip_measurements (
    clip_id TEXT PRIMARY KEY NOT NULL REFERENCES clips (id) ON DELETE CASCADE,
    samples TEXT NOT NULL
  ) STRICT;
  `,
  `
  -- Clips the camera failed to record, so the person can be told.
  ALTER TABLE runs ADD COLUMN clips_missed INTEGER NOT NULL DEFAULT 0;

  -- A named session stays, also without clips.
  UPDATE sessions SET made_by_user = 1 WHERE name IS NOT NULL;
  `,
];

/** Runs before any screen shows. A failure changes nothing and never deletes data. */
export async function openForUse(db: Database): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL');
  await update(db, MIGRATIONS);
}

/** Only the app's own list is used, except in tests. */
export async function update(db: Database, migrations: readonly string[]): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  if (!row) throw new Error('Could not read the version of the database');
  if (row.user_version > migrations.length) {
    throw new Error('The database was made by a newer version of the app');
  }

  // Changing a table can mean making it again. With links on, dropping the old sessions table
  // would delete every clip. This cannot be switched inside a transaction.
  await db.execAsync('PRAGMA foreign_keys = OFF');
  try {
    if (row.user_version < migrations.length) {
      await db.withTransactionAsync(async () => {
        for (const migration of migrations.slice(row.user_version)) await db.execAsync(migration);
        const broken = await db.getAllAsync('PRAGMA foreign_key_check');
        if (broken.length > 0) throw new Error(`The update broke ${broken.length} links between tables`);
        await db.execAsync(`PRAGMA user_version = ${migrations.length}`);
      });
    }
  } finally {
    await db.execAsync('PRAGMA foreign_keys = ON');
  }
}
