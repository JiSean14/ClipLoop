import { assert, assertEquals, assertRejects } from '@std/assert';
import * as t from './database.ts';

const { MINUTE } = t;
const test = (name: string, fn: () => Promise<void>) =>
  Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false });
const refused = (word: string, what: () => PromiseLike<unknown>) =>
  assertRejects(async () => await what(), Error, word);

// The examples from the architecture, "Minutes".

test('a guest uses 3 minutes and signs in, message sent twice: 7 left', async () => {
  const account = await t.newPerson();
  const month = t.run(3 * MINUTE);
  await t.sendRuns(account, [month]);
  await t.sendRuns(account, [month]);
  assertEquals(await t.left(account), { free: 7, extra: 0 });
});

test('a guest uses 4, then a 3-minute session, and signs in: 5 left', async () => {
  const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
  await t.guestStart(guest, 4 * MINUTE);
  await t.sendRuns(guest, [t.run(3 * MINUTE)]);
  assertEquals(await t.left(guest), { free: 0, extra: 0 });
  await t.merge(account, guest);
  assertEquals(await t.left(account), { free: 5, extra: 0 });
});

test('a guest buys a pack, uses 6 and signs in, merge repeated, then a refund reported twice', async () => {
  const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
  const pack = crypto.randomUUID();
  await t.guestStart(guest);
  await t.buyPack(guest, pack);
  await t.sendRuns(guest, [t.run(6 * MINUTE)]);
  const first = await t.merge(account, guest);
  assertEquals(await t.merge(account, guest), first);
  assertEquals(await t.left(account), { free: 5, extra: 59 });
  await t.refund(pack);
  await t.refund(pack);
  assertEquals(await t.left(account), { free: 5, extra: 0 });
});

test('an account uses 8 and signs out: 0 as a guest, 2 on signing back in', async () => {
  const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
  await t.sendRuns(account, [t.run(8 * MINUTE)]);
  await t.guestStart(guest, 0, 8 * MINUTE);
  assertEquals(await t.left(guest), { free: 0, extra: 0 });
  await t.merge(account, guest);
  assertEquals(await t.left(account), { free: 2, extra: 0 });
});

test('1 minute left, a 3-minute session, then a pack: 60 left', async () => {
  const account = await t.newPerson();
  await t.sendRuns(account, [t.run(9 * MINUTE)]);
  await t.sendRuns(account, [t.run(3 * MINUTE)]);
  await t.buyPack(account, crypto.randomUUID());
  assertEquals(await t.left(account), { free: 0, extra: 60 });
});

test('the same session, but sent in January after the pack: 10 free and 58 extra', async () => {
  const account = await t.newPerson();
  const january = '2027-01-03T00:00:00Z';
  await t.sendRuns(account, [t.run(9 * MINUTE)]);
  await t.buyPack(account, crypto.randomUUID(), january);
  await t.sendRuns(account, [t.run(3 * MINUTE)], january);
  assertEquals(await t.left(account, january), { free: 10, extra: 58 });
});

test('a subscription that ends during a session covers all of it, and the next one costs minutes', async () => {
  const account = await t.newPerson();
  await t.subscribe(account, '2026-12-01T00:00:00Z', '2026-12-10T10:00:00Z');
  await t.sendRuns(account, [t.run(3 * MINUTE, '2026-12-10T09:59:00Z')]);
  assertEquals(await t.left(account), { free: 10, extra: 0 });
  await t.sendRuns(account, [t.run(3 * MINUTE, '2026-12-10T10:00:00Z')]);
  assertEquals(await t.left(account), { free: 7, extra: 0 });
});

test('a guest watches 5 ads and signs in: 15 extra and no sixth ad', async () => {
  const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
  await t.guestStart(guest);
  for (let ad = 0; ad < 5; ad++) assert(await t.watched(await t.askForAd(guest)));
  await refused('ad_limit', () => t.askForAd(guest));
  await t.merge(account, guest);
  assertEquals(await t.left(account), { free: 10, extra: 15 });
  await refused('ad_limit', () => t.askForAd(account));
});

