import { openForUse, type Database } from '@/data/database';
import { addClip, endRun, startRun } from '@/data/library';
import { testDatabase } from '../../test-support/database';
import { testKeys, testServer } from '../../test-support/server';
import { Account } from './account';
import { Login } from './login';

jest.mock('expo-crypto', () => ({
  randomUUID: () => crypto.randomUUID(),
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
}));
jest.mock('expo-secure-store', () => ({}));

const NOW = Date.parse('2026-12-20T12:00:00Z');
const MINUTE = 60;
const SERVER = { url: 'https://test.example', key: 'public' };
const realFetch = globalThis.fetch;
const stops: (() => void)[] = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  globalThis.fetch = realFetch;
});

async function phone({ keys = testKeys(), db = testDatabase() } = {}) {
  let now = NOW;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  const { world, fetch } = testServer(() => now);
  globalThis.fetch = fetch as typeof globalThis.fetch;
  await openForUse(db);

  const launch = async () => {
    const login = (name: string) => new Login(SERVER, keys.keys, name);
    const account = new Account({ db, server: SERVER, keys: keys.keys, login: login('account'), guest: login('guest'), now: () => now });
    stops.push(account.open());
    await account.refresh().catch(() => {});
    return account;
  };
  let account = await launch();
  const settle = () => account.refresh().catch(() => {});
  return {
    db, keys, world, settle,
    get account() { return account; },
    reopen: async () => { stops.splice(0).forEach((stop) => stop()); account = await launch(); },
    later: (ms: number) => { now += ms; },
    record: async (minutes: number) => { await record(db, account, minutes * MINUTE, now); await settle(); },
    signIn: async (email = 'ana@example.com') => { await account.checkCode(email, '123456'); await settle(); },
    /** Minutes left, free and extra. */
    left: () => {
      const balance = account.get()?.balance;
      return balance ? [balance.freeLeft / MINUTE, balance.extraLeft / MINUTE] : null;
    },
    paths: () => world.asked.map(({ path }) => path).filter((path) => !path.includes('/auth/')),
  };
}

let count = 0;
async function record(db: Database, account: Account, seconds: number, now: number) {
  const id = `run-${(count += 1)}`;
  await startRun(db, { runId: id, sessionId: `s-${id}`, clipsExpected: 1, now, payer: account.payer() });
  await addClip(db, id, {
    id: `c-${id}`, fileName: `${id}.mp4`, startedAt: now, lengthMs: seconds * 1000, width: 1, height: 1, bytes: 1, cutShort: false,
  });
  await endRun(db, id, 'complete', now);
}

const sentSeconds = (body: Record<string, unknown> | null) =>
  ((body?.runs ?? []) as { seconds: number }[]).map(({ seconds }) => seconds);

test('a guest is counted on the phone, and the server hears nothing about it', async () => {
  const p = await phone();
  expect(p.left()).toEqual([5, 0]);
  expect(p.account.get()?.shouldAskToSignIn).toBe(false);
  await p.record(3);
  expect(p.left()).toEqual([2, 0]);
  expect(p.account.get()?.shouldAskToSignIn).toBe(true);
  await p.record(4);
  expect(p.left()).toEqual([0, 0]);
  expect(new Set(p.paths())).toEqual(new Set(['GET /settings']));
  await p.account.goOnAsGuest();
  await p.settle();
  expect(p.account.get()?.shouldAskToSignIn).toBe(false);
});

test('a guest who used 3 minutes and signs in has 7 left, also when the answer got lost', async () => {
  const p = await phone();
  await p.record(3);
  p.world.trouble = (path) => (path.endsWith('/usage') ? 'lost' : undefined);
  await p.signIn();
  expect(p.left()).toBeNull();
  p.world.trouble = null;
  await p.reopen();
  expect(p.left()).toEqual([7, 0]);
  const sent = p.world.asked.filter(({ path }) => path === 'POST /usage').map(({ body }) => JSON.stringify(body));
  expect(sent.length).toBeGreaterThan(1);
  expect(new Set(sent).size).toBe(1);
  expect(p.world.of('ana@example.com').used).toBe(3 * MINUTE);
});

