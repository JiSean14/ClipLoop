import { everyFrame } from './every-frame';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('it goes on only once it is so, and only once', () => {
  let scrolled = false;
  const then = jest.fn();
  everyFrame(() => scrolled, then, 700);
  jest.advanceTimersByTime(300);
  expect(then).not.toHaveBeenCalled();
  scrolled = true;
  jest.advanceTimersByTime(2000);
  expect(then).toHaveBeenCalledTimes(1);
});

test('it does not wait for ever, and it can be stopped', () => {
  const then = jest.fn();
  everyFrame(() => false, then, 700);
  jest.advanceTimersByTime(600);
  expect(then).not.toHaveBeenCalled();
  jest.advanceTimersByTime(200);
  expect(then).toHaveBeenCalledTimes(1);
  everyFrame(() => false, then, 700)();
  jest.advanceTimersByTime(2000);
  expect(then).toHaveBeenCalledTimes(1);
});
