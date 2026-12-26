import { PicturesShown } from './pictures-shown';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('it waits for every picture, once', () => {
  const pictures = new PicturesShown();
  const then = jest.fn();
  pictures.tell('a', true);
  pictures.when(['a', 'b'], then, 700);
  expect(then).not.toHaveBeenCalled();
  pictures.tell('b', true);
  pictures.tell('c', true);
  jest.runAllTimers();
  expect(then).toHaveBeenCalledTimes(1);
});

test('a missing picture does not hold it up for long', () => {
  const pictures = new PicturesShown();
  const then = jest.fn();
  pictures.when(['a', 'b'], then, 700);
  jest.advanceTimersByTime(600);
  pictures.tell('a', true);
  jest.advanceTimersByTime(699);
  expect(then).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1);
  expect(then).toHaveBeenCalledTimes(1);
});

test('it can stop waiting, and it goes on at once when all are there', () => {
  const pictures = new PicturesShown();
  const then = jest.fn();
  pictures.when(['a'], then, 700);
  pictures.stop();
  jest.runAllTimers();
  expect(then).not.toHaveBeenCalled();
  pictures.when([], then, 700);
  expect(then).toHaveBeenCalledTimes(1);
});

test('before the first picture it waits far longer, as nothing may be drawn yet', () => {
  const pictures = new PicturesShown();
  const then = jest.fn();
  pictures.tell('a', true);
  pictures.tell('a', false); // One that left does not count.
  pictures.when(['a', 'b'], then, 700);
  jest.advanceTimersByTime(3000);
  expect(then).not.toHaveBeenCalled();
  jest.advanceTimersByTime(1000);
  expect(then).toHaveBeenCalledTimes(1);
});

test('a phone that was busy all the while still gets its time to draw', () => {
  const pictures = new PicturesShown();
  const then = jest.fn();
  pictures.when(['a'], then, 700);
  // One late step, as after five seconds in which nothing could run.
  jest.advanceTimersToNextTimer();
  jest.setSystemTime(Date.now() + 5000);
  jest.advanceTimersToNextTimer();
  expect(then).not.toHaveBeenCalled();
  jest.runAllTimers();
  expect(then).toHaveBeenCalledTimes(1);
});
