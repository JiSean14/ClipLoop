import { rowsOf } from './rows';

const shape = (n: number) =>
  rowsOf(Array.from({ length: n }, (_, index) => index)).map((row) => row.map(({ wide }) => (wide ? 'W' : 'n')).join(''));

test('the pattern repeats, and leftover clips share the last row', () => {
  expect(shape(10)).toEqual(['Wnn', 'nnW', 'nn', 'nn']);
  expect(shape(1)).toEqual(['n']);
  expect(shape(0)).toEqual([]);
});

test('large text gets two equal columns', () => {
  expect(rowsOf([1, 2, 3], true).map((row) => row.length)).toEqual([2, 1]);
});
