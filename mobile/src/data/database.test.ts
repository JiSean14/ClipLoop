import { DEFAULT_SETUP, type Setup } from '@/recording/setup';
import { testDatabase } from '../../test-support/database';
import { openForUse, type Database } from './database';
import { loadSetup, saveSetup } from './setup';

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

test('the last setup is remembered, also "Until I stop"', async () => {
  const db = testDatabase();
  await openForUse(db);
  expect(await loadSetup(db)).toEqual(DEFAULT_SETUP);
  const setup: Setup = { clipSeconds: 30, gapSeconds: 600, sessionMinutes: null };
  await saveSetup(db, DEFAULT_SETUP);
  await saveSetup(db, setup);
  expect(await loadSetup(db)).toEqual(setup);
});

test.each([
  ['a choice that no longer exists', 7, 300],
  ['a clip that does not fit in its gap', 60, 60],
])('%s falls back to the defaults', async (_name, clip, gap) => {
  const db = testDatabase();
  await openForUse(db);
  await db.runAsync('INSERT INTO setup VALUES (1, ?, ?, 60)', [clip, gap]);
  expect(await loadSetup(db)).toEqual(DEFAULT_SETUP);
});