// Runs.

test('a run dated in the future, or over 12 months ago, counts as now', async () => {
  const account = await t.newPerson();
  await t.sendRuns(account, [t.run(MINUTE, '2030-01-01T00:00:00Z'), t.run(MINUTE, '2020-01-01T00:00:00Z')]);
  assertEquals(await t.left(account), { free: 8, extra: 0 });
});

test('a month ends at midnight UTC, and the renewal date says so', async () => {
  const account = await t.newPerson();
  await t.sendRuns(account, [t.run(MINUTE, '2026-11-30T23:59:59Z')]);
  assertEquals(await t.left(account), { free: 10, extra: 0 });
  assertEquals((await t.balance(account)).renewsAt, '2027-01-01T00:00:00Z');
});

test('the same run sent ten times at once counts once', async () => {
  const account = await t.newPerson();
  const once = t.run(2 * MINUTE);
  await Promise.all(Array.from({ length: 10 }, () => t.sendRuns(account, [once])));
  assertEquals(await t.left(account), { free: 8, extra: 0 });
});

// Joining an account.

test('a run that both the guest and the account sent is taken once', async () => {
  const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
  const both = t.run(4 * MINUTE);
  await t.guestStart(guest);
  await t.sendRuns(guest, [both]);
  await t.sendRuns(account, [both]);
  await t.merge(account, guest);
  assertEquals(await t.left(account), { free: 6, extra: 0 });
});

test('a guest cannot join a second account, and an account cannot be joined as if it were a guest', async () => {
  const [ana, ben, guest] = [await t.newPerson(), await t.newPerson(), await t.newPerson({ guest: true })];
  await t.buyPack(guest, crypto.randomUUID());
  await t.merge(ana, guest);
  await refused('not_a_guest', () => t.merge(ben, guest));
  await refused('not_a_guest', () => t.merge(ben, ana));
  await refused('not_a_guest', async () => t.merge(await t.newPerson({ guest: true }), ben));
  assertEquals(await t.left(ana), { free: 10, extra: 60 });
  assertEquals(await t.left(ben), { free: 10, extra: 0 });
});

test('a guest that joined an account can do nothing more', async () => {
  const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
  await t.merge(account, guest);
  await refused('signed_out', () => t.sendRuns(guest, [t.run(MINUTE)]));
  await refused('signed_out', () => t.askForAd(guest));
  await refused('signed_out', () => t.buyPack(guest, crypto.randomUUID()));
});

test('two accounts claim one guest at the same moment: only one gets it', async () => {
  const [ana, ben, guest] = [await t.newPerson(), await t.newPerson(), await t.newPerson({ guest: true })];
  await t.buyPack(guest, crypto.randomUUID());
  const results = await Promise.allSettled([t.merge(ana, guest), t.merge(ben, guest)]);
  assertEquals(results.filter((result) => result.status === 'fulfilled').length, 1);
  assertEquals((await t.left(ana)).extra + (await t.left(ben)).extra, 60);
});

test('only a guest can start as a guest, and a repeat changes nothing', async () => {
  const guest = await t.newPerson({ guest: true });
  const first = await t.guestStart(guest, 2 * MINUTE, 1 * MINUTE, 3);
  assertEquals([first.freeLeft, first.adsLeft], [2 * MINUTE, 2]);
  assertEquals(await t.guestStart(guest, 0, 0, 0), first);
  await refused('not_a_guest', async () => t.guestStart(await t.newPerson()));
});

// Packs and ads.

test('a pack is added once, whoever restores it, also after the first owner deleted the account', async () => {
  const [ana, ben] = [await t.newPerson(), await t.newPerson()];
  const pack = crypto.randomUUID();
  assertEquals(await Promise.all([t.buyPack(ana, pack), t.buyPack(ana, pack)]).then((a) => a.sort()), [
    false,
    true,
  ]);
  await t.db`select private.delete_person(${ana})`;
  assertEquals(await t.buyPack(ben, pack), false);
  assertEquals(await t.left(ben), { free: 10, extra: 0 });
});

