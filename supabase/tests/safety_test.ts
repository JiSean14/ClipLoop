import { assert, assertEquals, assertRejects } from '@std/assert';
import * as t from './database.ts';

const { MINUTE, NOW } = t;
const test = (name: string, fn: () => Promise<void>) =>
  Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false });

test('the public key and a signed-in person can use none of our tables and functions', async () => {
  const tables = await t.db`select tablename as name from pg_tables where schemaname = 'private'`;
  const functions = await t.db`
    select p.oid::regprocedure::text as name from pg_proc p where p.pronamespace = 'private'::regnamespace`;
  assert(tables.length >= 11 && functions.length >= 20);
  for (const role of ['anon', 'authenticated']) {
    const [{ schema }] = await t.db`select has_schema_privilege(${role}, 'private', 'usage') as schema`;
    assertEquals(schema, false);
    for (const { name } of tables) {
      const [{ any }] = await t.db`
        select has_table_privilege(${role}, ${'private.' + name}, 'select, insert, update, delete') as any`;
      assertEquals(any, false, `${role} on ${name}`);
    }
    for (const { name } of functions) {
      const [{ any }] = await t
        .db`select has_function_privilege(${role}, ${name}::regprocedure, 'execute') as any`;
      assertEquals(any, false, `${role} on ${name}`);
    }
    await assertRejects(
      () =>
        t.db.begin(async (sql) => {
          await sql.unsafe(`set local role ${role}`);
          await sql`select * from private.balances`;
        }),
      Error,
      'permission denied',
    );
  }
});

test('a function or table added later is closed too', async () => {
  await t.db.begin(async (sql) => {
    await sql`create function private.later() returns int language sql as 'select 1'`;
    await sql`create table private.later_table (id int)`;
    const [row] = await sql`
      select has_function_privilege('anon', 'private.later()', 'execute') as run,
        has_table_privilege('anon', 'private.later_table', 'select') as read`;
    assertEquals([row.run, row.read], [false, false]);
    await sql`drop function private.later()`;
    await sql`drop table private.later_table`;
  });
});

test('deleting an account removes every trace, with the guests that joined it', async () => {
  const [account, guest, other] = [
    await t.newPerson(),
    await t.newPerson({ guest: true }),
    await t.newPerson(),
  ];
  await t.guestStart(guest, MINUTE);
  await t.buyPack(guest, crypto.randomUUID());
  await t.watched(await t.askForAd(guest));
  await t.subscribe(guest, '2026-12-01T00:00:00Z', NOW);
  await t.sendRuns(guest, [t.run(MINUTE)]);
  await t.db`insert into private.billing_customers values (${'customer ' + guest}, ${guest})`;
  await t.merge(account, guest);
  await t.db`select private.may_ask(${account}, 'usage', 10)`;
  await t.buyPack(other, crypto.randomUUID());
  const [{ email }] = await t.db`select email from auth.users where id = ${account}`;

  const [{ customers }] = await t.db`select private.delete_person(${account}) as customers`;
  assertEquals(customers, ['customer ' + guest]);

  const everything = await t.db`
    select format('%I.%I', schemaname, tablename) as name from pg_tables where schemaname in ('private', 'auth')`;
  for (const { name } of everything) {
    const rows = await t.db.unsafe(`select row_to_json(x)::text as text from ${name} x`);
    for (const { text } of rows) {
      for (const trace of [account, guest, email]) assert(!text.includes(trace), name);
    }
  }
  assertEquals(await t.left(other), { free: 10, extra: 60 });
});

test('a deleted person gets signed_out, and no late request brings them back', async () => {
  const person = await t.newPerson();
  await t.db`select private.delete_person(${person})`;
  await assertRejects(() => t.sendRuns(person, [t.run(MINUTE)]), Error, 'signed_out');
  await assertRejects(() => t.balance(person), Error, 'signed_out');
  await assertRejects(() => t.askForAd(person), Error, 'signed_out');
  assertEquals((await t.db`select from private.balances where user_id = ${person}`).length, 0);
});

test('the daily job removes only what has expired', async () => {
  const old = '2026-09-01T00:00:00Z';
  const guest = () => t.newPerson({ guest: true, at: old });
  const [unused, seen, paid, subscribed, recorded, account] = [
    await guest(),
    await guest(),
    await guest(),
    await guest(),
    await guest(),
    await t.newPerson({ at: old }),
  ];
  await t
    .db`insert into auth.sessions (user_id, updated_at, refreshed_at) values (${unused}, ${old}, ${old}), (${seen}, ${old}, ${NOW})`;
  const pack = crypto.randomUUID();
  await t.buyPack(paid, pack);
  await t.refund(pack);
  await t.subscribe(subscribed, old, '2026-10-01T00:00:00Z');
  await t.sendRuns(recorded, [t.run(MINUTE)]);
  const [fresh, waited] = [await guest(), await guest()];
  await t.merge(account, fresh, '2026-12-01T00:00:00Z');
  await t.merge(account, waited, '2026-11-01T00:00:00Z');
  await t.sendRuns(account, [t.run(MINUTE, '2025-12-25T00:00:00Z'), t.run(MINUTE)]);

  await t.db`select private.clean_up(${NOW})`;
  const kept = async (ids: string[]) =>
    (await t.db`select id from auth.users where id = any(${ids})`).map((row) => row.id).sort();
  assertEquals(
    await kept([unused, seen, paid, subscribed, recorded, account, fresh, waited]),
    [seen, paid, subscribed, recorded, account, fresh].sort(),
  );
  await t.db`select private.clean_up('2027-02-01T00:00:00Z')`;
  assertEquals((await t.db`select from private.usage where user_id = ${account}`).length, 1);
});

test('the name and photo from Google are removed at every sign-in, and the rest stays', async () => {
  const sent = {
    sub: '12',
    email: 'a@example.com',
    email_verified: true,
    name: 'Ana',
    full_name: 'Ana',
    avatar_url: 'x',
    picture: 'x',
  };
  const kept = { sub: '12', email: 'a@example.com', email_verified: true };
  const person = await t.newPerson();
  await t
    .db`insert into auth.identities (user_id, provider, provider_id, identity_data) values (${person}, 'google', '12', ${
    t.db.json(sent)
  })`;
  for (let signIn = 0; signIn < 2; signIn++) {
    await t.db.begin(async (sql) => {
      await sql`set local role supabase_auth_admin`;
      await sql`update auth.users set raw_user_meta_data = ${sql.json(sent)} where id = ${person}`;
      await sql`update auth.identities set identity_data = ${sql.json(sent)} where user_id = ${person}`;
    });
    const [row] = await t.db`
      select u.raw_user_meta_data as a, i.identity_data as b from auth.users u join auth.identities i on i.user_id = u.id
      where u.id = ${person}`;
    assertEquals([row.a, row.b], [kept, kept]);
  }
});

test('requests are counted for each person, request and hour', async () => {
  const [ana, ben] = [crypto.randomUUID(), crypto.randomUUID()];
  const ask = async (who: string, what: string, at: string) =>
    (await t.db`select private.may_ask(${who}, ${what}, 2, ${at}) as ok`)[0].ok;
  assertEquals([await ask(ana, 'a', NOW), await ask(ana, 'a', NOW), await ask(ana, 'a', NOW)], [
    true,
    true,
    false,
  ]);
  assertEquals([
    await ask(ben, 'a', NOW),
    await ask(ana, 'b', NOW),
    await ask(ana, 'a', '2026-12-20T13:00:00Z'),
  ], [true, true, true]);
});
