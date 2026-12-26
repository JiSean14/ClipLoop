import { balanceNow, isUnlimited, readBalance, type Balance } from './minutes';

const at = (text: string) => Date.parse(`${text}Z`);
const NOW = at('2026-12-20T12:00:00');
const last: Balance = {
  freeLeft: 600, extraLeft: 0, renewsAt: at('2027-01-01T00:00:00'), freeAllowance: 600, unlimitedUntil: null, willRenew: false,
};
const run = (seconds: number, startedAt = NOW, unlimited = false) => ({ seconds, startedAt, unlimited });
const left = (from: Partial<Balance>, runs: ReturnType<typeof run>[], now = NOW) => {
  const { freeLeft, extraLeft } = balanceNow({ ...last, ...from }, runs, now);
  return [freeLeft, extraLeft];
};

test('free minutes go first, then extra ones, and never below zero', () => {
  expect(left({ freeLeft: 60, extraLeft: 3600 }, [run(180)])).toEqual([0, 3480]);
  expect(left({ freeLeft: 60 }, [run(180)])).toEqual([0, 0]);
  expect(left({}, [run(180, NOW, true)])).toEqual([600, 0]);
});

test('a new month brings the free minutes back, and a session counts in the month it started', () => {
  const january = at('2027-01-02T00:00:00');
  expect(left({ freeLeft: 0 }, [], january)).toEqual([600, 0]);
  // As in the architecture: 1 minute left, a 3-minute session, seen again in January.
  expect(left({ freeLeft: 60, extraLeft: 3600 }, [run(180)], january)).toEqual([600, 3480]);
  expect(left({ freeLeft: 0 }, [run(120, january)], january)).toEqual([480, 0]);
  expect(balanceNow({ ...last }, [], january).renewsAt).toBe(at('2027-02-01T00:00:00'));
  // Of an older month only the server knows what was left.
  expect(left({}, [run(300, at('2026-11-30T23:00:00'))])).toEqual([600, 0]);
});

test('unlimited is trusted a week past its end, unless it was cancelled', () => {
  const plan = { ...last, unlimitedUntil: NOW, willRenew: true };
  const days = (count: number) => NOW + count * 86_400_000;
  expect([isUnlimited(plan, days(6)), isUnlimited(plan, days(8))]).toEqual([true, false]);
  expect(isUnlimited({ ...plan, willRenew: false }, days(1))).toBe(false);
  expect(isUnlimited(last, NOW)).toBe(false);
});

test('an answer that makes no sense is refused', () => {
  const good = { freeLeft: 1, extraLeft: 2, renewsAt: '2027-01-01T00:00:00Z', freeAllowance: 600, unlimitedUntil: null, willRenew: false };
  expect(readBalance(good)).toMatchObject({ freeLeft: 1, extraLeft: 2, unlimitedUntil: null });
  for (const bad of [null, 'x', {}, { ...good, freeLeft: -1 }, { ...good, freeLeft: '5' }, { ...good, renewsAt: 'soon' }]) {
    expect(() => readBalance(bad)).toThrow();
  }
});
