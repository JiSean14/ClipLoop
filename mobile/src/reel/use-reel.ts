import { useState } from 'react';

import type { Items } from './reel';

/** The pieces of a reel, with every step to undo. */
export function useReel(first: Items) {
  const [{ items, past }, setAll] = useState<{ items: Items; past: readonly Items[] }>({ items: first, past: [] });
  return {
    items,
    canUndo: past.length > 0,
    edit: (change: (items: Items) => Items) =>
      setAll((all) => {
        const next = change(all.items);
        return next === all.items ? all : { items: next, past: [...all.past, all.items] };
      }),
    undo: () =>
      setAll((all) => (all.past.length === 0 ? all : { items: all.past[all.past.length - 1], past: all.past.slice(0, -1) })),
  };
}
