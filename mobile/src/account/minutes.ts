/** How minutes are counted. The server has the same rules and the last word. All amounts are in seconds. */

export type Balance = {
  freeLeft: number;
  extraLeft: number;
  /** When the free minutes come back: the first of a month, in UTC. */
  renewsAt: number;
  freeAllowance: number;
  unlimitedUntil: number | null;
  willRenew: boolean;
};

export type UsedRun = { startedAt: number; seconds: number; unlimited: boolean };

const WEEK = 7 * 86_400_000;

export const GUEST_FREE_SECONDS = 300;

/** The first moment of the month, in UTC. */
export function monthOf(time: number, later = 0) {
  const date = new Date(time);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + later);
}

/** A renewal may have happened while offline, so "Unlimited" is trusted a week longer. */
export const isUnlimited = ({ unlimitedUntil, willRenew }: Balance, now: number) =>
  unlimitedUntil !== null && now < unlimitedUntil + (willRenew ? WEEK : 0);

/** What is left after sessions the server has not heard of, free minutes first and never below zero. */
export function balanceNow(last: Balance, unsent: readonly UsedRun[], now: number): Balance {
  let { freeLeft, extraLeft, renewsAt } = last;
  const moveTo = (time: number) => {
    if (time < renewsAt) return;
    freeLeft = last.freeAllowance;
    renewsAt = monthOf(time, 1);
  };
  for (const run of [...unsent].sort((a, b) => a.startedAt - b.startedAt)) {
    // Only the server knows what was left of an earlier month.
    if (run.unlimited || run.startedAt < monthOf(renewsAt, -1)) continue;
    moveTo(run.startedAt);
    const free = Math.min(run.seconds, freeLeft);
    freeLeft -= free;
    extraLeft = Math.max(0, extraLeft - (run.seconds - free));
  }
  moveTo(now);
  return { ...last, freeLeft, extraLeft, renewsAt };
}

/** The server's answer is checked before it is trusted. */
export function readBalance(value: unknown): Balance {
  const from = value as Record<string, unknown> | null;
  const amount = (name: string) => {
    const number = from?.[name];
    if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) throw new Error(`Bad ${name}`);
    return number;
  };
  const time = (name: string) => {
    const moment = Date.parse(String(from?.[name]));
    if (Number.isNaN(moment)) throw new Error(`Bad ${name}`);
    return moment;
  };
  return {
    freeLeft: amount('freeLeft'),
    extraLeft: amount('extraLeft'),
    renewsAt: time('renewsAt'),
    freeAllowance: amount('freeAllowance'),
    unlimitedUntil: from?.unlimitedUntil == null ? null : time('unlimitedUntil'),
    willRenew: from?.willRenew === true,
  };
}
