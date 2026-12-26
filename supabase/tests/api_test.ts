import { assert, assertEquals } from '@std/assert';
import { createLocalJWKSet, errors, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { Webhook } from 'standardwebhooks';

import { createApi, type Parts } from '../functions/api/api.ts';
import { readSettings } from '../functions/api/settings.ts';
import * as t from './database.ts';

const test = (name: string, fn: () => Promise<void>) =>
  Deno.test({ name, fn, sanitizeOps: false, sanitizeResources: false });

const SUPABASE = 'https://test.supabase.co';
const HOOK_SECRET = 'whsec_' + btoa('a secret only for these tests');
const settings = readSettings({
  SUPABASE_URL: SUPABASE,
  SUPABASE_DB_URL: 'unused',
  SUPABASE_SECRET_KEYS: '{"default":"sb_secret_test"}',
  SEND_CODE_SECRET: `v1,${HOOK_SECRET}`,
  SCRAMBLE_KEY: 'x'.repeat(32),
  RESEND_KEY: 'resend',
  EMAIL_FROM: 'Clipterval <codes@example.com>',
  OWNER_EMAIL: 'owner@example.com',
  WEB_ORIGIN: 'https://clipterval.example',
});

const { publicKey, privateKey } = await generateKeyPair('ES256');
const stranger = await generateKeyPair('ES256');
const keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), alg: 'ES256' }] });

type Claims = { issuer?: string; audience?: string; expires?: string; key?: CryptoKey };
const tokenFor = (person: string, { issuer, audience, expires, key }: Claims = {}) =>
  new SignJWT({ role: 'authenticated' })
    .setProtectedHeader({ alg: 'ES256' })
    .setSubject(person)
    .setIssuer(issuer ?? `${SUPABASE}/auth/v1`)
    .setAudience(audience ?? 'authenticated')
    .setExpirationTime(expires ?? '1h')
    .sign(key ?? privateKey);

/** What our server sent to others, and what they answer. */
const world = (
  answer: (url: string, body: Record<string, unknown>) => Response | Promise<Response> = () =>
    Response.json({}),
  findKey: Parts['keys'] = keys,
) => {
  const sent: { url: string; body: Record<string, unknown>; headers: Headers }[] = [];
  const send: Parts['send'] = async (url, options) => {
    const body = JSON.parse(String(options?.body));
    sent.push({ url: String(url), body, headers: new Headers(options?.headers) });
    return await answer(String(url), body);
  };
  const later: Promise<void>[] = [];
  const api = createApi({
    ...settings,
    db: t.db,
    keys: findKey,
    send,
    finishLater: (work) => void later.push(work),
  });
  const ask = async (
    name: string,
    { token, body, headers }: { token?: string; body?: unknown; headers?: HeadersInit } = {},
  ) => {
    const [method, path] = name.split(' ');
    const response = await api(
      new Request(`https://x.example/api${path}`, {
        method,
        headers: { ...(token && { authorization: `Bearer ${token}` }), ...headers },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      }),
    );
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null, headers: response.headers };
  };
  return { ask, sent, later: () => Promise.all(later) };
};
const { ask } = world();
const now = () => new Date().toISOString();

const SIGNED_IN = ['GET /me', 'POST /guest-start', 'POST /usage', 'POST /merge-guest', 'DELETE /me'];

test('every signed-in request refuses no token, a false one, an old one and one for something else', async () => {
  const person = await t.newPerson({ at: now() });
  const bad = [
    undefined,
    'nonsense',
    await tokenFor(person, { key: stranger.privateKey }),
    await tokenFor(person, { expires: '-1m' }),
    await tokenFor(person, { issuer: 'https://other.supabase.co/auth/v1' }),
    await tokenFor(person, { audience: 'anon' }),
    // The older public app key is signed with a shared secret.
    await new SignJWT({ sub: person, aud: 'authenticated', iss: `${SUPABASE}/auth/v1` })
      .setProtectedHeader({ alg: 'HS256' }).setExpirationTime('1h').sign(
        new TextEncoder().encode('x'.repeat(32)),
      ),
  ];
  for (const name of SIGNED_IN) {
    for (const token of bad) {
      const { status, body } = await ask(name, { token, body: name.startsWith('GET') ? undefined : {} });
      assertEquals([status, body], [401, { error: 'signed_out' }], name);
    }
  }
  assertEquals((await t.db`select from auth.users where id = ${person}`).length, 1);
});

