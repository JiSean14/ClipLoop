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

test('a picture that left does not count, and a missing one does not hold it up for long', () => {
  const pictures = new PicturesShown();
  const then = jest.fn();
  pictures.tell('a', true);
  pictures.tell('a', false);
  pictures.when(['a'], then, 700);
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