test.each([false, true])('going past the 5 as a guest is forgiven (the server knew the guest: %s)', async (known) => {
  const p = await phone();
  if (known) await p.account.meetGuest();
  await p.record(4);
  await p.record(3);
  await p.signIn();
  expect(p.left()).toEqual([5, 0]);
  await p.reopen();
  expect(p.left()).toEqual([5, 0]);
});

test('bought minutes of a guest move to the account, whichever answer gets lost', async () => {
  for (const lost of ['/guest-start', '/usage', '/merge-guest', '/me', null]) {
    const p = await phone();
    await p.record(2);
    await p.account.meetGuest();
    p.world.of(null).extra = 60 * MINUTE;
    await p.record(4);
    await p.record(1);
    let once = lost !== null;
    p.world.trouble = (path) => {
      if (!once || !path.endsWith(lost ?? '')) return undefined;
      once = false;
      return 'lost';
    };
    await p.signIn();
    await p.reopen();
    expect([lost, p.left()]).toEqual([lost, [5, 58]]);
    expect(p.keys.kept.has('guest')).toBe(false);
  }
});

test('the first message about a guest is the same each time it is tried', async () => {
  const p = await phone();
  await p.record(2);
  p.world.trouble = (path) => (path.endsWith('/guest-start') ? 'lost' : undefined);
  await expect(p.account.meetGuest()).rejects.toThrow('offline');
  await p.record(1);
  expect(p.left()).toEqual([2, 0]);
  p.world.trouble = null;
  await p.settle();
  expect(p.left()).toEqual([2, 0]);
  expect(p.world.of(null).used).toBe(3 * MINUTE);
  const starts = p.world.asked.filter(({ path }) => path === 'POST /guest-start').map(({ body }) => body?.seconds);
  expect(new Set(starts)).toEqual(new Set([120]));
});

test('after signing out this phone counts as used, and signing in again shows the account', async () => {
  const p = await phone();
  await p.signIn();
  await p.record(8);
  expect(p.left()).toEqual([2, 0]);
  await p.account.signOut();
  expect(p.left()).toEqual([0, 0]);
  expect(p.account.get()).toMatchObject({ person: null, moreWhenSignedIn: 0, wasSignedOut: false });
  await p.signIn();
  expect(p.left()).toEqual([2, 0]);
});

test('sessions recorded offline are counted at once and sent once, to the person who recorded them', async () => {
  const p = await phone();
  await p.signIn();
  p.world.trouble = () => 'offline';
  await p.record(3);
  expect(p.left()).toEqual([7, 0]);
  p.later(2 * 3_600_000); // The sign-in needs renewing, and cannot be.
  await p.reopen();
  expect(p.left()).toEqual([7, 0]);
  expect(p.account.get()?.person?.email).toBe('ana@example.com');
  await p.account.signOut();
  p.world.trouble = null;
  await p.signIn('ben@example.com');
  expect(p.left()).toEqual([10, 0]);
  await p.account.signOut();
  await p.signIn();
  expect(p.left()).toEqual([7, 0]);
  await p.reopen();
  expect(p.world.of('ana@example.com').used).toBe(3 * MINUTE);
});

test('trouble at the server signs nobody out, and a clear answer does', async () => {
  const p = await phone();
  await p.signIn();
  p.world.trouble = () => 'busy';
  await p.record(1);
  p.later(2 * 3_600_000);
  await p.settle();
  expect(p.account.get()?.person).not.toBeNull();
  p.world.trouble = null;
  p.world.revoke();
  await p.settle();
  expect(p.account.get()).toMatchObject({ person: null, wasSignedOut: true });
  await p.signIn();
  expect(p.left()).toEqual([9, 0]);
  expect(p.account.get()?.wasSignedOut).toBe(false);
});