test('a deleted person is signed out everywhere, also with a token that still works', async () => {
  const person = await t.newPerson({ at: now() });
  const token = await tokenFor(person);
  assertEquals((await ask('DELETE /me', { token })).status, 204);
  const good: Record<string, unknown> = {
    'POST /guest-start': { seconds: 0, otherSeconds: 0, ads: 0 },
    'POST /usage': { runs: [t.run(60, now())] },
    'POST /merge-guest': { guestToken: await tokenFor(await t.newPerson({ guest: true, at: now() })) },
  };
  for (const name of SIGNED_IN) {
    assertEquals((await ask(name, { token, body: good[name] })).body, { error: 'signed_out' }, name);
  }
});

test('a session is taken from the balance, and nobody can name another person', async () => {
  const [ana, ben] = [await t.newPerson({ at: now() }), await t.newPerson({ at: now() })];
  const { body } = await ask('POST /usage', {
    token: await tokenFor(ana),
    body: { runs: [t.run(120, now())], user_id: ben, person: ben },
  });
  assertEquals([body.freeLeft, body.refused], [480, []]);
  assertEquals((await ask('GET /me', { token: await tokenFor(ben) })).body.freeLeft, 600);
});

test('a bad run is refused by itself, and too many or none refuse the message', async () => {
  const token = await tokenFor(await t.newPerson({ at: now() }));
  const [zero, long, dated] = [t.run(0, now()), t.run(86_401, now()), t.run(60, 'yesterday')];
  const { body } = await ask('POST /usage', {
    token,
    body: { runs: [t.run(60, now()), zero, long, dated, { ...t.run(60, now()), id: 'x' }, null, 7] },
  });
  assertEquals([body.freeLeft, body.refused], [540, [zero.id, long.id, dated.id, 'x']]);
  const many = Array.from({ length: 101 }, () => t.run(1, now()));
  for (const wrong of [{ runs: many }, { runs: [] }, {}, 'not json', '"' + 'x'.repeat(70_000) + '"']) {
    assertEquals((await ask('POST /usage', { token, body: wrong })).status, 400);
  }
});

test("a guest starts and joins; a false guest token, or an account's, is refused", async () => {
  const [account, other, guest] = [
    await t.newPerson({ at: now() }),
    await t.newPerson({ at: now() }),
    await t.newPerson({ guest: true, at: now() }),
  ];
  const token = await tokenFor(account);
  const guestToken = await tokenFor(guest);
  const start = await ask('POST /guest-start', {
    token: guestToken,
    body: { seconds: 60, otherSeconds: 0, ads: 0 },
  });
  assertEquals([start.body.guest, start.body.freeLeft], [true, 240]);
  for (const wrong of [await tokenFor(guest, { key: stranger.privateKey }), await tokenFor(other), 'x']) {
    assertEquals((await ask('POST /merge-guest', { token, body: { guestToken: wrong } })).body, {
      error: 'not_a_guest',
    });
  }
  assertEquals((await ask('POST /merge-guest', { token, body: { guestToken } })).body.freeLeft, 540);
  assertEquals((await ask('POST /merge-guest', { token, body: { guestToken } })).body.freeLeft, 540);
});

test('the 121st request in an hour is refused, for that person only', async () => {
  const [ana, ben] = [await tokenFor(await t.newPerson()), await tokenFor(await t.newPerson())];
  const answers = await Promise.all(Array.from({ length: 121 }, () => ask('GET /me', { token: ana })));
  assertEquals(answers.filter(({ status }) => status === 429).length, 1);
  assertEquals((await ask('GET /me', { token: ben })).status, 200);
});

const signed = (body: unknown, secret = HOOK_SECRET) => {
  const text = JSON.stringify(body);
  const [id, at] = [crypto.randomUUID(), new Date()];
  return {
    body: text,
    headers: {
      'webhook-id': id,
      'webhook-timestamp': String(Math.floor(at.getTime() / 1000)),
      'webhook-signature': new Webhook(secret).sign(id, at, text),
    },
  };
};
const emailFor = (action = 'magiclink') => ({
  user: { email: 'ana@example.com' },
  email_data: { token: '123456', email_action_type: action },
});

