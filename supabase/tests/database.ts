import postgres from 'postgres';

export const db = postgres(Deno.env.get('DATABASE_URL') ?? '', {
  prepare: false,
  max: 8,
  onnotice: () => {},
});

export type Balance = {
  guest: boolean;
  freeLeft: number;
  extraLeft: number;
  renewsAt: string;
  unlimitedUntil: string | null;
  willRenew: boolean;
  subscriptionStore: string | null;
  adsLeft: number;
};

/** The month every example is in, unless it says otherwise. */
export const NOW = '2026-12-20T12:00:00Z';
export const MINUTE = 60;

export async function newPerson({ guest = false, at = NOW } = {}): Promise<string> {
  const [row] = await db`
    insert into auth.users (is_anonymous, email, created_at)
    values (${guest}, ${guest ? null : crypto.randomUUID() + '@example.com'}, ${at}) returning id`;
  return row.id;
}

export const run = (seconds: number, startedAt = NOW, id: string = crypto.randomUUID()) => ({
  id,
  seconds,
  startedAt,
});

const answer = async (query: Promise<postgres.Row[]>) => (await query)[0].answer;

export const balance = (person: string, at = NOW): Promise<Balance> =>
  answer(db`select private.balance(${person}, ${at}) as answer`);
export const guestStart = (person: string, own = 0, other = 0, ads = 0, at = NOW): Promise<Balance> =>
  answer(db`select private.guest_start(${person}, ${own}, ${other}, ${ads}, ${at}) as answer`);
export const sendRuns = (person: string, runs: ReturnType<typeof run>[], at = NOW): Promise<Balance> =>
  answer(db`select private.record_usage(${person}, ${db.json(runs)}, ${at}) as answer`);
export const merge = (account: string, guest: string, at = NOW): Promise<Balance> =>
  answer(db`select private.merge_guest(${account}, ${guest}, ${at}) as answer`);
export const buyPack = (person: string, id: string, at = NOW): Promise<boolean> =>
  answer(db`select private.add_pack(${person}, ${id}, ${'scrambled ' + id}, false, ${at}) as answer`);
export const refund = (id: string) => db`select private.refund_pack(${id}, ${'scrambled ' + id}, ${NOW})`;
export const askForAd = (person: string, at = NOW): Promise<string> =>
  answer(db`select private.new_ad_ticket(${person}, ${at}) as answer`);
export const watched = (ticket: string, id: string = crypto.randomUUID(), at = NOW): Promise<boolean> =>
  answer(db`select private.reward_ad(${ticket}, ${id}, false, ${at}) as answer`);
export const subscribe = (person: string, from: string, to: string, state = 'active') =>
  db`insert into private.subscriptions (user_id, store_id, product, store, state, starts_at, ends_at, will_renew, is_test)
    values (${person}, ${crypto.randomUUID()}, 'monthly', 'google', ${state}, ${from}, ${to}, true, false)`;

export async function left(person: string, at = NOW) {
  const { freeLeft, extraLeft } = await balance(person, at);
  return { free: freeLeft / MINUTE, extra: extraLeft / MINUTE };
}
