import type { Keys } from '@/account/keys';
import { monthOf } from '@/account/minutes';

/** Secure storage that lives in memory. */
export function testKeys() {
  const kept = new Map<string, string>();
  const keys: Keys = {
    get: async (name) => kept.get(name) ?? null,
    set: async (name, value) => void kept.set(name, value),
    remove: async (name) => void kept.delete(name),
  };
  return { kept, keys };
}

type Someone = { id: string; email: string | null; runs: Map<string, number>; used: number; carried: number; extra: number; started: boolean };

/**
 * Stands in for Supabase and our own server, with the same answers and the main rules for minutes.
 * The real rules are tested in `supabase/tests`. Everything happens in the current month.
 */
export function testServer(now: () => number) {
  const people = new Map<string, Someone>();
  const joined = new Map<string, string>();
  const refresh = new Set<string>();
  let count = 0;
  let made = 0;
  const world = {
    people,
    asked: [] as { path: string; body: Record<string, unknown> | null }[],
    /** `offline` never arrives. `lost` arrives, but the answer does not. */
    trouble: null as null | ((path: string) => 'offline' | 'lost' | 'busy' | 'halfway' | number | undefined),
    guestFreeSeconds: 300,
    /** The server finds tokens made before this too old, whatever the phone's clock says. */
    tooOldBefore: 0,
    of: (email: string | null) => [...people.values()].findLast((someone) => someone.email === email)!,
    revoke: () => refresh.clear(),
    tokensMade: () => made,
  };

  const say = (body: unknown, status = 200) =>
    ({ ok: status < 400, status, headers: new Headers(), json: async () => body, text: async () => JSON.stringify(body) }) as Response;
  const refuse = (word: string, status = 409) => say({ error: word }, status);
  const signIn = (someone: Someone) => {
    const token = `refresh-${(count += 1)}`;
    refresh.add(token + someone.id);
    return say({
      access_token: `access ${someone.id} ${(made += 1)}`,
      refresh_token: token + someone.id,
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(now() / 1000) + 3600,
      user: { id: someone.id, email: someone.email ?? '', is_anonymous: someone.email === null },
    });
  };
  const add = (email: string | null) => {
    const someone: Someone = { id: `user-${(count += 1)}`, email, runs: new Map(), used: 0, carried: 0, extra: 0, started: false };
    people.set(someone.id, someone);
    return someone;
  };
  const allowance = (someone: Someone) => (someone.email === null ? world.guestFreeSeconds : 600);
  const balance = (someone: Someone) => ({
    freeLeft: Math.max(0, allowance(someone) - someone.used - someone.carried),
    extraLeft: someone.extra,
    renewsAt: new Date(monthOf(now(), 1)).toISOString(),
    freeAllowance: allowance(someone),
    unlimitedUntil: null,
    willRenew: false,
  });
  const take = (someone: Someone, id: string, seconds: number) => {
    if (someone.runs.has(id)) return;
    someone.runs.set(id, seconds);
    const free = Math.min(seconds, balance(someone).freeLeft);
    someone.used += free;
    someone.extra = Math.max(0, someone.extra - (seconds - free));
  };

  const answer = (path: string, method: string, body: Record<string, any>, token: string | undefined): Response => {
    if (path === '/auth/v1/otp') return say({});
    if (path.startsWith('/auth/v1/logout')) return say({});
    if (path === '/auth/v1/signup') return signIn(add(null));
    if (path === '/auth/v1/verify') {
      if (body.token !== '123456') return say({ error_code: 'otp_expired', msg: 'Token has expired or is invalid' }, 403);
      return signIn(world.of(body.email) ?? add(body.email));
    }
    if (path.startsWith('/auth/v1/token')) {
      const id = String(body.refresh_token).replace(/^refresh-\d+/, '');
      if (!refresh.delete(body.refresh_token)) return say({ error_code: 'refresh_token_not_found', msg: 'Invalid' }, 400);
      const someone = people.get(id);
      return someone ? signIn(someone) : say({ error_code: 'user_not_found', msg: 'Gone' }, 400);
    }
    const api = path.replace('/functions/v1/api', '');
    if (api === '/settings') return say({ guestFreeSeconds: world.guestFreeSeconds });
    const [, id = '', number] = token?.replace('Bearer ', '').split(' ') ?? [];
    const me = people.get(id);
    if (!me || Number(number) <= world.tooOldBefore || joined.has(me.id)) return refuse('signed_out', 401);
    if (api === '/guest-start') {
      if (!me.started) Object.assign(me, { started: true, used: Math.min(300, me.used + body.seconds), carried: body.otherSeconds });
      return say(balance(me));
    }
    if (api === '/me' && method === 'DELETE') {
      people.delete(me.id);
      return say({});
    }
    if (api === '/me') return say(balance(me));
    if (api === '/usage') {
      for (const run of body.runs) take(me, run.id, run.seconds);
      return say({ ...balance(me), refused: [] });
    }
    if (api === '/merge-guest') {
      const guest = people.get(String(body.guestToken).split(' ')[1]);
      if (!guest || (joined.has(guest.id) && joined.get(guest.id) !== me.id)) return refuse('not_a_guest');
      if (!joined.has(guest.id)) {
        joined.set(guest.id, me.id);
        me.used = Math.min(600, me.used + guest.used);
        me.extra += guest.extra;
        guest.runs.forEach((seconds, id) => me.runs.set(id, seconds));
      }
      return say(balance(me));
    }
    throw new Error(`Nobody answers ${method} ${path}`);
  };

  const fetch = async (address: string | URL | Request, options?: RequestInit): Promise<Response> => {
    const path = String(address).replace('https://test.example', '');
    const body = options?.body ? (JSON.parse(String(options.body)) as Record<string, unknown>) : null;
    const trouble = world.trouble?.(path);
    if (trouble === 'offline') throw new TypeError('Network request failed');
    if (trouble === 'busy') return refuse('server_error', 500);
    if (typeof trouble === 'number') return say({ message: 'Not now' }, trouble);
    if (trouble === 'halfway') return { ...say({}), text: () => new Promise(() => {}) } as Response;
    world.asked.push({ path: `${options?.method ?? 'GET'} ${path.replace('/functions/v1/api', '')}`, body });
    const token = new Headers(options?.headers).get('Authorization') ?? undefined;
    const said = answer(path, options?.method ?? 'GET', body ?? {}, token);
    if (trouble === 'lost') throw new TypeError('Network request failed');
    return said;
  };
  return { world, fetch };
}
