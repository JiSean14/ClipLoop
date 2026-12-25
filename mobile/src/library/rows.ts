export type Tile<T> = { item: T; wide: boolean };

/** One wide and two narrow, two narrow and one wide, then two. */
const PATTERN = [
  [true, false, false],
  [false, false, true],
  [false, false],
];

/** Lays clips out in rows, in order. Leftover clips share the last row. */
export function rowsOf<T>(items: readonly T[], simple = false): Tile<T>[][] {
  const rows: Tile<T>[][] = [];
  let next = 0;
  while (next < items.length) {
    const shape = simple ? [false, false] : PATTERN[rows.length % PATTERN.length];
    const row = items.slice(next, next + shape.length);
    const full = row.length === shape.length;
    rows.push(row.map((item, index) => ({ item, wide: full && shape[index] })));
    next += row.length;
  }
  return rows;
}
