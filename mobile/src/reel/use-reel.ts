import { useState } from 'react';

import type { Items } from './reel';

type Steps = { items: Items; past: readonly Items[]; future: readonly Items[] };

/** The pieces of a reel, with every step to undo, and to do again. */
export function useReel(first: Items) {
  const [{ items, past, future }, setAll] = useState<Steps>({ items: first, past: [], future: [] });
  return {
    items,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
    edit: (change: (items: Items) => Items) =>
      setAll((all) => {
        const next = change(all.items);
        return next === all.items ? all : { items: next, past: [...all.past, all.items], future: [] };
      }),
    undo: () =>
      setAll((all) => {
        const before = all.past.at(-1);
        return before ? { items: before, past: all.past.slice(0, -1), future: [all.items, ...all.future] } : all;
      }),
    redo: () =>
      setAll((all) => {
        const [after, ...future] = all.future;
        return after ? { items: after, past: [...all.past, all.items], future } : all;
      }),
  };
}