test('a code is sent only when Supabase signed the request, and only for signing in', async () => {
  const { ask, sent } = world();
  assertEquals((await ask('POST /send-code', { body: emailFor() })).status, 401);
  assertEquals(
    (await ask('POST /send-code', signed(emailFor(), 'whsec_' + btoa('another secret')))).status,
    401,
  );
  assertEquals(
    (await ask('POST /send-code', { ...signed(emailFor()), body: emailFor('signup') })).status,
    401,
  );
  assertEquals((await ask('POST /send-code', signed(emailFor('recovery')))).status, 400);
  assertEquals(sent.length, 0);
  assertEquals((await ask('POST /send-code', signed(emailFor()))).status, 200);
  assertEquals([sent.length, sent[0].body.to], [1, ['ana@example.com']]);
  assert(String(sent[0].body.text).includes('123456'));
});

test('the owner is warned at the 50th and 75th email of the day, and a refused email is an error', async () => {
  await t.db`delete from private.request_counts where request = 'email'`;
  const { ask, sent, later } = world();
  for (let email = 0; email < 76; email++) await ask('POST /send-code', signed(emailFor()));
  await later();
  const warnings = sent.filter(({ body }) => String(body.to) === 'owner@example.com');
  assertEquals([warnings.length, sent.length], [2, 78]);
  const full = world(() => Response.json({}, { status: 429 }));
  assertEquals((await full.ask('POST /send-code', signed(emailFor()))).status, 500);
});

test('trouble with the sign-in keys signs nobody out, and gives up no guest', async () => {
  const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
  const token = await tokenFor(account);
  const offline = world(undefined, () => Promise.reject(new errors.JWKSTimeout()));
  assertEquals((await offline.ask('GET /me', { token })).body, { error: 'server_error' });
  const guestToken = await tokenFor(guest);
  let asked = 0;
  const half = world(
    undefined,
    (...from) => asked++ ? Promise.reject(new TypeError('offline')) : keys(...from),
  );
  const join = { token, body: { guestToken } };
  assertEquals((await half.ask('POST /merge-guest', join)).body, { error: 'server_error' });
});

test('a guest token that is too old can be renewed, and a guest that is gone signs nobody out', async () => {
  const [account, guest] = [await t.newPerson(), await t.newPerson({ guest: true })];
  const token = await tokenFor(account);
  const join = async (guestToken: string) =>
    (await ask('POST /merge-guest', { token, body: { guestToken } })).body.error;
  assertEquals(await join(await tokenFor(guest, { expires: '-1m' })), 'guest_token_expired');
  assertEquals(await join('nonsense'), 'not_a_guest');
  const guestToken = await tokenFor(guest);
  await t.db`delete from auth.users where id = ${guest}`;
  assertEquals(await join(guestToken), 'not_a_guest');
  assertEquals((await ask('GET /me', { token })).status, 200);
});

test('one person cannot fill the database with runs, and an impossible date stops only its own run', async () => {
  const token = await tokenFor(await t.newPerson());
  const run = (startedAt = now()) => ({ id: crypto.randomUUID(), seconds: 1, startedAt });
  const send = (runs: unknown[]) => ask('POST /usage', { token, body: { runs } });
  assertEquals((await send([run('0000-01-01T00:00:00Z'), run()])).body.freeLeft, 599);
  const hundred = () => Array.from({ length: 100 }, () => run());
  assertEquals((await send(hundred())).status, 200);
  assertEquals((await send(hundred())).status, 200);
  assertEquals((await send(hundred())).status, 429);
  assertEquals((await ask('GET /me', { token })).status, 200);
});

test('asking for deletion answers the same, whether or not there is an account', async () => {
  const known = world();
  const unknown = world(() => Response.json({ code: 'otp_disabled' }, { status: 422 }));
  const broken = world(() => Promise.reject(new Error('offline')));
  const slow = world(() => new Promise((done) => setTimeout(() => done(Response.json({})), 2000)));
  const answers = await Promise.all([known, unknown, broken, slow].map(async ({ ask }, index) => {
    const started = Date.now();
    const { status, body } = await ask('POST /deletion/request', {
      body: { email: `p${index}@example.com` },
    });
    const took = Date.now() - started;
    assert(took >= 990 && took < 1700, `${took} ms`);
    return { status, body };
  }));
  for (const answer of answers) assertEquals(answer, { status: 200, body: {} });
  assertEquals(known.sent[0].body, { email: 'p0@example.com', create_user: false });
  await Promise.all([known, unknown, broken, slow].map(({ later }) => later()));
});