test('a guest the server lost keeps counting on the phone, and does not sign the account out', async () => {
  const p = await phone();
  await p.account.meetGuest();
  await p.record(2);
  p.world.people.clear();
  await p.settle();
  expect(p.left()).toEqual([3, 0]);
  await p.account.meetGuest();
  p.world.people.clear();
  await p.signIn();
  expect(p.account.get()).toMatchObject({ wasSignedOut: false });
  expect(p.left()).toEqual([8, 0]);
});

test('deleting without a clear answer is not called done', async () => {
  const p = await phone();
  await p.signIn();
  await p.record(3);
  p.world.trouble = () => 'offline';
  await expect(p.account.deleteEverything()).rejects.toThrow('offline');
  expect(p.account.get()?.person).not.toBeNull();
  p.world.trouble = (path) => (path.endsWith('/me') ? 'lost' : undefined);
  await expect(p.account.deleteEverything()).rejects.toThrow('offline');
  // It is gone, but the phone cannot know that, so it does not claim it.
  p.world.trouble = null;
  await expect(p.account.deleteEverything()).rejects.toThrow('signed_out');
  expect(p.account.get()).toMatchObject({ person: null, wasSignedOut: true });
  expect(p.world.people.size).toBe(0);
});

test('deleting an account leaves nothing of it, but this month still counts for the phone', async () => {
  const p = await phone();
  await p.signIn();
  await p.record(3);
  await p.account.deleteEverything();
  expect(p.world.people.size).toBe(0);
  expect(p.account.get()).toMatchObject({ person: null, wasSignedOut: false });
  expect(p.left()).toEqual([2, 0]);
  expect(await p.db.getAllAsync('SELECT * FROM balance')).toEqual([]);
  expect(await p.db.getAllAsync('SELECT * FROM clips')).toHaveLength(1);
  // Still known as recorded on this phone, but no longer by whom.
  expect(await p.db.getAllAsync('SELECT DISTINCT owner FROM runs')).toEqual([{ owner: '' }]);
  expect(await p.db.getFirstAsync('SELECT run_id FROM clips')).not.toEqual({ run_id: null });
  expect([...p.keys.kept.keys()]).toEqual(['phone-use']);
  await p.signIn();
  expect(p.left()).toEqual([10, 0]);
});

test('a guest can delete what the server has', async () => {
  const p = await phone();
  expect(p.account.get()?.guestOnServer).toBe(false);
  await p.record(1);
  await p.account.meetGuest();
  expect(p.account.get()?.guestOnServer).toBe(true);
  await p.account.deleteEverything();
  expect(p.world.people.size).toBe(0);
  expect(p.account.get()?.guestOnServer).toBe(false);
  expect(p.left()).toEqual([4, 0]);
});

test('after a reinstall that keeps secure storage, the use stays and the sign-in does not', async () => {
  const p = await phone();
  await p.record(2);
  await p.signIn();
  await p.record(1);
  const again = await phone({ keys: p.keys });
  expect(again.account.get()?.person).toBeNull();
  expect(again.left()).toEqual([2, 0]);
  again.later(20 * 86_400_000);
  await again.settle();
  expect(again.left()).toEqual([5, 0]);
});

test('sessions from before minutes were counted cost nothing', async () => {
  const p = await phone();
  await startRun(p.db, { runId: 'old', sessionId: 's', clipsExpected: 1, now: NOW, payer: null });
  await addClip(p.db, 'old', {
    id: 'c', fileName: 'c.mp4', startedAt: NOW, lengthMs: 240_000, width: 1, height: 1, bytes: 1, cutShort: false,
  });
  await endRun(p.db, 'old', 'complete', NOW);
  await p.settle();
  expect(p.left()).toEqual([5, 0]);
  await p.signIn();
  expect(p.left()).toEqual([10, 0]);
  expect(p.world.asked.flatMap(({ body }) => sentSeconds(body))).toEqual([]);
});

test('a wrong code says so and signs nobody in', async () => {
  const p = await phone();
  await expect(p.account.checkCode('ana@example.com', '000000')).rejects.toThrow('wrong_code');
  expect(p.account.get()?.person).toBeNull();
});

