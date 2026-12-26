import type { Database } from './database';

/** Sessions and their clips. Files are in `clip-files.ts`; nothing here touches them. */

export type Clip = {
  id: string;
  sessionId: string;
  fileName: string;
  startedAt: number;
  lengthMs: number;
  /** As the camera wrote it, before any turn. */
  width: number;
  height: number;
  /** Quarter turns clockwise added by the person, 0 to 3. */
  turns: number;
  bytes: number;
  cutShort: boolean;
  savedAt: number | null;
};

export type SessionSummary = {
  id: string;
  name: string | null;
  madeByUser: boolean;
  /** Of the first recorded clip, so an older video added later does not move it. Else of the first clip. */
  date: number;
  clips: number;
  lengthMs: number;
  bytes: number;
  /** The chosen cover, or the first clip. Null when there are no clips. */
  cover: Pick<Clip, 'id' | 'fileName' | 'turns'> | null;
};

export type NewClip = Omit<Clip, 'turns' | 'savedAt' | 'sessionId'>;

const listeners = new Set<() => void>();
let version = 0;

/** Screens load again whenever anything here was changed. */
export const libraryVersion = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get: () => version,
};

let lastWrite: Promise<unknown> = Promise.resolve();

/** One at a time: a clip can be saved while the person is renaming, and transactions cannot overlap. */
export function write(db: Database, task: () => Promise<void>): Promise<void> {
  const work = lastWrite.then(() => db.withTransactionAsync(task));
  lastWrite = work.catch(() => {});
  return work.then(() => {
    version += 1;
    listeners.forEach((listener) => listener());
  });
}

const list = (ids: readonly string[]) => ids.map(() => '?').join(', ');

type StartRun = {
  runId: string;
  /** Records into this session, which is made if it does not exist yet. */
  sessionId: string;
  clipsExpected: number | null;
  now: number;
  /** Who pays with minutes. */
  payer: Payer;
};

/** Nobody pays while the app has no server. */
export type Payer = { owner: string; unlimited: boolean } | null;

export const startRun = (db: Database, { runId, sessionId, clipsExpected, now, payer }: StartRun) =>
  write(db, async () => {
    await db.runAsync('INSERT OR IGNORE INTO sessions (id, created_at) VALUES (?, ?)', [sessionId, now]);
    await db.runAsync(
      `INSERT INTO runs (id, session_id, owner, state, clips_expected, started_at, unlimited, sent_at)
       VALUES (?, ?, ?, 'recording', ?, ?, ?, ?)`,
      [
        runId,
        sessionId,
        payer?.owner ?? 'guest',
        clipsExpected,
        now,
        Number(payer?.unlimited ?? true),
        payer ? null : now,
      ],
    );
  });

/** Written as it happens, so closing the app does not lose it. */
export const countMissed = (db: Database, runId: string, clips: number) =>
  write(db, async () => {
    await db.runAsync('UPDATE runs SET clips_missed = ? WHERE id = ?', [clips, runId]);
  });

/**
 * The clip and the seconds it used are written together, so neither can be there without the other.
 * A clip that arrives after its empty session was removed gets a session again, so it is never lost.
 */
export const addClip = (db: Database, runId: string, clip: NewClip) =>
  write(db, async () => {
    const run = await db.getFirstAsync<{ session_id: string | null }>(
      'SELECT session_id FROM runs WHERE id = ?',
      [runId],
    );
    const sessionId = run?.session_id ?? runId;
    if (!run?.session_id) {
      await db.runAsync('INSERT OR IGNORE INTO sessions (id, created_at) VALUES (?, ?)', [
        sessionId,
        Math.round(clip.startedAt),
      ]);
      await db.runAsync('UPDATE runs SET session_id = ? WHERE id = ?', [sessionId, runId]);
    }
    await insertClip(db, clip, sessionId, run ? runId : null);
    await db.runAsync(
      // After the end only a clip that was counted as missed can still arrive.
      `UPDATE runs SET clips_saved = clips_saved + 1, seconds_recorded = seconds_recorded + ?,
         clips_missed = max(0, clips_missed - (state = 'ended')) WHERE id = ?`,
      [Math.round(clip.lengthMs / 1000), runId],
    );
  });

/** A video added from the phone. It belongs to no run and costs no minutes. */
export const importClip = (db: Database, sessionId: string, clip: NewClip) =>
  write(db, () => insertClip(db, clip, sessionId, null));

