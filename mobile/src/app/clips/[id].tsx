import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';

import { Loading } from '@/components/loading';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { clipsOf, clipsWithIds } from '@/data/library';
import { useLibrary } from '@/data/use-library';
import { ClipPlayer } from '@/library/clip-player';

/** Plays a clip. Previous and next stay within its session. */
export default function ClipRoute() {
  const router = useRouter();
  const { id: first } = useLocalSearchParams<'/clips/[id]'>();
  const [id, setId] = useState(first);
  const clips = useLibrary(`player ${first}`, async (db) => {
    const [clip] = await clipsWithIds(db, [id]);
    return clip ? clipsOf(db, clip.sessionId) : [];
  });
  if (!clips) return <Loading />;
  const at = clips.findIndex((clip) => clip.id === id);
  if (at < 0) {
    return (
      <Screen title="Clip">
        <ThemedText style={{ textAlign: 'center' }}>This clip is no longer here.</ThemedText>
      </Screen>
    );
  }
  return (
    <ClipPlayer
      key={id}
      clip={clips[at]}
      place={`${at + 1} of ${clips.length}`}
      previous={at > 0 ? () => setId(clips[at - 1].id) : undefined}
      next={at < clips.length - 1 ? () => setId(clips[at + 1].id) : undefined}
      onDeleted={() => {
        const neighbour = clips[at + 1] ?? clips[at - 1];
        if (neighbour) setId(neighbour.id);
        else router.back();
      }}
    />
  );
}
