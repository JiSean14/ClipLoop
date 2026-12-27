import { DEFAULT_SETUP, type Setup } from '@/recording/setup';
import { testDatabase } from '../../test-support/database';
import { MIGRATIONS, openForUse, update, type Database } from './database';
import { loadSetup, rememberSetup } from './setup';

const count = async (db: Database, table: string) =>
  (await db.getFirstAsync<{ n: number }>(`SELECT count(*) AS n FROM ${table}`))?.n;

async function withOneClip() {
  const db = testDatabase();
  await openForUse(db);
  await db.execAsync(`
    INSERT INTO sessions (id, created_at) VALUES ('s1', 1);
    INSERT INTO runs (id, session_id, owner, state, seconds_recorded, started_at)
      VALUES ('r1', 's1', 'guest', 'ended', 15, 1);
    INSERT INTO clips (id, session_id, run_id, file_name, started_at, length_ms, width, height, size_bytes)
      VALUES ('c1', 's1', 'r1', 'c1.mp4', 1, 15000, 3840, 2160, 100);
    UPDATE sessions SET cover_clip_id = 'c1' WHERE id = 's1';
  `);
  return db;
}

test('opening twice keeps what was saved', async () => {
  const db = await withOneClip();
  await openForUse(db);
  expect(await count(db, 'clips')).toBe(1);
});

test('deleting a session deletes its clips but keeps the run, so its minutes still count', async () => {
  const db = await withOneClip();
  await db.runAsync('DELETE FROM sessions WHERE id = ?', 's1');
  expect(await count(db, 'clips')).toBe(0);
  expect(await db.getFirstAsync('SELECT session_id, seconds_recorded FROM runs')).toMatchObject({
    session_id: null,
    seconds_recorded: 15,
  });
});

test('deleting the cover clip leaves the session without a cover', async () => {
  const db = await withOneClip();
  await db.runAsync('DELETE FROM clips WHERE id = ?', 'c1');
  expect(await db.getFirstAsync('SELECT cover_clip_id FROM sessions')).toMatchObject({ cover_clip_id: null });
});

test('a clip cannot belong to a session that does not exist', async () => {
  const db = await withOneClip();
  await expect(db.execAsync("UPDATE clips SET session_id = 'gone'")).rejects.toThrow(/FOREIGN KEY/);
});

test('a database from a newer app is refused and left alone', async () => {
  const db = await withOneClip();
  await db.execAsync('PRAGMA user_version = 99');
  await expect(openForUse(db)).rejects.toThrow(/newer version/);
  expect(await count(db, 'clips')).toBe(1);
});

test('a failed update changes nothing', async () => {
  const db = testDatabase();
  await db.execAsync('CREATE TABLE clips (id TEXT)');
  await expect(openForUse(db)).rejects.toThrow(/already exists/);
  await expect(count(db, 'sessions')).rejects.toThrow(/no such table/);
  expect(await db.getFirstAsync('PRAGMA user_version')).toMatchObject({ user_version: 0 });
});

const REMAKE_SESSIONS = `
  CREATE TABLE new_sessions (
    id TEXT PRIMARY KEY NOT NULL, name TEXT, cover_clip_id TEXT REFERENCES clips (id) ON DELETE SET NULL,
    made_by_user INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL
  ) STRICT;
  INSERT INTO new_sessions SELECT * FROM sessions;
  DROP TABLE sessions;
  ALTER TABLE new_sessions RENAME TO sessions;
`;

test('a later update that makes the sessions table again keeps the clips', async () => {
  const db = await withOneClip();
  await update(db, [...MIGRATIONS, REMAKE_SESSIONS]);
  expect(await count(db, 'clips')).toBe(1);
  expect(await db.getFirstAsync('PRAGMA foreign_keys')).toMatchObject({ foreign_keys: 1 });
});

test('an update that leaves clips without their session is undone', async () => {
  const db = await withOneClip();
  await expect(update(db, [...MIGRATIONS, 'DELETE FROM sessions'])).rejects.toThrow(/broke 2 links/);
  expect(await count(db, 'sessions')).toBe(1);
  expect(await db.getFirstAsync('PRAGMA foreign_keys')).toMatchObject({ foreign_keys: 1 });
});

test('the last setup is remembered, also "Until I stop"', async () => {
  const db = testDatabase();
  await openForUse(db);
  expect(await loadSetup(db)).toEqual(DEFAULT_SETUP);
  const setup: Setup = {
    clipSeconds: 30, gapSeconds: 600, sessionMinutes: null, quality: '1080p60', sound: false, grid: false,
  };
  // Three in a row: the one in between may be left out, but never the last.
  const saving = rememberSetup(db, DEFAULT_SETUP);
  void rememberSetup(db, { ...setup, clipSeconds: 31 });
  void rememberSetup(db, setup);
  await saving;
  expect(await loadSetup(db)).toEqual(setup);
});

test.each([
  ['a choice that no longer exists', 4, 300],
  ['a clip that does not fit in its gap', 60, 60],
])('%s falls back to the defaults', async (_name, clip, gap) => {
  const db = testDatabase();
  await openForUse(db);
  await db.runAsync('INSERT INTO setup (id, clip_seconds, gap_seconds, session_minutes) VALUES (1, ?, ?, 60)', [clip, gap]);
  expect(await loadSetup(db)).toEqual(DEFAULT_SETUP);
});
