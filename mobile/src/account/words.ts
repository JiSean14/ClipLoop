import type { AccountState } from './account';
import type { Word } from './server';

/** Rounded up, so 0 always means none. */
export const minutesOf = (seconds: number) => Math.ceil(seconds / 60);

/** In UTC, as the server counts, so it always reads the first of a month. */
const day = (time: number) =>
  new Date(time).toLocaleDateString(undefined, { day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Null while the balance is not known. */
export function secondsLeft({ balance, unlimited }: AccountState): number | null {
  if (!balance) return null;
  return unlimited ? Infinity : balance.freeLeft + balance.extraLeft;
}

export function balanceWords(state: AccountState): { title: string; detail: string } {
  const { balance, unlimited } = state;
  if (!balance) return { title: 'Minutes', detail: 'Your minutes show here once you are online.' };
  if (unlimited && balance.unlimitedUntil !== null) {
    return { title: 'Unlimited', detail: `${balance.willRenew ? 'Renews' : 'Ends'} on ${day(balance.unlimitedUntil)}` };
  }
  const free = minutesOf(balance.freeAllowance);
  return {
    title: `${minutesOf(balance.freeLeft + balance.extraLeft)} min left`,
    detail: `${free} free minutes come back on ${day(balance.renewsAt)}`,
  };
}

export const noneLeft = (renewsAt: number) => `No minutes left until ${day(renewsAt)}.`;

const TROUBLE: Partial<Record<Word, string>> = {
  wrong_code: "That code didn't work. Check it or send a new one.",
  too_many_requests: 'Too many tries. Wait a few minutes, then try again.',
};

export const troubleWords = (word: Word, offline: string) =>
  word === 'offline' ? offline : (TROUBLE[word] ?? 'Something went wrong on our side. Try again in a moment.');
