import type { Database } from '@/data/database';
import { libraryVersion, type Payer } from '@/data/library';
import * as store from '@/data/minutes';
import { forgetPerson, readPerson, readUse, savePerson, saveUse, type Keys, type Person } from './keys';
import type { Login, OpenPage } from './login';
import { balanceNow, isUnlimited, monthOf, readBalance, type Balance } from './minutes';
import { ask, Trouble, wordOf, type Server } from './server';

const { GUEST } = store;
/** The server takes no more at once. */
const RUNS_AT_ONCE = 100;

export type AccountState = {
  /** Signed in as. Null is a guest. */
  person: Person | null;
  /** Null until the server told it the first time after signing in. */
  balance: Balance | null;
  unlimited: boolean;
  /** Asked once, before the second session. */
  shouldAskToSignIn: boolean;
  /** The server has something about this guest, which can be deleted. */
  guestOnServer: boolean;
  /** Signing in gives this many more free seconds. */
  moreWhenSignedIn: number;
  /** The server ended the sign-in. */
  wasSignedOut: boolean;
};

type Parts = {
  db: Database;
  server: Server;
  keys: Keys;
  login: Login;
  guest: Login;
  now?: () => number;
};

/** Free seconds of an account, only for the words on the screen. The server decides. */
const ACCOUNT_FREE_SECONDS = 600;

/** Who is recording and with which minutes. Works offline; the server is told when it can be reached. */
export class Account {
  private state: AccountState | null = null;
  private person: Person | null = null;
  private wasSignedOut = false;
  private readonly listeners = new Set<() => void>();
  /** One thing at a time, in order. Null until the first, which always comes after `start`. */
  private last: Promise<unknown> | null = null;
  private shows = 0;
  private waitingRefresh: Promise<void> | null = null;
  private readonly now: () => number;

  constructor(private readonly parts: Parts) {
    this.now = parts.now ?? Date.now;
  }

  get = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  /** Returns what stops listening. */
  open(): () => void {
    const stop = libraryVersion.subscribe(() => {
      if (this.state) void this.show();
    });
    void this.refresh();
    return stop;
  }

  private async start() {
    const { db, keys, login } = this.parts;
    if (await store.isNewInstall(db)) {
      // On iPhone the sign-in outlives the app, and the phone may have changed hands.
      await login.leave();
      await forgetPerson(keys);
      const before = await readUse(keys);
      await store.startPhone(db, before ?? { month: monthOf(this.now()), guest: 0, other: 0 });
    }
    this.person = await readPerson(keys);
    await this.show();
  }

  /** Who pays for a session that starts now. */
  payer(): Payer {
    return { owner: this.person?.id ?? GUEST, unlimited: this.state?.unlimited ?? false };
  }

  /** Sends what is waiting and asks for the balance. Trouble is only told to who asks for it. */
  refresh = (): Promise<void> => {
    this.waitingRefresh ??= this.inOrder(() => {
      this.waitingRefresh = null;
      return this.sync();
    });
    const work = this.waitingRefresh;
    work.catch(() => {});
    return work;
  };

  /** Prices, purchases and ads need the server to know this guest. */
  meetGuest = () =>
    this.inOrder(async () => {
      if (!this.person && !(await this.parts.guest.exists())) await this.parts.guest.asGuest();
      await this.sync();
    });

  sendCode = (email: string) => this.parts.login.sendCode(email);
  checkCode = (email: string, code: string) => this.signIn(() => this.parts.login.checkCode(email, code));
  withGoogle = (open: OpenPage) => this.signIn(() => this.parts.login.withGoogle(open));

  /** False when the person changed their mind. */
  private async signIn(prove: () => Promise<Person | null>): Promise<boolean> {
    const signedIn = await this.inOrder(async () => {
      const person = await prove();
      if (!person) return false;
      await savePerson(this.parts.keys, person);
      this.person = person;
      this.wasSignedOut = false;
      await this.show();
      return true;
    });
    if (signedIn) void this.refresh();
    return signedIn;
  }

  goOnAsGuest = () => store.goOnAsGuest(this.parts.db);

  signOut = () => this.inOrder(() => this.leave());

  /** The account, or everything the server has about this guest. Clips are not touched. */
  deleteEverything = () =>
    this.inOrder(async () => {
      const { db, server, login, guest } = this.parts;
      const owner = this.person?.id ?? GUEST;
      const who = this.person ? login : guest;
      try {
        await ask(server, '/me', { method: 'DELETE', token: await who.token() });
      } catch (error) {
        // Already gone, for example when an earlier answer got lost.
        if (wordOf(error) !== 'signed_out') throw error;
      }
      await store.forgetOwner(db, owner, this.now());
      if (this.person) await this.leave();
      else await guest.leave();
      await this.show();
    });

  private async leave(byServer = false) {
    const { db, keys, login } = this.parts;
    const gone = this.person;
    await forgetPerson(keys);
    this.person = null;
    this.wasSignedOut = byServer;
    await login.leave();
    if (gone) await store.forgetBalance(db, gone.id);
    await this.show();
  }

