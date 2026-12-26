import { randomUUID } from 'expo-crypto';

import { monthOf, type Balance, type UsedRun } from '@/account/minutes';
import type { Database } from './database';
import { write } from './library';

/** Who used which minutes on this phone, and what the server knows of it. */

export const GUEST = 'guest';
/** For a session that starts before the phone's secure storage has said who this is. */
export const UNKNOWN = 'unknown';

/** Used in this month, by guests and by accounts. Kept outside the app too, where a reinstall may not reach. */
export type PhoneUse = { month: number; guest: number; other: number };

type PhoneRow = {
  month: number;
  guest_seconds: number;
  other_seconds: number;
  guest_free_seconds: number;
  guest_start: string | null;
  goes_on_as_guest: number;
  joining: string | null;
};

const phoneRow = (db: Database) => db.getFirstAsync<PhoneRow>('SELECT * FROM phone WHERE id = 1');

export const isNewInstall = async (db: Database) => (await phoneRow(db)) === null;

export const startPhone = (db: Database, { month, guest, other }: PhoneUse) =>
  write(db, async () => {
    await db.runAsync('INSERT OR IGNORE INTO phone (id, month, guest_seconds, other_seconds) VALUES (1, ?, ?, ?)', [
      month,
      guest,
      other,
    ]);
  });

export async function readPhone(db: Database, now: number) {
  const month = monthOf(now);
  const row = await phoneRow(db);
  const runs = await db.getFirstAsync<{ guest: number | null; other: number | null }>(
    `SELECT sum(iif(owner = '${GUEST}', seconds_recorded, 0)) AS guest,
       sum(iif(owner <> '${GUEST}', seconds_recorded, 0)) AS other
     FROM runs WHERE started_at >= ? AND unlimited = 0 AND is_summary = 0`,
    [month],
  );
  const earlier = row?.month === month ? row : null;
  const use: PhoneUse = {
    month,
    guest: (runs?.guest ?? 0) + (earlier?.guest_seconds ?? 0),
    other: (runs?.other ?? 0) + (earlier?.other_seconds ?? 0),
  };
  return {
    use,
    guestFreeSeconds: row?.guest_free_seconds ?? 0,
    goesOnAsGuest: row?.goes_on_as_guest === 1,
    /** The app was tried once, so it may ask to sign in. */
    recordedBefore: (await db.getFirstAsync("SELECT 1 FROM runs WHERE seconds_recorded > 0 AND is_summary = 0")) !== null,
  };
}

/** Once it is known who uses this phone. */
export const claimUnknown = (db: Database, owner: string) =>
  write(db, async () => {
    await db.runAsync('UPDATE runs SET owner = ? WHERE owner = ?', [owner, UNKNOWN]);
  });

export const joiningTo = async (db: Database) => (await phoneRow(db))?.joining ?? null;
export const setJoining = (db: Database, account: string | null) =>
  write(db, async () => {
    await db.runAsync('UPDATE phone SET joining = ?', [account]);
  });

export const setGuestFreeSeconds = (db: Database, seconds: number) =>
  write(db, async () => {
    await db.runAsync('UPDATE phone SET guest_free_seconds = ?', [seconds]);
  });

export const goOnAsGuest = (db: Database) =>
  write(db, async () => {
    await db.runAsync('UPDATE phone SET goes_on_as_guest = 1');
  });

export async function lastBalance(db: Database, owner: string): Promise<Balance | null> {
  const row = await db.getFirstAsync<{ last_balance: string }>('SELECT last_balance FROM balance WHERE owner = ?', [
    owner,
  ]);
  return row && (JSON.parse(row.last_balance) as Balance);
}

export const forgetBalance = (db: Database, owner: string) =>
  write(db, async () => {
    await db.runAsync('DELETE FROM balance WHERE owner = ?', [owner]);
  });

type RunRow = { id: string; started_at: number; seconds_recorded: number; unlimited: number };
export type UnsentRun = UsedRun & { id: string };

/** Also one still being recorded, because it already counts on the screen. */
export async function unsentRuns(db: Database, owner: string, onlyEnded = false): Promise<UnsentRun[]> {
  const rows = await db.getAllAsync<RunRow>(
    `SELECT id, started_at, seconds_recorded, unlimited FROM runs
     WHERE owner = ? AND sent_at IS NULL AND seconds_recorded > 0 ${onlyEnded ? "AND state = 'ended'" : ''}
     ORDER BY started_at, id`,
    [owner],
  );
  return rows.map((row) => ({
    id: row.id,
    startedAt: row.started_at,
    seconds: row.seconds_recorded,
    unlimited: row.unlimited === 1,
  }));
}

const setBalance = (db: Database, owner: string, balance: Balance, now: number) =>
  db.runAsync('INSERT OR REPLACE INTO balance (owner, last_balance, updated_at) VALUES (?, ?, ?)', [
    owner,
    JSON.stringify(balance),
    now,
  ]);

