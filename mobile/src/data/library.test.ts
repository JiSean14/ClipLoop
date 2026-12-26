import { testDatabase } from '../../test-support/database';
import { openForUse } from './database';
import * as library from './library';

const clip = (id: string, startedAt: number): library.NewClip => ({
  id, fileName: `${id}.mp4`, startedAt, lengthMs: 14_980.4, width: 3840, height: 2160, bytes: 100, cutShort: false,
});

async function twoSessions() {
  const db = testDatabase();
  await openForUse(db);
  await library.startRun(db, { runId: 'r1', sessionId: 's1', clipsExpected: 3, now: 1000, payer: null });
  for (const n of [1, 2, 3]) await library.addClip(db, 'r1', clip(`a${n}`, n * 1000));
  await library.endRun(db, 'r1', 'complete', 9000);
  await library.startRun(db, { runId: 'r2', sessionId: 's2', clipsExpected: null, now: 20_000, payer: null });
  await library.addClip(db, 'r2', clip('b1', 20_000));
  await library.endRun(db, 'r2', 'stopped', 30_000);
  return db;
}
const names = async (db: Awaited<ReturnType<typeof twoSessions>>, id: string) =>
  (await library.clipsOf(db, id)).map((found) => found.id);

test('sessions are listed newest first, with their totals and first clip as cover', async () => {
  const sessions = await library.allSessions(await twoSessions());
  expect(sessions.map(({ id }) => id)).toEqual(['s2', 's1']);
  expect(sessions[1]).toMatchObject({ clips: 3, lengthMs: 44_940, bytes: 300, date: 1000, cover: { id: 'a1' } });
});

test('the run counts the seconds of each clip, and deleting clips does not change that', async () => {
  const db = await twoSessions();
  await library.deleteClips(db, ['a1', 'a2']);
  expect(await db.getFirstAsync("SELECT clips_saved, seconds_recorded FROM runs WHERE id = 'r1'")).toMatchObject({
    clips_saved: 3, seconds_recorded: 45,
  });
});

test('moving clips keeps time order, and a session left empty goes away', async () => {
  const db = await twoSessions();
  await library.moveClips(db, ['b1'], 's1');
  expect(await names(db, 's1')).toEqual(['a1', 'a2', 'a3', 'b1']);
  expect(await library.sessionById(db, 's2')).toBeNull();
});

test('a session the person made stays, also without clips', async () => {
  const db = await twoSessions();
  await library.createSession(db, 's3', '  Morning class ', 50_000);
  await library.moveClips(db, ['b1'], 's3');
  await library.moveClips(db, ['b1'], 's1');
  expect(await library.sessionById(db, 's3')).toMatchObject({ name: 'Morning class', clips: 0, cover: null, date: 50_000 });
});

test('a chosen cover that moves away gives way to the first clip', async () => {
  const db = await twoSessions();
  await library.chooseCover(db, 's1', 'a2');
  expect((await library.sessionById(db, 's1'))?.cover?.id).toBe('a2');
  await library.moveClips(db, ['a2'], 's2');
  expect((await library.sessionById(db, 's1'))?.cover?.id).toBe('a1');
});

test('after a crash the run is ended, its clips stay and the person is told once', async () => {
  const db = await twoSessions();
  await library.startRun(db, { runId: 'r3', sessionId: 's3', clipsExpected: 12, now: 60_000, payer: null });
  await library.addClip(db, 'r3', clip('c1', 61_000));
  await library.endCrashedRuns(db);
  expect(await library.unseenEnd(db, 's3')).toMatchObject({ end_reason: 'crash', clips_saved: 1 });
  expect(await db.getFirstAsync("SELECT ended_at FROM runs WHERE id = 'r3'")).toMatchObject({ ended_at: 75_980 });
  await library.markEndSeen(db, 's3');
  expect(await library.unseenEnd(db, 's3')).toBeNull();
});

test('a recording without a single clip leaves no session behind', async () => {
  const db = await twoSessions();
  await library.startRun(db, { runId: 'r3', sessionId: 's3', clipsExpected: 12, now: 60_000, payer: null });
  expect(await library.sessionById(db, 's3')).not.toBeNull();
  await library.endRun(db, 'r3', 'stopped', 61_000);
  expect(await library.sessionById(db, 's3')).toBeNull();
});

test('recording into a session adds to it', async () => {
  const db = await twoSessions();
  await library.startRun(db, { runId: 'r3', sessionId: 's1', clipsExpected: 1, now: 60_000, payer: null });
  await library.addClip(db, 'r3', clip('c1', 61_000));
  expect(await names(db, 's1')).toEqual(['a1', 'a2', 'a3', 'c1']);
  expect(await library.allSessions(db)).toHaveLength(2);
});

test('four turns bring a clip back', async () => {
  const db = await twoSessions();
  const turns = async () => (await library.clipsOf(db, 's2'))[0].turns;
  await library.turnClips(db, ['b1']);
  expect(await turns()).toBe(1);
  for (let n = 0; n < 3; n += 1) await library.turnClips(db, ['b1']);
  expect(await turns()).toBe(0);
});

test('a session emptied by deleting its clips stays, also after moving others', async () => {
  const db = await twoSessions();
  await library.deleteClips(db, ['b1']);
  await library.moveClips(db, ['a1'], 's2');
  await library.moveClips(db, ['a1'], 's1');
  expect(await library.sessionById(db, 's2')).toMatchObject({ clips: 0 });
});

test('missed clips survive a crash, and one that arrives after all is no longer missed', async () => {
  const db = await twoSessions();
  await library.startRun(db, { runId: 'r3', sessionId: 's3', clipsExpected: 12, now: 60_000, payer: null });
  await library.addClip(db, 'r3', clip('c1', 61_000));
  await library.countMissed(db, 'r3', 2);
  await library.endCrashedRuns(db);
  expect(await library.unseenEnd(db, 's3')).toMatchObject({ end_reason: 'crash', clips_missed: 2 });
  await library.addClip(db, 'r3', clip('c2', 62_000));
  expect(await library.unseenEnd(db, 's3')).toMatchObject({ clips_saved: 2, clips_missed: 1 });
});