async function insertClip(db: Database, clip: NewClip, sessionId: string, runId: string | null) {
  await db.runAsync(
    `INSERT INTO clips
       (id, session_id, run_id, file_name, started_at, length_ms, width, height, size_bytes, cut_short)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    // The tables refuse fractions.
    [
      clip.id,
      sessionId,
      runId,
      clip.fileName,
      Math.round(clip.startedAt),
      Math.round(clip.lengthMs),
      clip.width,
      clip.height,
      clip.bytes,
      Number(clip.cutShort),
    ],
  );
}

/** A session that got no clips is not kept, unless the person made it. */
const deleteEmptySessions = (db: Database) =>
  db.runAsync(
    `DELETE FROM sessions WHERE made_by_user = 0
       AND NOT EXISTS (SELECT 1 FROM clips WHERE session_id = sessions.id)
       AND NOT EXISTS (SELECT 1 FROM runs WHERE session_id = sessions.id AND state = 'recording')`,
  );

export const endRun = (db: Database, runId: string, reason: string, now: number) =>
  write(db, async () => {
    await db.runAsync("UPDATE runs SET state = 'ended', end_reason = ?, ended_at = ? WHERE id = ?", [
      reason,
      now,
      runId,
    ]);
    await deleteEmptySessions(db);
  });

/** On opening: a run still marked as recording was ended by a crash, when its last clip ended. */
export const endCrashedRuns = (db: Database) =>
  write(db, async () => {
    await db.execAsync(
      `UPDATE runs SET state = 'ended', end_reason = 'crash', ended_at = coalesce(
         (SELECT max(started_at + length_ms) FROM clips WHERE run_id = runs.id), started_at)
       WHERE state = 'recording'`,
    );
    await deleteEmptySessions(db);
  });

type ClipRow = {
  id: string;
  session_id: string;
  file_name: string;
  started_at: number;
  length_ms: number;
  width: number;
  height: number;
  quarter_turns: number;
  size_bytes: number;
  cut_short: number;
  saved_at: number | null;
};

const toClip = (row: ClipRow): Clip => ({
  id: row.id,
  sessionId: row.session_id,
  fileName: row.file_name,
  startedAt: row.started_at,
  lengthMs: row.length_ms,
  width: row.width,
  height: row.height,
  turns: row.quarter_turns,
  bytes: row.size_bytes,
  cutShort: row.cut_short === 1,
  savedAt: row.saved_at,
});

/** In time order. */
export const clipsOf = async (db: Database, sessionId: string) =>
  (
    await db.getAllAsync<ClipRow>('SELECT * FROM clips WHERE session_id = ? ORDER BY started_at, id', [
      sessionId,
    ])
  ).map(toClip);

/** From every session, newest first. */
export const recentClips = async (db: Database, since = 0) =>
  (
    await db.getAllAsync<ClipRow>(
      'SELECT * FROM clips WHERE started_at >= ? ORDER BY started_at DESC, id',
      [since],
    )
  ).map(toClip);

export async function clipsWithIds(db: Database, ids: readonly string[]): Promise<Clip[]> {
  const rows = await db.getAllAsync<ClipRow>(
    `SELECT * FROM clips WHERE id IN (${list(ids)}) ORDER BY started_at, id`,
    [...ids],
  );
  return rows.map(toClip);
}

type SessionRow = {
  id: string;
  name: string | null;
  made_by_user: number;
  date: number;
  clips: number;
  length_ms: number;
  bytes: number;
  cover_id: string | null;
  cover_file: string | null;
  cover_turns: number | null;
};

// The first clip takes over when the chosen cover was moved away or deleted.
const SUMMARY = `
  SELECT s.id, s.name, s.made_by_user,
    coalesce(min(iif(c.run_id IS NULL, NULL, c.started_at)), min(c.started_at), s.created_at) AS date,
    count(c.id) AS clips, coalesce(sum(c.length_ms), 0) AS length_ms, coalesce(sum(c.size_bytes), 0) AS bytes,
    cover.id AS cover_id, cover.file_name AS cover_file, cover.quarter_turns AS cover_turns
  FROM sessions s
  LEFT JOIN clips c ON c.session_id = s.id
  LEFT JOIN clips cover ON cover.id = coalesce(
    (SELECT id FROM clips WHERE id = s.cover_clip_id AND session_id = s.id),
    (SELECT id FROM clips WHERE session_id = s.id ORDER BY started_at, id LIMIT 1))`;

const toSession = (row: SessionRow): SessionSummary => ({
  id: row.id,
  name: row.name,
  madeByUser: row.made_by_user === 1,
  date: row.date,
  clips: row.clips,
  lengthMs: row.length_ms,
  bytes: row.bytes,
  cover:
    row.cover_id !== null && row.cover_file !== null
      ? { id: row.cover_id, fileName: row.cover_file, turns: row.cover_turns ?? 0 }
      : null,
});

/** Newest first. */
export const allSessions = async (db: Database) =>
  (await db.getAllAsync<SessionRow>(`${SUMMARY} GROUP BY s.id ORDER BY date DESC, s.id`)).map(toSession);

export async function sessionById(db: Database, id: string): Promise<SessionSummary | null> {
  const row = await db.getFirstAsync<SessionRow>(`${SUMMARY} WHERE s.id = ? GROUP BY s.id`, [id]);
  return row && toSession(row);
}

export const createSession = (db: Database, id: string, name: string, now: number) =>
  write(db, async () => {
    await db.runAsync('INSERT INTO sessions (id, name, made_by_user, created_at) VALUES (?, ?, 1, ?)', [
      id,
      name.trim() || null,
      now,
    ]);
  });

/** An empty name goes back to the date. */
export const renameSession = (db: Database, id: string, name: string) =>
  write(db, async () => {
    await db.runAsync('UPDATE sessions SET name = ?1, made_by_user = max(made_by_user, ?1 IS NOT NULL) WHERE id = ?2',
      [name.trim() || null, id],
    );
  });

export const chooseCover = (db: Database, id: string, clipId: string) =>
  write(db, async () => {
    await db.runAsync('UPDATE sessions SET cover_clip_id = ? WHERE id = ?', [clipId, id]);
  });

/** Its clips go with it. Delete the files afterwards. */
export const deleteSession = (db: Database, id: string) =>
  write(db, async () => {
    await db.runAsync('DELETE FROM sessions WHERE id = ?', [id]);
  });

/** A session that this empties stays until the person deletes it. */
export const deleteClips = (db: Database, ids: readonly string[]) =>
  write(db, async () => {
    await db.runAsync(`DELETE FROM clips WHERE id IN (${list(ids)})`, [...ids]);
    await db.runAsync(
      `UPDATE sessions SET made_by_user = 1
       WHERE NOT EXISTS (SELECT 1 FROM clips WHERE session_id = sessions.id)
         AND NOT EXISTS (SELECT 1 FROM runs WHERE session_id = sessions.id AND state = 'recording')`,
    );
  });

/** A session left without clips goes away, unless the person made it. */
export const moveClips = (db: Database, ids: readonly string[], sessionId: string) =>
  write(db, async () => {
    await db.runAsync(`UPDATE clips SET session_id = ? WHERE id IN (${list(ids)})`, [sessionId, ...ids]);
    await deleteEmptySessions(db);
  });

export const turnClips = (db: Database, ids: readonly string[]) =>
  write(db, async () => {
    await db.runAsync(
      `UPDATE clips SET quarter_turns = (quarter_turns + 1) % 4 WHERE id IN (${list(ids)})`,
      [...ids],
    );
  });

export const markSaved = (db: Database, id: string, now: number) =>
  write(db, async () => {
    await db.runAsync('UPDATE clips SET saved_at = ? WHERE id = ?', [now, id]);
  });

/** Why the last recording ended early, until the person has seen it. */
export async function unseenEnd(db: Database, sessionId: string) {
  return db.getFirstAsync<{ id: string; end_reason: string; clips_saved: number; clips_missed: number }>(
    `SELECT id, end_reason, clips_saved, clips_missed FROM runs
     WHERE session_id = ? AND end_seen = 0 AND (end_reason IN ('crash', 'full') OR clips_missed > 0)
     ORDER BY started_at DESC LIMIT 1`,
    [sessionId],
  );
}

export const markEndSeen = (db: Database, sessionId: string) =>
  write(db, async () => {
    await db.runAsync('UPDATE runs SET end_seen = 1 WHERE session_id = ?', [sessionId]);
  });