/** The server's answer and the sessions in it are written together, so none is taken off twice. */
export const saveAnswer = (db: Database, owner: string, balance: Balance, sent: readonly string[], now: number) =>
  write(db, async () => {
    await setBalance(db, owner, balance, now);
    for (const id of sent) await db.runAsync('UPDATE runs SET sent_at = ? WHERE id = ?', [now, id]);
  });

export type GuestStart = { month: number; seconds: number; otherSeconds: number };

/**
 * The first message about a guest holds everything used so far. It is kept until it arrives, with
 * those sessions marked, so that trying again never sends other amounts. Null when it has arrived.
 */
export async function guestStart(db: Database, now: number): Promise<GuestStart | null> {
  if (await lastBalance(db, GUEST)) return null;
  const waiting = async () => (await phoneRow(db))?.guest_start ?? null;
  if ((await waiting()) === null) {
    await write(db, async () => {
      const { use } = await readPhone(db, now);
      const start: GuestStart = { month: use.month, seconds: use.guest, otherSeconds: use.other };
      await db.runAsync('UPDATE phone SET guest_start = ?', [JSON.stringify(start)]);
      await db.runAsync("UPDATE runs SET sent_at = ? WHERE owner = ? AND sent_at IS NULL AND state = 'ended'", [
        now,
        GUEST,
      ]);
    });
  }
  const start = JSON.parse((await waiting()) ?? '') as GuestStart;
  // What was used in an earlier month no longer counts.
  return start.month === monthOf(now) ? start : { month: monthOf(now), seconds: 0, otherSeconds: 0 };
}

export const guestArrived = (db: Database, balance: Balance, now: number) =>
  write(db, async () => {
    await setBalance(db, GUEST, balance, now);
    await db.runAsync('UPDATE phone SET guest_start = NULL');
  });

/** The server no longer has this guest. What it used on this phone still counts. */
export const forgetGuest = (db: Database) =>
  write(db, async () => {
    await db.runAsync('DELETE FROM balance WHERE owner = ?', [GUEST]);
    await db.runAsync('UPDATE phone SET guest_start = NULL, joining = NULL');
  });

/**
 * The guest's sessions become the account's. When the server knew no guest, the account gets one
 * message about this month, never above a guest's free minutes: going past them is forgiven.
 */
export const handOver = (db: Database, account: string, joinedOnServer: boolean, now: number) =>
  write(db, async () => {
    const { use, guestFreeSeconds } = await readPhone(db, now);
    const seconds = Math.min(use.guest, guestFreeSeconds);
    if (!joinedOnServer) {
      if (seconds > 0) {
        await db.runAsync(
          `INSERT INTO runs (id, owner, state, seconds_recorded, started_at, ended_at, is_summary)
           VALUES (?, ?, 'ended', ?, ?, ?, 1)`,
          [randomUUID(), account, seconds, now, now],
        );
      }
      await db.runAsync("UPDATE runs SET sent_at = ? WHERE owner = ? AND sent_at IS NULL AND state = 'ended'", [
        now,
        GUEST,
      ]);
    }
    // One the server has not heard of was recorded after joining, so it is still the guest's.
    await db.runAsync('UPDATE runs SET owner = ? WHERE owner = ? AND sent_at IS NOT NULL', [account, GUEST]);
    await db.runAsync('UPDATE phone SET other_seconds = other_seconds + guest_seconds, guest_seconds = 0');
    await db.runAsync('DELETE FROM balance WHERE owner = ?', [GUEST]);
    await db.runAsync('UPDATE phone SET guest_start = NULL, joining = NULL');
  });

/** After deleting an account or a guest. Only how much this phone used this month stays, without a name. */
export const forgetOwner = (db: Database, owner: string, now: number) =>
  write(db, async () => {
    const { use } = await readPhone(db, now);
    // The runs stay, because they tell recorded clips from added ones. They no longer say whose or count.
    await db.runAsync(
      "UPDATE runs SET owner = '', unlimited = 1, sent_at = coalesce(sent_at, ?) WHERE owner = ? AND state = 'ended'",
      [now, owner],
    );
    await db.runAsync('DELETE FROM balance WHERE owner = ?', [owner]);
    if (owner === GUEST) await db.runAsync('UPDATE phone SET guest_start = NULL, joining = NULL, guest_seconds = 0');
    const { use: rest } = await readPhone(db, now);
    const gone = use.guest + use.other - rest.guest - rest.other;
    await db.runAsync(
      `UPDATE phone SET other_seconds = iif(month = ?1, other_seconds, 0) + ?2,
         guest_seconds = iif(month = ?1, guest_seconds, 0), month = ?1`,
      [use.month, gone],
    );
  });
