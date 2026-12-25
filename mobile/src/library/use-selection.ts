import { useState } from 'react';

import type { Clip } from '@/data/library';

/** Ticked clips, with `pick` ticked from outside. Clips that are gone or out of view no longer count. */
export function useSelection(clips: readonly Clip[], pick?: string, pickedAt = pick) {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set(pick ? [pick] : []));
  const [picked, setPicked] = useState(pickedAt);
  if (pickedAt !== picked) {
    setPicked(pickedAt);
    if (pick) setIds(new Set([...ids, pick]));
  }
  const chosen = clips.filter(({ id }) => ids.has(id));
  return {
    chosen,
    ids: new Set(chosen.map(({ id }) => id)) as ReadonlySet<string>,
    toggle: (id: string) => {
      const next = new Set(ids);
      if (!next.delete(id)) next.add(id);
      setIds(next);
    },
    choose: (which: readonly Clip[]) => setIds(new Set(which.map(({ id }) => id))),
    clear: () => setIds(new Set()),
  };
}
