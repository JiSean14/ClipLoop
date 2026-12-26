import type { JWTVerifyGetKey } from 'jose';
import type { Sql } from 'postgres';
import { Webhook } from 'standardwebhooks';

import * as body from './bodies.ts';
import { codeEmail, sendEmail, WARN_AT, warning } from './emails.ts';
import { guestOf, type PersonId, personOf, tokenIn } from './people.ts';
import { Refusal, refusalFor, ServiceError } from './refusal.ts';
import type { Settings } from './settings.ts';

export type Parts = Settings & {
  db: Sql;
  keys: JWTVerifyGetKey;
  send: typeof fetch;
  finishLater: (work: Promise<void>) => void;
};

const json = (value: unknown, status = 200) => Response.json(value, { status });
/** For work after the answer went out: its trouble only reaches the log. */
const logged = (what: string) => (error: unknown) => void refusalFor(error, what);

const PER_HOUR = 120;
/** Runs are kept for 13 months, so nobody may fill the database with them. A phone sends the rest the next day. */
const RUNS_A_DAY = 300;
/** Our web page always gets its answer after this, whether or not there is an account. */
const SAME_WAIT_MS = 1000;

/** All requests of the agreement in the architecture. Purchases and ads join in pieces 10 and 11. */
export function createApi(parts: Parts) {
  const { db, keys, supabaseUrl, send } = parts;

  /** A keyed hash, so that no person or address is kept in the request counts. */
  const scramble = async (value: string) => {
    const text = new TextEncoder();
    const use = { name: 'HMAC', hash: 'SHA-256' };
    const key = await crypto.subtle.importKey('raw', text.encode(parts.scrambleKey), use, false, ['sign']);
    const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, text.encode(value)));
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  };

  const limit = async (who: string, what: string, most: number, amount = 1, per: 'hour' | 'day' = 'hour') => {
    const scrambled = await scramble(who);
    const [{ ok }] =
      await db`select private.may_ask(${scrambled}, ${what}, ${most}, ${amount}, ${per}) as ok`;
    if (!ok) throw new Refusal('too_many_requests');
  };

  /** The person who asks. Always from the token, never from the request. */
  const asker = async (request: Request, what: string): Promise<PersonId> => {
    const person = await personOf(tokenIn(request), supabaseUrl, keys);
    await limit(`person ${person}`, what, PER_HOUR);
    return person;
  };

  /** Supabase counts the visitor's address for its own limits, instead of ours for everybody. */
  const auth = (path: string, content: unknown, address: string) =>
    send(`${supabaseUrl}/auth/v1/${path}`, {
      method: 'POST',
      headers: { apikey: parts.secretKey, 'sb-forwarded-for': address, 'content-type': 'application/json' },
      body: JSON.stringify(content),
      signal: AbortSignal.timeout(8000),
    });

  /**
   * The strict limit is for one visitor and one email address together, so that nobody can block
   * someone else's. The one for the email address alone is far higher, and only stops guessing.
   */
  const limitVisitor = async (request: Request, what: string, email: string, most: number) => {
    const address = request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? 'unknown';
    await limit(`address ${address}`, what, 20);
    await limit(`address ${address} email ${email}`, what, most);
    await limit(`email ${email}`, what, 60);
    return address;
  };

  const requests: Record<string, (request: Request) => Promise<Response>> = {
    'GET /settings': async () => {
      const [row] = await db`select guest_free_seconds as "guestFreeSeconds" from private.settings`;
      return json(row);
    },

    'POST /guest-start': async (request) => {
      const person = await asker(request, 'guest-start');
      const { seconds, otherSeconds, ads } = body.parse(body.guestStart, await body.textOf(request));
      const [{ balance }] = await db`
        select private.guest_start(${person}, ${seconds}, ${otherSeconds}, ${ads}) as balance`;
      return json(balance);
    },

    'GET /me': async (request) => {
      const person = await asker(request, 'me');
      const [{ balance }] = await db`select private.balance(${person}) as balance`;
      return json(balance);
    },

    'POST /usage': async (request) => {
      const person = await asker(request, 'usage');
      const { runs } = body.parse(body.usage, await body.textOf(request));
      const read = runs.map((sent) => ({ sent, run: body.run.safeParse(sent) }));
      const good = read.flatMap(({ run }) => (run.success ? [run.data] : []));
      const refused = read.flatMap(({ sent, run }) => {
        const named = run.success ? null : body.runId.safeParse(sent);
        return named?.success ? [named.data.id] : [];
      });
      if (good.length > 0) await limit(`person ${person}`, 'runs', RUNS_A_DAY, good.length, 'day');
      const [{ balance }] = await db`select private.record_usage(${person}, ${db.json(good)}) as balance`;
      return json({ ...balance, refused });
    },

    'POST /merge-guest': async (request) => {
      const person = await asker(request, 'merge-guest');
      const { guestToken } = body.parse(body.mergeGuest, await body.textOf(request));
      const guest = await guestOf(guestToken, supabaseUrl, keys);
      const [{ balance }] = await db`select private.merge_guest(${person}, ${guest}) as balance`;
      return json(balance);
    },

    'DELETE /me': async (request) => {
      const person = await asker(request, 'delete');
      await db`select private.delete_person(${person})`;
      return new Response(null, { status: 204 });
    },

    'POST /send-code': async (request) => {
      const text = await body.textOf(request);
      try {
        new Webhook(parts.sendCodeSecret).verify(text, Object.fromEntries(request.headers));
      } catch {
        throw new Refusal('signed_out');
      }
      const { user, email_data } = body.parse(body.emailToSend, text);
      // Only signing in sends email. There are no passwords, invitations or changes of address.
      if (!['signup', 'magiclink'].includes(email_data.email_action_type)) throw new Refusal('bad_request');
      const [{ today }] = await db`select private.count_email() as today`;
      if (WARN_AT.includes(today)) {
        parts.finishLater(
          sendEmail(warning(parts.ownerEmail, today), parts, send).catch(logged('warning email')),
        );
      }
      await sendEmail(codeEmail(user.email, email_data.token), parts, send);
      return json({});
    },

    'POST /deletion/request': async (request) => {
      const { email } = body.parse(body.deletionRequest, await body.textOf(request));
      const address = await limitVisitor(request, 'deletion-request', email, 3);
      const ask = async () => {
        const answer = await auth('otp', { email, create_user: false }, address);
        await answer.body?.cancel();
        // 422 is an address without an account, which is no trouble.
        if (!answer.ok && answer.status !== 422) throw new ServiceError('sign-in', answer.status);
      };
      parts.finishLater(ask().catch(logged('deletion code')));
      await new Promise((done) => setTimeout(done, SAME_WAIT_MS));
      return json({});
    },

    'POST /deletion/confirm': async (request) => {
      const { email, code } = body.parse(body.deletionCode, await body.textOf(request));
      const address = await limitVisitor(request, 'deletion-confirm', email, 5);
      const answer = await auth('verify', { type: 'email', email, token: code }, address);
      const signedIn: unknown = await answer.json().catch(() => null);
      if (answer.status === 429) throw new Refusal('too_many_requests');
      if (answer.status >= 500) throw new ServiceError('sign-in', answer.status);
      if (!answer.ok || typeof signedIn !== 'object' || signedIn === null || !('access_token' in signedIn)) {
        throw new Refusal('wrong_code');
      }
      const person = await personOf(String(signedIn.access_token), supabaseUrl, keys);
      await db`select private.delete_person(${person})`;
      return json({});
    },
  };

  /** Only our own web page may call from a browser, and only for this. */
  const forWebPage = {
    'access-control-allow-origin': parts.webOrigin,
    'access-control-allow-methods': 'POST',
    'access-control-allow-headers': 'content-type',
  };

  return async (request: Request): Promise<Response> => {
    // Supabase puts the function's name in front.
    const path = new URL(request.url).pathname.replace(/^\/api(?=\/)/, '');
    const isWeb = path.startsWith('/deletion/');
    const headers = { 'cache-control': 'no-store', ...(isWeb && forWebPage) };
    if (isWeb && request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const name = `${request.method} ${path}`;
    const known = Object.hasOwn(requests, name);
    let response: Response;
    try {
      if (!known) throw new Refusal('not_found');
      response = await requests[name](request);
    } catch (error) {
      const { word, status } = refusalFor(error, known ? name : 'unknown');
      response = json({ error: word }, status);
    }
    for (const [header, value] of Object.entries(headers)) response.headers.set(header, value);
    return response;
  };
}