test('a refund takes the pack from who has it, never below zero, and also counts before the purchase', async () => {
  const account = await t.newPerson();
  const [used, early] = [crypto.randomUUID(), crypto.randomUUID()];
  await t.buyPack(account, used);
  await t.sendRuns(account, [t.run(30 * MINUTE)]);
  await t.refund(used);
  assertEquals(await t.left(account), { free: 0, extra: 0 });
  await t.refund(early);
  assertEquals(await t.buyPack(account, early), false);
});

test('an ad ticket works once and for one hour, and a Google transaction works once', async () => {
  const account = await t.newPerson();
  const [ticket, second, late] = [
    await t.askForAd(account),
    await t.askForAd(account),
    await t.askForAd(account),
  ];
  const transaction = crypto.randomUUID();
  const twice = await Promise.all([t.watched(ticket, transaction), t.watched(ticket)]);
  assertEquals(twice.filter(Boolean).length, 1);
  assertEquals(await t.watched(ticket), false);
  await t.watched(second, transaction);
  assertEquals(await t.watched(late, undefined, '2026-12-20T13:00:01Z'), false);
  assertEquals(await t.watched(crypto.randomUUID()), false);
  assert((await t.left(account)).extra <= 6);
});

test('six open tickets still give five ads, and a subscriber gets none', async () => {
  const account = await t.newPerson();
  const tickets = await Promise.all(Array.from({ length: 6 }, () => t.askForAd(account)));
  await Promise.all(tickets.map((ticket) => t.watched(ticket)));
  assertEquals(await t.left(account), { free: 10, extra: 15 });
  const subscriber = await t.newPerson();
  await t.subscribe(subscriber, '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z');
  await refused('subscribed', () => t.askForAd(subscriber));
});

test('a refunded subscription covers nothing', async () => {
  const account = await t.newPerson();
  await t.subscribe(account, '2026-12-01T00:00:00Z', '2027-01-01T00:00:00Z', 'refunded');
  assertEquals((await t.balance(account)).unlimitedUntil, null);
});

// The same rules once more, written another way, to compare with.
type Purse = { free: number; extra: number };
const take = (purse: Purse, seconds: number) => {
  const fromFree = Math.min(purse.free, seconds);
  purse.free -= fromFree;
  purse.extra = Math.max(0, purse.extra - (seconds - fromFree));
};

test('300 random histories end with exactly the balance the rules give', async () => {
  let seed = 7;
  const pick = (below: number) => (seed = (seed * 48271) % 2147483647) % below;
  const history = async (steps: number[]) => {
    const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
    const [mine, theirs]: Purse[] = [{ free: 10 * MINUTE, extra: 0 }, { free: 5 * MINUTE, extra: 0 }];
    await t.guestStart(guest);
    let joined = false;
    const join = async () => {
      await t.merge(account, guest);
      mine.free = Math.max(0, mine.free - (5 * MINUTE - theirs.free));
      mine.extra += theirs.extra;
      joined = true;
    };
    for (const step of steps) {
      const [who, purse] = joined || step % 2 ? [account, mine] : [guest, theirs];
      if (step % 5 === 0) {
        await t.buyPack(who, crypto.randomUUID());
        purse.extra += 60 * MINUTE;
      } else if (step % 5 === 1 && !joined) {
        await join();
      } else {
        const seconds = 1 + (step % (20 * MINUTE));
        await t.sendRuns(who, [t.run(seconds)]);
        take(purse, seconds);
      }
    }
    if (!joined) await join();
    const { freeLeft, extraLeft } = await t.balance(account);
    assertEquals([freeLeft, extraLeft], [mine.free, mine.extra], `steps: ${steps}`);
  };
  const histories = Array.from({ length: 300 }, () => Array.from({ length: 10 }, () => pick(1_000_000)));
  await Promise.all(histories.map(history));
});