  private async sync() {
    const { db, server, login, guest } = this.parts;
    const person = this.person;
    if (person) {
      try {
        await this.handOver(person);
        await this.send(person.id, login);
      } catch (error) {
        if (wordOf(error) !== 'signed_out') throw error;
        await this.leave(true);
      }
    } else if (await guest.exists()) {
      try {
        await this.send(GUEST, guest);
      } catch (error) {
        if (wordOf(error) !== 'signed_out') throw error;
        await this.loseGuest();
      }
    } else {
      const { guestFreeSeconds } = (await ask(server, '/settings')) as { guestFreeSeconds?: unknown };
      if (typeof guestFreeSeconds === 'number') await store.setGuestFreeSeconds(db, guestFreeSeconds);
    }
    await this.show();
  }

  /** The server has no such guest any more. A new one is made when next needed. */
  private async loseGuest() {
    await store.forgetGuest(this.parts.db);
    await this.parts.guest.leave();
  }

  /** What was recorded as a guest becomes the account's. Repeating any part of it changes nothing. */
  private async handOver(person: Person) {
    const { db, guest } = this.parts;
    const joined = (await guest.exists()) && (await this.joinGuest());
    await store.handOver(db, person.id, joined, this.now());
    if (joined) await guest.leave();
  }

  /** False when the server knows no such guest, so the phone tells the account itself. */
  private async joinGuest(): Promise<boolean> {
    const { server, login, guest } = this.parts;
    try {
      await this.send(GUEST, guest);
    } catch (error) {
      // Perhaps the guest joined before and the answer got lost. Joining again says so.
      if (wordOf(error) !== 'signed_out') throw error;
    }
    const join = async () => {
      const guestToken = await guest.token().catch((error: unknown) => {
        // "Signed out" must not end the account's own sign-in.
        throw wordOf(error) === 'signed_out' ? new Trouble('not_a_guest') : error;
      });
      await ask(server, '/merge-guest', { method: 'POST', body: { guestToken }, token: await login.token() });
    };
    if (!(await guest.exists())) return false;
    try {
      await join().catch(async (error: unknown) => {
        if (wordOf(error) !== 'guest_token_expired') throw error;
        await guest.renew();
        await join();
      });
      return true;
    } catch (error) {
      if (wordOf(error) !== 'not_a_guest') throw error;
      await this.loseGuest();
      return false;
    }
  }

  private async send(owner: string, who: Login) {
    const { db, server } = this.parts;
    const token = await who.token();
    const start = owner === GUEST ? await store.guestStart(db, this.now()) : null;
    if (start) {
      const { seconds, otherSeconds } = start;
      const answer = await ask(server, '/guest-start', { method: 'POST', body: { seconds, otherSeconds, ads: 0 }, token });
      await store.guestArrived(db, readBalance(answer), this.now());
    }
    for (;;) {
      const runs = (await store.unsentRuns(db, owner, true)).slice(0, RUNS_AT_ONCE);
      const body = {
        runs: runs.map(({ id, seconds, startedAt }) => ({ id, seconds, startedAt: new Date(startedAt).toISOString() })),
      };
      const answer =
        runs.length > 0
          ? await ask(server, '/usage', { method: 'POST', body, token })
          : await ask(server, '/me', { token });
      const balance = readBalance(answer);
      // Refused ones too: sending them again would not help.
      await store.saveAnswer(db, owner, balance, runs.map(({ id }) => id), this.now());
      if (runs.length < RUNS_AT_ONCE) return;
    }
  }

  private async show() {
    const turn = (this.shows += 1);
    const { db, keys, guest } = this.parts;
    const now = this.now();
    const { use, guestFreeSeconds, goesOnAsGuest, recordedBefore } = await store.readPhone(db, now);
    const owner = this.person?.id ?? GUEST;
    const last = await store.lastBalance(db, owner);
    const onlyHere: Balance | null = this.person
      ? null
      : {
          freeLeft: Math.max(0, guestFreeSeconds - use.guest - use.other),
          extraLeft: 0,
          renewsAt: monthOf(now, 1),
          freeAllowance: guestFreeSeconds,
          unlimitedUntil: null,
          willRenew: false,
        };
    const balance = last ? balanceNow(last, await store.unsentRuns(db, owner), now) : onlyHere;
    const signedIn = this.person !== null;
    const guestOnServer = !signedIn && (await guest.exists());
    if (turn !== this.shows) return; // A later one knows more.
    this.state = {
      person: this.person,
      balance,
      unlimited: balance !== null && isUnlimited(balance, now),
      shouldAskToSignIn: !signedIn && !goesOnAsGuest && recordedBefore,
      guestOnServer,
      // After signing out, the account may have none left either.
      moreWhenSignedIn: signedIn || use.other > 0 ? 0 : Math.max(0, ACCOUNT_FREE_SECONDS - guestFreeSeconds),
      wasSignedOut: this.wasSignedOut,
    };
    this.listeners.forEach((listener) => listener());
    await saveUse(keys, use);
  }

  private inOrder<T>(task: () => Promise<T>): Promise<T> {
    this.last ??= this.start().catch((error: unknown) => console.warn('Could not open the account', error));
    const work = this.last.then(task);
    this.last = work.catch(() => {});
    return work;
  }
}