test('a web page deletes only the account that the code signs in to, and guessing stops', async () => {
  const [person, bystander] = [await t.newPerson(), await t.newPerson()];
  const token = await tokenFor(person);
  const { ask } = world((_, body) =>
    body.token === '123456'
      ? Response.json({ access_token: token })
      : Response.json({ code: 'otp_expired' }, { status: 403 })
  );
  const confirm = (email: string, code: string) => ask('POST /deletion/confirm', { body: { email, code } });
  assertEquals((await confirm('a@example.com', '000000')).body, { error: 'wrong_code' });
  assertEquals((await confirm('a@example.com', '123456')).status, 200);
  const left = await t.db`select id from auth.users where id in (${person}, ${bystander})`;
  assertEquals(left.map(({ id }) => id), [bystander]);
  for (let guess = 0; guess < 5; guess++) await confirm('b@example.com', '000000');
  assertEquals((await confirm(' B@example.com', '123456')).status, 429);
  const kept = await t.db`select who from private.request_counts where who !~ '^([0-9a-f]{64}|everyone)$'`;
  assertEquals(kept.length, 0);
});

test('a stranger can block nobody from deleting, and limits hold for each visitor', async () => {
  const token = await tokenFor(await t.newPerson());
  const { ask, sent } = world((_, body) =>
    body.token === '123456' ? Response.json({ access_token: token }) : Response.json({}, { status: 403 })
  );
  const from = (address: string, email: string, code: string) =>
    ask('POST /deletion/confirm', { body: { email, code }, headers: { 'x-forwarded-for': address } });
  for (let guess = 0; guess < 8; guess++) await from('6.6.6.6', 'ana@example.com', '000000');
  assertEquals((await from('6.6.6.6', 'ana@example.com', '000000')).status, 429);
  assertEquals((await from('1.2.3.4', 'ana@example.com', '123456')).status, 200);
  assertEquals(sent.at(-1)?.headers.get('sb-forwarded-for'), '1.2.3.4');

  const requested = (email: string) =>
    ask('POST /deletion/request', { body: { email }, headers: { 'x-forwarded-for': '7.7.7.7' } });
  const same = await Promise.all(Array.from({ length: 4 }, () => requested('c@example.com')));
  assertEquals(same.map(({ status }) => status).sort(), [200, 200, 200, 429]);
  const many = await Promise.all(
    Array.from({ length: 20 }, (_, index) => requested(`many${index}@example.com`)),
  );
  assertEquals(many.filter(({ status }) => status === 429).length, 4);
});

test('a busy or broken sign-in service is not shown as a wrong code', async () => {
  const answers = await Promise.all([429, 503].map(async (status) => {
    const { ask } = world(() => Response.json({}, { status }));
    const body = { email: `busy${status}@example.com`, code: '123456' };
    return (await ask('POST /deletion/confirm', { body })).body.error;
  }));
  assertEquals(answers, ['too_many_requests', 'server_error']);
});

test('only our web page may call from a browser, and only to delete', async () => {
  const web = await ask('OPTIONS /deletion/request');
  assertEquals([web.status, web.headers.get('access-control-allow-origin')], [
    204,
    'https://clipterval.example',
  ]);
  const app = await ask('GET /settings');
  assertEquals([app.body, app.headers.get('access-control-allow-origin')], [{ guestFreeSeconds: 300 }, null]);
  for (const name of ['GET /toString', 'POST /me', 'GET /', 'OPTIONS /me']) {
    assertEquals((await ask(name)).status, 404);
  }
});

test('nothing personal is written to the log when something breaks', async () => {
  const lines: string[] = [];
  const old = console.error;
  console.error = (line: string) => void lines.push(line);
  try {
    const { ask } = world(() => Promise.reject(new Error('could not reach ana@example.com')));
    assertEquals((await ask('POST /send-code', signed(emailFor()))).body, { error: 'server_error' });
  } finally {
    console.error = old;
  }
  assertEquals(lines, ['{"request":"POST /send-code","reason":"Error"}']);
});

test('a missing setting stops the server and names it, without showing any value', async () => {
  let said = '';
  try {
    readSettings({ SUPABASE_URL: SUPABASE, RESEND_KEY: 'very-secret', SCRAMBLE_KEY: 'too-short-secret' });
  } catch (error) {
    said = String(error);
  }
  assert(said.includes('SCRAMBLE_KEY') && said.includes('OWNER_EMAIL') && !said.includes('secret'));
  await Promise.resolve();
});