test.each([429, 503, 540])('a sign-in server that answers %s ends no sign-in and loses no bought minutes', async (status) => {
  const p = await phone();
  await p.account.meetGuest();
  p.world.of(null).extra = 60 * MINUTE;
  await p.settle();
  p.later(2 * 3_600_000);
  p.world.trouble = (path) => (path.includes('/token') ? status : undefined);
  await p.account.meetGuest().catch(() => {});
  p.world.trouble = null;
  await p.reopen();
  expect(p.left()).toEqual([5, 60]);
  expect(p.world.people.size).toBe(1);
});

test('a phone with a slow clock renews its sign-in instead of ending it', async () => {
  const p = await phone();
  await p.signIn();
  p.world.tooOldBefore = p.world.tokensMade();
  await p.settle();
  expect(p.account.get()).toMatchObject({ wasSignedOut: false, person: { email: 'ana@example.com' } });
});

test('deleting is not called done when the sign-in had ended', async () => {
  const p = await phone();
  await p.signIn();
  p.world.revoke();
  p.later(2 * 3_600_000);
  await expect(p.account.deleteEverything()).rejects.toThrow('signed_out');
  expect(p.world.people.size).toBe(1);
  expect(p.account.get()).toMatchObject({ person: null, wasSignedOut: true });
});

test('an answer that stops halfway is given up, and the next try works', async () => {
  const p = await phone();
  await p.signIn();
  p.world.trouble = () => 'halfway';
  jest.useFakeTimers({ now: NOW });
  const stuck = expect(p.account.refresh()).rejects.toThrow('offline');
  await jest.advanceTimersByTimeAsync(20_000);
  jest.useRealTimers();
  await stuck;
  p.world.trouble = null;
  await p.record(1);
  expect(p.left()).toEqual([9, 0]);
});

test.each(['person', 'phone-use'])('secure storage that fails once at opening (%s) blocks nothing', async (name) => {
  const p = await phone();
  if (name === 'person') await p.signIn();
  const { get } = p.keys.keys;
  let broken = true;
  p.keys.keys.get = async (asked) => {
    if (broken && asked === name) throw new Error('Storage is busy');
    return get(asked);
  };
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  if (name === 'phone-use') await p.db.runAsync('DELETE FROM phone');
  await p.reopen();
  expect(p.account.get()).toBeNull();
  expect(p.account.payer()).toEqual({ owner: 'unknown', unlimited: false });
  await p.record(3);
  broken = false;
  await p.settle();
  expect(p.left()).toEqual([name === 'person' ? 7 : 2, 0]);
  warn.mockRestore();
});

test('a new month counts without internet too', async () => {
  const p = await phone();
  await p.record(5);
  expect(p.left()).toEqual([0, 0]);
  p.world.trouble = () => 'offline';
  p.later(20 * 86_400_000);
  await p.settle();
  expect(p.left()).toEqual([5, 0]);
});

test('minutes of a guest that joined are not charged again when that answer was lost', async () => {
  for (const next of ['ana@example.com', 'ben@example.com']) {
    for (const seenAsGuest of [true, false]) {
      const p = await phone();
      await p.account.meetGuest();
      await p.record(4);
      p.world.trouble = (path) => (path.endsWith('/merge-guest') ? 'lost' : undefined);
      await p.signIn();
      await p.account.signOut();
      p.world.trouble = null;
      if (seenAsGuest) await p.settle();
      await p.signIn(next);
      expect([next, seenAsGuest, p.left()]).toEqual([next, seenAsGuest, [next.startsWith('ana') ? 6 : 10, 0]]);
      expect(p.world.of('ana@example.com').used).toBe(4 * MINUTE);
    }
  }
});

test('saying no on the Google page is not an error', async () => {
  const p = await phone();
  const back = 'clipterval://sign-in?error=access_denied&error_description=No';
  expect(await p.account.withGoogle(async () => back)).toBe(false);
});
